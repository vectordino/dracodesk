import React, { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Eye, Globe, LifeBuoy, RefreshCw, Search, ShieldAlert, ShieldCheck, ShieldX, UserRound, X } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { formatDateTime } from '../../shared/datetime'
import { usePermissions } from '../hooks/usePermissions'
import { useModules } from '../../shared/ModulesContext'
import { ProBadge } from '../../shared/components/LockedField'


type SupportLogItem = {
  id: number
  sender_name: string | null
  customer_id: number
  customer_name: string | null
  customer_phone: string | null
  email: string | null
  ip: string | null
  subject: string | null
  message: string | null
  is_read: boolean
  read_at: string | null
  created_at: string | null
  ip_banned: boolean
  ip_ban_type: string | null
  ip_ban_scope: string | null
  ip_ban_permanent: boolean
  account_banned: boolean
  account_ban_type: string | null
}

type ApiResponse = {
  success: boolean
  data?: {
    items: SupportLogItem[]
    total: number
    page: number
    per_page: number
  }
}

function buildRestUrl(base: string, route: string, query?: Record<string, string | number>) {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/, '')
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : v + '/') + r
    u.searchParams.set('rest_route', joined)
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/'
    u.pathname = path + r
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      u.searchParams.set(k, String(v))
    }
  }
  return u.toString()
}

const isBanned = (it: SupportLogItem) => it.ip_banned || it.account_banned

// فكّ الحظر المؤقّت مجاني (إنقاذ تشغيلي)، والدائم اليدوي مدفوع — قرار ق6-4
const isUnbanIpProLocked = (it: SupportLogItem, featureLocked: boolean) =>
  featureLocked && it.ip_banned && it.ip_ban_permanent

const AVATAR_TONES = ['coral', 'mint', 'honey', 'berry', 'sand'] as const

const senderName = (it: SupportLogItem) => it.sender_name || it.customer_name || it.email || ''

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const initials = words.slice(0, 2).map((w) => w.charAt(0)).join('').toUpperCase()
  return initials || '·'
}

const UnbanIpProLockedChip: React.FC<{ size?: 'row' | 'modal'; className?: string }> = ({ size = 'row', className = '' }) => (
  <span
    title={t('admin.support_logs.unban_ip_pro_locked', 'Lifting a permanent IP ban requires Pro')}
    className={`dd-log-act is-prolock${size === 'modal' ? ' is-modal' : ''} ${className}`.trim()}
  >
    <Globe size={12} />
    {t('admin.support_logs.unban_ip', 'Unban IP')}
    <ProBadge />
  </span>
)

const BanBadge: React.FC<{ tone: 'ink' | 'berry' | 'honey' | 'mint'; label: string; typeLabel?: string; icon: React.ReactNode }> = ({ tone, label, typeLabel, icon }) => (
  <span className={`dd-log-ban is-${tone}`}>
    {icon}
    {label}
    {typeLabel ? <small>{typeLabel}</small> : null}
  </span>
)

const InfoCell: React.FC<{ label: string; value: string; mono?: boolean; ltr?: boolean }> = ({ label, value, mono, ltr }) => (
  <div className="dd-log-info">
    <div className="dd-log-info-l">{label}</div>
    <div className={`dd-log-info-v${mono ? ' is-mono' : ''}`} {...(ltr ? { dir: 'ltr' } : {})}>{value}</div>
  </div>
)

