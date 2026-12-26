import React, { Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import customerCss from '../styles/customer.css?inline'
import Auth from '../forms/Auth'
import { loadDashboardTemplate } from '../utils/templateLoader'
import { DASHBOARD_PREVIEW_TOKEN, installDashboardPreviewFetchMock } from './dashboardPreviewApi'
import { buildRestUrl } from './lib/api'
import { getDirForLang, normalizeLang, getUiDir, getUiLang, t } from '../shared/i18n'
import { getWpElement } from '../shims/wp-element'
import { attachCustomerTabRegistry } from './customerTabRegistry'

const runtimeConfig = (window as any).DracoDeskPro || {}

// q10-11 (إصلاح الجسر): كشف نسخة React هذه على الناقل لصالح حزم المدفوعة
// (شات العميل يقرؤها لحظة النداء). الإسناد المباشر مستعملٌ فلا يهزه الـbundler
// (جرّبنا الاستيراد الجانبي ثم الاستدعاء الصريح لدالة السجل — أسقطهما معاً).
// لا يغيّر أي سلوك: tabRegistry.ts لم يُمسّ (مجمّد)، والقيمة نفس الكائن دائماً.
try {
  const cpBus = ((window as any).DracoDeskPro || (((window as any).DracoDeskPro = {}) as Record<string, unknown>)) as Record<string, unknown>;
  // P8: share WordPress's real React instance (not the shim) with the paid
  // bundles. The shim would recurse if published as the bridge.
  const wpElement = getWpElement();
  if (!cpBus['react'] && wpElement) cpBus['react'] = wpElement;
  // 11.2-لوحة: كشف الدوال النقية لحزم قوالب المدفوعة (نفس ضمان ترتيب التقييم
  // كـreact أعلاه — حزمة المدفوعة تابعة لهذه الحزمة). تعبر هنا الدوال النقية
  // وقارئات النافذة فقط — القواميس تبقى في هذه الحزمة (مصدر حقيقة واحد)،
  // والهوكس المعتمدة على الخادم تُنسخ في المدفوعة (نقل بلا ازدواج مرجعي).
  // لا يغيّر أي سلوك ولا يمسّ tabRegistry.ts (مجمّد).
  if (!cpBus['i18n']) cpBus['i18n'] = { t, getUiDir, getUiLang };
  if (!cpBus['portal']) {
    const portalFn = (wpElement && typeof wpElement.createPortal === 'function')
      ? wpElement.createPortal
      : createPortal;
    cpBus['portal'] = { createPortal: portalFn };
  }
} catch {
  /* ignore */
}
const startupPreviewParams = new URLSearchParams(window.location.search)
const startupPreviewLocale = String(startupPreviewParams.get('preview_locale') || '').trim()

// 11.2-لوحة (إصلاح مسح الجسر 13/10): دمج لا استبدال أبداً — الاستبدال
// بكائن جديد كان يمسح مفاتيح الجسر (react/i18n/portal/dashboardTemplates)
// التي تضعها حزم أخرى على نفس الكائن، فتظهر القوالب المحقونة بنصوص خام
// أو تنهار البوابات بشاشة بيضاء. يُدمج على الكائن الحي دائماً.
// (runtimeConfig لقطة قد تكون منفصلة — لا تُنشر ككائن بديل.)
if (startupPreviewLocale) {
  try {
    const w = window as any
    const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object')
      ? w.DracoDeskPro as Record<string, unknown>
      : ((w.DracoDeskPro = {}) as Record<string, unknown>);
    live['locale'] = startupPreviewLocale
    live['lang'] = normalizeLang(startupPreviewLocale)
    live['dir'] = getDirForLang(startupPreviewLocale)
  } catch {
    /* ignore */
  }
}
// Re-attach the customer-tab registry to the live bridge object (the merge
// block above never replaces an existing object, but the preview branch can
// create one when the localized config was absent).
try {
  attachCustomerTabRegistry(((window as any).DracoDeskPro || ((window as any).DracoDeskPro = {})) as Record<string, unknown>)
} catch {
  /* ignore */
}

/**
 * يحوّل محددات #dracodesk-customer-app إلى :host لكي تعمل CSS داخل Shadow DOM.
 * ملف customer.css يستخدم #dracodesk-customer-app كـ scope في 169 قاعدة،
 * لذا نحوّلها إلى :host (أو :host(.class)) لكي تعمل داخل الـ Shadow Root.
 *
 * كما نضيف قواعد إعادة ضمان (reset) داخل الـ Shadow Root لضمان:
 * - سلسلة ارتفاع متصلة من :host إلى الأطفال (full bleed)
 * - إزالة أي margins/paddings افتراضية
 * - منع الـ overflow غير المرغوب
 */
function scopeCssForShadow(cssText: string): string {
  const scoped = cssText
    .replace(/#dracodesk-customer-app\.dd-dashboard-mode\s*>/g, ':host(.dd-dashboard-mode) >')
    .replace(/#dracodesk-customer-app\.dd-dashboard-mode/g, ':host(.dd-dashboard-mode)')
    .replace(/#dracodesk-customer-app\s+>/g, ':host >')
    .replace(/#dracodesk-customer-app\s+/g, ':host ')
    .replace(/#dracodesk-customer-app\.([a-zA-Z0-9_-]+)/g, ':host(.$1)')
    .replace(/#dracodesk-customer-app/g, ':host')

  // قواعد إعادة ضمان تُحقن في بداية الـ style لضمان التمدد الكامل + وراثة الخط
  const reset = `
:host {
  display: block;
  width: 100vw;
  height: 100vh;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
}
:host * {
  box-sizing: border-box;
}
:host([data-dracodesk-root-host]), :host > [data-dracodesk='root'] {
  width: 100%;
  height: 100%;
  min-height: 100vh;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
:host > [data-dracodesk='portal-host'] {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  margin: 0;
  padding: 0;
  overflow: visible;
  pointer-events: none;
  z-index: 100;
}
:host > [data-dracodesk='portal-host'] > *,
:host > [data-dracodesk='portal-host'] > * > * {
  pointer-events: auto;
}
/*
 * Preflight داخل الـ Shadow Root: يزيل الخلفية/الحدود الافتراضية للمتصفح
 * على الأزرار والحقول التي لا تملك dd-bg-* / dd-border صريح.
 * نستخدم :where() للحفاظ على specificity صفر حتى لا نكسر أي نمط Tailwind ملوّن.
 * هذا يصلح المشكلة عبر كل القوالب (زر العودة، X، إلغاء، تسجيل الخروج، تعديل الاسم...).
 */
:host :where(button) {
  background-color: transparent;
  background-image: none;
  border: 0;
  -webkit-appearance: none;
  appearance: none;
  -webkit-tap-highlight-color: transparent;
}
:host :where(button):not(:disabled) {
  cursor: pointer;
}
:host :where(button):disabled {
  cursor: not-allowed;
}
:host :where(input, select, textarea) {
  -webkit-appearance: none;
  appearance: none;
}
`

  // قواعد focus تُحقن في نهاية الـ style (بعد scoped) لضمان override أي قاعدة سابقة
  const focusRules = `
:host *:focus,
:host *:focus-visible {
  outline: none !important;
}
:host button:focus-visible,
:host a:focus-visible,
:host [role='button']:focus-visible {
  box-shadow: 0 0 0 2px #3b82f6 !important;
  outline: none !important;
}
:host input:focus-visible,
:host select:focus-visible,
:host textarea:focus-visible {
  box-shadow: 0 0 0 2px #3b82f6 !important;
  outline: none !important;
}
`

  return reset + scoped + focusRules
}

function DashboardLoader({ label }: { label?: string }) {
  const uiDir = getUiDir()
  return (
    <div className="dd-dashboard-loader" dir={uiDir}>
      <div className="dd-dashboard-loader-card">
        <section className="dd-dots-container" aria-label={label || t('common.loading', 'Loading')}>
          <div className="dd-dot" />
          <div className="dd-dot" />
          <div className="dd-dot" />
          <div className="dd-dot" />
          <div className="dd-dot" />
        </section>
        {label ? <div className="dd-dashboard-loader-label">{label}</div> : null}
      </div>
    </div>
  )
}

function App() {
  const rootEl = document.getElementById('dracodesk-customer-app')
  const cfg = (window as any).DracoDeskPro || {}
  const previewParams = new URLSearchParams(window.location.search)
  const rootPreviewFlag = String(rootEl?.getAttribute('data-auth-preview') || '').toLowerCase()
  const rootDashboardPreviewFlag = String(rootEl?.getAttribute('data-dashboard-preview') || '').toLowerCase()
  const rootTemplateId = String(rootEl?.getAttribute('data-template-id') || '')
  const previewFlag = String(previewParams.get('dracodesk_preview_auth') || '').toLowerCase()
  const dashboardPreviewFlag = String(previewParams.get('dracodesk_preview_dashboard') || '').toLowerCase()
  const isAuthPreview =
    !!cfg.authPreview ||
    ['1', 'true', 'yes', 'preview'].includes(rootPreviewFlag) ||
    ['1', 'true', 'yes', 'preview'].includes(previewFlag)
  const isDashboardPreview =
    !!cfg.dashboardPreview ||
    ['1', 'true', 'yes', 'preview'].includes(rootDashboardPreviewFlag) ||
    ['1', 'true', 'yes', 'preview'].includes(dashboardPreviewFlag)
  const authPreviewTemplateId = String(
    rootTemplateId ||
    cfg.authPreviewTemplate ||
    previewParams.get('template_id') ||
    cfg.registrationTemplate ||
    'basic_registration'
  )
  const dashboardPreviewTemplateId = String(
    rootTemplateId ||
    cfg.dashboardPreviewTemplate ||
    previewParams.get('template_id') ||
    cfg.dashboardTemplate ||
    'default_dashboard'
  )
  const isTemplatePreview = isAuthPreview || isDashboardPreview
  const [token, setToken] = useState<string | null>(() => {
    if (isTemplatePreview) return null
    const urlParams = new URLSearchParams(window.location.search)
    const authMethod = urlParams.get('dracodesk_auth')
    const urlToken = urlParams.get('token')
    // Only trust a token from the URL when this browser initiated the Google
    // flow (the marker is set just before the redirect). Without this, a
    // crafted link containing someone else's token would silently log the
    // visitor into that account (login CSRF).
    let handoff = false
    try { handoff = sessionStorage.getItem('dracodesk_google_handoff') === '1' } catch { handoff = false }
    if (handoff && (authMethod === 'google') && urlToken && typeof urlToken === 'string' && urlToken.length > 0) {
      localStorage.setItem('dracodesk_token', urlToken)
      localStorage.setItem('dracodesk_google_auth', '1')
      return urlToken
    }
    if (handoff && (authMethod === 'google_complete') && urlToken && typeof urlToken === 'string' && urlToken.length > 0) {
      localStorage.setItem('dracodesk_token', urlToken)
      localStorage.removeItem('dracodesk_google_auth')
      return urlToken
    }
    const stored = localStorage.getItem('dracodesk_token')
    if (stored) return stored
    return null
  })
  // The dashboard is token-driven, so a server-side logout is not enough on its
  // own: the stored token would keep the shell mounted. This flag holds the
  // loader until the token has been validated, and is cleared when the token is
  // rejected (banned account, revoked session, auth-only IP ban).
  const [sessionValidating, setSessionValidating] = useState<boolean>(() => !!token)
  const clearCustomerSession = () => {
    try {
      localStorage.removeItem('dracodesk_token')
      localStorage.removeItem('dracodesk_google_auth')
    } catch {
      /* ignore storage errors (private mode) */
    }
    setToken(null)
  }
  const [dashboardTemplate, setDashboardTemplate] = useState<string>('default_dashboard')
  const [DashboardComponent, setDashboardComponent] = useState<React.ComponentType<any> | null>(null)
  const [dashTemplateLoading, setDashTemplateLoading] = useState(false)
  const [dashboardPreviewReady, setDashboardPreviewReady] = useState(false)
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null)

  const handleLoginSuccess = (tkn: string) => {
    if (isTemplatePreview) return
    localStorage.setItem('dracodesk_token', tkn)
    setSessionValidating(true)
    setToken(tkn)
  }

  // Any customer request that reports an expired/revoked session (including a
  // banned account or an auth-only IP ban) tears the dashboard down at once.
  useEffect(() => {
    const onSessionInvalid = () => {
      if (isTemplatePreview) return
      clearCustomerSession()
    }
    window.addEventListener('dracodesk-session-invalid', onSessionInvalid as EventListener)
    return () => window.removeEventListener('dracodesk-session-invalid', onSessionInvalid as EventListener)
  }, [])

  // Validate the stored token on mount. A refresh is the natural checkpoint:
  // if the account was banned or the IP is auth-banned, the token is cleared
  // before the dashboard shell is shown, instead of polling every few seconds.
  useEffect(() => {
    if (isTemplatePreview) {
      setSessionValidating(false)
      return
    }
    if (!token) {
      setSessionValidating(false)
      return
    }

    let stopped = false
    setSessionValidating(true)

    const validateStoredSession = async () => {
      try {
        const base = String(cfg.restUrl || window.location.origin)
        const url = buildRestUrl(base, 'dracodesk/v1/customer/profile')
        const res = await fetch(url, {
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-DracoDesk-Token': token,
            'X-Customer-Token': token,
          },
          credentials: 'include',
        })
        if (stopped) return

        if (res.status === 401) {
          clearCustomerSession()
          return
        }
        if (res.status === 403) {
          let code = ''
          try {
            const payload = await res.json()
            code = String(payload?.error || '')
          } catch {
            /* ignore malformed body */
          }
          if (['banned', 'unauthorized', 'invalid_token', 'session_expired', 'ip_banned'].includes(code)) {
            clearCustomerSession()
          }
        }
      } catch {
        // Network failure must not log out a valid customer.
      } finally {
        if (!stopped) setSessionValidating(false)
      }
    }

    validateStoredSession()
    return () => {
      stopped = true
    }
  }, [token, isTemplatePreview])

  useEffect(() => {
    if (isTemplatePreview) return
    const urlParams = new URLSearchParams(window.location.search)
    const authMethod = urlParams.get('dracodesk_auth')
    if (!authMethod) return

    let handoff = false
    try { handoff = sessionStorage.getItem('dracodesk_google_handoff') === '1' } catch { handoff = false }

    if (handoff && authMethod === 'google') {
      const urlToken = urlParams.get('token')
      if (urlToken && typeof urlToken === 'string' && urlToken.length > 0) {
        localStorage.setItem('dracodesk_token', urlToken)
        localStorage.setItem('dracodesk_google_auth', '1')
        setToken(urlToken)
        setGoogleAuthError(null)
      }
      try { sessionStorage.removeItem('dracodesk_google_handoff') } catch { /* ignore */ }
    }

    if (handoff && authMethod === 'google_complete') {
      const urlToken = urlParams.get('token')
      if (urlToken && typeof urlToken === 'string' && urlToken.length > 0) {
        localStorage.setItem('dracodesk_token', urlToken)
        localStorage.removeItem('dracodesk_google_auth')
        setToken(urlToken)
        setGoogleAuthError(null)
      }
      try { sessionStorage.removeItem('dracodesk_google_handoff') } catch { /* ignore */ }
    }

    if (authMethod === 'google_error') {
      const errCode = urlParams.get('error') || 'google_auth_failed'
      localStorage.removeItem('dracodesk_token')
      localStorage.removeItem('dracodesk_google_auth')
      setToken(null)
      setGoogleAuthError(errCode)
    }

    const cleanUrl = new URL(window.location.href)
    cleanUrl.searchParams.delete('dracodesk_auth')
    cleanUrl.searchParams.delete('token')
    cleanUrl.searchParams.delete('customer_id')
    cleanUrl.searchParams.delete('error')
    cleanUrl.searchParams.delete('pending_token')
    window.history.replaceState({}, '', cleanUrl.toString())
  }, [isTemplatePreview])

  useEffect(() => {
    if (!isDashboardPreview) {
      setDashboardPreviewReady(false)
      return
    }
    const teardown = installDashboardPreviewFetchMock()
    setDashboardPreviewReady(true)
    return () => {
      teardown()
      setDashboardPreviewReady(false)
    }
  }, [isDashboardPreview])

  useEffect(() => {
    const app = document.getElementById('dracodesk-customer-app')
    if (isTemplatePreview) {
      if (app) app.classList.remove('dd-dashboard-mode')
      document.body.style.overflow = ''
      return () => {
        if (app) app.classList.remove('dd-dashboard-mode')
        document.body.style.overflow = ''
      }
    }
    if (token) {
      if (app) app.classList.add('dd-dashboard-mode')
      document.body.style.overflow = 'hidden'
    } else {
      if (app) app.classList.remove('dd-dashboard-mode')
      document.body.style.overflow = ''
    }

    return () => {
      if (app) app.classList.remove('dd-dashboard-mode')
      document.body.style.overflow = ''
    }
  }, [token, isTemplatePreview])

  useEffect(() => {
    if (isTemplatePreview) return
    const app = document.getElementById('dracodesk-customer-app')
    if (!app) return
    const prev = Array.from(app.classList).filter((c) => c.startsWith('dd-template-'))
    prev.forEach((c) => app.classList.remove(c))
    if (!token) return
    const tpl = String(dashboardTemplate || 'default').trim() || 'default'
    app.classList.add(`dd-template-${tpl}`)

    return () => {
      if (app) {
        const classes = Array.from(app.classList).filter((c) => c.startsWith('dd-template-'))
        classes.forEach((c) => app.classList.remove(c))
      }
    }
  }, [token, dashboardTemplate, isTemplatePreview])

  useEffect(() => {
    if (isAuthPreview) {
      setDashboardTemplate('default_dashboard')
      setDashboardComponent(null)
      setDashTemplateLoading(false)
      return
    }
    if (isDashboardPreview && !dashboardPreviewReady) {
      setDashboardTemplate('default_dashboard')
      setDashboardComponent(null)
      setDashTemplateLoading(true)
      return
    }
    if (!isDashboardPreview && !token) {
      setDashboardTemplate('default_dashboard')
      setDashboardComponent(null)
      setDashTemplateLoading(false)
      return
    }

    const activeTemplateId = isDashboardPreview
      ? dashboardPreviewTemplateId
      : String(cfg.dashboardTemplate || 'default_dashboard')

    if (dashboardTemplate === activeTemplateId && DashboardComponent) {
      setDashTemplateLoading(false)
      return
    }

    let stopped = false
    setDashTemplateLoading(true)

    loadDashboardTemplate(activeTemplateId)
      .then((Component) => {
        if (stopped) return
        setDashboardTemplate(activeTemplateId)
        setDashboardComponent(() => Component)
      })
      .catch((error) => {
        if (stopped) return
        console.error('Failed to load dashboard template:', error)
        setDashboardTemplate('default_dashboard')
      })
      .finally(() => {
        if (stopped) return
        setDashTemplateLoading(false)
      })

    return () => {
      stopped = true
    }
  }, [token, isAuthPreview, isDashboardPreview, dashboardPreviewReady, dashboardPreviewTemplateId, dashboardTemplate, DashboardComponent, cfg.dashboardTemplate])

  useEffect(() => {
    if (isTemplatePreview) return
    let stopped = false
    const run = async () => {
      let attempts = 0
      while (!stopped && attempts < 10) {
        try {
          const res = await fetch(`${String(cfg.restUrl || window.location.origin)}dracodesk/v1/nonce`, { credentials: 'include' })
          const j = await res.json()
          if (res.ok && j && j.success && j.logged_in && typeof j.nonce === 'string') {
            // 11.2-لوحة: دمج الـnonce على الكائن الحي (لا استبدال — انظر أعلاه).
            try {
              const w = window as any
              const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object')
                ? w.DracoDeskPro as Record<string, unknown>
                : ((w.DracoDeskPro = {}) as Record<string, unknown>);
              live['nonce'] = String(j.nonce)
            } catch {
              /* ignore */
            }
            return
          }
        } catch {}
        attempts++
        await new Promise((r) => setTimeout(r, 150 * (attempts + 1)))
      }
    }
    run()
    return () => {
      stopped = true
    }
  }, [token, isTemplatePreview])

  // P8.1: a customer already signed into WordPress/WooCommerce should land on
  // the dashboard, not the auth form. When there is no stored DracoDesk token,
  // ask the server to mirror/bind the current WP user and issue a normal token.
  const [autoSessionChecking, setAutoSessionChecking] = useState<boolean>(() => !isTemplatePreview && !token)
  const [autoSessionError, setAutoSessionError] = useState('')
  const [autoSessionBannedHtml, setAutoSessionBannedHtml] = useState('')
  const autoSessionAttemptedRef = useRef(false)

  useEffect(() => {
    if (isTemplatePreview || token) {
      setAutoSessionChecking(false)
      return
    }
    // One boot attempt per mount: prevents a loop if a freshly-issued token is
    // rejected (e.g. a transient cache race). A reload can try again.
    if (autoSessionAttemptedRef.current) {
      setAutoSessionChecking(false)
      return
    }
    autoSessionAttemptedRef.current = true
    let cancelled = false
    setAutoSessionChecking(true)
    setAutoSessionError('')
    setAutoSessionBannedHtml('')

    const run = async () => {
      try {
        const base = String(cfg.restUrl || window.location.origin)
        const rawUrl = buildRestUrl(base, 'dracodesk/v1/customer/wp-session')
        const url = rawUrl + (rawUrl.includes('?') ? '&' : '?') + '_cb=' + Date.now()
        // Intentionally no X-WP-Nonce: a stale/cached page nonce would make
        // WordPress reject the request before the handler. The endpoint
        // validates the signed WordPress login cookie itself.
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'X-DracoDesk-Auto-Session': '1' },
        })
        const data = await res.json().catch(() => null)
        if (cancelled) return
        if (res.ok && data && data.success && typeof data.token === 'string' && data.token) {
          localStorage.setItem('dracodesk_token', data.token)
          setSessionValidating(true)
          setToken(data.token)
          return
        }
        const code = String((data && data.error) || '')
        if (code === 'banned') {
          const html = String((data && data.ban_message_html) || '')
          setAutoSessionBannedHtml(html)
          // Let the custom ban notice render; only fall back to the generic
          // mapped message when the merchant did not configure one.
          setAutoSessionError(html ? '' : 'banned')
        } else if (
          code === 'privileged_account' ||
          code === 'deletion_pending' ||
          code === 'account_unavailable' ||
          code === 'session_failed' ||
          code === 'ip_temporarily_blocked' ||
          code === 'account_temporarily_blocked' ||
          code === 'rate_limited'
        ) {
          setAutoSessionError(code)
        }
        // not_logged_in / missing_marker / forbidden_origin -> normal auth form.
      } catch {
        /* endpoint unavailable or offline: fall back to the normal auth form */
      } finally {
        if (!cancelled) setAutoSessionChecking(false)
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [isTemplatePreview, token])

  return isAuthPreview ? (
    <Auth previewOptions={{ templateOverride: authPreviewTemplateId }} />
  ) : isDashboardPreview ? (
    dashTemplateLoading || !DashboardComponent ? (
      <DashboardLoader label={t('customer.loader.dashboard', 'Loading dashboard...')} />
    ) : (
      <Suspense fallback={<DashboardLoader label={t('customer.loader.dashboard', 'Loading dashboard...')} />}>
        <DashboardComponent token={DASHBOARD_PREVIEW_TOKEN} />
      </Suspense>
    )
  ) : token ? (
    sessionValidating || dashTemplateLoading || !DashboardComponent ? (
      <DashboardLoader label={t('customer.loader.dashboard')} />
    ) : (
      <Suspense fallback={<DashboardLoader label={t('customer.loader.dashboard')} />}>
        <DashboardComponent token={token} />
      </Suspense>
    )
  ) : autoSessionChecking ? (
    <DashboardLoader label={t('customer.loader.session', 'Checking your session...')} />
  ) : (
    <Auth onLoginSuccess={handleLoginSuccess} initialError={autoSessionError} initialBannedHtml={autoSessionBannedHtml} />
  )
}

/**
 * تهيئة الـ Shadow DOM على عنصر #dracodesk-customer-app:
 * 1. يُنشئ Shadow Root (open)
 * 2. يحقن Tailwind CSS (مع تحويل المحددات إلى :host) داخل <style>
 * 3. يُنشئ حاوية React (mountPoint) وحاوية Portals (#portal-host)
 * 4. يضمن أن الـ Shadow Host يملأ الشاشة (position: fixed; inset: 0)
 */
function initShadowDom(): HTMLElement {
  const host = document.getElementById('dracodesk-customer-app')
  if (!host) {
    throw new Error('Root element #dracodesk-customer-app not found')
  }

  // إذا كان Shadow Root موجوداً مسبقاً (HMR)، نُعيد استخدامه
  let shadowRoot: ShadowRoot
  if (host.shadowRoot) {
    shadowRoot = host.shadowRoot
    // نُفرّغ المحتوى القديم (إلا الـ style و portal-host)
    Array.from(shadowRoot.childNodes).forEach((node) => {
      if (node.nodeName === 'STYLE' || (node instanceof HTMLElement && node.id === 'portal-host')) {
        return
      }
      shadowRoot.removeChild(node)
    })
  } else {
    shadowRoot = host.attachShadow({ mode: 'open' })
  }

  // حقن Tailwind CSS داخل الـ Shadow Root (مع تحويل المحددات)
  const styleEl = document.createElement('style')
  styleEl.setAttribute('data-dracodesk', 'customer-tailwind')
  styleEl.textContent = scopeCssForShadow(customerCss)
  shadowRoot.appendChild(styleEl)

  // ضبط الـ Shadow Host لملء الشاشة بالكامل (يضمن عمل position: fixed داخل Shadow DOM)
  host.setAttribute('data-dracodesk-root-host', '')
  host.style.position = 'fixed'
  host.style.inset = '0'
  host.style.width = '100vw'
  host.style.height = '100vh'
  host.style.margin = '0'
  host.style.padding = '0'
  host.style.overflow = 'auto'
  host.style.zIndex = '99999'

  // حاوية React (تُغلف القالب بالكامل) — تتمدد لملء الـ Shadow Root
  const mountPoint = document.createElement('div')
  mountPoint.setAttribute('data-dracodesk', 'root')
  mountPoint.style.width = '100%'
  mountPoint.style.height = '100%'
  mountPoint.style.minHeight = '100vh'
  mountPoint.style.margin = '0'
  mountPoint.style.padding = '0'
  mountPoint.style.display = 'flex'
  mountPoint.style.flexDirection = 'column'
  shadowRoot.appendChild(mountPoint)

  // حاوية Portals (للـ Modals و Tooltips داخل الـ Shadow Root)
  const portalHost = document.createElement('div')
  portalHost.id = 'portal-host'
  portalHost.setAttribute('data-dracodesk', 'portal-host')
  shadowRoot.appendChild(portalHost)

  return mountPoint
}

const mountPoint = initShadowDom()
const root = createRoot(mountPoint)
root.render(<App />)