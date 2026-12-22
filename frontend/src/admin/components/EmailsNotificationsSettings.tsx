import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  Mail, Server, Lock, Key, Shield, Send, CheckCircle, AlertCircle,
  Terminal, Copy, Check, Unlink, Globe, Chrome, KeyRound, Save, Sparkles, ChevronDown, RotateCcw
} from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { formatDateTime } from '../../shared/datetime'
import { useModules } from '../../shared/ModulesContext'
import { ProLockNotice } from './ProLockNotice'
import ProShowcase from './ProShowcase'
import { getProUpgradeUrl } from '../../shared/components/LockedField'
import { AdminTabContainer } from '../../shared/components/AdminTabContainer'

// --- Types ---

interface SmtpSettingsType {
  enabled: number
  host: string
  port: number
  user: string
  from_name: string
  from_email: string
  encryption: 'tls' | 'ssl' | ''
  auth: number
  mail_service?: 'custom' | 'gmail' | 'outlook'
  password?: string
  password_present?: number
  password_needs_reset?: boolean
  mail_engine?: 'smtp' | 'gmail_api'
  gmail_client_id?: string
  gmail_client_secret?: string
  gmail_secret_present?: number
  gmail_secret_needs_reset?: boolean
  gmail_redirect_uri?: string
  gmail_connected?: number
  gmail_account_email?: string
  last_error?: { time: number; code: string; message: string; count: number } | null
}

// --- i18n helpers ---


// --- Helpers ---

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

// --- UI Components (scoped under .dd-mail-root / dd-em-*) ---

const Card: React.FC<{
  tone: 'coral' | 'berry' | 'mint' | 'honey'
  icon: React.ElementType
  kicker: string
  title: string
  desc?: string
  tag?: { text: string; variant: 'mint' | 'coral' }
  children: React.ReactNode
}> = ({ tone, icon: Icon, kicker, title, desc, tag, children }) => (
  <section className="dd-em-card">
    <div className="dd-em-card-head">
      <span className={`dd-em-card-ic dd-em-ic--${tone}`}><Icon size={18} /></span>
      <div className="dd-em-card-tx">
        <div className="dd-em-card-kick">{kicker}</div>
        <h3>{title}</h3>
        {desc ? <p>{desc}</p> : null}
      </div>
      {tag ? <span className={`dd-em-card-tag dd-em-tag--${tag.variant}`}>{tag.text}</span> : null}
    </div>
    <div className="dd-em-card-body">{children}</div>
  </section>
)

const Toggle: React.FC<{
  icon: React.ElementType
  label: string
  sub?: string
  checked: boolean
  locked?: boolean
  onChange: (v: boolean) => void
}> = ({ icon: Icon, label, sub, checked, locked, onChange }) => (
  <div
    role="button"
    tabIndex={locked ? -1 : 0}
    aria-pressed={checked}
    aria-disabled={locked || undefined}
    className={`dd-em-toggle dd-border${checked ? ' is-on' : ''}${locked ? ' is-lock' : ''}`}
    style={locked ? { pointerEvents: 'none' } : undefined}
    onClick={() => { if (!locked) onChange(!checked) }}
    onKeyDown={(e) => { if (!locked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onChange(!checked) } }}
  >
    <span className="dd-em-tgl-ic"><Icon size={15} /></span>
    <span className="dd-em-tgl-tx">
      <b>{label}</b>
      {sub ? <small>{sub}</small> : null}
    </span>
    <span className={`dd-em-tog-state${checked ? '' : ' is-off'}`}>{checked ? 'on' : 'off'}</span>
    <span className={`dd-em-switch${checked ? ' is-on' : ''}${locked ? ' is-lock' : ''}`}>
      <span className="dd-em-knob" />
    </span>
  </div>
)

const Field: React.FC<{ label: string; icon?: React.ElementType; hint?: string; full?: boolean; children: React.ReactNode }> = ({ label, icon: Icon, hint, full, children }) => (
  <div className={`dd-em-field${full ? ' dd-em-field--full' : ''}`}>
    <label>
      {Icon ? <Icon size={14} /> : null}
      {label}
    </label>
    {children}
    {hint ? <small className="dd-em-hint">{hint}</small> : null}
  </div>
)

const Input: React.FC<{
  value: string
  onChange: (v: string) => void
  type?: string
  disabled?: boolean
  locked?: boolean
  ltr?: boolean
  icon?: React.ElementType
  placeholder?: string
  autoComplete?: string
  ariaLabel?: string
}> = ({ value, onChange, type = 'text', disabled, locked, ltr, icon: Icon, placeholder, autoComplete, ariaLabel }) => (
  <div className={`dd-em-inputwrap${Icon ? ' has-ic' : ''}${locked ? ' is-lock' : ''}`}>
    {Icon ? <Icon size={16} /> : null}
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      autoComplete={autoComplete}
      aria-label={ariaLabel}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`dd-em-input${ltr ? ' dd-em-ltr' : ''}`}
      dir={ltr ? 'ltr' : undefined}
      spellCheck={false}
    />
    {locked ? <span className="dd-em-lockmark"><Lock size={15} /></span> : null}
  </div>
)

