import React, { useState, useEffect } from 'react'
import {
  Headphones, LifeBuoy, MessageCircle, Ticket, Loader2, CheckCircle, AlertCircle,
  MessageSquareWarning, Link2, Type, Copy, Bell, Mail, Eye, Info,
  RotateCcw, Save, RefreshCw, Database
} from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import ProShowcase from './ProShowcase'
import { AdminTabContainer } from '../../shared/components/AdminTabContainer'
import { useInterfaceSettings } from '../context/InterfaceSettingsContext'
import { useModules } from '../../shared/ModulesContext'

interface InterfaceSettingsType {
  support_mode: 'live_chat' | 'tickets'
}

interface ComplaintSettingsType {
  complaint_enabled: number
  support_page_url: string
  support_notify_admin: number
  support_notify_email: string
}

type SupportTab = 'support' | 'complaint'


function getConfig() {
  const cfg = (window as any).DracoDeskPro || {}
  return { restUrl: String(cfg.restUrl || window.location.origin), nonce: String(cfg.nonce || '') }
}

function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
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
      u.searchParams.set(k, v)
    }
  }
  return u.toString()
}

async function adminFetch(url: string, init?: RequestInit) {
  const cfg = getConfig()
  const headers: Record<string, string> = {
    ...(init?.headers as any),
    'X-WP-Nonce': cfg.nonce,
    'Content-Type': 'application/json'
  }
  return fetch(url, { ...init, headers, credentials: 'include' })
}