const SupportLogs: React.FC<{ onOpenCustomerFullDetails?: (id: number) => void; onUnreadChange?: (n: number) => void }> = ({ onOpenCustomerFullDetails, onUnreadChange }) => {
  const { canSupport } = usePermissions()
  const { isLocked } = useModules()
  const ipBanUnbanLocked = isLocked('manual_ip_ban')
  const cfg = (window as any).DracoDeskPro || {}
  const base = String(cfg.restUrl || window.location.origin)
  const nonce = String(cfg.nonce || '')
  const uiDir = getUiDir()

  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(20)
  const [items, setItems] = useState<SupportLogItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [selected, setSelected] = useState<SupportLogItem | null>(null)

  const fetchLogs = async (opts?: Partial<{ q: string; page: number; per_page: number }>) => {
    setLoading(true)
    setError(null)
    try {
      const url = buildRestUrl(base, 'dracodesk/v1/admin/support/logs', {
        q: opts?.q ?? q,
        page: opts?.page ?? page,
        per_page: opts?.per_page ?? perPage,
      })
      const res = await fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      const j: ApiResponse = await res.json()
      if (j && j.success && j.data) {
        setItems(Array.isArray(j.data.items) ? j.data.items : [])
        setTotal(Number(j.data.total || 0))
      } else {
        setItems([])
        setTotal(0)
        setError(t('admin.support_logs.load_failed', 'Failed to load support logs.'))
      }
    } catch {
      setItems([])
      setTotal(0)
      setError(t('admin.support_logs.network_failed', 'Network error while loading support logs.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLogs()
  }, [q, page, perPage])

  useEffect(() => {
    setPage(1)
  }, [q, perPage])

  const totalPages = Math.max(1, Math.ceil(total / perPage))
  const ipBannedCount = useMemo(() => items.filter((x) => !!x.ip_banned).length, [items])
  const acctBannedCount = useMemo(() => items.filter((x) => !!x.account_banned).length, [items])
  const unreadCount = useMemo(() => items.filter((x) => !x.is_read).length, [items])

  const markAsRead = async (id: number) => {
    const it = items.find((x) => x.id === id)
    if (!it || it.is_read) return
    // Optimistic local update — hide red dot immediately without waiting for server.
    setItems((arr) => arr.map((x) => (x.id === id ? { ...x, is_read: true, read_at: new Date().toISOString().slice(0, 19).replace('T', ' ') } : x)))
    setSelected((cur) => (cur && cur.id === id ? { ...cur, is_read: true } : cur))
    const newUnread = Math.max(0, unreadCount - 1)
    if (onUnreadChange) onUnreadChange(newUnread)
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/support/logs/${id}/mark-read`)
      await fetch(url, { method: 'POST', headers: { 'X-WP-Nonce': nonce, 'Content-Type': 'application/json' } })
    } catch {
      // Silent — optimistic UI already applied; server will sync on next poll.
    }
  }

  const banTypeLabel = (banType: string | null) =>
    String(banType || '').toLowerCase() === 'manual'
      ? t('admin.customers.manual', 'Manual')
      : t('admin.customers.automatic', 'Automatic')

  const isComprehensiveBan = (it: SupportLogItem) => String(it.ip_ban_scope || '').toLowerCase() === 'site_wide'

  const renderBanStatus = (it: SupportLogItem) => {
    if (!it.ip_banned && !it.account_banned && it.customer_id <= 0 && !it.ip) {
      return <span className="dd-log-ban-none">—</span>
    }
    return (
      <div className="dd-log-banstack">
        {it.ip_banned ? (
          isComprehensiveBan(it) ? (
            <BanBadge tone="ink" label={t('admin.support_logs.ip_comprehensive_blocked', 'Comprehensive IP ban')} typeLabel={banTypeLabel(it.ip_ban_type)} icon={<ShieldX size={12} />} />
          ) : (
            <BanBadge tone="berry" label={t('admin.support_logs.ip_normal_blocked', 'Normal IP ban')} typeLabel={banTypeLabel(it.ip_ban_type)} icon={<ShieldX size={12} />} />
          )
        ) : it.ip ? (
          <BanBadge tone="mint" label={t('admin.support_logs.ip_not_blocked', 'IP clean')} icon={<ShieldCheck size={12} />} />
        ) : null}
        {it.account_banned ? (
          <BanBadge tone="honey" label={t('admin.support_logs.account_blocked', 'Account blocked')} typeLabel={banTypeLabel(it.account_ban_type)} icon={<ShieldAlert size={12} />} />
        ) : it.customer_id > 0 ? (
          <BanBadge tone="mint" label={t('admin.support_logs.account_ok', 'Account clean')} icon={<ShieldCheck size={12} />} />
        ) : null}
      </div>
    )
  }

  const onUnbanIp = async (id: number) => {
    if (busyId !== null) return
    setBusyId(id)
    setMsg(null)
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/support/logs/${id}/unban-ip`)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'X-WP-Nonce': nonce, 'Content-Type': 'application/json' },
      })
      const j = await res.json()
      if (!res.ok || !j || !j.success) {
        setMsg(t('admin.support_logs.unban_failed', 'Could not unban IP.'))
        return
      }
      setItems((arr) => arr.map((it) => (it.id === id ? { ...it, ip_banned: false, ip_ban_type: null } : it)))
      setSelected((cur) => (cur && cur.id === id ? { ...cur, ip_banned: false, ip_ban_type: null } : cur))
      setMsg(t('admin.support_logs.unban_success', 'IP unbanned successfully.'))
    } catch {
      setMsg(t('admin.support_logs.unban_error', 'An error occurred while unbanning IP.'))
    } finally {
      setBusyId(null)
    }
  }

  const onUnbanAccount = async (id: number) => {
    if (busyId !== null) return
    setBusyId(id)
    setMsg(null)
    try {
      const url = buildRestUrl(base, `dracodesk/v1/admin/support/logs/${id}/unban-account`)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'X-WP-Nonce': nonce, 'Content-Type': 'application/json' },
      })
      const j = await res.json()
      if (!res.ok || !j || !j.success) {
        setMsg(t('admin.support_logs.unban_account_failed', 'Could not unban account.'))
        return
      }
      setItems((arr) => arr.map((it) => (it.id === id ? { ...it, account_banned: false, account_ban_type: null } : it)))
      setSelected((cur) => (cur && cur.id === id ? { ...cur, account_banned: false, account_ban_type: null } : cur))
      setMsg(t('admin.support_logs.unban_account_success', 'Account unbanned successfully.'))
    } catch {
      setMsg(t('admin.support_logs.unban_account_error', 'An error occurred while unbanning account.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="dd-log-root" dir={uiDir}>
      {/* ═══ Header ═══ */}
      <header className="dd-log-head">
        <div>
          <div className="dd-log-kicker"><i />{t('admin.support_logs.message_log')}</div>
          <h1 className="dd-log-h1">
            {t('admin.support_logs.title', 'Support Message Logs')}
          </h1>
          <p className="dd-log-sub">{t('admin.support_logs.subtitle', 'Review support form messages, open customer profiles, and manage bans quickly.')}</p>
        </div>
        <div className="dd-log-head-side">
          <button
            type="button"
            onClick={() => fetchLogs()}
            disabled={loading}
            className="dd-log-btn is-refresh dd-border"
          >
            <RefreshCw size={15} className={loading ? 'dd-log-spin' : ''} />
            {t('common.refresh', 'Refresh')}
          </button>
        </div>
      </header>

      {/* ═══ KPI row ═══ */}
      <div className="dd-log-kpis">
        <div className="dd-log-kpi" data-tone="ink">
          <span className="dd-log-kpi-ic"><LifeBuoy size={19} /></span>
          <div>
            <div className="dd-log-kpi-val num">{total}</div>
            <div className="dd-log-kpi-lbl">{t('admin.support_logs.total_messages', 'Total Messages')}</div>
          </div>
        </div>
        <div className="dd-log-kpi" data-tone="sand">
          <span className="dd-log-kpi-ic"><Search size={19} /></span>
          <div>
            <div className="dd-log-kpi-val num">{items.length}</div>
            <div className="dd-log-kpi-lbl">{t('admin.support_logs.shown_messages', 'Displayed Messages')}</div>
          </div>
        </div>
        <div className="dd-log-kpi" data-tone="berry">
          <span className="dd-log-kpi-ic"><Globe size={19} /></span>
          <div>
            <div className="dd-log-kpi-val num">{ipBannedCount}</div>
            <div className="dd-log-kpi-lbl">{t('admin.support_logs.blocked_ips', 'Blocked IPs')}</div>
          </div>
        </div>
        <div className="dd-log-kpi" data-tone="honey">
          <span className="dd-log-kpi-ic"><UserRound size={19} /></span>
          <div>
            <div className="dd-log-kpi-val num">{acctBannedCount}</div>
            <div className="dd-log-kpi-lbl">{t('admin.support_logs.blocked_accounts', 'Blocked Accounts')}</div>
          </div>
        </div>
      </div>

      {/* ═══ Table card ═══ */}
      <section className="dd-log-card">
        {/* Toolbar */}
        <div className="dd-log-toolbar">
          <div className="dd-log-search">
            <Search size={15} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('admin.support_logs.search_placeholder', 'Search by email, subject, message, or IP...')}
            />
          </div>
          <div className="dd-log-perpage">
            <span>{t('admin.support_logs.per_page', 'Per page')}</span>
            <div className="dd-log-select">
              <select
                value={perPage}
                onChange={(e) => setPerPage(Math.max(1, Number(e.target.value) || 20))}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={30}>30</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>

        {msg && (
          <div className="dd-log-alert is-ok" role="status">
            <ShieldCheck size={15} /> {msg}
          </div>
        )}
        {error && (
          <div className="dd-log-alert is-err" role="alert">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        {/* Table */}
        <div className="dd-log-tablewrap">
          {loading ? (
            <div className="dd-log-loading">
              <RefreshCw size={24} className="dd-log-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="dd-log-empty">
              <AlertCircle size={30} />
              <div className="dd-log-empty-t">{t('admin.support_logs.no_results', 'No matching support messages found.')}</div>
              <div className="dd-log-empty-s">{t('admin.support_logs.try_different_search_term_widen_filters')}</div>
            </div>
          ) : (
            <table className="dd-log-table">
              <thead>
                <tr>
                  <th className="dd-log-th-id">#</th>
                  <th>{t('admin.support_logs.col_sender', 'Sender')}</th>
                  <th>{t('common.subject', 'Subject')}</th>
                  <th>{t('admin.customers.ip_address', 'IP')}</th>
                  <th>{t('admin.support_logs.col_ban_status', 'Ban Status')}</th>
                  <th>{t('admin.support_logs.col_time', 'Time')}</th>
                  <th>{t('admin.coupons.actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className={isBanned(it) ? 'is-banned' : (!it.is_read ? 'is-unread' : '')}>
                    {/* id */}
                    <td>
                      <span className="dd-log-id">
                        {!it.is_read && <span className="dd-log-undot" title={t('admin.support_logs.unread', 'Unread')} />}
                        <span className="dd-log-nummono">{it.id}</span>
                      </span>
                    </td>
                    {/* sender */}
                    <td>
                      <div className="dd-log-sender">
                        <span className={`dd-log-avatar t-${AVATAR_TONES[it.id % AVATAR_TONES.length]}`}>
                          {it.customer_id > 0 ? initialsOf(senderName(it)) : <UserRound size={15} />}
                        </span>
                        <div className="dd-log-sender-t">
                          <div className="dd-log-seller-n">{senderName(it) || '-'}</div>
                          {it.email && <div className="dd-log-seller-e" dir="ltr">{it.email}</div>}
                          {it.customer_id <= 0 && (
                            <span className="dd-log-guest"><UserRound size={10} />{t('admin.support_logs.guest')}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* subject */}
                    <td>
                      <div className="dd-log-subj">
                        <div className={`dd-log-subj-t${it.subject ? '' : ' is-none'}`}>{it.subject || t('admin.support_logs.no_subject', 'No subject')}</div>
                        <div className="dd-log-subj-p">{it.message || '-'}</div>
                      </div>
                    </td>
                    {/* ip */}
                    <td>
                      <span className={`dd-log-ip${it.ip ? '' : ' is-none'}`} dir={it.ip ? 'ltr' : undefined}>{it.ip || '-'}</span>
                    </td>
                    {/* ban status */}
                    <td>{renderBanStatus(it)}</td>
                    {/* time */}
                    <td>
                      <span className="dd-log-time">{it.created_at ? formatDateTime(it.created_at) : '-'}</span>
                    </td>
                    {/* actions */}
                    <td>
                      <div className="dd-log-actions">
                        <button
                          type="button"
                          onClick={() => { setSelected(it); markAsRead(it.id) }}
                          title={t('common.view', 'View')}
                          className={`dd-log-act is-view dd-border${it.is_read ? ' is-read' : ''}`}
                        >
                          <Eye size={14} />
                        </button>
                        {it.customer_id > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenCustomerFullDetails && onOpenCustomerFullDetails(it.customer_id)}
                            title={t('common.customer_profile', 'Customer Profile')}
                            className="dd-log-act is-ghost dd-border"
                          >
                            <UserRound size={14} />
                          </button>
                        )}
                        {it.ip_banned && canSupport('unban_ip') && (
                          isUnbanIpProLocked(it, ipBanUnbanLocked) ? (
                            <UnbanIpProLockedChip />
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUnbanIp(it.id)}
                              disabled={busyId === it.id}
                              title={t('admin.support_logs.unban_ip', 'Unban IP')}
                              className="dd-log-act is-unban-ip dd-border"
                            >
                              {busyId === it.id ? <RefreshCw size={12} className="dd-log-spin" /> : <Globe size={12} />}
                              {t('admin.support_logs.unban_ip', 'Unban IP')}
                            </button>
                          )
                        )}
                        {it.account_banned && canSupport('unban_account') && (
                          <button
                            type="button"
                            onClick={() => onUnbanAccount(it.id)}
                            disabled={busyId === it.id}
                            title={t('admin.support_logs.unban_account', 'Unban Account')}
                            className="dd-log-act is-unban-acct dd-border"
                          >
                            {busyId === it.id ? <RefreshCw size={12} className="dd-log-spin" /> : <UserRound size={12} />}
                            {t('admin.support_logs.unban_account', 'Unban Account')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && items.length > 0 && totalPages > 1 && (
          <div className="dd-log-pager">
            <span className="dd-log-pager-info">
              {t('admin.customers.page', 'Page')} <b className="num">{page}</b> {t('admin.support_logs.of', 'of')} <b className="num">{totalPages}</b> — <b className="num">{total}</b> {t('admin.support_logs.total_results', 'results')}
            </span>
            <div className="dd-log-pager-btns">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                title={t('common.previous', 'Previous')}
                className="dd-log-page-btn dd-border"
              >
                {uiDir === 'rtl' ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                title={t('common.next', 'Next')}
                className="dd-log-page-btn dd-border"
              >
                {uiDir === 'rtl' ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ═══ Detail Modal ═══ */}
      {selected && (
        <div className="dd-log-overlay" onClick={() => setSelected(null)}>
          <div className="dd-log-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="dd-log-modal-head">
              <span className={`dd-log-modal-ic${isComprehensiveBan(selected) ? ' is-ink' : ''}`}>
                {isComprehensiveBan(selected) ? <ShieldX size={20} /> : <LifeBuoy size={20} />}
              </span>
              <div className="dd-log-modal-titles">
                <div className="dd-log-modal-kick mono">{t('admin.support_logs.badge', 'Integrated Support System')} · #{selected.id}</div>
                <h3>{t('admin.support_logs.modal_title', 'Support Message Details')}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="dd-log-modal-x" aria-label={t('common.close')}>
                <X size={17} />
              </button>
            </div>

            <div className="dd-log-modal-body">
              {/* info grid */}
              <div className="dd-log-infos">
                <InfoCell
                  label={t('admin.support_logs.info_name', 'Name / Customer')}
                  value={selected.sender_name || selected.customer_name || '-'}
                />
                <InfoCell
                  label={t('common.email', 'Email')}
                  value={selected.email || '-'}
                  mono
                  ltr={!!selected.email}
                />
                <InfoCell
                  label={t('common.phone', 'Phone')}
                  value={selected.customer_phone || '-'}
                  mono
                  ltr={!!selected.customer_phone}
                />
                <InfoCell label={t('admin.customers.ip_address', 'IP')} value={selected.ip || '-'} mono ltr={!!selected.ip} />
                <InfoCell
                  label={t('admin.support_logs.info_time', 'Sent At')}
                  value={selected.created_at ? formatDateTime(selected.created_at) : '-'}
                />
                <div className="dd-log-info is-status">
                  <div className="dd-log-info-l">{t('admin.support_logs.col_ban_status', 'Ban Status')}</div>
                  {renderBanStatus(selected)}
                </div>
              </div>

              {/* subject */}
              <div className="dd-log-subjbox">
                <span className="dd-log-subjbox-l">{t('common.subject', 'Subject')}</span>
                <div className={`dd-log-subjbox-v${selected.subject ? '' : ' is-none'}`}>
                  {selected.subject || t('admin.support_logs.no_subject', 'No subject')}
                </div>
              </div>

              {/* message */}
              <div className="dd-log-msgbox">
                <span className="dd-log-msgbox-l">{t('common.message', 'Message')}</span>
                <div className="dd-log-msgbox-v">{selected.message || '-'}</div>
              </div>
            </div>

            <div className="dd-log-modal-foot">
              {selected.customer_id > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenCustomerFullDetails && onOpenCustomerFullDetails(selected.customer_id)}
                  className="dd-log-btn is-refresh dd-border"
                >
                  <UserRound size={14} />
                  {t('admin.support_logs.open_profile', 'Open Customer Profile')}
                </button>
              )}
              {selected.ip_banned && canSupport('unban_ip') && (
                isUnbanIpProLocked(selected, ipBanUnbanLocked) ? (
                  <UnbanIpProLockedChip size="modal" />
                ) : (
                  <button
                    type="button"
                    onClick={() => onUnbanIp(selected.id)}
                    disabled={busyId === selected.id}
                    className="dd-log-act is-unban-ip is-modal dd-border"
                  >
                    {busyId === selected.id ? <RefreshCw size={14} className="dd-log-spin" /> : <Globe size={14} />}
                    {t('admin.support_logs.unban_ip', 'Unban IP')}
                  </button>
                )
              )}
              {selected.account_banned && canSupport('unban_account') && (
                <button
                  type="button"
                  onClick={() => onUnbanAccount(selected.id)}
                  disabled={busyId === selected.id}
                  className="dd-log-act is-unban-acct is-modal dd-border"
                >
                  {busyId === selected.id ? <RefreshCw size={14} className="dd-log-spin" /> : <UserRound size={14} />}
                  {t('admin.support_logs.unban_account', 'Unban Account')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SupportLogs
