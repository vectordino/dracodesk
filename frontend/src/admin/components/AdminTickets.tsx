import React, { useState, useEffect, useRef, useCallback } from 'react'
import { 
  MessageSquare, Search, 
  Send, CheckCircle2, 
  Clock, User, ChevronRight, Loader2, RefreshCw, Trash2, AlertCircle,
  Inbox, ImagePlus, X
} from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { usePermissions } from '../hooks/usePermissions'
import { formatDateTime as formatSiteDateTime, getSiteTimezone, parseApiDate } from '../../shared/datetime'

// ─── Types ───

type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
type TicketCategory = 'general' | 'technical' | 'billing'
type Attachment = { id: number; url: string }

type TicketListItem = {
  id: number
  customer_id: number
  customer_name: string
  customer_email: string
  title: string
  category: TicketCategory
  status: TicketStatus
  assigned_to: number
  assigned_name: string
  returned_by: number
  returned_by_name: string
  returned_reason: string
  returned_at: string
  created_at: string
  updated_at: string
  message_count: number
  last_message: string
  last_sender_type: string
  unread_count: number
}

type TicketMessage = {
  id: number
  sender_type: 'customer' | 'admin'
  sender_id: number
  sender_name: string
  body: string
  attachments?: Attachment[]
  created_at: string
}

type TicketDetail = {
  id: number
  customer_id: number
  customer_name: string
  customer_email: string
  title: string
  category: TicketCategory
  status: TicketStatus
  assigned_to: number
  assigned_name: string
  returned_by: number
  returned_by_name: string
  returned_reason: string
  returned_at: string
  created_at: string
  updated_at: string
  messages: TicketMessage[]
}

// ─── API Helpers ───

function buildRestUrl(base: string, route: string, query?: Record<string, string | number>) {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/, '')
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : v + '/') + r
    u.searchParams.set('rest_route', joined)
  } else {
    const basePath = u.pathname.replace(/\/+$/, '')
    if (basePath.endsWith('/wp-json')) {
      u.pathname = basePath + '/' + r
    } else {
      u.pathname = basePath + '/wp-json/' + r
    }
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) { u.searchParams.set(k, String(v)) }
  }
  return u.toString()
}

let runtimeWpNonce = ''
const getConfig = () => {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || runtimeWpNonce || '')
  }
}

async function refreshWpNonce(restUrl: string): Promise<string> {
  try {
    const url = buildRestUrl(restUrl, 'dracodesk/v1/nonce')
    const res = await fetch(url, { credentials: 'include' })
    const j = await res.json()
    const n = j && j.success ? String(j.nonce || '') : ''
    if (n) runtimeWpNonce = n
    return n
  } catch { return '' }
}

async function adminFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const cfg = getConfig()
  const headers = new Headers(init.headers || {})
  let nonce = cfg.nonce
  if (!nonce) nonce = await refreshWpNonce(cfg.restUrl)
  if (nonce) headers.set('X-WP-Nonce', nonce)
  const doReq = () => fetch(url, { ...init, headers, credentials: 'include' })
  let res = await doReq()
  if (res.status === 401 || res.status === 403) {
    const fresh = await refreshWpNonce(cfg.restUrl)
    if (fresh) headers.set('X-WP-Nonce', fresh)
    res = await doReq()
  }
  return res
}

// ─── Helpers ───

const statusSbClass: Record<TicketStatus, string> = {
  open: 'is-open',
  in_progress: 'is-wip',
  resolved: 'is-resolved',
  closed: 'is-closed',
}

const statusLabels: Record<TicketStatus, string> = {
  open: t('admin.tickets.status.open', 'Open'),
  in_progress: t('common.in_progress', 'In Progress'),
  resolved: t('common.resolved', 'Resolved'),
  closed: t('common.closed', 'Closed'),
}

const categoryLabels: Record<TicketCategory, string> = {
  general: t('admin.tickets.category.general', 'General'),
  technical: t('admin.tickets.category.technical', 'Technical'),
  billing: t('admin.tickets.category.billing', 'Billing'),
}

