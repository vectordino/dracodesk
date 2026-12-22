/**
 * useTickets — تذاكر الدعم + الردود + الحالات + المرفقات
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب قائمة التذاكر (GET /customer/tickets) مع استطلاع دوري
 * - فتح تذكرة + جلب تفاصيلها (GET /customer/tickets/{id}) مع استطلاع دوري للردود
 * - إنشاء تذكرة (POST /customer/tickets)
 * - الرد على تذكرة (POST /customer/tickets/{id}/reply)
 * - رفع مرفقات (POST /customer/tickets/upload)
 * - دمج الرسائل دون تكرار (dedup by id) + تتبع غير المقروءة
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest, apiUpload } from '../lib/api'

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
export type TicketCategory = 'general' | 'technical' | 'billing'

export type TicketAttachment = { id: number; url: string }

export type TicketListItem = {
  id: number
  title: string
  category: TicketCategory
  status: TicketStatus
  created_at: string
  updated_at: string
  message_count: number
  last_message: string
  last_sender_type: string
  unread_count: number
}

export type TicketMessage = {
  id: number
  sender_type: 'customer' | 'admin'
  sender_id: number
  sender_name: string
  body: string
  attachments?: TicketAttachment[]
  created_at: string
}

export type TicketDetail = {
  id: number
  title: string
  category: TicketCategory
  status: TicketStatus
  created_at: string
  updated_at: string
  messages: TicketMessage[]
}

const POLL_INTERVAL = 8000

export type TicketsHookResult = {
  tickets: TicketListItem[]
  unreadTotal: number
  loading: boolean
  error: string
  selectedId: number | null
  detail: TicketDetail | null
  detailLoading: boolean
  pendingImages: TicketAttachment[]
  openTicket: (id: number) => Promise<void>
  closeTicket: () => void
  createTicket: (data: { title: string; category: TicketCategory; message: string }) => Promise<{ ok: boolean; error?: string; id?: number }>
  reply: (message: string, attachments?: TicketAttachment[]) => Promise<{ ok: boolean; error?: string }>
  uploadImages: (files: File[]) => Promise<{ ok: boolean; attachments?: TicketAttachment[]; error?: string }>
  removePendingImage: (idx: number) => void
  clearPendingImages: () => void
  refresh: () => Promise<void>
  setError: React.Dispatch<React.SetStateAction<string>>
}

export function useTickets(base: string, token: string, enabled: boolean = true): TicketsHookResult {
  const [tickets, setTickets] = useState<TicketListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<TicketDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [pendingImages, setPendingImages] = useState<TicketAttachment[]>([])

  const selectedIdRef = useRef<number | null>(null)
  selectedIdRef.current = selectedId
  const sendingRef = useRef(false)

  const fetchTickets = useCallback(
    async (silent = false) => {
      if (!enabled) return
      if (!silent) setLoading(true)
      setError('')
      const res = await apiRequest<TicketListItem[]>(base, token, 'dracodesk/v1/customer/tickets', { retryOnAuth: false })
      if (res.ok) {
        const next = res.data || []
        setTickets((prev) => {
          // الاستطلاع الصامت: لا فرق بين الخادم والمحلي → أبقِ السابق كما هو
          // (استبدال كل 8 ثوانٍ بمصفوفة جديدة كان يسبب إعادة رسم بلا فائدة)
          if (silent && JSON.stringify(prev) === JSON.stringify(next)) return prev
          return next
        })
      } else if (!silent) {
        setError(res.code)
      }
      if (!silent) setLoading(false)
    },
    [base, token, enabled],
  )

  useEffect(() => {
    fetchTickets()
  }, [fetchTickets])

  // استطلاع دوري لقائمة التذاكر
  useEffect(() => {
    if (!enabled) return
    const iv = setInterval(() => fetchTickets(true), POLL_INTERVAL)
    return () => clearInterval(iv)
  }, [fetchTickets, enabled])

  const openTicket = useCallback(
    async (id: number) => {
      setSelectedId(id)
      setDetailLoading(true)
      setDetail(null)
      setPendingImages([])
      const res = await apiRequest<TicketDetail>(base, token, `dracodesk/v1/customer/tickets/${id}`)
      if (res.ok && res.data) {
        setDetail(res.data)
        setTickets((prev) => prev.map((tk) => (tk.id === id ? { ...tk, unread_count: 0 } : tk)))
      }
      setDetailLoading(false)
    },
    [base, token],
  )

  // استطلاع دوري للردود داخل التذكرة المفتوحة
  useEffect(() => {
    if (!selectedId) return
    const iv = setInterval(async () => {
      const cid = selectedIdRef.current
      if (!cid) return
      if (sendingRef.current) return
      const res = await apiRequest<TicketDetail>(base, token, `dracodesk/v1/customer/tickets/${cid}`, { retryOnAuth: false })
      if (!res.ok || !res.data) return
      if (sendingRef.current) return
      setDetail((prev) => {
        if (!prev || prev.id !== cid) return prev
        const serverMsgs: TicketMessage[] = res.data.messages || []
        const serverIds = new Set(serverMsgs.map((m) => m.id))
        const allLocalInServer = prev.messages.every((m) => serverIds.has(m.id))
        if (!allLocalInServer || serverMsgs.length < prev.messages.length) return prev
        // لا جديد (نفس عدد الرسائل ونفس آخر رسالة ونفس الحالة) → أعد السابق كما هو
        // بدل كائن جديد كل 8 ثوانٍ، حتى لا تُعاد رسم الرسائل (رعشة/وميض) بلا سبب.
        const lastLocal = prev.messages[prev.messages.length - 1]?.id
        const lastServer = serverMsgs[serverMsgs.length - 1]?.id
        if (prev.status === res.data.status && prev.messages.length === serverMsgs.length && lastLocal === lastServer) {
          return prev
        }
        return { ...res.data }
      })
      // إعادة تصفير غير المقروء في القائمة: نقفز فقط إذا يوجد شيء ليس 0 فعلاً.
      setTickets((prev) =>
        prev.some((tk) => tk.id === cid && Number(tk.unread_count) > 0)
          ? prev.map((tk) => (tk.id === cid ? { ...tk, unread_count: 0 } : tk))
          : prev,
      )
    }, POLL_INTERVAL)
    return () => clearInterval(iv)
  }, [selectedId, base, token])

  const closeTicket = useCallback(() => {
    setSelectedId(null)
    setDetail(null)
    setPendingImages([])
  }, [])

  const createTicket = useCallback(
    async (data: { title: string; category: TicketCategory; message: string }) => {
      const res = await apiRequest<{ id?: number }>(base, token, 'dracodesk/v1/customer/tickets', {
        method: 'POST',
        body: {
          title: data.title.trim(),
          category: data.category,
          message: data.message.trim(),
        },
      })
      if (res.ok) {
        fetchTickets()
        return { ok: true, id: res.data?.id }
      }
      return { ok: false, error: res.code }
    },
    [base, token, fetchTickets],
  )

  const reply = useCallback(
    async (message: string, attachments?: TicketAttachment[]) => {
      if (!detail) return { ok: false, error: 'no_ticket' }
      if (sendingRef.current) return { ok: false, error: 'busy' }

      const msgText = message.trim()
      const imgs = [...(attachments || [])]
      if (!msgText && imgs.length === 0) return { ok: false, error: 'empty' }

      sendingRef.current = true
      const res = await apiRequest<TicketMessage>(base, token, `dracodesk/v1/customer/tickets/${detail.id}/reply`, {
        method: 'POST',
        body: {
          message: msgText,
          attachments: imgs.length > 0 ? imgs : undefined,
        },
      })
      sendingRef.current = false

      if (res.ok && res.data) {
        const newMsgId = res.data.id
        setDetail((prev) => {
          if (!prev) return prev
          const exists = prev.messages.some((m) => m.id === newMsgId)
          return {
            ...prev,
            messages: exists ? prev.messages : [...prev.messages, res.data],
          }
        })
        setTickets((prev) =>
          prev.map((tk) =>
            tk.id === detail.id
              ? {
                  ...tk,
                  last_message: msgText.substring(0, 120) || (imgs.length > 0 ? '🖼️' : ''),
                  last_sender_type: 'customer',
                  updated_at: res.data.created_at || tk.updated_at,
                  message_count: tk.message_count + 1,
                  unread_count: 0,
                }
              : tk,
          ),
        )
        return { ok: true }
      }
      return { ok: false, error: res.ok ? 'invalid_response' : res.code }
    },
    [base, token, detail],
  )

  const uploadImages = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return { ok: false, error: 'no_files' }
      const fd = new FormData()
      for (let i = 0; i < files.length; i++) {
        fd.append('images[]', files[i])
      }
      const res = await apiUpload(base, token, 'dracodesk/v1/customer/tickets/upload', fd)
      if (res.ok && res.raw && res.raw.attachments) {
        const atts = (res.raw.attachments as TicketAttachment[]).slice(0, 5)
        setPendingImages((prev) => [...prev, ...atts].slice(0, 5))
        return { ok: true, attachments: atts }
      }
      return { ok: false, error: res.ok ? 'invalid_response' : res.code }
    },
    [base, token],
  )

  const removePendingImage = useCallback((idx: number) => {
    setPendingImages((prev) => prev.filter((_, i) => i !== idx))
  }, [])

  const clearPendingImages = useCallback(() => {
    setPendingImages([])
  }, [])

  const unreadTotal = useMemo(
    () => tickets.reduce((sum, tk) => sum + (Number(tk.unread_count) || 0), 0),
    [tickets],
  )

  return {
    tickets,
    unreadTotal,
    loading,
    error,
    selectedId,
    detail,
    detailLoading,
    pendingImages,
    openTicket,
    closeTicket,
    createTicket,
    reply,
    uploadImages,
    removePendingImage,
    clearPendingImages,
    refresh: () => fetchTickets(false),
    setError,
  }
}