const SupportSwitch: React.FC<{
  checked: boolean
  onChange: () => void
  label: string
  tone?: 'mint' | 'honey' | 'berry'
  disabled?: boolean
  small?: boolean
}> = ({ checked, onChange, label, tone = 'mint', disabled = false, small = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={`dd-sup-switch dd-border is-${tone}${checked ? ' is-on' : ''}${small ? ' is-small' : ''}`}
  >
    <span className="knob" />
  </button>
)

const SETTINGS_TAB_RESTORE_KEY = 'dracodesk:settings-tab-restore'

interface SupportSettingsProps {
  onToast?: (message: string) => void
  onError?: (message: string) => void
}

const SupportSettings: React.FC<SupportSettingsProps> = ({ onToast, onError }) => {
  const cfg = getConfig()
  const uiDir = getUiDir()
  const dir = uiDir
  const { data: sharedIface, loading: sharedLoading, refetch: refetchIface, mergeUpdate } = useInterfaceSettings()
  const { isLocked } = useModules()
  const chatLocked = isLocked('chat')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [iface, setIface] = useState<InterfaceSettingsType | null>(null)
  const [savedIface, setSavedIface] = useState<InterfaceSettingsType | null>(null)
  const [persistedSupportMode, setPersistedSupportMode] = useState<'live_chat' | 'tickets' | null>(null)
  const [complaint, setComplaint] = useState<ComplaintSettingsType | null>(null)
  const [savedComplaint, setSavedComplaint] = useState<ComplaintSettingsType | null>(null)
  const [complaintLoading, setComplaintLoading] = useState(true)
  const [complaintSaving, setComplaintSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<SupportTab>('support')
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [localMsg, setLocalMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleToast = (msg: string) => {
    if (onToast) onToast(msg)
    else {
      setLocalMsg({ type: 'success', text: msg })
      setTimeout(() => setLocalMsg(null), 3000)
    }
  }

  const handleError = (msg: string) => {
    if (onError) onError(msg)
    else {
      setLocalMsg({ type: 'error', text: msg })
      setTimeout(() => setLocalMsg(null), 3000)
    }
  }

  useEffect(() => {
    if (sharedLoading) return
    if (!sharedIface) {
      setLoading(false)
      return
    }
    const rawMode: 'live_chat' | 'tickets' = sharedIface.support_mode === 'live_chat' ? 'live_chat' : 'tickets'
    const mode: 'live_chat' | 'tickets' = chatLocked ? 'tickets' : rawMode
    const next: InterfaceSettingsType = { support_mode: mode }
    setIface(next)
    setSavedIface(next)
    setPersistedSupportMode(mode)
    setLoading(false)
  }, [sharedIface, sharedLoading, chatLocked])

  useEffect(() => {
    if (!iface) return
    if (chatLocked && iface.support_mode !== 'tickets') {
      setIface({ ...iface, support_mode: 'tickets' })
    }
  }, [iface, chatLocked])

  const save = async () => {
    if (!iface) return
    const requestedSupportMode = iface.support_mode
    const supportModeChanged = persistedSupportMode !== null && requestedSupportMode !== persistedSupportMode
    let reloadAfterSave = false
    setSaving(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/interface/settings')
      const res = await adminFetch(url, {
        method: 'POST',
        body: JSON.stringify({
          support_mode: requestedSupportMode
        })
      })
      const j = await res.json()
      if (j && j.success && j.data) {
        const serverSupportMode: 'live_chat' | 'tickets' = j.data.support_mode === 'live_chat' ? 'live_chat' : 'tickets'
        if (supportModeChanged && serverSupportMode === requestedSupportMode) {
          setPersistedSupportMode(serverSupportMode)
          try {
            sessionStorage.setItem(SETTINGS_TAB_RESTORE_KEY, JSON.stringify({ tab: 'support', at: Date.now() }))
          } catch {}
          reloadAfterSave = true
          handleToast(t('common.settings_saved_successfully', 'Support settings saved'))
          return
        }
        const next: InterfaceSettingsType = { support_mode: serverSupportMode }
        setIface(next)
        setSavedIface(next)
        setPersistedSupportMode(serverSupportMode)
        mergeUpdate({ support_mode: serverSupportMode })
        setLastSavedAt(new Date())
        handleToast(t('common.settings_saved_successfully', 'Support settings saved'))
      } else {
        handleToast(t('admin.interface.toast_saved_demo', 'Settings saved (demo)'))
      }
    } catch {
      handleToast(t('admin.interface.toast_saved_demo', 'Settings saved (demo)'))
    } finally {
      setSaving(false)
      if (reloadAfterSave) {
        window.location.reload()
      }
    }
  }

  const loadComplaint = async () => {
    setComplaintLoading(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/auth/settings')
      const res = await adminFetch(url)
      const j = await res.json()
      if (j && j.success && j.data) {
        const d = j.data
        const next: ComplaintSettingsType = {
          complaint_enabled: d.complaint_enabled ? 1 : 0,
          support_page_url: String(d.support_page_url || ''),
          support_notify_admin: d.support_notify_admin ? 1 : 0,
          support_notify_email: String(d.support_notify_email || '')
        }
        setComplaint(next)
        setSavedComplaint(next)
      }
    } catch {
      setComplaint(null)
    } finally {
      setComplaintLoading(false)
    }
  }

  useEffect(() => {
    loadComplaint()
  }, [cfg.restUrl])

  const saveComplaint = async () => {
    if (!complaint) return
    setComplaintSaving(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/auth/settings')
      const res = await adminFetch(url, {
        method: 'POST',
        body: JSON.stringify({
          complaint_enabled: complaint.complaint_enabled,
          support_page_url: complaint.support_page_url,
          support_notify_admin: complaint.support_notify_admin,
          support_notify_email: complaint.support_notify_email
        })
      })
      const j = await res.json()
      if (j && j.success && j.data) {
        const d = j.data
        const next: ComplaintSettingsType = {
          complaint_enabled: d.complaint_enabled ? 1 : 0,
          support_page_url: String(d.support_page_url || ''),
          support_notify_admin: d.support_notify_admin ? 1 : 0,
          support_notify_email: String(d.support_notify_email || '')
        }
        setComplaint(next)
        setSavedComplaint(next)
        setLastSavedAt(new Date())
        window.dispatchEvent(new CustomEvent('dracodesk-complaint-changed', { detail: { enabled: d.complaint_enabled ? 1 : 0 } }))
        handleToast(t('admin.general.settings_saved_successfully', 'Settings saved successfully'))
      } else {
        handleError(t('admin.auth_security.save_error', 'Save failed due to a network or server error. Please try again.'))
      }
    } catch {
      handleError(t('admin.auth_security.save_error', 'Save failed due to a network or server error. Please try again.'))
    } finally {
      setComplaintSaving(false)
    }
  }

  const ifaceDirty = !!iface && !!savedIface && JSON.stringify(iface) !== JSON.stringify(savedIface)
  const complaintDirty = !!complaint && !!savedComplaint && JSON.stringify(complaint) !== JSON.stringify(savedComplaint)
  const dirty = activeTab === 'complaint' ? complaintDirty : ifaceDirty
  const tabSaving = activeTab === 'complaint' ? complaintSaving : saving
  const saveCurrent = () => {
    if (activeTab === 'complaint') saveComplaint()
    else save()
  }
  const undoChanges = () => {
    if (tabSaving) return
    if (activeTab === 'complaint') {
      if (savedComplaint) setComplaint(savedComplaint)
    } else if (savedIface) {
      setIface(savedIface)
    }
  }

  if (loading) {
    return (
      <div className="dd-sup-root dd-sup-loading" dir={uiDir} aria-busy="true" aria-label={t('admin.support.loading_support_settings')}>
        <div className="dd-sup-skel dd-sup-skel--hero" />
        <div className="dd-sup-skel-row">
          <div className="dd-sup-skel" />
          <div className="dd-sup-skel" />
        </div>
        <div className="dd-sup-skel dd-sup-skel--bar" />
      </div>
    )
  }

  if (!iface) {
    return (
      <div className="dd-sup-root dd-sup-state" dir={uiDir}>
        <AlertCircle size={24} />
        <p>{t('admin.support.no_settings_available')}</p>
        <button
          type="button"
          className="dd-sup-btn dd-sup-btn--ghost dd-border"
          onClick={() => { setLoading(true); refetchIface() }}
        >
          <RefreshCw size={14} />
          {t('common.retry')}
        </button>
      </div>
    )
  }

  // The paid staff system is not part of the free support settings at all.
  const tabs = (
    [
      { id: 'support' as SupportTab, label: t('admin.support.tab_support_system', 'نظام الدعم'), icon: Headphones, tone: 'mint' as const },
      { id: 'complaint' as SupportTab, label: t('admin.support.tab_complaint', 'نموذج الشكوى'), icon: LifeBuoy, tone: 'berry' as const }
    ]
  ).map((tab, i) => ({ ...tab, index: String(i + 1).padStart(2, '0') }))

  const heroByTab: Record<SupportTab, {
    index: string
    label: string
    title: React.ReactNode
    desc: string
    chips: Array<{ icon: React.ElementType; label: string }>
    tone: 'support' | 'complaint'
  }> = {
    support: {
      index: '01',
      label: t('admin.support.tab_support_system', 'نظام الدعم'),
      title: <>{t('admin.support.hero.support.title_1')} <em>{t('admin.support.hero.support.title_2')}</em> {t('admin.support.hero.support.title_3')}</>,
      desc: '',
      chips: [
        { icon: Ticket, label: t('admin.support.organized_tracking', 'Organized tracking') },
        { icon: Database, label: t('admin.support.all_data_preserved') }
      ],
      tone: 'support'
    },
    complaint: {
      index: '03',
      label: t('admin.support.tab_complaint', 'نموذج الشكوى'),
      title: <>{t('admin.support.hero.complaint.title_1')} <em>{t('admin.support.hero.complaint.title_2')}</em> {t('admin.support.hero.complaint.title_3')}</>,
      desc: t('admin.support.give_banned_customers_clear_way_submit'),
      chips: [],
      tone: 'complaint'
    }
  }

  const hero = { ...heroByTab[activeTab], index: tabs.find((tab) => tab.id === activeTab)?.index ?? '01' }
  const complaintOn = !!complaint?.complaint_enabled
  const saveLabel = activeTab === 'complaint'
    ? t('admin.support.save_complaint_settings')
    : t('admin.support.save_support_settings')
  const lastSavedLabel = lastSavedAt
    ? `${t('common.last_saved')} ${lastSavedAt.toLocaleTimeString(dir === 'rtl' ? 'ar-SA' : 'en-US', { hour: '2-digit', minute: '2-digit' })}`
    : t('admin.loyalty.all_changes_saved')

  return (
    <div className={`dd-sup-root${dirty || tabSaving ? ' has-floating-savebar' : ''}`} dir={dir}>
      {localMsg && (
        <div className={`dd-sup-local-toast is-${localMsg.type}`} role={localMsg.type === 'error' ? 'alert' : 'status'}>
          {localMsg.type === 'success' ? <CheckCircle size={17} /> : <AlertCircle size={17} />}
          {localMsg.text}
        </div>
      )}

      <nav className="dd-sup-tabs" role="tablist" aria-label={t('admin.support.support_sections')}>
        {tabs.map((tab) => {
          const Icon = tab.icon
          const on = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={`dd-sup-tab dd-border${on ? ' is-on' : ''}`}
              data-tone={tab.tone}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="dd-sup-tab-ic"><Icon size={15} /></span>
              <span className="dd-sup-tab-num">{tab.index}</span>
              <span>{tab.label}</span>
            </button>
          )
        })}
      </nav>

      <section className={`dd-sup-hero is-${hero.tone}`}>
        <div className="dd-sup-eyebrow"><i />{hero.index} — {hero.label}</div>
        <h2>{hero.title}</h2>
        {hero.desc ? <p>{hero.desc}</p> : null}
        {hero.chips.length > 0 && (
          <div className="dd-sup-hero-tags">
            {hero.chips.map((chip, index) => {
              const Icon = chip.icon
              return (
                <span key={index} className="dd-sup-hero-tag">
                  <Icon size={13} />
                  {chip.label}
                </span>
              )
            })}
          </div>
        )}
      </section>

      {activeTab === 'support' && (
        <div className="dd-sup-panel" key="support">
          <div className="dd-sup-modes">
            <AdminTabContainer
              tabId="support_live_chat"
              renderProps={{
                mode: iface.support_mode,
                onChange: (mode: string) => setIface({ ...iface, support_mode: mode as any }),
              }}
              fallback={
                chatLocked ? (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <ProShowcase
                      compact
                      eyebrow="DRACODESK PRO"
                      title={t('admin.support.live_chat_locked_title', 'Live Chat is a Pro feature')}
                      desc={t('admin.support.live_chat_locked_desc', 'Switch your support system to a dedicated live chat inbox for ongoing customer conversations. Ticket data stays preserved if you switch back.')}
                      features={[]}
                      note={t('common.pro_install_note', 'The full controls appear here automatically once the Pro add-on is installed and licensed.')}
                      art="chat"
                    />
                  </div>
                ) : null
              }
            />

            <button
              type="button"
              className={`dd-sup-mode dd-border${iface.support_mode === 'tickets' ? ' is-on' : ''}`}
              onClick={() => setIface({ ...iface, support_mode: 'tickets' })}
              aria-pressed={iface.support_mode === 'tickets'}
            >
              <div className="dd-sup-mode-top">
                <span className="dd-sup-mode-ic"><Ticket size={22} /></span>
                <div className="dd-sup-mode-titles">
                  <h3>{t('common.support_tickets', 'Support Tickets')}</h3>
                  <p>{t('admin.interface.support.tickets_desc', 'Ticket-based support system with status tracking')}</p>
                </div>
                <span className="dd-sup-mode-check"><CheckCircle size={14} /></span>
              </div>
              <div className="dd-sup-mode-meta">
                <span className="dd-sup-pill is-mint"><Ticket size={11} />{t('admin.support.organized_tracking')}</span>
                <span className="dd-sup-pill">{t('admin.support.tickets_tab_appears')}</span>
              </div>
            </button>
          </div>

                  </div>
      )}

      {activeTab === 'complaint' && (
        <div className="dd-sup-panel" key="complaint">
          {complaintLoading ? (
            <div className="dd-sup-state">
              <Loader2 size={24} className="dd-sup-spin-icon" />
              <p>{t('admin.auth_security.loading', 'Loading auth & security settings...')}</p>
            </div>
          ) : complaint ? (
            <>
              <div className={`dd-sup-master is-berry${complaintOn ? ' is-on' : ''}`}>
                <span className="dd-sup-master-ic"><MessageSquareWarning size={21} /></span>
                <span className="dd-sup-master-tx">
                  <b>{t('admin.auth_security.complaint.enable_title', 'Enable complaint submission')}</b>
                  <small>{t('admin.auth_security.complaint.enable_desc', 'When enabled, banned customers will see a "Submit Complaint" button on the ban page that links to your support form. The support page remains accessible even during a site-wide IP ban.')}</small>
                </span>
                <span className={`dd-sup-master-state${complaintOn ? ' is-berry' : ' is-off'}`}>
                  <span className="dot" />{complaintOn ? t('common.active') : t('common.inactive')}
                </span>
                <SupportSwitch
                  checked={complaintOn}
                  onChange={() => setComplaint({ ...complaint, complaint_enabled: complaintOn ? 0 : 1 })}
                  label={t('admin.auth_security.complaint.enable_title', 'Enable complaint submission')}
                  tone="berry"
                />
              </div>

              <div className="dd-sup-note is-berry">
                <Info size={14} />
                <span>{t('admin.auth_security.complaint.logs_tab_hint', 'While enabled, the "Support Logs" tab appears in the admin dashboard; when disabled, the tab is hidden.')}</span>
              </div>

              {complaintOn ? (
                <>
                  <div className="dd-sup-grid2">
                    <section className="dd-sup-card">
                      <header className="dd-sup-card-head">
                        <span className="dd-sup-card-ic is-honey"><Bell size={18} /></span>
                        <div className="dd-sup-card-titles">
                          <h3>{t('admin.auth_security.complaint.notify_section_title', 'Admin email notifications')}</h3>
                          <p>{t('admin.auth_security.complaint.notify_admin_desc', 'Send an email to the specified address each time a customer submits the support form.')}</p>
                        </div>
                      </header>
                      <div className="dd-sup-card-body">
                        <div className={`dd-sup-toggle-row${complaint.support_notify_admin ? ' is-on' : ''}`}>
                          <span className="dd-sup-toggle-ic"><Mail size={15} /></span>
                          <span className="dd-sup-toggle-tx">
                            <b>{t('admin.auth_security.complaint.notify_admin_label', 'Notify admin when a support message is received')}</b>
                            <small>{t('admin.auth_security.complaint.notify_admin_desc', 'Send an email to the specified address each time a customer submits the support form.')}</small>
                          </span>
                          <SupportSwitch
                            checked={!!complaint.support_notify_admin}
                            onChange={() => setComplaint({ ...complaint, support_notify_admin: complaint.support_notify_admin ? 0 : 1 })}
                            label={t('admin.auth_security.complaint.notify_admin_label', 'Notify admin when a support message is received')}
                            tone="honey"
                            small
                          />
                        </div>

                        {!!complaint.support_notify_admin && (
                          <div className="dd-sup-field">
                            <label className="dd-sup-label" htmlFor="dd-sup-notify-email">
                              <Mail size={13} />
                              {t('admin.auth_security.complaint.notify_email_label', 'Notification email address')}
                            </label>
                            <input
                              id="dd-sup-notify-email"
                              type="email"
                              value={String(complaint.support_notify_email || '')}
                              onChange={(e) => setComplaint({ ...complaint, support_notify_email: e.target.value })}
                              placeholder="admin@example.com"
                              dir="ltr"
                              className="dd-sup-input is-ltr dd-border"
                            />
                            <p className="dd-sup-hint">
                              <Info size={12} />
                              {t('admin.smtp.test.to_hint', 'Leave empty to use the site admin email.')}
                            </p>
                          </div>
                        )}
                      </div>
                    </section>

                    <section className="dd-sup-card">
                      <header className="dd-sup-card-head">
                        <span className="dd-sup-card-ic is-mint"><Link2 size={18} /></span>
                        <div className="dd-sup-card-titles">
                          <h3>{t('admin.support.support_form_page')}</h3>
                          <p>{t('admin.support.page_customers_use_submit_complaint')}</p>
                        </div>
                      </header>
                      <div className="dd-sup-card-body">
                        <div className="dd-sup-field">
                          <label className="dd-sup-label" htmlFor="dd-sup-page-url">
                            <Link2 size={13} />
                            {t('admin.auth_security.complaint.page_url_label', 'Support form page URL')}
                          </label>
                          <input
                            id="dd-sup-page-url"
                            type="url"
                            value={String(complaint.support_page_url || '')}
                            onChange={(e) => setComplaint({ ...complaint, support_page_url: e.target.value })}
                            placeholder="https://example.com/support"
                            dir="ltr"
                            className="dd-sup-input is-ltr dd-border"
                          />
                          <p className="dd-sup-hint">
                            <Info size={12} />
                            {t('admin.auth_security.complaint.page_url_hint', 'Create a WordPress page, add the shortcode [dracodesk_support_form] to it, then paste its full URL here. This page will be exempted from site-wide IP bans so banned customers can still reach it.')}
                          </p>
                        </div>

                        <div className="dd-sup-shortcode">
                          <div className="dd-sup-shortcode-head">
                            <b>{t('admin.auth_security.complaint.shortcode_title', 'Shortcode to use on the support page')}</b>
                            <button
                              type="button"
                              className="dd-sup-copy-btn dd-border"
                              onClick={() => { navigator.clipboard?.writeText('[dracodesk_support_form]').catch(() => {}) }}
                            >
                              <Copy size={11} />
                              {t('common.copy', 'Copy')}
                            </button>
                          </div>
                          <code dir="ltr"><Type size={12} />[dracodesk_support_form]</code>
                        </div>
                      </div>
                    </section>
                  </div>

                  <section className="dd-sup-card">
                    <header className="dd-sup-card-head">
                      <span className="dd-sup-card-ic is-berry"><Eye size={18} /></span>
                      <div className="dd-sup-card-titles">
                        <h3>{t('admin.license.currentStatus', 'Current status')}</h3>
                        <p>{t('admin.support.live_glance_complaint_form_status')}</p>
                      </div>
                    </header>
                    <div className="dd-sup-card-body">
                      <div className="dd-sup-status-grid">
                        <div className={`dd-sup-status-tile${complaintOn ? '' : ' is-off'}`}>
                          <span><i className="dot" />{t('admin.support.complaint_form')}</span>
                          <b>{complaintOn ? t('common.enabled') : t('common.disabled')}</b>
                          <small>{complaintOn
                            ? t('admin.auth_security.complaint.status_on', 'Complaint feature is enabled')
                            : t('admin.auth_security.complaint.status_off', 'Complaint feature is disabled')}</small>
                        </div>
                        <div className={`dd-sup-status-tile${complaint.support_page_url ? '' : ' is-warn'}`}>
                          <span><i className="dot" />{t('admin.support.page_url')}</span>
                          <b>{complaint.support_page_url ? t('admin.support.set') : t('admin.coupons.not_set')}</b>
                          <small>{complaint.support_page_url
                            ? t('admin.auth_security.complaint.status_url_set', 'Support page URL is set')
                            : t('admin.auth_security.complaint.status_url_missing', 'Support page URL is empty — button will not appear until set')}</small>
                        </div>
                        <div className={`dd-sup-status-tile${complaint.support_notify_admin ? '' : ' is-off'}`}>
                          <span><i className="dot" />{t('admin.support.admin_notifications')}</span>
                          <b>{complaint.support_notify_admin ? t('common.enabled') : t('common.disabled')}</b>
                          <small>{complaint.support_notify_admin
                            ? t('admin.auth_security.complaint.status_notify_on', 'Admin email notifications are enabled')
                            : t('admin.auth_security.complaint.status_notify_off', 'Admin email notifications are disabled')}</small>
                        </div>
                      </div>
                    </div>
                  </section>
                </>
              ) : (
                <div className="dd-sup-off">
                  <span className="dd-sup-off-ic"><LifeBuoy size={24} /></span>
                  <h3>{t('admin.auth_security.complaint.disabled_title', 'Complaint submission is disabled')}</h3>
                  <p>{t('admin.auth_security.complaint.disabled_desc', 'Banned customers will see a standard access-restricted page without a complaint button. Enable the feature above to configure the support form page and notifications.')}</p>
                </div>
              )}
            </>
          ) : (
            <div className="dd-sup-state">
              <AlertCircle size={24} />
              <p>{t('admin.auth_security.load_failed', 'Failed to load settings')}</p>
              <button type="button" className="dd-sup-btn dd-sup-btn--ghost dd-border" onClick={loadComplaint}>
                <RefreshCw size={14} />
                {t('common.retry')}
              </button>
            </div>
          )}
        </div>
      )}

      {dirty || tabSaving ? (
        <div className={`dd-sup-savebar${dirty ? ' is-dirty' : ''}${tabSaving ? ' is-saving' : ''}`}>
          <div className="dd-sup-save-meta">
            <span className="dd-sup-save-dot" />
            <div>
              <b>{tabSaving ? t('common.saving', 'Saving...') : t('common.you_have_unsaved_changes')}</b>
              <small>{tabSaving ? t('admin.auth_security.applying_settings_safely') : t('common.save_apply_changes')}</small>
            </div>
          </div>
          <div className="dd-sup-save-actions">
            <button
              type="button"
              className="dd-sup-btn dd-sup-btn--ghost dd-border"
              onClick={undoChanges}
              disabled={tabSaving || !dirty}
            >
              <RotateCcw size={14} />
              {t('common.undo')}
            </button>
            <button
              type="button"
              className={`dd-sup-btn dd-sup-btn--primary dd-border${activeTab === 'complaint' ? ' is-berry' : ''}`}
              onClick={saveCurrent}
              disabled={tabSaving}
            >
              {tabSaving ? <Loader2 size={14} className="dd-sup-spin-icon" /> : <Save size={14} />}
              {tabSaving ? t('common.saving', 'Saving...') : saveLabel}
            </button>
          </div>
        </div>
      ) : (
        !(activeTab === 'complaint' && (complaintLoading || !complaint)) && (
          <div className="dd-sup-saved-note">
            <CheckCircle size={15} />
            <span>{lastSavedLabel}</span>
          </div>
        )
      )}
    </div>
  )
}

export default SupportSettings