const StatusBadge = ({ status }: { status: TicketStatus }) => (
  <span className={`dd-tix-sb ${statusSbClass[status]}`}>
    <i />
    {statusLabels[status]}
  </span>
)

function formatDate(dt: string) {
  if (!dt) return ''
  return formatSiteDateTime(dt, undefined, { month: 'short', day: 'numeric' }) || dt
}

function siteDayKey(d: Date) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: getSiteTimezone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d)
  } catch {
    return d.toISOString().slice(0, 10)
  }
}

// Day label for thread separators (Today / Yesterday / date)
function dayLabelOf(dt: string) {
  if (!dt) return ''
  const d = parseApiDate(dt)
  if (!d) return dt
  const key = siteDayKey(d)
  if (key === siteDayKey(new Date())) return t('common.today', 'Today')
  if (key === siteDayKey(new Date(Date.now() - 86400000))) return t('common.yesterday', 'Yesterday')
  return formatSiteDateTime(dt, undefined, { month: 'short', day: 'numeric', year: undefined, hour: undefined, minute: undefined }) || dt
}

function dayKeyOf(dt: string) {
  const d = parseApiDate(dt)
  return d ? siteDayKey(d) : ''
}

const POLL_INTERVAL = 8000

// ─── Component ───

export default function AdminTickets({ onUnreadChange }: { onUnreadChange?: (n: number) => void }) {
  const { canTicket } = usePermissions()
  const cfg = getConfig()
  const base = cfg.restUrl
  const uiDir = getUiDir()

  const [tickets, setTickets] = useState<TicketListItem[]>([])
  const [loading, setLoading] = useState(true)
  // وميض "جديد" على صفّ القائمة عند وصول رسالة (بالاستطلاع الصامت) — يبدأ من فرق updated_at/عدّاد القراءة
  const [flashIds, setFlashIds] = useState<number[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<TicketDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'' | TicketStatus>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState('')
  // Header KPI strip — global per-status counts from /admin/tickets/stats
  const [ticketStats, setTicketStats] = useState<{ open: number; in_progress: number; resolved: number; closed: number; unassigned: number } | null>(null)
  const [pendingImages, setPendingImages] = useState<Attachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  
  // The staff system is paid and absent here: the ticket list always shows all
  // tickets and there are no assignment/shift controls in the free UI.
  const scope = 'all' as const

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const selectedIdRef = useRef<number | null>(null)
  selectedIdRef.current = selectedId
  const sendingRef = useRef(false)
  // snapshot القائمة السابقة للاستدلال على وصول رسائل جديدة (وميض القائمة)
  const prevSnapRef = useRef<Map<number, { u: string; c: number }>>(new Map())

  useEffect(() => {
    const prev = prevSnapRef.current
    const flashes: number[] = []
    for (const tk of tickets) {
      const p = prev.get(tk.id)
      // تذكرة جديدة كلياً ظهرت بالاستطلاع (ليست التحميل الأول) → وميض، أو وصلت رسالة:
      // تقدم updated_at أو ارتفاع عدّاد غير المقروء (ليس تصفير القراءة).
      if (!p && prev.size > 0) { flashes.push(tk.id); continue }
      if (p && ((tk.updated_at || '') > p.u || (tk.unread_count || 0) > p.c)) flashes.push(tk.id)
    }
    prevSnapRef.current = new Map(tickets.map(tk => [tk.id, { u: tk.updated_at || '', c: tk.unread_count || 0 }]))
    if (!flashes.length) return
    setFlashIds(flashes)
    const tt = setTimeout(() => setFlashIds([]), 2800)
    return () => clearTimeout(tt)
  }, [tickets])

  // ─── Fetch global ticket stats for header KPI strip ───
  const fetchTicketStats = useCallback(async () => {
    try {
      const url = buildRestUrl(base, 'dracodesk/v1/admin/tickets/stats')
      const res = await adminFetch(url)
      const j = await res.json()
      if (j && j.success && j.data) {
        setTicketStats({
          open: j.data.open ?? 0,
          in_progress: j.data.in_progress ?? 0,
          resolved: j.data.resolved ?? 0,
          closed: j.data.closed ?? 0,
          unassigned: j.data.unassigned ?? 0,
        })
      }
    } catch { /* ignore */ }
  }, [base])

  // ─── Fetch list (silent = no loading spinner) ───
  const fetchTickets = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const q: Record<string, string | number> = { scope }
      if (statusFilter) q.status = statusFilter
      if (searchQuery.trim()) q.search = searchQuery.trim()
      const url = buildRestUrl(base, 'dracodesk/v1/admin/tickets', q)
      const res = await adminFetch(url)
      const j = await res.json()
      if (j && j.success) {
        const newData: TicketListItem[] = j.data || []
        // Only update state if data actually changed (avoids unnecessary re-renders / visual flash)
        setTickets(prev => {
          if (prev.length !== newData.length) return newData
          for (let i = 0; i < prev.length; i++) {
            const a = prev[i]
            const b = newData[i]
            if (a.id !== b.id || a.status !== b.status || a.unread_count !== b.unread_count ||
                a.last_message !== b.last_message || a.assigned_to !== b.assigned_to ||
                a.updated_at !== b.updated_at || a.returned_by !== b.returned_by) {
              return newData
            }
          }
          return prev
        })
        // تبويب الشريط الجانبي — عدّاد "تذكرة فيها رسائل غير مقروءة" (نفس مقياس
        // endpoint /admin/tickets/unread: محادثات وليس رسائل). يُبلَّغ فقط عندما
        // القائمة شاملة (بلا فلترة/نطاق جزئي) حتى لا يقفز العدّاد ذهاباً وإياباً
        // ضد مصدر العدّاد الشامل في shell — كان هذا سبب الرقم 9→1→9→1 أثناء الاستطلاع.
        if (!statusFilter && !searchQuery.trim() && scope === 'all') {
          const totalUnread = newData.reduce((s: number, tk: TicketListItem) => s + ((tk.unread_count || 0) > 0 ? 1 : 0), 0)
          onUnreadChange?.(totalUnread)
        }
      } else if (!silent) {
        setError(j?.error || 'Failed to load tickets')
      }
    } catch {
      if (!silent) setError('Network error')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [base, statusFilter, searchQuery, scope, onUnreadChange])

  useEffect(() => { fetchTickets() }, [fetchTickets])

  // Fetch global stats for KPI strip (polls with the list)
  useEffect(() => {
    fetchTicketStats()
    const iv = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      fetchTicketStats()
    }, POLL_INTERVAL)
    return () => clearInterval(iv)
  }, [fetchTicketStats])

  // ─── Auto-refresh ticket list ───
  useEffect(() => {
    const iv = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      fetchTickets(true)
    }, POLL_INTERVAL)
    return () => clearInterval(iv)
  }, [fetchTickets])

  // ─── Fetch detail ───
  const openTicket = useCallback(async (id: number) => {
    setSelectedId(id)
    setDetailLoading(true)
    setDetail(null)
    setPendingImages([])
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/tickets/${id}`)
      const res = await adminFetch(url)
      const j = await res.json()
      if (j && j.success) {
        setDetail(j.data)
        // Mark as read locally
        setTickets(prev => prev.map(tk => tk.id === id ? { ...tk, unread_count: 0 } : tk))
      }
    } catch { /* ignore */ }
    finally { setDetailLoading(false) }
  }, [base])

  // ─── Auto-refresh messages inside open ticket ───
  useEffect(() => {
    if (!selectedId) return
    const iv = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      const cid = selectedIdRef.current
      if (!cid) return
      // Skip polling while a send is in progress to prevent duplicate messages
      if (sendingRef.current) return
      try {
        const url = buildRestUrl(base, `dracodesk/v1/admin/tickets/${cid}`)
        const res = await adminFetch(url)
        const j = await res.json()
        if (j && j.success) {
          // Skip updating if a send started while we were fetching
          if (sendingRef.current) return
          setDetail(prev => {
            if (!prev || prev.id !== cid) return prev
            // Merge: use server data but deduplicate by message ID
            const serverMsgs: TicketMessage[] = j.data.messages || []
            const localIds = new Set(prev.messages.map((m: TicketMessage) => m.id))
            const serverIds = new Set(serverMsgs.map((m: TicketMessage) => m.id))
            // If server has all our messages, use server data (it's authoritative)
            const allLocalInServer = prev.messages.every((m: TicketMessage) => serverIds.has(m.id))
            if (allLocalInServer && serverMsgs.length >= prev.messages.length) {
              return { ...j.data }
            }
            // Otherwise keep local state (optimistic messages not yet on server)
            return prev
          })
          setTickets(prev => prev.map(tk => tk.id === cid ? { ...tk, unread_count: 0 } : tk))
        }
      } catch { /* ignore */ }
    }, POLL_INTERVAL)
    return () => clearInterval(iv)
  }, [selectedId, base])

  // Auto-scroll to bottom
  useEffect(() => {
    if (detail?.messages?.length) {
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    }
  }, [detail?.messages?.length])

  // ─── Image upload ───
  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const remaining = 5 - pendingImages.length
    if (remaining <= 0) return

    setUploading(true)
    try {
      const fd = new FormData()
      for (let i = 0; i < Math.min(files.length, remaining); i++) {
        fd.append('images[]', files[i])
      }
      const url = buildRestUrl(base, 'dracodesk/v1/admin/tickets/upload')
      const res = await adminFetch(url, { method: 'POST', body: fd })
      const j = await res.json()
      if (j && j.success && j.attachments) {
        setPendingImages(prev => [...prev, ...j.attachments].slice(0, 5))
      }
    } catch { /* ignore */ }
    finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const removePendingImage = (idx: number) => {
    setPendingImages(prev => prev.filter((_, i) => i !== idx))
  }

  // ─── Reply ───
  // Ref to preserve message text synchronously (avoids React async state issues)
  const preservedMessageRef = useRef<{ text: string; images: Attachment[] } | null>(null)
  
  const handleSendReply = async () => {
    // Synchronous guard — React state is async, so use ref to prevent double-fire
    if (sendingRef.current) return
    // Get text directly from DOM to ensure we have the latest value
    const msgText = textareaRef.current?.value?.trim() || ''
    const imgs = [...pendingImages]
    if ((!msgText && imgs.length === 0) || !detail) return
    
    // Preserve message synchronously before any async operations
    preservedMessageRef.current = { text: msgText, images: imgs }
    
    // Lock immediately (synchronous)
    sendingRef.current = true
    // Clear input immediately so user can type next message
    setReplyText('')
    if (textareaRef.current) textareaRef.current.value = ''
    setPendingImages([])
    setSending(true)
    
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/tickets/${detail.id}/reply`)
      const payload = JSON.stringify({ 
        message: msgText,
        attachments: imgs.length > 0 ? imgs : undefined,
      })
      // Build headers directly to avoid any abstraction issues
      const cfg2 = getConfig()
      let nonce2 = cfg2.nonce
      if (!nonce2) nonce2 = await refreshWpNonce(cfg2.restUrl)
      const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
      if (nonce2) reqHeaders['X-WP-Nonce'] = nonce2
      let res = await fetch(url, {
        method: 'POST',
        headers: reqHeaders,
        credentials: 'include',
        body: payload,
      })
      
      // Retry once on auth failure or a bad request (the nonce may be stale).

      if (res.status === 401 || res.status === 403 || res.status === 400) {
        const fresh2 = await refreshWpNonce(cfg2.restUrl)
        if (fresh2) reqHeaders['X-WP-Nonce'] = fresh2
        res = await fetch(url, {
          method: 'POST',
          headers: reqHeaders,
          credentials: 'include',
          body: payload,
        })
      }
      
      // Always try to parse JSON response
      let j: any = null
      try {
        j = await res.json()
      } catch {
        // If JSON parsing fails, restore text and exit
        const restoredText = preservedMessageRef.current?.text || ''
        setReplyText(restoredText)
        if (textareaRef.current) textareaRef.current.value = restoredText
        setPendingImages(preservedMessageRef.current?.images || [])
        setSending(false)
        sendingRef.current = false
        return
      }
      
      // Clear preserved message on success
      if (j && j.success && j.data) {
        preservedMessageRef.current = null
        const newMsgId = j.data.id
        setDetail(prev => {
          if (!prev) return prev
          // Deduplicate: only append if this message ID doesn't already exist
          const exists = prev.messages.some((m: TicketMessage) => m.id === newMsgId)
          return {
            ...prev,
            status: j.data.ticket_status || prev.status,
            messages: exists ? prev.messages : [...prev.messages, j.data],
          }
        })
        setTickets(prev => prev.map(tk => tk.id === detail.id ? {
          ...tk,
          status: j.data.ticket_status || tk.status,
          last_message: msgText.substring(0, 120) || (imgs.length > 0 ? '🖼️' : ''),
          last_sender_type: 'admin',
          updated_at: j.data.created_at || tk.updated_at,
          unread_count: 0,
        } : tk))
      } else {
        // Restore text on failure so user doesn't lose their message
        const restoredText = preservedMessageRef.current?.text || ''
        setReplyText(restoredText)
        if (textareaRef.current) textareaRef.current.value = restoredText
        setPendingImages(preservedMessageRef.current?.images || [])
      }
    } catch {
      // Restore text on error
      const restoredText = preservedMessageRef.current?.text || ''
      setReplyText(restoredText)
      if (textareaRef.current) textareaRef.current.value = restoredText
      setPendingImages(preservedMessageRef.current?.images || [])
    }
    finally {
      setSending(false)
      sendingRef.current = false
    }
  }

  // ─── Status change ───
  const handleStatusChange = async (newStatus: TicketStatus) => {
    if (!detail) return
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/tickets/${detail.id}/status`)
      const cfgS = getConfig()
      let nonceS = cfgS.nonce
      if (!nonceS) nonceS = await refreshWpNonce(cfgS.restUrl)
      const hS: Record<string, string> = { 'Content-Type': 'application/json' }
      if (nonceS) hS['X-WP-Nonce'] = nonceS
      const res = await fetch(url, {
        method: 'POST',
        headers: hS,
        credentials: 'include',
        body: JSON.stringify({ status: newStatus }),
      })
      const j = await res.json()
      if (j && j.success) {
        setDetail(prev => prev ? { ...prev, status: newStatus } : prev)
        setTickets(prev => prev.map(tk => tk.id === detail.id ? { ...tk, status: newStatus } : tk))
      }
    } catch { /* ignore */ }
  }

  // ─── Delete ───
  const handleDelete = async () => {
    if (!detail) return
    if (!window.confirm(t('admin.tickets.delete_confirm', 'Are you sure you want to delete this ticket and all its messages?'))) return
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/tickets/${detail.id}`)
      await adminFetch(url, { method: 'DELETE' })
      setTickets(prev => prev.filter(tk => tk.id !== detail.id))
      setDetail(null)
      setSelectedId(null)
    } catch { /* ignore */ }
  }

  // ─── Search debounce ───
  const searchTimer = useRef<number>()
  const handleSearchInput = (v: string) => {
    setSearchQuery(v)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(() => fetchTickets(), 400)
  }

  const isTicketClosed = detail && (detail.status === 'resolved' || detail.status === 'closed')

  return (
    <div className="dd-tix-root" dir={uiDir}>
      <div className="dd-tix-page">

        {/* Header + KPI strip */}
        <header className="dd-tix-header">
          <div>
            <div className="dd-tix-mono dd-tix-eyebrow">● {t('admin.tickets.header.eyebrow', 'Live support desk')}</div>
            <h1 className="dd-tix-h1">
              {t('common.support_tickets', 'Support Tickets')}
            </h1>
            <p className="dd-tix-sub">{t('admin.tickets.header.desc', 'Every customer message becomes a numbered ticket running as a full conversation — reply and close it with one click.')}</p>
          </div>
          {ticketStats && (
            <div className="dd-tix-kpis">
              {([
                ['open', t('admin.tickets.status.open', 'Open'), 'var(--clr-honey)', ticketStats.open],
                ['in_progress', t('common.in_progress', 'In Progress'), 'var(--clr-coral)', ticketStats.in_progress],
                ['resolved', t('common.resolved', 'Resolved'), 'var(--clr-mint)', ticketStats.resolved],
                // 'closed' محجوزة للخلفية فقط (archiving يدوي عبر API) — لا زر يصل إليها
                // ولا بيانات قديمة فلا بطاقة KPI لها.
              ] as const).map(([key, label, dotColor, count]) => (
                <div key={key} className="dd-tix-kpi">
                  <i style={{ background: dotColor }} />
                  <div>
                    <b className="dd-tix-num">{count}</b>
                    <span>{label}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </header>

        {/* ═══ Workspace ═══ */}
        <div className={`dd-tix-workspace ${selectedId !== null ? 'is-chat-open' : ''}`}>

          {/* ●━━━ List pane ━━━● */}
          <aside className={`dd-tix-pane-list ${selectedId !== null ? 'is-hidden' : ''}`}>
            <div className="dd-tix-lhead">

              {/* Search + refresh */}
              <div className="dd-tix-searchrow">
                <div className="dd-tix-searchbox">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchInput(e.target.value)}
                    placeholder={t('common.search_tickets', 'Search tickets...')}
                  />
                  <Search size={16} />
                </div>
                <button className="dd-tix-refresh dd-border" onClick={() => { fetchTickets(); fetchTicketStats() }} title={t('common.refresh', 'Refresh')}>
                  <RefreshCw size={17} />
                </button>
              </div>

              {/* Status filter chips */}
              <div className="dd-tix-chips">
                {([
                  ['', t('common.all', 'All'), 'var(--clr-sand)'],
                  ['open', t('admin.tickets.status.open', 'Open'), 'var(--clr-honey)'],
                  ['in_progress', t('common.in_progress', 'In Progress'), 'var(--clr-coral)'],
                  ['resolved', t('common.resolved', 'Resolved'), 'var(--clr-mint)'],
                  // 'closed': الخلفية فقط — لا زر يصل إليها في هذه الواجهة
                ] as const).map(([s, label, dot]) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s as any)}
                    className={`dd-tix-chip dd-border ${statusFilter === s ? 'is-on' : ''}`}
                  >
                    <i style={{ background: dot }} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ticket list */}
            <div className="dd-tix-tlist">
              {loading ? (
                <div className="dd-tix-lstate dd-tix-loading">
                  <Loader2 size={28} className="dd-tix-spin" />
                </div>
              ) : error ? (
                <div className="dd-tix-lstate is-error">
                  <div className="dd-tix-ls-ic"><AlertCircle size={34} /></div>
                  <h4>{t('admin.tickets.load_failed', 'Could not load tickets')}</h4>
                  <p>{error}</p>
                </div>
              ) : tickets.length === 0 ? (
                <div className="dd-tix-lstate">
                  <div className="dd-tix-ls-ic"><Inbox size={40} /></div>
                  <h4>{t('admin.tickets.empty', 'No tickets found')}</h4>
                  <p>{t('admin.tickets.empty_hint', 'Try a different filter or search term')}</p>
                </div>
              ) : tickets.map(ticket => {
                return (
                  <button
                    key={ticket.id}
                    onClick={() => openTicket(ticket.id)}
                    className={`dd-tix-tk dd-border ${selectedId === ticket.id ? 'is-sel' : ''} ${ticket.unread_count > 0 ? 'is-unread' : ''} ${flashIds.includes(ticket.id) ? 'is-new' : ''}`}
                  >
                    {ticket.unread_count > 0 && (
                      <span className="dd-tix-pip">{ticket.unread_count}</span>
                    )}
                    <div className="dd-tix-tk-row1">
                      <span className="dd-tix-tid">#{ticket.id}</span>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <h3 className="dd-tix-tk-title">{ticket.title}</h3>
                    {ticket.last_message && (
                      <p className="dd-tix-tk-last">{ticket.last_message}</p>
                    )}
                    <div className="dd-tix-tk-row2">
                      <span className="dd-tix-tk-who"><User size={13} /><span>{ticket.customer_name || ticket.customer_email}</span></span>
                      <span className="dd-tix-tk-when">{formatDate(ticket.updated_at)}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>

          {/* ●━━━ Chat pane ━━━● */}
          <main className={`dd-tix-pane-chat ${selectedId !== null ? 'is-open' : ''}`}>
            {detailLoading ? (
              <div className="dd-tix-loading">
                <Loader2 size={32} className="dd-tix-spin" />
              </div>
            ) : detail ? (
              <>
                {/* Chat header */}
                <div className="dd-tix-chead">
                  <button
                    onClick={() => { setSelectedId(null); setDetail(null); setPendingImages([]) }}
                    className={`dd-tix-back dd-border ${uiDir === 'ltr' ? 'dd-tix-flip' : ''}`}
                    style={{ outline: 'none' }}
                    title={t('common.select_ticket', 'Select a ticket')}
                  >
                    <ChevronRight size={18} />
                  </button>
                  <div className="dd-tix-ctitle">
                    <h3>{detail.title}</h3>
                    <div className="dd-tix-cmeta">
                      <span className="dd-tix-tid">#{detail.id}</span>
                      <span className="dd-tix-csep" />
                      <span className="dd-tix-tk-who"><User size={13} /><span>{detail.customer_name || detail.customer_email}</span></span>
                      <span className="dd-tix-csep" />
                      <span className="dd-tix-tk-who"><Clock size={13} /><span>{formatDate(detail.created_at)}</span></span>
                    </div>
                  </div>
                  <div className="dd-tix-cact">
                    <StatusBadge status={detail.status} />
                    {!isTicketClosed && canTicket('update_status') && (
                      <button
                        onClick={() => handleStatusChange('resolved')}
                        className="dd-tix-btn is-mint is-sm dd-border"
                      >
                        <CheckCircle2 size={15} />
                        {t('admin.tickets.resolve', 'Resolve')}
                      </button>
                    )}
                    {canTicket('delete') && (
                      <button
                        onClick={handleDelete}
                        className="dd-tix-btn is-sm is-danger dd-border"
                        title={t('common.delete', 'Delete')}
                        style={{ padding: '7px 9px' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages thread */}
                <div ref={messagesContainerRef} className="dd-tix-thread">
                  {detail.messages.map((msg, i) => {
                    const isMsgAdmin = msg.sender_type === 'admin'
                    const imgs = msg.attachments || []
                    const showDaySep = i === 0 || dayKeyOf(msg.created_at) !== dayKeyOf(detail.messages[i - 1].created_at)
                    return (
                      <React.Fragment key={msg.id}>
                        {showDaySep && (
                          <div className="dd-tix-daysep"><span>{dayLabelOf(msg.created_at)}</span></div>
                        )}
                        <div className={`dd-tix-msg ${isMsgAdmin ? 'is-admin' : 'is-customer'}`}>
                          <div className={`dd-tix-av ${isMsgAdmin ? 'is-admin' : 'is-customer'}`}>
                            {(msg.sender_name || (isMsgAdmin ? 'A' : 'C')).charAt(0).toUpperCase()}
                          </div>
                          <div className="dd-tix-mcol">
                            <div className="dd-tix-mhead">
                              <b>{msg.sender_name || (isMsgAdmin ? 'Admin' : 'Customer')}</b>
                              <span className="dd-tix-when">{formatDate(msg.created_at)}</span>
                            </div>
                            {msg.body && (
                              <div className="dd-tix-bubble">{msg.body}</div>
                            )}
                            {imgs.length > 0 && (
                              <div className="dd-tix-imgs">
                                {imgs.map((img, k) => (
                                  <button
                                    key={k}
                                    onClick={() => setLightboxUrl(img.url)}
                                    className="dd-tix-imgbtn dd-border"
                                    style={{ outline: 'none', boxShadow: 'none' }}
                                  >
                                    <img src={img.url} alt="" className="dd-tix-img" loading="lazy" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    )
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Bottom states */}
                {isTicketClosed ? (
                  <div className="dd-tix-closed">
                    <div className="dd-tix-nbic"><CheckCircle2 size={22} /></div>
                    <h4>{t('common.ticket_closed', 'This ticket is closed')}</h4>
                    <p>{t('admin.tickets.closed_desc', 'The issue has been resolved and the ticket is closed.')}</p>
                  </div>
                ) : canTicket('reply') ? (
                  <div className="dd-tix-compzone">
                    {/* Pending images preview */}
                    {pendingImages.length > 0 && (
                      <div className="dd-tix-pimgs">
                        {pendingImages.map((img, i) => (
                          <div key={i} className="dd-tix-pimg">
                            <img src={img.url} alt="" />
                            <button
                              onClick={() => removePendingImage(i)}
                              className="dd-tix-pimg-x dd-border"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Composer */}
                    <div className="dd-tix-composer">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        multiple
                        className="dd-hidden"
                        onChange={handleImageSelect}
                      />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || pendingImages.length >= 5}
                        className="dd-tix-attach dd-border"
                        title={t('common.attach_images', 'Attach images')}
                        style={{ outline: 'none', boxShadow: 'none' }}
                      >
                        {uploading ? <Loader2 size={18} className="dd-tix-spin" /> : <ImagePlus size={18} />}
                      </button>
                      <textarea
                        ref={textareaRef}
                        defaultValue={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={t('admin.tickets.reply_placeholder', 'Write your reply...')}
                        className="dd-tix-compose-ta"
                        rows={1}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            handleSendReply()
                          }
                        }}
                      />
                      <button
                        onClick={handleSendReply}
                        disabled={(!replyText.trim() && pendingImages.length === 0) || sending}
                        className="dd-tix-send dd-border"
                      >
                        {sending ? <Loader2 size={18} className="dd-tix-spin" /> : <Send size={18} className={uiDir === 'rtl' ? 'dd-tix-flip' : ''} />}
                      </button>
                    </div>
                    <div className="dd-tix-chint">
                      <span>
                        <kbd>Enter</kbd> {t('admin.tickets.hint.send', 'to send')} &nbsp;•&nbsp; <kbd>Shift+Enter</kbd> {t('admin.tickets.hint.linebreak', 'new line')} &nbsp;•&nbsp; {t('admin.tickets.hint.attachments', 'Up to 5 images')}
                      </span>
                      <span className="dd-tix-mono">● {t('common.you', 'You')}</span>
                    </div>
                  </div>
                ) : (
                  <div className="dd-tix-claim">
                    <div className="dd-tix-nbic"><AlertCircle size={22} /></div>
                    <p>{t('admin.tickets.reply_no_permission', 'You do not have permission to reply to this ticket.')}</p>
                  </div>
                )}
              </>
            ) : (
              /* Empty — no ticket selected */
              <div className="dd-tix-empty">
                <div className="dd-tix-ebi"><MessageSquare size={40} strokeWidth={1.5} /></div>
                <div className="dd-tix-mono" style={{ color: 'var(--clr-coral-deep)' }}>{t('common.select_ticket', 'pick a ticket ●')}</div>
                <h2>
                  {t('admin.tickets.select.desk_title', 'Support desk')}{' '}
                  <span className="dd-tix-serif">{t('admin.auth_security.ready', 'is ready')}</span>
                </h2>
                <p>{t('admin.tickets.select_desc', 'Choose a ticket from the list to view details and reply to the customer.')}</p>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="dd-tix-lightbox" onClick={() => setLightboxUrl(null)}>
          <button
            className="dd-tix-lbx dd-border"
            style={{ outline: 'none' }}
            onClick={() => setLightboxUrl(null)}
          >
            <X size={20} />
          </button>
          <img src={lightboxUrl} alt="" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

    </div>
  )
}