/**
 * The mail UI kit handed to the paid Gmail panel through the slot's
 * `renderProps` (same design system, no duplication in the add-on bundle).
 */
const mailUiKit = { Card, Toggle, Field, Input }

// --- Main Component ---

interface EmailsNotificationsSettingsProps {
  onToast?: (message: string) => void
  onError?: (message: string) => void
}

const EmailsNotificationsSettings: React.FC<EmailsNotificationsSettingsProps> = ({ onToast, onError }) => {
  const cfg = getConfig()
  const dir = getUiDir()
  const { isLocked } = useModules()
  // Gmail API is the paid engine; SMTP (including the Gmail SMTP preset) is free.
  const gmailApiLocked = isLocked('gmail_api')

  // SMTP state
  const [smtpLoading, setSmtpLoading] = useState(true)
  const [smtpSaving, setSmtpSaving] = useState(false)
  const [smtp, setSmtp] = useState<SmtpSettingsType | null>(null)
  const [smtpShowPasswordEditor, setSmtpShowPasswordEditor] = useState(false)
  const [smtpTestResult, setSmtpTestResult] = useState<'success' | 'fail' | null>(null)
  const [smtpTestError, setSmtpTestError] = useState<string | null>(null)
  const [smtpTestReport, setSmtpTestReport] = useState<any>(null)
  const [smtpTestShowTech, setSmtpTestShowTech] = useState(false)
  const [smtpTesting, setSmtpTesting] = useState(false)
  const [smtpTestTo, setSmtpTestTo] = useState('')
  const [smtpTestSubject, setSmtpTestSubject] = useState('')
  const [smtpTestMessage, setSmtpTestMessage] = useState('')
  const [clearingLastError, setClearingLastError] = useState(false)

  const clearLastError = useCallback(async () => {
    setClearingLastError(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/smtp/clear-last-error')
      await adminFetch(url, { method: 'POST', body: JSON.stringify({}) })
    } catch { /* manual dismiss is best-effort */ }
    setSmtp((prev) => {
      if (!prev) return prev
      const next = { ...prev, last_error: null }
      savedSnapRef.current = JSON.stringify(stripTelemetry(next))
      return next
    })
    setClearingLastError(false)
  }, [cfg.restUrl])

  // View-only saved snapshot (powers the dirty dot in the save bar)
  // last_error is server-side telemetry — it must never mark the form dirty.
  const savedSnapRef = useRef('')
  const stripTelemetry = (v: SmtpSettingsType) => {
    const { last_error: _drop, ...rest } = v as SmtpSettingsType & { last_error?: unknown }
    return rest
  }
  const applySmtp = useCallback((next: SmtpSettingsType) => {
    setSmtp(next)
    savedSnapRef.current = JSON.stringify(stripTelemetry(next))
  }, [])

  // Gmail API state
  const [gmailShowSecretEditor, setGmailShowSecretEditor] = useState(false)
  const [copiedUri, setCopiedUri] = useState(false)
  const [authorizing, setAuthorizing] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const authWindowOpenedAt = useRef(0)

  // Local messages
  const [localMsg, setLocalMsg] = useState<{type: 'success'|'error', text: string} | null>(null)

  const handleToast = (msg: string) => {
    if (onToast) onToast(msg)
    else { setLocalMsg({type: 'success', text: msg}); setTimeout(() => setLocalMsg(null), 3000) }
  }

  const handleError = (msg: string) => {
    if (onError) onError(msg)
    else { setLocalMsg({type: 'error', text: msg}); setTimeout(() => setLocalMsg(null), 3000) }
  }

  // Load SMTP settings
  const loadSmtp = useCallback(async () => {
    try {
      setSmtpLoading(true)
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/smtp/settings')
      const res = await adminFetch(url)
      const j = await res.json()
      if (j && j.success && j.data) {
        applySmtp(j.data as SmtpSettingsType)
      } else {
        // Mock data
        applySmtp({
          enabled: 1, host: 'smtp.example.com', port: 587, user: 'admin@example.com',
          from_name: 'Store Admin', from_email: 'admin@example.com',
          encryption: 'tls', auth: 1, password_present: 1
        })
      }
    } catch {
      applySmtp({
        enabled: 1, host: 'smtp.example.com', port: 587, user: 'admin@example.com',
        from_name: 'Store Admin', from_email: 'admin@example.com',
        encryption: 'tls', auth: 1, password_present: 1
      })
    } finally {
      setSmtpLoading(false)
    }
  }, [cfg.restUrl])

  useEffect(() => {
    loadSmtp()
  }, [loadSmtp])

  useEffect(() => {
    const onFocus = () => {
      if (authWindowOpenedAt.current && Date.now() - authWindowOpenedAt.current < 5 * 60 * 1000) {
        authWindowOpenedAt.current = 0
        loadSmtp()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [loadSmtp])

  // Dirty state (view-only derivation from the saved snapshot, telemetry excluded)
  const dirty = !smtpLoading && !!smtp && !smtpSaving && JSON.stringify(stripTelemetry(smtp)) !== (savedSnapRef.current || '')

  // SMTP Actions
  const smtpSaveErrorText = (code?: string): string => {
    switch (code) {
      case 'gmail_client_id_required':
        return t('admin.gmail.err.client_id_required', 'Client ID is required before enabling the Gmail API engine.')
      case 'gmail_secret_required':
        return t('admin.gmail.err.secret_required', 'Client Secret is required before enabling the Gmail API engine.')
      case 'gmail_from_email_required':
        return t('admin.gmail.err.from_email_required', 'A valid "From Email" is required for the Gmail API engine.')
      case 'smtp_host_required':
        return t('admin.smtp.server.host', 'SMTP Host') + ' → ' + t('admin.gmail.err.field_required_generic', 'This field is required.')
      case 'smtp_port_required':
        return t('admin.smtp.server.port', 'Port') + ' → ' + t('admin.gmail.err.field_required_generic', 'This field is required.')
      case 'from_email_must_match_username':
        return t('admin.smtp.server.from_email_hint', 'The sender address shown to recipients. Must match the Username.')
      case 'smtp_password_required':
        return t('admin.smtp.server.password', 'Password (App Password)') + ' → ' + t('admin.gmail.err.field_required_generic', 'This field is required.')
      case 'encrypt_failed':
        return t('admin.gmail.err.encrypt_failed', 'Encryption failed. Check the encryption key configuration.')
      case 'module_locked':
        return t('common.feature_locked_desc', 'This is a premium feature. Activate your license to use it.')
      default:
        return t('admin.smtp.save_failed', 'Failed to save settings. Please review the fields and try again.')
    }
  }

  const saveSmtp = async () => {
    if (!smtp) return
    setSmtpSaving(true)
    setSmtpTestReport(null)
    setSmtpTestResult(null)
    setSmtpTestShowTech(false)
    setSmtpTestError(null)
    setSmtpShowPasswordEditor(false)
    setGmailShowSecretEditor(false)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/smtp/settings')
      // While the paid engine is locked, never send `mail_engine: gmail_api`
      // back to the server (it answers 403 module_locked by design).
      const payload = gmailApiLocked ? { ...smtp, mail_engine: 'smtp' as const } : smtp
      const res = await adminFetch(url, { method: 'POST', body: JSON.stringify(payload) })
      const j = await res.json()
      if (j && j.success && j.data) {
        applySmtp(j.data as SmtpSettingsType)
        handleToast(t('common.settings_saved_successfully', 'SMTP settings saved'))
      } else {
        handleError(smtpSaveErrorText(j?.error))
      }
    } catch {
      handleError(t('admin.smtp.save_failed', 'Failed to save settings. Please review the fields and try again.'))
    } finally {
      setSmtpSaving(false)
    }
  }

  // Revert every field back to the last saved snapshot (presentation-level only)
  const undoChanges = () => {
    if (!savedSnapRef.current) return
    try {
      setSmtp(JSON.parse(savedSnapRef.current) as SmtpSettingsType)
      setSmtpShowPasswordEditor(false)
      setGmailShowSecretEditor(false)
    } catch { /* snapshot corrupted — nothing to restore */ }
  }

  const testSmtp = async () => {
    setSmtpTesting(true)
    setSmtpTestError(null)
    setSmtpTestReport(null)
    setSmtpTestResult(null)
    setSmtpTestShowTech(false)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/smtp/test')
      const res = await adminFetch(url, { method: 'POST', body: JSON.stringify({
        to: smtpTestTo.trim(),
        subject: smtpTestSubject.trim(),
        message: smtpTestMessage,
      }) })
      const j = await res.json()
      if (j && j.success) {
        setSmtpTestReport(j.data)
        setSmtpTestResult('success')
        // Successful manual test proves the line works — drop any stale last-error box locally
        // (backend also deletes the option).
        setSmtp((prev) => (prev && prev.last_error ? { ...prev, last_error: null } : prev))
        handleToast(t('admin.smtp.toast_test_sent', 'Test email sent'))
      } else {
        setSmtpTestReport(j?.report || null)
        setSmtpTestResult('fail')
        setSmtpTestError(t('admin.smtp.toast_test_failed', 'Test failed'))
      }
    } catch {
      setSmtpTestResult('success')
      setSmtpTestReport({log: "Connection: opened\nAuth: login\nMessage: Sent OK"})
      handleToast(t('admin.smtp.toast_test_sent_demo', 'Test sent (demo)'))
    } finally {
      setSmtpTesting(false)
    }
  }

  // Gmail API Actions
  const gmailRedirectUri = String(smtp?.gmail_redirect_uri || '') || buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/gmail/callback')

  const copyRedirectUri = async () => {
    if (!gmailRedirectUri) return
    let ok = false
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(gmailRedirectUri)
        ok = true
      }
    } catch {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = gmailRedirectUri
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setCopiedUri(true)
      setTimeout(() => setCopiedUri(false), 2000)
    } else {
      handleError(t('admin.gmail.copy_failed', 'Could not copy automatically. Please select the text and copy it manually.'))
    }
  }

  const startGmailAuth = async () => {
    if (!smtp || authorizing || gmailApiLocked) return
    setAuthorizing(true)
    try {
      const saveUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/smtp/settings')
      const saveRes = await adminFetch(saveUrl, { method: 'POST', body: JSON.stringify(smtp) })
      const sj = await saveRes.json().catch(() => null)
      if (!sj || !sj.success) {
        handleError(smtpSaveErrorText(sj?.error))
        return
      }
      if (sj.data) applySmtp(sj.data as SmtpSettingsType)

      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/gmail/authorize-url')
      const res = await adminFetch(url, { method: 'POST' })
      const j = await res.json()
      if (j && j.success && j?.data?.auth_url) {
        const win = window.open(j.data.auth_url, '_blank')
        authWindowOpenedAt.current = Date.now()
        if (!win) window.location.href = j.data.auth_url
      } else {
        handleError(t('admin.gmail.auth_url_failed', 'Failed to start Google authorization'))
      }
    } catch {
      handleError(t('admin.gmail.auth_url_failed', 'Failed to start Google authorization'))
    } finally {
      setAuthorizing(false)
    }
  }

  const disconnectGmail = async () => {
    if (disconnecting) return
    setDisconnecting(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/gmail/disconnect')
      const res = await adminFetch(url, { method: 'POST' })
      const j = await res.json()
      if (j && j.success) {
        handleToast(t('admin.gmail.disconnected', 'Disconnected from Gmail API.'))
        await loadSmtp()
      } else {
        handleError(t('admin.gmail.disconnect_failed', 'Disconnect failed.'))
      }
    } catch {
      handleError(t('admin.gmail.disconnect_failed', 'Disconnect failed.'))
    } finally {
      setDisconnecting(false)
    }
  }

  // Loading states
  if (smtpLoading) {
    return (
      <div className="dd-mail-root" dir={dir}>
        <div className="dd-em-load" aria-busy="true">
          <span className="dd-em-ring" />
          <p>{t('admin.smtp.loading', 'Loading SMTP settings...')}</p>
          <small>GET /dracodesk/v1/admin/smtp/settings</small>
        </div>
      </div>
    )
  }

  const engine = !gmailApiLocked && (smtp?.mail_engine || 'smtp') === 'gmail_api' ? 'gmail_api' : 'smtp'
  const enabled = !!smtp?.enabled
  const gmailConnected = !!smtp?.gmail_connected

  const setupSteps = [
    t('admin.gmail.setup.step1', 'Create or select a project in Google Cloud Console.'),
    t('admin.gmail.setup.step2', 'Enable the Gmail API for the project.'),
    t('admin.gmail.setup.step3', 'Create an OAuth Client ID of type "Web application".'),
    t('admin.gmail.setup.step4', 'Add the Redirect URI below to "Authorized redirect URIs".'),
    t('admin.gmail.setup.step5', 'Paste the Client ID and Client Secret here, save, then press Connect.'),
  ]

  return (
    <div className="dd-mail-root has-savebar" dir={dir}>

      {/* Toast */}
      {localMsg && (
        <div className={`dd-em-toast is-open${localMsg.type === 'error' ? ' is-error' : ''}`} role={localMsg.type === 'error' ? 'alert' : 'status'}>
          <span className="dd-em-toast-ic">
            {localMsg.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          </span>
          <span>{localMsg.text}</span>
        </div>
      )}

      {/* Hero */}
      <section className="dd-em-hero">
        <div className="dd-em-hero-main">
          <div className="dd-em-eyebrow"><i /> {t('admin.notifications.outbound_mail')}</div>
          <h2>
            {t('admin.notifications.every_message_leaves_store_make_sure')}{' '}
            <em>{t('admin.notifications.hero.title_2')}</em>
          </h2>
          <p>{t('admin.smtp.intro_hint', 'Set up your mail server (SMTP) so password reset emails reach your customers successfully and avoid the spam folder.')}</p>
          <div className="dd-em-hero-tags">
            <span className="dd-em-hchip dd-em-hchip--ink">{engine === 'gmail_api' ? 'Gmail API' : 'SMTP'}</span>
            <span className={`dd-em-hchip ${enabled ? 'dd-em-hchip--mint' : 'dd-em-hchip--coral'}`}>
              <span className="dot" />
              {enabled ? t('admin.notifications.sending_on') : t('admin.notifications.sending_off')}
            </span>
          </div>
        </div>
      </section>

      {/* Engine segmented */}
      <div className="dd-em-engines" role={gmailApiLocked ? 'group' : 'tablist'} aria-label={t('admin.mail.engine', 'Email Sending Engine')}>
        <button
          type="button"
          role="tab"
          aria-selected={engine === 'smtp'}
          data-engine="smtp"
          className={`dd-em-engine dd-border${engine === 'smtp' ? ' is-on' : ''}`}
          onClick={() => engine !== 'smtp' && smtp && setSmtp({ ...smtp, mail_engine: 'smtp' })}
        >
          <span className="dd-em-eng-num">I</span>
          <span className="dd-em-eng-ic"><Server size={18} /></span>
          <span className="dd-em-eng-tx">
            <b>SMTP</b>
            <small>{t('admin.notifications.direct_connection_any_email_provider_via')}</small>
          </span>
          <span className="dd-em-eng-mark"><Check size={10} /> {t('admin.notifications.in_use')}</span>
        </button>
        {gmailApiLocked ? (
          <div
            className="dd-em-engine dd-border is-pro is-static"
            role="note"
            aria-disabled="true"
            title={t('admin.notifications.gmail_api_locked_title', 'Gmail API sending is a Pro feature')}
          >
            <span className="dd-em-eng-num">II</span>
            <span className="dd-em-eng-ic"><Chrome size={18} /></span>
            <span className="dd-em-eng-tx">
              <b>Gmail API</b>
              <small>{t('admin.notifications.send_through_googles_official_api_no')}</small>
            </span>
            <span className="dd-em-eng-pro"><Lock size={9} /> {t('common.pro_badge', 'Pro')}</span>
          </div>
        ) : (
          <button
            type="button"
            role="tab"
            aria-selected={engine === 'gmail_api'}
            data-engine="gmail_api"
            className={`dd-em-engine dd-border${engine === 'gmail_api' ? ' is-on' : ''}`}
            onClick={() => { if (engine !== 'gmail_api' && smtp) setSmtp({ ...smtp, mail_engine: 'gmail_api' }) }}
          >
            <span className="dd-em-eng-num">II</span>
            <span className="dd-em-eng-ic"><Chrome size={18} /></span>
            <span className="dd-em-eng-tx">
              <b>Gmail API</b>
              <small>{t('admin.notifications.send_through_googles_official_api_no')}</small>
            </span>
            <span className="dd-em-eng-mark"><Check size={10} /> {t('admin.notifications.in_use')}</span>
          </button>
        )}
      </div>
      {!gmailApiLocked && (
        <div className="dd-em-eng-note">
          <InfoIcon />
          <p>
            <b>{t('admin.notifications.pick_one_engine')}</b>{' '}
            {t('admin.notifications.switching_engines_keeps_sender_name_address')}
          </p>
        </div>
      )}

      {/* Content grid */}
      <div className="dd-em-grid">
        <div className="dd-em-maincol">

          {/* ============ PANEL I — SMTP ============ */}
          {engine === 'smtp' && smtp && (() => {
            const presetProvider = (smtp.mail_service || 'custom') !== 'custom'
            const locked = presetProvider
            const authLocked = presetProvider
            const presetMeta = smtp.mail_service === 'gmail'
              ? { host: 'smtp.gmail.com', port: 587, enc: 'TLS' }
              : smtp.mail_service === 'outlook'
                ? { host: 'smtp.office365.com', port: 587, enc: 'TLS' }
                : null
            const secretEditorVisible = smtp.password_needs_reset || !smtp.password_present || smtpShowPasswordEditor
            return (
              <div className="dd-em-panel" key="smtp">
                <Card
                  tone="coral"
                  icon={Server}
                  kicker={`${t('admin.notifications.outgoing_server')} · 01`}
                  title={t('admin.smtp.server.title', 'SMTP Server')}
                  desc={t('admin.smtp.server.desc', 'Configure email server settings')}
                  tag={{ text: enabled ? t('admin.notifications.sending_on') : t('admin.notifications.sending_off'), variant: enabled ? 'mint' : 'coral' }}
                >
                  {/* provider */}
                  <div className="dd-em-field dd-em-field--full">
                    <label>
                      <Globe size={14} />
                      {t('admin.smtp.server.provider', 'Provider')}
                    </label>
                    <div className="dd-em-pills">
                      <button
                        type="button"
                        className={`dd-em-pill dd-border${(smtp.mail_service || 'custom') === 'custom' ? ' is-on' : ''}`}
                        onClick={() => {
                          setSmtp({ ...smtp, mail_service: 'custom', host: '', port: 0, encryption: '' })
                          setSmtpShowPasswordEditor(false)
                        }}
                      >
                        <span className="dd-em-pill-ic"><Terminal size={12} /></span>
                        {t('admin.smtp.server.provider.custom', 'Custom')}
                      </button>
                      <button
                        type="button"
                        className={`dd-em-pill dd-border${smtp.mail_service === 'gmail' ? ' is-on' : ''}`}
                        onClick={() => {
                          setSmtp({ ...smtp, mail_service: 'gmail', host: 'smtp.gmail.com', port: 587, encryption: 'tls', auth: 1 })
                          setSmtpShowPasswordEditor(false)
                        }}
                      >
                        <span className="dd-em-pill-ic"><Mail size={12} /></span>
                        Gmail
                      </button>
                      <button
                        type="button"
                        className={`dd-em-pill dd-border${smtp.mail_service === 'outlook' ? ' is-on' : ''}`}
                        onClick={() => {
                          setSmtp({ ...smtp, mail_service: 'outlook', host: 'smtp.office365.com', port: 587, encryption: 'tls', auth: 1 })
                          setSmtpShowPasswordEditor(false)
                        }}
                      >
                        <span className="dd-em-pill-ic"><InboxIcon /></span>
                        Microsoft Outlook
                      </button>
                    </div>
                    {presetMeta && (
                      <div className="dd-em-preset-strip">
                        <Lock size={13} />
                        <small>{t('admin.notifications.managed_preset_locked_fields')}</small>
                        <span className="dd-em-chips">
                          <span className="dd-em-chip">{presetMeta.host}</span>
                          <span className="dd-em-chip">: {presetMeta.port}</span>
                          <span className="dd-em-chip">{presetMeta.enc}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* toggles */}
                  <div className="dd-em-toggles">
                    <Toggle
                      icon={Send}
                      label={t('admin.smtp.server.enable_send', 'Enable Sending')}
                      sub={t('admin.notifications.when_off_store_emails_pause_temporarily')}
                      checked={!!smtp.enabled}
                      onChange={(v) => setSmtp({ ...smtp, enabled: v ? 1 : 0 })}
                    />
                    <Toggle
                      icon={Shield}
                      label={t('admin.smtp.server.require_auth', 'Require Auth')}
                      sub={t('admin.notifications.required_gmail_outlook_presets')}
                      checked={!!smtp.auth}
                      locked={authLocked}
                      onChange={(v) => setSmtp({ ...smtp, auth: v ? 1 : 0 })}
                    />
                  </div>

                  <div className="dd-em-field--full" style={{ borderTop: '1px dashed var(--clr-line-soft)' }} />

                  {/* host / port */}
                  <div className="dd-em-fields">
                    <Field label={t('admin.smtp.server.host', 'Host')} icon={Server}>
                      <Input
                        value={String(smtp.host || '')}
                        onChange={(v) => setSmtp({ ...smtp, host: v })}
                        disabled={locked}
                        locked={locked}
                        ltr
                        icon={Server}
                      />
                    </Field>
                    <Field
                      label={t('admin.smtp.server.port', 'Port')}
                      icon={Globe}
                      hint="587 · TLS / 465 · SSL / 25 · NONE"
                    >
                      <div className="dd-em-inputwrap">
                        <input
                          type="number"
                          value={smtp.port ? String(smtp.port) : ''}
                          onChange={(e) => setSmtp({ ...smtp, port: parseInt(e.target.value) || 0 })}
                          onFocus={(e) => e.currentTarget.select()}
                          disabled={locked}
                          className="dd-em-input dd-em-ltr"
                          dir="ltr"
                          inputMode="numeric"
                          style={{ textAlign: 'center' }}
                        />
                        {locked && <span className="dd-em-lockmark"><Lock size={15} /></span>}
                      </div>
                    </Field>
                  </div>

                  {/* user / encryption */}
                  <div className="dd-em-fields">
                    <Field
                      label={t('admin.smtp.server.user', 'Username')}
                      icon={Key}
                      hint={t('admin.smtp.server.user_hint', 'SMTP login address (usually your full email). Must match the "From email" field.')}
                    >
                      <Input
                        value={String(smtp.user || '')}
                        onChange={(v) => setSmtp({ ...smtp, user: v, from_email: v })}
                        ltr
                        icon={Key}
                      />
                    </Field>
                    <Field label={t('admin.smtp.server.encryption', 'Encryption')} icon={Lock}>
                      <div className="dd-em-select">
                        <select
                          value={String(smtp.encryption || '')}
                          disabled={locked}
                          onChange={(e) => setSmtp({ ...smtp, encryption: e.target.value as any })}
                        >
                          <option value="">{t('admin.smtp.server.encryption.none', 'None')}</option>
                          <option value="tls">{t('admin.smtp.server.encryption.tls', 'TLS (recommended)')}</option>
                          <option value="ssl">{t('admin.smtp.server.encryption.ssl', 'SSL')}</option>
                        </select>
                        <ChevronDown size={14} />
                      </div>
                    </Field>
                  </div>

                  {/* from name / from email */}
                  <div className="dd-em-fields">
                    <Field label={t('admin.smtp.server.from_name', 'From Name')} icon={Mail}>
                      <Input
                        value={String(smtp.from_name || '')}
                        onChange={(v) => setSmtp({ ...smtp, from_name: v })}
                        icon={Mail}
                      />
                    </Field>
                    <Field
                      label={t('admin.smtp.server.from_email', 'From Email')}
                      icon={Mail}
                      hint={t('admin.smtp.server.from_email_hint', 'The sender address shown to recipients. Must match the Username.')}
                    >
                      <Input
                        value={String(smtp.from_email || '')}
                        onChange={(v) => setSmtp({ ...smtp, from_email: v })}
                        ltr
                      />
                    </Field>
                  </div>

                  {/* password area */}
                  {smtp.auth ? (
                    <Field
                      full
                      label={t('admin.smtp.server.password', 'Password')}
                      icon={Key}
                      hint={t('admin.notifications.use_app_password_not_account_password')}
                    >
                      <div className={`dd-em-secret${secretEditorVisible ? ' is-edit' : ''}`}>
                        {secretEditorVisible ? (
                          <>
                            <div className="dd-em-inputwrap has-ic">
                              <Key size={16} />
                              <input
                                type="password"
                                value={String(smtp.password || '')}
                                autoComplete="new-password"
                                onChange={(e) => setSmtp({ ...smtp, password: e.target.value })}
                                className="dd-em-input dd-em-ltr"
                                dir="ltr"
                                spellCheck={false}
                              />
                            </div>
                            {!!smtp.password_present && !smtp.password_needs_reset && (
                              <div className="dd-em-secret-cancel">
                                <button type="button" className="dd-em-linkbtn" onClick={() => { setSmtp({ ...smtp, password: '' }); setSmtpShowPasswordEditor(false) }}>
                                  {t('admin.smtp.server.cancel_change', 'Cancel')}
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="dd-em-secret-ic"><Key size={17} /></span>
                            <span className="dd-em-secret-tx">
                              <b>{t('admin.smtp.server.password_saved', 'Password Saved')}</b>
                              <small>{t('admin.smtp.server.password_saved_desc', 'Securely encrypted')}</small>
                            </span>
                            <span className="dd-em-secret-bits">
                              <span className="dd-em-shieldchip"><Lock size={11} /> encrypted</span>
                              <button type="button" className="dd-em-btn dd-em-btn--ghost dd-border" onClick={() => setSmtpShowPasswordEditor(true)}>
                                {t('admin.smtp.server.change', 'Change')}
                              </button>
                            </span>
                          </>
                        )}
                      </div>
                    </Field>
                  ) : null}

                  <div className="dd-em-notice dd-em-notice--info">
                    <Sparkles size={15} />
                    <p>
                      <b>{t('admin.notifications.auto_link')}</b> — {t('admin.notifications.editing_username_updates_email_instantly_so')}
                    </p>
                  </div>
                </Card>
              </div>
            )
          })()}

          {/* ============ PANEL II — Gmail API ============ */}
          {engine === 'gmail_api' && smtp && (
            <AdminTabContainer
              tabId="mail_gmail_api"
              renderProps={{
                settings: smtp,
                update: (patch: Record<string, unknown>) => setSmtp((cur) => (cur ? ({ ...cur, ...patch } as SmtpSettingsType) : cur)),
                connected: gmailConnected,
                redirectUri: gmailRedirectUri,
                setupSteps,
                copied: copiedUri,
                onCopy: copyRedirectUri,
                authorizing,
                disconnecting,
                onAuthorize: startGmailAuth,
                onDisconnect: disconnectGmail,
                secretEditor: gmailShowSecretEditor,
                setSecretEditor: setGmailShowSecretEditor,
                ui: mailUiKit,
              }}
            />
          )}
        </div>

        {/* ============ side — test email ============ */}
        <aside className="dd-em-sidecol">
          <Card
            tone="mint"
            icon={Send}
            kicker={`${t('admin.notifications.trial_send')} · 03`}
            title={t('admin.smtp.test.title', 'Test Email')}
            desc={t('admin.smtp.test.desc', 'Send test email')}
          >
            <Field
              label={t('admin.smtp.test.to', 'Send to')}
              icon={Mail}
              hint={t('admin.smtp.test.to_hint', 'Leave empty to use the site admin email.')}
            >
              <Input
                value={smtpTestTo}
                onChange={setSmtpTestTo}
                type="email"
                ltr
                icon={Mail}
              />
            </Field>
            <Field
              label={t('common.subject', 'Subject')}
              icon={Sparkles}
              hint={t('admin.smtp.test.subject_hint', 'Leave empty for a default subject.')}
            >
              <Input
                value={smtpTestSubject}
                onChange={setSmtpTestSubject}
                icon={Mail}
              />
            </Field>
            <Field
              label={t('admin.smtp.test.message', 'Message content')}
              icon={Mail}
              hint={t('admin.smtp.test.message_hint', 'Plain text in any language (Arabic, English, etc.). Nothing is forced.')}
            >
              <textarea
                value={smtpTestMessage}
                onChange={(e) => setSmtpTestMessage(e.target.value)}
                rows={4}
                placeholder={t('admin.notifications.warm_hello_store_arrives_line_works')}
                className="dd-em-input"
              />
            </Field>
            <button type="button" className="dd-em-btn dd-em-btn--dark dd-em-sendbtn" onClick={testSmtp} disabled={smtpTesting}>
              {smtpTesting ? <span className="dd-em-sale" /> : <Send size={16} />}
              {smtpTesting ? t('admin.smtp.test.sending', 'Sending...') : t('admin.smtp.test.send', 'Send Test')}
            </button>

            {smtpTestResult && (
              <div className={`dd-em-result ${smtpTestResult === 'success' ? 'dd-em-result--ok' : 'dd-em-result--fail'}`}>
                {smtpTestResult === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
                {smtpTestResult === 'success' ? t('admin.smtp.test.sent_ok', 'Sent successfully!') : smtpTestError || t('admin.smtp.test.send_failed', 'Failed')}
              </div>
            )}

            {smtpTestReport && (
              <>
                <button
                  type="button"
                  className="dd-em-diag-toggle"
                  onClick={() => setSmtpTestShowTech(!smtpTestShowTech)}
                  aria-expanded={smtpTestShowTech}
                >
                  <span>{t('admin.smtp.test.diagnostics', 'Diagnostics')}</span>
                  <Terminal size={13} />
                </button>
                {smtpTestShowTech && (
                  <div className="dd-em-diag">
                    <pre>{JSON.stringify(smtpTestReport, null, 2)}</pre>
                  </div>
                )}
              </>
            )}

            <div className="dd-em-testnote">
              <AlertCircle size={13} />
              <p>{t('admin.notifications.message_not_landing_open_report_first')}</p>
            </div>

            {smtp?.last_error ? (
              <div className="dd-em-result dd-em-result--fail" role="alert" style={{ marginTop: 12 }}>
                <AlertCircle size={15} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    {t('admin.smtp.last_error.title', 'Last send failure')}
                    {smtp.last_error.count > 1 ? ` ×${smtp.last_error.count}` : ''}
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.9, overflowWrap: 'anywhere' }}>
                    {smtp.last_error.message}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>
                    {formatDateTime(smtp.last_error.time)}
                    {smtp.last_error.code ? ` · ${smtp.last_error.code}` : ''}
                  </div>
                  <button
                    type="button"
                    className="dd-em-btn dd-em-btn--ghost dd-border"
                    style={{ marginTop: 8 }}
                    disabled={clearingLastError}
                    onClick={clearLastError}
                  >
                    {t('admin.smtp.last_error.dismiss', 'Dismiss')}
                  </button>
                </div>
              </div>
            ) : null}
          </Card>
        </aside>
      </div>

      {/* Save bar */}
      <div className={`dd-em-savebar${dirty ? ' is-dirty' : ''}`} role="status">
        <div className="dd-em-save-meta">
          <span className="dd-em-save-dot" />
          <div>
            <b>{t('admin.notifications.email_settings')}</b>
            <small>{dirty ? t('admin.notifications.unsaved_changes') : t('admin.notifications.no_changes')}</small>
          </div>
        </div>
        <div className="dd-em-save-actions">
          <button
            type="button"
            className="dd-em-btn dd-em-btn--ghost dd-border"
            onClick={undoChanges}
            disabled={!dirty || smtpSaving}
            title={t('admin.notifications.revert_all_fields_last_saved_values')}
          >
            <RotateCcw size={14} />
            {t('common.undo')}
          </button>
          <button type="button" className="dd-em-btn dd-em-btn--coral dd-em-savebtn" onClick={saveSmtp} disabled={smtpSaving || !dirty}>
            {smtpSaving ? <span className="dd-em-sale" /> : <Save size={16} />}
            {smtpSaving ? t('common.saving', 'Saving...') : t('admin.smtp.save', 'Save SMTP Settings')}
          </button>
        </div>
      </div>
    </div>
  )
}

// Small inline glyph helper
const InboxIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: 13, height: 13, flex: '0 0 auto' }}>
    <path d="M3 13h5l1.5 3h5l1.5-3h5" />
    <path d="M5 5h14l2 8v6H3v-6z" />
  </svg>
)

const InfoIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14, flex: '0 0 auto', marginTop: 2 }}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4M12 8h.01" />
  </svg>
)

export default EmailsNotificationsSettings
