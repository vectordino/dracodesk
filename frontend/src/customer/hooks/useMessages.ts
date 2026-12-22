/**
 * useMessages — المحادثات المباشرة + مرفقات + unread + heartbeat + polling
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب الرسائل (GET /customer/messages) مع الترقيم (since_id)
 * - إرسال رسالة نصية (POST /customer/messages)
 * - رفع مرفقات (POST /customer/upload_attachment) ثم إرسالها كرسالة
 * - تأشير الرسائل كمقروءة (POST /customer/messages/mark_seen)
 * - جلب عدد غير المقروءة (GET /customer/messages/unread_count)
 * - استطلاع دوري (polling) كل 3 ثوانٍ لجلب الرسائل الجديدة
 * - دمج الرسائل دون تكرار (dedup by id) + ترتيب زمني
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest, apiUpload, apiFireAndForget, buildRestUrl } from '../lib/api'
import { parseDate } from '../lib/utils'
import type { MessageItem } from '../types'

export type MessageAttachment = { id: number; url: string }

export type MessagesHookResult = {
  messages: MessageItem[]
  loading: boolean
  sending: boolean
  unread: number
  sendMessage: (body: string, attachments?: number[]) => Promise<{ ok: boolean; error?: string }>
  sendFiles: (files: File[], options?: { onProgress?: (p: number) => void }) => Promise<{ ok: boolean; error?: string }>
  markSeen: () => void
  refresh: () => Promise<void>
  refreshUnread: () => Promise<void>
  setMessages: React.Dispatch<React.SetStateAction<MessageItem[]>>
}

export function useMessages(base: string, token: string, enabled: boolean = true): MessagesHookResult {
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [unread, setUnread] = useState(0)

  const idsRef = useRef<Set<number>>(new Set())
  const sinceRef = useRef(0)
  const pollRef = useRef<number | null>(null)

  const markSeen = useCallback(() => {
    if (!enabled) return
    apiFireAndForget(base, token, 'dracodesk/v1/customer/messages/mark_seen', { method: 'POST' })
  }, [base, token, enabled])

  const refreshUnread = useCallback(async () => {
    if (!enabled) return
    const res = await apiRequest<{ count?: number }>(base, token, 'dracodesk/v1/customer/messages/unread_count', {
      retryOnAuth: false,
    })
    if (res.ok && res.data && typeof res.data.count === 'number') {
      setUnread(res.data.count)
    }
  }, [base, token, enabled])

  const loadMessages = useCallback(async () => {
    if (!enabled) {
      setLoading(false)
      return
    }
    setLoading(true)
    const res = await apiRequest<{ items?: MessageItem[] }>(base, token, 'dracodesk/v1/customer/messages', {
      query: { page: 1, per_page: 50 },
    })
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const arr = res.data.items as MessageItem[]
      idsRef.current = new Set(arr.map((m) => m.id))
      setMessages(arr)
      sinceRef.current = arr.length > 0 ? arr[arr.length - 1].id : 0
      markSeen()
    }
    setLoading(false)
  }, [base, token, markSeen, enabled])

  const startPolling = useCallback(() => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current)
      pollRef.current = null
    }
    if (!enabled) return
    pollRef.current = window.setInterval(async () => {
      const sid = sinceRef.current || 0
      const res = await apiRequest<{ items?: MessageItem[] }>(base, token, 'dracodesk/v1/customer/messages', {
        query: sid > 0 ? { since_id: sid, per_page: 50 } : { page: 1, per_page: 50 },
        retryOnAuth: false,
      })
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        const arr = res.data.items as MessageItem[]
        if (arr.length <= 0) return

        const filtered = arr.filter((m) => !idsRef.current.has(m.id))
        if (filtered.length <= 0) return

        filtered.forEach((m) => idsRef.current.add(m.id))
        setMessages((prev) => {
          const byMsgId: Record<number, MessageItem> = {}
          prev.forEach((p) => {
            byMsgId[p.id] = p
          })
          arr.forEach((m) => {
            byMsgId[m.id] = m
          })
          const merged = Object.values(byMsgId)
          merged.sort((a, b) => parseDate(a.created_at).getTime() - parseDate(b.created_at).getTime())
          return merged
        })

        sinceRef.current = filtered[filtered.length - 1].id
        markSeen()
        refreshUnread()
      }
    }, 3000)
  }, [base, token, markSeen, refreshUnread, enabled])

  useEffect(() => {
    loadMessages()
    startPolling()
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current)
    }
  }, [loadMessages, startPolling])

  const sendMessage = useCallback(
    async (body: string, attachments: number[] = []) => {
      const text = String(body || '').trim()
      if (!text || sending) return { ok: false, error: 'empty' }

      setSending(true)
      const res = await apiRequest<MessageItem>(base, token, 'dracodesk/v1/customer/messages', {
        method: 'POST',
        body: { body: text, attachments },
      })
      setSending(false)

      if (res.ok && res.data) {
        const item = res.data
        if (!idsRef.current.has(item.id)) {
          idsRef.current.add(item.id)
          setMessages((prev) => [...prev, item])
        }
        sinceRef.current = item.id
        markSeen()
        return { ok: true }
      }
      return { ok: false, error: res.ok ? 'invalid_response' : res.code }
    },
    [base, token, sending, markSeen],
  )

  const sendFiles = useCallback(
    async (files: File[], options?: { onProgress?: (p: number) => void }) => {
      if (sending || files.length === 0) return { ok: false, error: 'busy' }

      const fd = new FormData()
      files.forEach((f) => fd.append('files[]', f))
      setSending(true)

      const upRes = await apiUpload(base, token, 'dracodesk/v1/customer/upload_attachment', fd, {
        onProgress: options?.onProgress,
      })

      if (!upRes.ok) {
        setSending(false)
        return { ok: false, error: upRes.code }
      }

      const atts = upRes.raw && Array.isArray(upRes.raw.attachments) ? upRes.raw.attachments : []
      const ids = atts.map((a: any) => (typeof a.id === 'number' ? a.id : parseInt(a.id, 10)))
      const names = files.map((f) => f.name).join(', ')
      const body = files.length > 1 ? `Uploaded images (${files.length}): ${names}` : `Uploaded image: ${names}`

      const msgRes = await apiRequest<MessageItem>(base, token, 'dracodesk/v1/customer/messages', {
        method: 'POST',
        body: { body, attachments: ids },
      })
      setSending(false)

      if (msgRes.ok && msgRes.data) {
        const item = msgRes.data
        const uploaded: MessageAttachment[] = atts.map((a: any) => ({ id: a.id, url: a.url }))
        const withMerged = { ...item, attachments: uploaded }
        if (!idsRef.current.has(withMerged.id)) {
          idsRef.current.add(withMerged.id)
          setMessages((prev) => [...prev, withMerged])
        }
        sinceRef.current = item.id
        markSeen()
        return { ok: true }
      }
      return { ok: false, error: msgRes.ok ? 'invalid_response' : msgRes.code }
    },
    [base, token, sending, markSeen],
  )

  return {
    messages,
    loading,
    sending,
    unread,
    sendMessage,
    sendFiles,
    markSeen,
    refresh: loadMessages,
    refreshUnread,
    setMessages,
  }
}