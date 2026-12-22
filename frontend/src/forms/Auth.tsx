import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mail, Smartphone, Lock, Eye, EyeOff, User, ArrowLeft } from 'lucide-react';
import countriesData from '../data/countries.json'
import CountryFlag from '../shared/components/CountryFlag'
import AuthForm_basic from './AuthForm_basic/AuthForm_basic'
import AuthFormCobalt from './AuthForm_Cobalt/AuthForm_Cobalt'
import AuthFormVitrine from './AuthForm_Vitrine/AuthForm_Vitrine'
import AuthFormPrimeGateway from './AuthForm_Prime_Gateway/AuthForm_Prime_Gateway'
import ForgotPasswordBasic, { type ForgotPasswordCodeType, type ForgotPasswordStep } from './forgot-password/ForgotPassword_basic'
import ForgotPasswordVitrine from './forgot-password/ForgotPassword_Vitrine'
import ForgotPasswordPrimeGateway from './forgot-password/ForgotPassword_prime_gateway'
import ForgotPasswordCobalt from './forgot-password/ForgotPassword_Cobalt'
import DeletionPending_basic from './deletion-pending/DeletionPending_basic'
import DeletionPendingVitrine from './deletion-pending/DeletionPending_Vitrine'
import DeletionPendingPrimeGateway from './deletion-pending/DeletionPending_Prime_Gateway'
// 11.2-تسجيل: القوالب المدفوعة الأربعة الباقية تُقرأ من الناقل لحظة الرسم.
// Vitrine وPrime Gateway انتقلا إلى المجانية (مكوّناتهما مستوردة مباشرةً هنا).
// (normalize* للتخصيصات تبقى مستوردة — ملفات customization.ts باقية في
//  المجانية لأن محررات الأدمن (القشرة) تستعملها.)
type AnyAuthComponent = React.ComponentType<any>
function getInjectedAuthBus(): { forms: Record<string, unknown>; forgot: Record<string, unknown>; deletion: Record<string, unknown> } {
  try {
    const w = window as unknown as { DracoDeskPro?: { authTemplates?: unknown } };
    const b = w?.DracoDeskPro?.authTemplates;
    if (b && typeof b === 'object') {
      const r = b as Record<string, unknown>;
      const pick = (k: string) => (r[k] && typeof r[k] === 'object' ? (r[k] as Record<string, unknown>) : {});
      return { forms: pick('forms'), forgot: pick('forgot'), deletion: pick('deletion') };
    }
  } catch {
    /* ignore */
  }
  return { forms: {}, forgot: {}, deletion: {} };
}
function getInjectedAuthTemplate(kind: 'forms' | 'forgot' | 'deletion', id: string): AnyAuthComponent | null {
  try {
    const c = getInjectedAuthBus()[kind][id];
    return typeof c === 'function' ? (c as AnyAuthComponent) : null;
  } catch {
    return null;
  }
}
// Form ids whose components only exist on the paid bundle (the rest are
// statically bundled above). Used to hold the neutral loader while the
// bundle may still be in flight instead of flashing the Basic fallback.
const PAID_AUTH_FORM_IDS = new Set([
  'ecom_ads_registration',
  'productflow_registration',
  'aura_auth_registration',
  'mercato_registration',
  'prism_registration',
])
import GoogleSignInButton, { GoogleDivider } from './GoogleSignInButton'
import GoogleConsentModal from './GoogleConsentModal'
import { getGoogleConsentTheme } from './google-consent-themes'
import { normalizeVitrineCustomization } from './AuthForm_Vitrine/customization'
import { normalizeCobaltCustomization } from './AuthForm_Cobalt/customization'
import { normalizeEcomAdsCustomization } from './AuthForm_E-com_Ads/customization'
import { normalizeProductFlowCustomization } from './AuthForm_ProductFlow/customization'
import { normalizeMercatoCustomization } from './AuthForm_Mercato/customization'
import { normalizeBasicCustomization } from './AuthForm_basic/customization'
import { normalizePrimeGatewayCustomization } from './AuthForm_Prime_Gateway/customization'
import { normalizeAuraAuthCustomization } from './AuthForm_Aura_Auth/customization'
import { normalizePrismCustomization } from './AuthForm_Prism/customization'
import { normalizeThemeOnlyCustomization, toCssVars, getTemplateThemeDefaults } from '../shared/themeCustomization'
import { getUiDir, getUiLang, t } from '../shared/i18n'
import { buildPasswordPolicyHint, buildPasswordRequirements, defaultPasswordPolicySettings, isPasswordValid, type PasswordPolicySettings } from '../shared/passwordPolicy'

type InterfaceSettings = {
  name_field_enabled: number
  name_field_mode: 'full' | 'first_last' | 'first_father_last'
  password_policy: 'simple' | 'medium' | 'strong' | 'custom'
  password_custom_min_length: number
  password_require_numbers: number
  password_require_letters: number
  password_require_symbols: number
  password_require_mixed_case: number
  phone_country_mode: 'list' | 'none'
  phone_enabled_countries?: string[]
  phone_none_target_country?: string
  phone_none_target_dial?: string
  phone_no_country_min_length: number
  phone_no_country_max_length: number
  recaptcha_status: 'enabled' | 'disabled'
  recaptcha_type: 'v2' | 'v3'
  recaptcha_v2_site_key: string
  recaptcha_v3_site_key: string
  recaptcha_active?: number
  recaptcha_show_on: 'login' | 'signup' | 'both'
  auth_template?: string
}

type AuthSettings = {
  enable_email_login: number
  registration_method?: 'email' | 'both'
  signup_email_required?: number
  signup_phone_required?: number
  signup_name_required?: number
  forgot_password_code_type?: 'numeric' | 'letters' | 'alphanumeric'
  forgot_password_code_length?: number
  ban_message_html?: string
  consent_enabled?: number
  consent_type?: 'implicit' | 'explicit'
  consent_policy_type?: 'terms' | 'privacy' | 'both'
  consent_terms_url?: string
  consent_privacy_url?: string
  consent_agreement_text?: string
}

type AuthMode = 'login' | 'signup';
type InputMethod = 'email' | 'phone';

interface CustomInputProps {
  label: string;
  type: string;
  placeholder: string;
  icon: React.ElementType;
  isPasswordToggle?: boolean;
  showPassState?: boolean;
  onTogglePass?: () => void;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  dir?: 'rtl' | 'ltr';
}

type AuthPreviewOptions = {
  templateOverride?: string
  templateCustomizationOverride?: unknown
  editorPreview?: {
    forceSlideIndex?: number
    disableAutoRotate?: boolean
  }
}

const interpolate = (template: string, params: Record<string, string | number>) => {
  return String(template || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, token) => {
    const value = params[token]
    return value === undefined || value === null ? '' : String(value)
  })
}

const formatRetryTime = (seconds: number, tFn: (key: string, fallback: string) => string): string => {
  const s = Math.max(0, Math.ceil(seconds))
  if (s <= 0) return ''
  const h = Math.floor(s / 3600)
  const m = Math.ceil((s % 3600) / 60)
  if (h >= 1 && m > 0 && m < 60) return interpolate(tFn('auth.time.hoursMinutes', '{hours}h {minutes}m'), { hours: h, minutes: m })
  if (h >= 1) return interpolate(tFn('auth.time.hours', '{hours} hour(s)'), { hours: h })
  if (m >= 1) return interpolate(tFn('auth.time.minutes', '{minutes} minute(s)'), { minutes: m })
  return interpolate(tFn('auth.time.seconds', '{seconds} second(s)'), { seconds: s })
}

const waitForMs = (ms: number) => new Promise<void>((resolve) => {
  window.setTimeout(resolve, Math.max(0, ms))
})

const FORGOT_PASSWORD_REQUEST_MIN_MS = 1800

const CustomInput = ({ 
  label, 
  type, 
  placeholder, 
  icon: Icon, 
  isPasswordToggle = false,
  showPassState = false,
  onTogglePass,
  value,
  onChange,
  onKeyDown,
  dir = 'ltr',
}: CustomInputProps) => (
  <div className="dd-space-y-2" dir={dir}>
    <label className="dd-text-sm dd-font-bold dd-text-gray-700 dd-block">{label}</label>
    <div className="dd-relative dd-group">
      <div className={dir === 'rtl' ? 'dd-absolute dd-inset-y-0 dd-right-0 dd-pr-4 dd-flex dd-items-center dd-pointer-events-none' : 'dd-absolute dd-inset-y-0 dd-left-0 dd-pl-4 dd-flex dd-items-center dd-pointer-events-none'}>
        <Icon className="dd-h-5 dd-w-5 dd-text-gray-400 group-focus-within:dd-text-gray-500 dd-transition-colors" />
      </div>
      <input
        type={type}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        className={dir === 'rtl' ? 'dd-block dd-w-full dd-pr-16 dd-pl-14 dd-py-3.5 dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-text-gray-900 dd-text-right dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-transition-all dd-duration-200 dd-font-medium dd-text-base' : 'dd-block dd-w-full dd-pl-16 dd-pr-14 dd-py-3.5 dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-text-gray-900 dd-text-left dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-transition-all dd-duration-200 dd-font-medium dd-text-base'}
        placeholder={placeholder}
        autoComplete="off"
        dir={dir}
      />
      {isPasswordToggle && (
        <button
          type="button"
          onClick={onTogglePass}
          className={dir === 'rtl' ? 'dd-password-toggle dd-absolute dd-inset-y-0 dd-left-0 dd-pl-4 dd-flex dd-items-center dd-text-gray-400 hover:dd-text-gray-600 dd-cursor-pointer dd-transition-colors dd-bg-transparent dd-border-0 focus:dd-outline-none focus:dd-ring-0 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-select-none' : 'dd-password-toggle dd-absolute dd-inset-y-0 dd-right-0 dd-pr-4 dd-flex dd-items-center dd-text-gray-400 hover:dd-text-gray-600 dd-cursor-pointer dd-transition-colors dd-bg-transparent dd-border-0 focus:dd-outline-none focus:dd-ring-0 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-select-none'}
          aria-label={t('auth.password.toggleVisibility', 'Toggle password visibility')}
        >
          {showPassState ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
    </div>
  </div>
);

export default function Auth({ onLoginSuccess, previewOptions, initialError, initialBannedHtml }: { onLoginSuccess?: (token: string) => void; previewOptions?: AuthPreviewOptions; initialError?: string; initialBannedHtml?: string }) {
  const uiDir = getUiDir()
  const isPreview = !!previewOptions
  const previewTemplateId = String(previewOptions?.templateOverride || 'basic_registration')
  const [mode, setMode] = useState<AuthMode>('login');
  const [method, setMethod] = useState<InputMethod>('email');
  const [showPassword, setShowPassword] = useState(false);

  // Paid auth forms arrive on their own bundle and publish on the shared bus.
  // If the free app commits before that module evaluates, re-render once the
  // bundle announces readiness so a paid template never stays on the Basic
  // fallback (same boot-race guard the dashboard loader uses).
  const [, setAuthTemplatesRevision] = useState(0)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onReady = () => setAuthTemplatesRevision((value) => value + 1)
    window.addEventListener('dracodesk-auth-templates-ready', onReady)
    return () => window.removeEventListener('dracodesk-auth-templates-ready', onReady)
  }, [])

  // The runtime config already carries the resolved phone policy (it comes from
  // the same PHP settings the /interface/settings route reads). Seed the state
  // with it so a slow or failed interface fetch cannot hide the phone field or
  // downgrade the template to Basic. A successful fetch replaces the seed with
  // the full settings object.
  const [iface, setIface] = useState<InterfaceSettings | null>(() => {
    if (typeof window === 'undefined') return null
    const cfg = (window as any).DracoDeskPro || {}
    const mode = String(cfg.phoneCountryMode || '')
    if (mode !== 'list' && mode !== 'none') return null
    return {
      auth_template: String(cfg.registrationTemplate || 'basic_registration'),
      phone_country_mode: mode,
      phone_enabled_countries: Array.isArray(cfg.phoneEnabledCountries) ? cfg.phoneEnabledCountries : [],
      phone_none_target_country: String(cfg.phoneNoneTargetCountry || 'US'),
      phone_none_target_dial: String(cfg.phoneNoneTargetDial || '+1'),
      phone_no_country_min_length: Number(cfg.phoneNoCountryMinLength || 0),
      phone_no_country_max_length: Number(cfg.phoneNoCountryMaxLength || 0),
    } as InterfaceSettings
  })
  const [authSt, setAuthSt] = useState<AuthSettings | null>(null)
  const [ifaceLoading, setIfaceLoading] = useState(true)
  const [authStLoading, setAuthStLoading] = useState(true)

  // Paid forms arrive on the add-on bundle: while it may still be in flight
  // (boot race) hold the neutral loader instead of painting Basic first and
  // swapping a frame later. Mirrors the dashboard loader's wait: the ready
  // marker ends the wait instantly when the bundle genuinely lacks this id,
  // and the absence of any add-on script tag ends it instantly when no
  // bundle was enqueued at all — a missing bundle never adds delay.
  // NOTE: this block must stay AFTER the state declarations above — its
  // dependency array reads `iface` during render.
  const [paidWaitDone, setPaidWaitDone] = useState(false)
  useEffect(() => {
    if (paidWaitDone) return
    const rawPaid = isPreview
      ? String(previewTemplateId || 'basic_registration')
      : String((iface as any)?.auth_template || 'basic_registration')
    const paidId = (rawPaid === 'default' || rawPaid === 'default_registration') ? 'basic_registration' : rawPaid
    if (!PAID_AUTH_FORM_IDS.has(paidId)) return
    if (getInjectedAuthTemplate('forms', paidId)) { setPaidWaitDone(true); return }
    let stopped = false
    const finish = () => { if (!stopped) setPaidWaitDone(true) }
    const bundleReady = () => {
      try {
        const core = (window as any).DracoDeskPro
        return Boolean(core && typeof core === 'object' && core.authTemplatesReady === true)
      } catch {
        return false
      }
    }
    if (getInjectedAuthTemplate('forms', paidId)) { finish(); return }
    if (bundleReady()) { finish(); return }
    try {
      if (!document.querySelector('script[src*="dracodesk-pro"]')) { finish(); return }
    } catch { /* fall through to wait */ }
    const deadline = Date.now() + 6000
    const onReady = () => {
      window.removeEventListener('dracodesk-auth-templates-ready', onReady)
      window.clearInterval(timer)
      finish()
    }
    const timer = window.setInterval(() => {
      if (stopped) return
      if (getInjectedAuthTemplate('forms', paidId)) { onReady(); return }
      if (bundleReady()) { onReady(); return }
      if (Date.now() >= deadline) onReady()
    }, 150)
    window.addEventListener('dracodesk-auth-templates-ready', onReady)
    return () => {
      stopped = true
      window.removeEventListener('dracodesk-auth-templates-ready', onReady)
      window.clearInterval(timer)
    }
  }, [paidWaitDone, isPreview, previewTemplateId, iface])

  // Google Auth State
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false)
  const [googleClientId, setGoogleClientId] = useState('')
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false)
  const [googleBlockingReason, setGoogleBlockingReason] = useState('')

  // Form State
  const [name, setName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  // 9.6 / ق9-18: عند Google في تبويب الدخول، الخادم هو من يقرر أن الحساب سيُنشأ
  // (هو الذي يملك البحث عن عميل سابق)، فرفضُه بـ consent_required يعني أن هذا الزر
  // هنا تسجيلٌ مقنَّع. فنحفظ الرمز ونفتح نافذة الموافقة فوق الصفحة نفسها، فيبقى
  // الزائر حيث هو بدل نقله إلى تبويب آخر، وتعيد الموافقة إرسال الرمز فوراً.
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
  const [googleConsentModalOpen, setGoogleConsentModalOpen] = useState(false);

  useEffect(() => {
    if (mode === 'login') setConsentChecked(false)
  }, [mode])

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null)
  const [recaptchaV2WidgetId, setRecaptchaV2WidgetId] = useState<number | null>(null)
  const [recaptchaV2Token, setRecaptchaV2Token] = useState('')
  const recaptchaV2RetryTimerRef = useRef<number | null>(null)

  const [phoneCountryDial, setPhoneCountryDial] = useState('+966')
  const [phoneCountryIso, setPhoneCountryIso] = useState('SA')
  const [phoneE164, setPhoneE164] = useState('')
  const [phoneLiveError, setPhoneLiveError] = useState<string | null>(null)
  const [countryOpen, setCountryOpen] = useState(false)
  const [countrySearch, setCountrySearch] = useState('')
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)
  const countryDropdownRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (isPreview) {
      setIface({
        name_field_enabled: 1,
        name_field_mode: 'full',
        password_policy: 'medium',
        password_custom_min_length: 6,
        password_require_numbers: 1,
        password_require_letters: 1,
        password_require_symbols: 0,
        password_require_mixed_case: 0,
        phone_country_mode: 'list',
        phone_enabled_countries: ['SA', 'AE', 'EG'],
        phone_none_target_country: 'US',
        phone_none_target_dial: '+1',
        phone_no_country_min_length: 8,
        phone_no_country_max_length: 12,
        recaptcha_status: 'disabled',
        recaptcha_type: 'v2',
        recaptcha_v2_site_key: '',
        recaptcha_v3_site_key: '',
        recaptcha_active: 0,
        recaptcha_show_on: 'both',
        auth_template: previewTemplateId,
      })
      setIfaceLoading(false)
      return
    }

    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const controller = new AbortController()
    const t = window.setTimeout(() => controller.abort(), 8000)
    setIfaceLoading(true)
    fetch(`${base}dracodesk/v1/interface/settings`, { credentials: 'include', signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success && j.data) {
          setIface(j.data as InterfaceSettings)
        }
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(t)
        setIfaceLoading(false)
      })

    return () => {
      window.clearTimeout(t)
      controller.abort()
    }
  }, [isPreview, previewTemplateId])

  useEffect(() => {
    if (isPreview) {
      setAuthSt({
        enable_email_login: 1,
        registration_method: 'email',
        signup_email_required: 1,
        signup_phone_required: 0,
        signup_name_required: 0,
      })
      setAuthStLoading(false)
      return
    }

    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const controller = new AbortController()
    const t = window.setTimeout(() => controller.abort(), 8000)
    setAuthStLoading(true)
    fetch(`${base}dracodesk/v1/auth/settings`, { credentials: 'include', signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success && j.data) {
          setAuthSt(j.data as AuthSettings)
        }
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(t)
        setAuthStLoading(false)
      })

    return () => {
      window.clearTimeout(t)
      controller.abort()
    }
  }, [isPreview])

  // Load Google Auth status from runtime data or API
  useEffect(() => {
    const cfg = (window as any).DracoDeskPro || {}
    // In preview (template editors), runtime data already carries the
    // google status injected by PHP, so read it directly without a
    // network request. This makes the Google button reflect the real
    // add-on state inside the live preview.
    if (cfg.googleAuthEnabled !== undefined) {
      const enabledFlag = !!cfg.googleAuthEnabled
      const reason = String(cfg.googleBlockingReason || '')
      // Defensive: never enable the button if a blocking reason exists,
      // even if runtime data marked it as enabled (incomplete config).
      setGoogleAuthEnabled(enabledFlag && !reason)
      setGoogleClientId(String(cfg.googleClientId || ''))
      setGoogleBlockingReason(enabledFlag && !reason ? '' : (reason || 'google_not_configured'))
    }
    if (isPreview) {
      return
    }
    // The runtime config comes from the same PHP that serves the status route,
    // so an explicit blocking reason is already the final answer. A locked or
    // unconfigured integration must not trigger a network request at all.
    if (cfg.googleBlockingReason) {
      return
    }
    if (cfg.googleAuthEnabled) {
      return
    }
    const base = String(cfg.restUrl || window.location.origin)
    const controller = new AbortController()
    const t = window.setTimeout(() => controller.abort(), 6000)
    fetch(`${base}dracodesk/v1/social/google/status`, { credentials: 'include', signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success) {
          const enabledFlag = !!j.enabled
          const reason = String(j.blocking_reason || '')
          // Defensive: the button only appears when fully enabled with no
          // blocking reason and a valid client id. Any incomplete config
          // keeps the button hidden.
          const fullyEnabled = enabledFlag && !reason && !!String(j.client_id || '')
          setGoogleAuthEnabled(fullyEnabled)
          setGoogleClientId(String(j.client_id || ''))
          setGoogleBlockingReason(fullyEnabled ? '' : (reason || 'google_not_configured'))
        }
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(t)
      })
    return () => {
      window.clearTimeout(t)
      controller.abort()
    }
  }, [isPreview])

  const handleGoogleCredential = async (idToken: string, skipGuard = false, consentOverride?: boolean) => {
    if (googleAuthLoading || !googleAuthEnabled || googleBlockingReason) return
    if (!idToken) return
    // 9.6 / ق9-18: التسجيل عبر Google يمرّ بنفس قاعدة الموافقة التي يمرّ بها
    // البريد، لا بقاعدة أضعف. الطلب يُرفض هنا قبل أن يُرسل الرمز أصلاً، والحكم
    // النهائي على الخادم عند الإنشاء — فمهما فعل هذا السطر فهو بند راحة لا حصن.
    if (!skipGuard && mode === 'signup' && consentEnabled && consentType === 'explicit' && !consentChecked) {
      setError(t('auth.error.consent_required', 'You must agree to the terms and policies to continue.'))
      return
    }
    // `skipGuard` only bypasses the early return above. It cannot make React's
    // `consentChecked` update mid-tick: toggleConsent calls setConsentChecked() and
    // then this function in the SAME tick, so reading the state here would send the
    // stale `false`, the server would answer `consent_required` again, and the
    // auto-complete would silently never work — the visitor would be sent back to
    // the Google button. Hence the caller passes the decision explicitly.
    const consentGiven = typeof consentOverride === 'boolean' ? consentOverride : consentChecked

    setGoogleAuthLoading(true)
    setError('')
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const nonce = String(cfg.nonce || '')

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (nonce) headers['X-WP-Nonce'] = nonce

    try {
      const res = await fetch(`${base}dracodesk/v1/social/google/verify-id-token`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          id_token: idToken,
          mode: mode === 'signup' ? 'signup' : 'login',
          redirect_url: window.location.href,
          consent_accepted: consentType === 'explicit' ? (consentGiven ? 1 : 0) : 1,
        }),
      })
      const j = await res.json().catch(() => null)
      if (j && j.success) {
        if (j.needs_complete_profile && j.complete_profile_url) {
          window.location.href = String(j.complete_profile_url)
          return
        }
        if (j.deletion_pending) {
          // Same rule as email/password login: a scheduled-deletion account
          // receives only the short-lived pending token, never a session.
          setBannedHtml('')
          setError('')
          setSuccess('')
          setGoogleConsentModalOpen(false)
          setDeletionPending({
            scheduledFor: formatScheduledDate(j.deletion_scheduled_for),
            pendingToken: typeof j.token === 'string' ? j.token : '',
          })
          return
        }
        const redirect = j.redirect_url || (j.token ? `${window.location.origin}/?dracodesk_auth=google&token=${encodeURIComponent(String(j.token))}` : window.location.href)
        if (typeof onLoginSuccess === 'function' && j.token) {
          try { onLoginSuccess(String(j.token)) } catch (_) {}
          // The token is already stored by onLoginSuccess. Reload the dashboard
          // with a clean URL instead of carrying the session token in the query
          // string (history, Referer, server logs).
          try {
            const clean = new URL(String(redirect))
            clean.searchParams.delete('token')
            clean.searchParams.delete('customer_id')
            clean.searchParams.delete('dracodesk_auth')
            window.location.href = clean.toString()
            return
          } catch (_) { /* fall through to the legacy redirect */ }
        }
        // Hand-off marker: the dashboard accepts a token from the URL only when
        // this browser actually started the Google flow. A crafted link with
        // someone else's token cannot set sessionStorage, so it cannot force a
        // victim into the attacker's account (login CSRF).
        try { sessionStorage.setItem('dracodesk_google_handoff', '1') } catch (_) {}
        window.location.href = String(redirect)
        return
      }
      // 9.6 / ق9-18: الخادم رفض الموافقة الصريحة، وهذا يعني أن حساباً سيُنشأ.
      // وهو وحده يعلم ذلك (يملك البحث عن عميل سابق)، فنستجيب لجوابه لا لتخمين:
      // نحفظ الرمز ونفتح نافذة الموافقة فوق تبويب الدخول الحالي. ولا ننقل الزائر
      // إلى تبويب التسجيل، لأن ذلك يوهمه بأنه غيّر المسار المقصود.
      if (j?.error === 'consent_required') {
        setPendingGoogleToken(idToken)
        setError('')
        setGoogleConsentModalOpen(true)
        return
      }
      if (j?.error === 'account_banned' && typeof j?.ban_message_html === 'string' && String(j.ban_message_html).trim() !== '') {
        setBannedHtml(String(j.ban_message_html))
        setError('')
      } else {
        setError(mapAuthError(j?.error || 'google_auth_failed'))
      }
      // 9.6: النافذة تحجب النموذج، فلو بقيت مفتوحة على الجواب الثاني الفاشل
      // لاختفى الخطأ خلفها ولم يقرأه الزائر. نغلقها فيعود الخطأ مرئياً.
      if (googleConsentModalOpen) closeGoogleConsentModal()
    } catch (_) {
      setError(mapAuthError('google_auth_failed'))
      if (googleConsentModalOpen) closeGoogleConsentModal()
    } finally {
      setGoogleAuthLoading(false)
    }
  }

  useEffect(() => {
    // البريد الإلكتروني هو الأساس دائماً. الدخول دائماً بالبريد.
    if (mode === 'login') {
      if (method !== 'email') setMethod('email')
      // 9.6: لا يجوز أن يبقى رمز Google معلّقاً من محاولة تسجيل سابقة؛ فتحُ تبويب
      // الدخول أو تبديل طريقة الدخول يُلغي الطلب المعلّق. أمّا نافذة الموافقة
      // فتبقى على تبويب الدخول عمداً، فلو أُلغي الرمز لحظة فتحها لما استطاع
      // الزائر الموافقة ولا عاد إلى Google، وظهر ذلك بلا سبب ظاهر له.
      if (!googleConsentModalOpen) setPendingGoogleToken(null)
      return
    }
    // في التسجيل: إذا كان الهاتف متاحاً (both) وغير إجباري، أبقِ method كما هي (البريد افتراضياً)
    const rm = String(authSt?.registration_method || 'email')
    if (rm === 'email' && method !== 'email') {
      setMethod('email')
    }
  }, [authSt, mode, method, googleConsentModalOpen])

  const recaptchaRequiredFor = (context: 'login' | 'signup') => {
    if (!iface) return false
    if (iface.recaptcha_status !== 'enabled') return false
    if (!iface.recaptcha_active) return false
    if (iface.recaptcha_show_on === 'both') return true
    return iface.recaptcha_show_on === context
  }

  const recaptchaRequired = () => {
    return recaptchaRequiredFor(mode)
  }

  const recaptchaActiveSiteKey = () => {
    const t = iface?.recaptcha_type || 'v2'
    return t === 'v3' ? (iface?.recaptcha_v3_site_key || '') : (iface?.recaptcha_v2_site_key || '')
  }

  const ensureRecaptchaScript = (type: 'v2' | 'v3', siteKey: string) => {
    const w = window as any
    if (!w.__dracodesk_recaptcha_promises) w.__dracodesk_recaptcha_promises = {}
    const key = `t:${type}|k:${siteKey || ''}`
    if (w.__dracodesk_recaptcha_promises[key]) return w.__dracodesk_recaptcha_promises[key] as Promise<void>
    w.__dracodesk_recaptcha_promises[key] = new Promise<void>((resolve) => {
      const existing = document.querySelector(`script[data-dracodesk-recaptcha="${key}"]`) as HTMLScriptElement | null
      if (existing) {
        if (w.grecaptcha) return resolve()
        existing.addEventListener('load', () => resolve())
        return
      }
      const s = document.createElement('script')
      s.async = true
      s.defer = true
      s.dataset.dracodeskRecaptcha = key
      if (type === 'v3') {
        s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey || '')}`
      } else {
        s.src = 'https://www.google.com/recaptcha/api.js?render=explicit'
      }
      s.onload = () => resolve()
      document.head.appendChild(s)
    })
    return w.__dracodesk_recaptcha_promises[key] as Promise<void>
  }

  useEffect(() => {
    if (!iface) return
    if (iface.recaptcha_status !== 'enabled') return
    const key = recaptchaActiveSiteKey()
    if (!key) return
    const t = iface.recaptcha_type || 'v2'
    ensureRecaptchaScript(t, key).catch(() => {})
  }, [iface])

  useEffect(() => {
    const shouldShowV2 = !!iface && recaptchaRequiredFor(mode) && (iface.recaptcha_type || 'v2') === 'v2'
    const key = recaptchaActiveSiteKey()
    if (!shouldShowV2) {
      if (recaptchaV2RetryTimerRef.current !== null) {
        window.clearTimeout(recaptchaV2RetryTimerRef.current)
        recaptchaV2RetryTimerRef.current = null
      }
      setRecaptchaV2Token('')
      setRecaptchaV2WidgetId(null)
      return
    }
    if (!key) return
    const el = recaptchaContainerRef.current
    if (!el || !(el as any).isConnected) return

    let cancelled = false
    const maxAttempts = 80
    const retryDelayMs = 75

    const clearRetry = () => {
      if (recaptchaV2RetryTimerRef.current !== null) {
        window.clearTimeout(recaptchaV2RetryTimerRef.current)
        recaptchaV2RetryTimerRef.current = null
      }
    }

    const attemptRender = (attempt: number) => {
      if (cancelled) return
      const currentEl = recaptchaContainerRef.current
      if (!currentEl || !(currentEl as any).isConnected) return
      if (recaptchaV2WidgetId !== null) return

      const w = window as any
      if (!w.grecaptcha || typeof w.grecaptcha.render !== 'function') {
        if (attempt >= maxAttempts) return
        clearRetry()
        recaptchaV2RetryTimerRef.current = window.setTimeout(() => attemptRender(attempt + 1), retryDelayMs)
        return
      }

      try {
        currentEl.innerHTML = ''
        const id = w.grecaptcha.render(currentEl, {
          sitekey: key,
          callback: (tok: any) => setRecaptchaV2Token(typeof tok === 'string' ? tok : ''),
          'expired-callback': () => setRecaptchaV2Token(''),
          'error-callback': () => setRecaptchaV2Token(''),
        })
        setRecaptchaV2WidgetId(typeof id === 'number' ? id : null)
      } catch {
        // ignore
      }
    }

    clearRetry()
    ensureRecaptchaScript('v2', key)
      .then(() => {
        if (cancelled) return
        attemptRender(0)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      clearRetry()
    }
  }, [iface, mode, recaptchaV2WidgetId])

  useEffect(() => {
    if (!iface) return
    if (!recaptchaRequired()) return
    if ((iface.recaptcha_type || 'v2') !== 'v2') return
    setRecaptchaV2Token('')
    const w = window as any
    if (recaptchaV2WidgetId !== null && w.grecaptcha && typeof w.grecaptcha.reset === 'function') {
      try {
        w.grecaptcha.reset(recaptchaV2WidgetId)
      } catch {
        // ignore
      }
    }
  }, [mode])

  const passwordPolicySettings = useMemo<PasswordPolicySettings>(
    () =>
      defaultPasswordPolicySettings({
        policy: (iface?.password_policy as PasswordPolicySettings['policy']) || 'medium',
        customMinLength: iface?.password_custom_min_length,
        requireNumbers: !!iface?.password_require_numbers,
        requireLetters: !!iface?.password_require_letters,
        requireSymbols: !!iface?.password_require_symbols,
        requireMixedCase: !!iface?.password_require_mixed_case,
      }),
    [iface],
  )

  const signupPasswordRequirements = useMemo(
    () => buildPasswordRequirements(password, confirmPassword, passwordPolicySettings),
    [password, confirmPassword, passwordPolicySettings],
  )

  const signupPasswordHint = useMemo(() => buildPasswordPolicyHint(passwordPolicySettings), [passwordPolicySettings])

  const validatePassword = (p: string) => isPasswordValid(p, passwordPolicySettings)

  const passwordPolicyHint = () => buildPasswordPolicyHint(passwordPolicySettings)

  const validatePhone = (ph: string) => {
    if (!iface) return true
    if (method !== 'phone') return true
    return phoneE164 !== ''
  }

  const phoneErrorMessage = (ph: string) => {
    if (!iface) return ''
    const mode2 = iface.phone_country_mode || 'none'
    if (mode2 === 'none'){
      const targetIso = String(iface.phone_none_target_country || '').toUpperCase() || 'US'
      const c = getCountryByIso(targetIso)
      const nm = c ? c.name : targetIso
      return phoneLiveError || interpolate(t('auth.phone.error.invalidForCountry', 'Phone number is not valid for {country}.'), { country: nm })
    }
    return phoneLiveError || t('auth.phone.error.invalid', 'Please enter a valid phone number.')
  }

  const allCountries = useMemo(() => {
    const arr = (countriesData as any[]) || []
    return arr
      .map((c) => ({
        name: String(c?.name || '').trim(),
        iso: String(c?.iso || '').trim().toUpperCase(),
        dial: String(c?.dial || '').trim(),
        flag: String(c?.flag || '').trim(),
      }))
      .filter((c) => c.name && c.iso && c.dial)
  }, [])

  const enabledCountries = useMemo(() => {
    const enabled = Array.isArray(iface?.phone_enabled_countries) ? iface?.phone_enabled_countries : []
    const set = new Set(enabled.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean))
    if (!set.size) return allCountries
    return allCountries.filter((c) => set.has(c.iso))
  }, [allCountries, iface])

  const getCountryByIso = (iso: string) => {
    const x = String(iso || '').trim().toUpperCase()
    return allCountries.find((c) => c.iso === x) || null
  }

  const selectedCountry = useMemo(() => {
    return enabledCountries.find((c) => c.iso === String(phoneCountryIso || '').toUpperCase()) || enabledCountries[0] || null
  }, [enabledCountries, phoneCountryIso])

  const noneTargetCountry = useMemo(() => {
    const targetIso = String(iface?.phone_none_target_country || '').toUpperCase() || 'US'
    return allCountries.find((c) => c.iso === targetIso) || allCountries[0]
  }, [iface?.phone_none_target_country, allCountries])

  const getLocalPhonePlaceholder = (countryIso: string): string => {
    const placeholders: Record<string, string> = {
      EG: '010xxxxxxxx', SA: '05xxxxxxxx', AE: '05xxxxxxxx',
      KW: 'XXXX XXXX', BH: 'XXXX XXXX', OM: '9XXX XXXX',
      QA: 'XXXX XXXX', JO: '07XXXXXXXX', IQ: '07XX XXX XXXX',
      LB: 'XX XXX XXX', MA: '06XXXXXXXX', DZ: '0X XX XX XX XX',
      TN: 'XX XXX XXX', TR: '5XX XXX XX XX',
      DE: '1XX XXXXXXX', FR: '6 XX XX XX XX', ES: '6XX XXX XXX',
      US: '(XXX) XXX-XXXX', EN: '1XX XXX XXXX', PT: '9XX XXX XXX', RU: '9XX XXX XX XX',
      HI: '9XXXX XXXXX', BR: '9XXXX XXXX',
    }
    return placeholders[countryIso] || 'XXXXXXXXXXX'
  }

  useEffect(() => {
    const cfg = (window as any).DracoDeskPro || {}
    const loc = String(cfg.locale || '')
    if (!loc) return
    if (loc.startsWith('ar_EG')) { setPhoneCountryDial('+20'); setPhoneCountryIso('EG') }
    else if (loc.startsWith('ar_AE')) { setPhoneCountryDial('+971'); setPhoneCountryIso('AE') }
    else if (loc.startsWith('ar_QA')) { setPhoneCountryDial('+974'); setPhoneCountryIso('QA') }
    else if (loc.startsWith('ar_KW')) { setPhoneCountryDial('+965'); setPhoneCountryIso('KW') }
    else if (loc.startsWith('ar_BH')) { setPhoneCountryDial('+973'); setPhoneCountryIso('BH') }
    else if (loc.startsWith('ar_OM')) { setPhoneCountryDial('+968'); setPhoneCountryIso('OM') }
    else if (loc.startsWith('ar_JO')) { setPhoneCountryDial('+962'); setPhoneCountryIso('JO') }
    else { setPhoneCountryDial('+966'); setPhoneCountryIso('SA') }
  }, [])

  const didEnsureEnabledCountryRef = useRef(false)
  useEffect(() => {
    if (!iface) return
    if ((iface.phone_country_mode || 'none') !== 'list') return
    if (!enabledCountries.length) return

    const curIso = String(phoneCountryIso || '').toUpperCase()
    const exists = enabledCountries.some((c) => c.iso === curIso)

    if (exists) {
      if (!didEnsureEnabledCountryRef.current) didEnsureEnabledCountryRef.current = true
      return
    }

    if (didEnsureEnabledCountryRef.current) return
    didEnsureEnabledCountryRef.current = true

    const next = enabledCountries[0]
    if (!next) return
    setPhoneCountryIso(next.iso)
    setPhoneCountryDial(next.dial)
  }, [iface, enabledCountries, phoneCountryIso])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!countryOpen) return
      const el = countryDropdownRef.current
      if (!el) return

      // The auth form lives inside the customer app's shadow root. At the
      // document level a composed mouse event is retargeted to the shadow
      // host, so `el.contains(e.target)` is false even when the click landed
      // on a country option. The dropdown then closed on mousedown and the
      // option's click never ran. Use the composed path first, and keep the
      // contains() check for the non-shadow (preview/admin) contexts.
      const path = typeof e.composedPath === 'function' ? e.composedPath() : []
      if (path.includes(el)) return
      if (e.target && el.contains(e.target as Node)) return

      setCountryOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [countryOpen])

  const loadPhoneLib = (() => {
    let p: Promise<any> | null = null
    return () => {
      if (!p) p = import('libphonenumber-js/max')
      return p
    }
  })()

  const normalizeNoneInput = (raw: string) => {
    const v = String(raw || '').trim()
    if (v.startsWith('+')) {
      const digits = v.slice(1).replace(/\D+/g, '')
      return `+${digits}`
    }
    return v.replace(/\D+/g, '')
  }

  const normalizeAndValidatePhone = async (raw: string) => {
    const st = iface
    const mode2 = st?.phone_country_mode || 'none'

    const trimmed = String(raw || '').trim()

    const digits = String(raw || '').replace(/\D+/g, '')
    if (!digits) return { ok: false, e164: '', national: '', msg: t('auth.phone.error.invalid', 'Please enter a valid phone number.') }

    const mod: any = await loadPhoneLib()
    const parse = mod.parsePhoneNumberFromString
    if (typeof parse !== 'function') return { ok: false, e164: '', national: '', msg: t('auth.phone.error.invalid', 'Please enter a valid phone number.') }

    let toParse = trimmed
    let defaultCountry: any = undefined
    if (!toParse.startsWith('+')) {
      if (mode2 === 'list') {
        toParse = `${String(phoneCountryDial || '').trim()}${digits}`
      } else if (mode2 === 'none') {
        defaultCountry = String(st?.phone_none_target_country || '').toUpperCase() || 'US'
        toParse = digits
      }
    }

    const num = toParse.startsWith('+') ? parse(toParse) : parse(toParse, (defaultCountry || phoneCountryIso) as any)
    if (!num || typeof num.isValid !== 'function' || !num.isValid()) {
      if (mode2 === 'none'){
        const targetIso = String(st?.phone_none_target_country || '').toUpperCase() || 'US'
        const c = getCountryByIso(targetIso)
        const nm = c ? c.name : targetIso
        return { ok: false, e164: '', national: '', msg: interpolate(t('auth.phone.error.invalidForCountry', 'Phone number is not valid for {country}.'), { country: nm }) }
      }
      return { ok: false, e164: '', national: '', msg: t('auth.phone.error.invalid', 'Please enter a valid phone number.') }
    }

    const type = typeof num.getType === 'function' ? num.getType() : null
    if (type === 'FIXED_LINE') {
      return { ok: false, e164: '', national: '', msg: t('auth.phone.error.mobileOnly', 'Please enter a valid mobile number, not a landline.') }
    }

    const e164 = typeof num.number === 'string' ? num.number : ''
    const national = typeof num.nationalNumber === 'string' ? num.nationalNumber : ''
    if (!e164) return { ok: false, e164: '', national: '', msg: t('auth.phone.error.invalid', 'Please enter a valid phone number.') }

    if (mode2 === 'none'){
      const targetIso = String(st?.phone_none_target_country || '').toUpperCase() || 'US'
      const parsedCountry = String((num as any)?.country || '').toUpperCase()
      if (parsedCountry && parsedCountry !== targetIso) {
        const c = getCountryByIso(targetIso)
        const nm = c ? c.name : targetIso
        return { ok: false, e164: '', national: '', msg: interpolate(t('auth.signup.allowedCountries.single', 'Sorry, registration is currently available only from: {country}.'), { country: nm }) }
      }
    }

    return { ok: true, e164, national, msg: '' }
  }

  useEffect(() => {
    let cancelled = false
    if (method !== 'phone') {
      setPhoneE164('')
      setPhoneLiveError(null)
      return
    }
    if (!iface) return
    const mode2 = iface.phone_country_mode || 'none'
    if (!['list', 'none'].includes(mode2)) return
    if (!phone) {
      setPhoneE164('')
      setPhoneLiveError(null)
      return
    }
    normalizeAndValidatePhone(phone)
      .then((r) => {
        if (cancelled) return
        if (r.ok) {
          setPhoneE164(r.e164)
          setPhoneLiveError(null)
        } else {
          setPhoneE164('')
          setPhoneLiveError(r.msg)
        }
      })
      .catch(() => {
        if (cancelled) return
        setPhoneE164('')
      })
    return () => {
      cancelled = true
    }
  }, [method, phone, phoneCountryDial, phoneCountryIso, iface])

  const buildPhoneToSend = () => {
    if (method !== 'phone') return ''
    if (phoneE164) return phoneE164
    if (!iface) return phone
    const mode2 = iface.phone_country_mode || 'none'
    if (mode2 === 'list') {
      const digits = String(phone || '').replace(/\D+/g, '')
      const dial = String(phoneCountryDial || '').trim()
      if (!digits) return ''
      if (!dial) return digits
      return `${dial}${digits}`
    }
    return phone
  }

  const getRecaptchaToken = async (context: 'login' | 'signup') => {
    if (!recaptchaRequiredFor(context)) return ''
    const t = iface?.recaptcha_type || 'v2'
    const key = recaptchaActiveSiteKey()
    if (!key) return ''

    if (t === 'v3') {
      const w = window as any
      try {
        await ensureRecaptchaScript('v3', key)
      } catch {
        return ''
      }
      if (!w.grecaptcha || typeof w.grecaptcha.execute !== 'function') return ''
      try {
        await new Promise<void>((resolve) => {
          if (typeof w.grecaptcha.ready === 'function') w.grecaptcha.ready(() => resolve())
          else resolve()
        })
      } catch {
        // ignore
      }
      try {
        const token = await w.grecaptcha.execute(key, { action: context })
        return typeof token === 'string' ? token : ''
      } catch {
        return ''
      }
    }

    const w = window as any
    if (typeof w.grecaptcha?.getResponse === 'function' && recaptchaV2WidgetId !== null) {
      try {
        const tok = w.grecaptcha.getResponse(recaptchaV2WidgetId)
        return typeof tok === 'string' ? tok : ''
      } catch {
        return recaptchaV2Token
      }
    }
    return recaptchaV2Token
  }

  const refreshAuthNonces = async (): Promise<boolean> => {
    if (isPreview) return false
    const w = window as any
    const cfg = w.DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    try {
      const res = await fetch(`${base}dracodesk/v1/auth/nonces?_cb=${Date.now()}`, { credentials: 'include', cache: 'no-store' })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j || !j.success || !j.data) return false
      const d = j.data || {}
      const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object') ? w.DracoDeskPro : (w.DracoDeskPro = {})
      const set = (key: string, val: any) => { if (typeof val === 'string' && val !== '') live[key] = val }
      set('nonce', d.wp_rest)
      set('loginNonce', d.login)
      set('registerNonce', d.register)
      set('forgotPasswordRequestNonce', d.forgot_password_request)
      set('forgotPasswordVerifyNonce', d.forgot_password_verify)
      set('forgotPasswordResetNonce', d.forgot_password_reset)
      return true
    } catch {
      return false
    }
  }

  const mapAuthError = (code: any, retryAfter?: number) => {
    const c = String(code || '').trim();
    const rt = typeof retryAfter === 'number' && retryAfter > 0 ? formatRetryTime(retryAfter, t) : '';
    const withTime = (msg: string) => rt ? msg + ' ' + interpolate(t('auth.error.retryAfterSuffix', '(Try again in {time})'), { time: rt }) : msg;
    if (c === 'invalid_nonce') return t('auth.error.invalidNonce', 'Session expired. Refresh the page and try again.')
    if (c === 'rest_cookie_invalid_nonce' || c === 'forbidden_origin') return t('auth.error.invalidNonce', 'Session expired. Refresh the page and try again.')
    if (c === 'missing_password') return t('auth.error.missingPassword', 'Please enter your password.')
    if (c === 'missing_identity') return t('auth.error.missingIdentity', 'Please enter your email or phone number.')
    if (c === 'missing_email') return t('auth.error.missingEmail', 'Please enter your email address.')
    if (c === 'missing_phone') return t('auth.error.missingPhone', 'Please enter your phone number.')
    if (c === 'missing_name') return t('auth.error.missingName', 'Please enter your name.')
    if (c === 'invalid_email') return t('auth.error.invalidEmail', 'Please enter a valid email address.')
    if (c === 'invalid_credentials') return t('auth.error.invalidCredentials', 'Incorrect login details. Check your email and password, then try again.')
    if (c === 'login_disabled') return t('auth.error.loginDisabled', 'Login is currently disabled. Please contact support.')
    if (c === 'email_login_disabled') return t('auth.error.emailLoginDisabled', 'Email login is currently unavailable.')
    if (c === 'phone_login_disabled') return t('auth.error.phoneLoginDisabled', 'Phone login is currently unavailable.')
    if (c === 'phone_auth_unavailable') return t('auth.error.methodUnavailable', 'This method is currently unavailable.')
    if (c === 'email_exists') return t('auth.error.emailExists', 'This email is already in use. Please use another one.');
    if (c === 'phone_exists') return t('auth.error.phoneExists', 'This phone number is already in use. Please use another one.');
    if (c === 'banned') return t('auth.error.banned', 'Your account is blocked. Please contact support for details.');
    if (c === 'account_banned') return t('auth.error.banned', 'Your account is blocked. Please contact support for details.');
    if (c === 'account_unavailable') return t('auth.error.accountUnavailable', 'This account cannot access the customer portal. Please contact support.');
    if (c === 'privileged_account') return t('auth.error.privilegedAccount', 'This is a store administration account. Please sign in with a customer account to use the customer portal.');
    if (c === 'session_failed') return t('auth.error.sessionFailed', 'We could not start your session. Please try again in a moment.');
    if (c === 'deletion_pending') return t('auth.error.deletionPending', 'This account is scheduled for deletion. Sign in with your password to cancel the deletion.');
    if (c === 'google_auth_failed') return t('auth.error.googleFailed', 'Google sign-in failed. Please try again.');
    if (c === 'google_auth_unavailable') return t('auth.error.googleUnavailable', 'Google sign-in is temporarily unavailable. Please try again later.');
    if (c === 'google_auth_disabled') return t('auth.error.googleDisabled', 'Google sign-in is currently disabled.');
    if (c === 'module_locked') return t('auth.error.googleUnavailable', 'Google sign-in is temporarily unavailable. Please try again later.');
    if (c === 'rate_limited') return withTime(t('auth.error.rateLimited', 'Too many attempts. Please wait a moment and try again.'))
    if (c === 'ip_temporarily_blocked') return withTime(t('auth.error.ipTemporarilyBlocked', 'Your IP is temporarily blocked due to security activity. Please try again later.'))
    if (c === 'ip_banned') return t('auth.error.ipTemporarilyBlocked', 'Your IP is temporarily blocked due to security activity. Please try again later.')
    if (c === 'account_temporarily_blocked') return withTime(t('auth.error.accountTemporarilyBlocked', 'This account is temporarily locked due to repeated failed attempts.'))
    if (c === 'account_ip_temporarily_blocked') return withTime(t('auth.error.accountIpTemporarilyBlocked', 'This account and IP are temporarily locked due to repeated failed attempts.'))
    if (c === 'weak_password') return passwordPolicyHint()
    if (c === 'invalid_phone') return phoneErrorMessage(phone) || t('auth.phone.error.invalid', 'Please enter a valid phone number.')
    if (c === 'email_blocked') return withTime(t('auth.error.emailBlocked', 'Too many reset requests for this email. Please try again later.'))
    if (c === 'ip_blocked') return withTime(t('auth.error.ipBlocked', 'Too many requests from your network. Please try again later.'))
    if (c === 'ip_banned_site_wide') return withTime(t('auth.error.ipBannedSiteWide', 'Your IP has been temporarily blocked due to excessive requests. Please try again later.'))
    if (c === 'verify_rate_limited') return withTime(t('auth.error.verifyRateLimited', 'Too many verification attempts. Please try again later.'))
    if (c === 'invalid_or_expired_code') return t('auth.forgotPassword.error.invalidCode', 'The verification code is invalid or has expired. Please try again.')
    if (c === 'invalid_reset_session') return t('auth.forgotPassword.error.invalidResetSession', 'Your reset session is invalid or expired. Please request a new code.')
    if (c === 'missing_recaptcha') return t('auth.error.missingRecaptcha', 'Please complete reCAPTCHA verification and try again.')
    if (c === 'recaptcha_failed') return t('auth.error.recaptchaFailed', 'reCAPTCHA verification failed. Please try again.')
    if (c === 'consent_required') return t('auth.error.consent_required', 'You must agree to the terms and policies to continue.')
    if (c === 'invalid_identity') return t('auth.error.invalidIdentity', 'Please enter a valid email or phone number.')
    if (c === 'user_exists') return t('auth.error.emailExists', 'This email is already in use. Please use another one.')
    if (c === 'update_failed') return t('auth.error.updateFailed', 'We could not update your password. Please try again.')
    if (c === 'not_logged_in') return t('auth.error.notLoggedIn', 'Please sign in again to continue.')
    if (c === 'missing_pending_token' || c === 'expired_or_invalid_token') return t('auth.error.signInExpired', 'Your sign-in session expired. Please try again.')
    if (c === 'missing_id_token' || c === 'invalid_request') return t('auth.error.googleFailed', 'Google sign-in failed. Please try again.')
    if (c === 'customer_insert_failed' || c === 'wp_user_create_failed') return t('auth.error.accountCreateFailed', 'We could not create your account. Please try again or contact support.')
    if (!c) return t('auth.error.unexpected', 'An unexpected error occurred. Please try again.')
    return t('auth.error.unexpected', 'An unexpected error occurred. Please try again.')
  };

  const buildName = () => {
    const mode = iface?.name_field_mode || 'full'
    if (mode === 'full') return String(name || '').trim()
    if (mode === 'first_last') return String(`${String(firstName || '').trim()} ${String(lastName || '').trim()}`).trim()
    return String(`${String(firstName || '').trim()} ${String(fatherName || '').trim()} ${String(lastName || '').trim()}`).trim()
  }

  // Status State
  const [loading, setLoading] = useState(false);
  const submitInFlightRef = useRef(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [bannedHtml, setBannedHtml] = useState(String(initialBannedHtml || ''))
  // Auto-session bootstrap results (a customer already signed into WordPress):
  // surface the same ban/lock messages the password form would show instead of
  // silently falling back to the generic form.
  useEffect(() => {
    if (!initialBannedHtml) return
    setBannedHtml(String(initialBannedHtml))
  }, [initialBannedHtml])
  useEffect(() => {
    if (!initialError) return
    setError((prev) => prev || mapAuthError(initialError))
  }, [initialError])
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false)
  const [forgotPasswordStep, setForgotPasswordStep] = useState<ForgotPasswordStep>('email')
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('')
  const [forgotPasswordCode, setForgotPasswordCode] = useState('')
  const [forgotPasswordResetToken, setForgotPasswordResetToken] = useState('')
  const [forgotPasswordNewPassword, setForgotPasswordNewPassword] = useState('')
  const [forgotPasswordConfirmPassword, setForgotPasswordConfirmPassword] = useState('')
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false)
  const [forgotPasswordError, setForgotPasswordError] = useState('')
  const [forgotPasswordNotice, setForgotPasswordNotice] = useState('')

  const finishLogin = (token: string) => {
    if (!token || typeof token !== 'string') return
    onLoginSuccess && onLoginSuccess(token)
  }

  // ====== Account deletion pending (login gate) ======
  const formatScheduledDate = (s?: string) => {
    const raw = String(s || '').trim()
    if (!raw) return ''
    const d = new Date(raw.replace(' ', 'T'))
    if (isNaN(d.getTime())) return raw
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
  }
  const [deletionPending, setDeletionPending] = useState<{ scheduledFor: string; pendingToken: string } | null>(null)
  const [deletionCancelling, setDeletionCancelling] = useState(false)
  const [deletionError, setDeletionError] = useState('')

  const cancelDeletionAndLogin = async () => {
    if (!deletionPending || deletionCancelling) return
    setDeletionCancelling(true)
    setDeletionError('')
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    try {
      const res = await fetch(`${base}dracodesk/v1/customer/cancel-deletion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Customer-Pending-Token': deletionPending.pendingToken,
        },
        credentials: 'include',
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (res.ok && data && data.success && typeof data.token === 'string') {
        setDeletionPending(null)
        setDeletionCancelling(false)
        finishLogin(data.token)
      } else {
        setDeletionError(String(data?.error || 'cancel_failed'))
        setDeletionCancelling(false)
      }
    } catch {
      setDeletionError('network')
      setDeletionCancelling(false)
    }
  }

  const continueDeletionAndExit = async () => {
    // No active session exists for a pending-deletion account (server never
    // issued one), so we only close the modal and keep the guest state.
    localStorage.removeItem('dracodesk_token')
    localStorage.removeItem('dracodesk_google_auth')
    setDeletionPending(null)
  }

  const forgotPasswordCodeType = ((authSt?.forgot_password_code_type || 'numeric') as ForgotPasswordCodeType)
  const forgotPasswordCodeLength = Math.max(4, Math.min(8, Number(authSt?.forgot_password_code_length || 6) || 6))

  const resetForgotPasswordState = (keepEmail = true) => {
    setForgotPasswordStep('email')
    setForgotPasswordCode('')
    setForgotPasswordResetToken('')
    setForgotPasswordNewPassword('')
    setForgotPasswordConfirmPassword('')
    setForgotPasswordLoading(false)
    setForgotPasswordError('')
    setForgotPasswordNotice('')
    if (!keepEmail) {
      setForgotPasswordEmail('')
    }
  }

  const openForgotPassword = () => {
    setForgotPasswordOpen(true)
    resetForgotPasswordState(true)
    const seededEmail = String(email || '').trim()
    if (seededEmail) {
      setForgotPasswordEmail(seededEmail)
    }
  }

  const closeForgotPassword = () => {
    setForgotPasswordOpen(false)
    resetForgotPasswordState(true)
  }

  const requestForgotPasswordCode = async () => {
    await refreshAuthNonces()
    const cfg = (window as any).DracoDeskPro || {}
    const emailTrim = String(forgotPasswordEmail || '').trim().toLowerCase()
    const okEmailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    setForgotPasswordError('')
    setForgotPasswordNotice('')
    if (!okEmailRe.test(emailTrim)) {
      setForgotPasswordError(t('auth.error.invalidEmail', 'Please enter a valid email address.'))
      return
    }

    if (isPreview) {
      setForgotPasswordNotice(t('auth.forgotPassword.notice.sent', 'If the email address can receive reset codes, a verification code will arrive shortly.'))
      setForgotPasswordStep('code')
      setForgotPasswordCode('')
      return
    }

    setForgotPasswordLoading(true)
    const startedAt = Date.now()
    try {
      const res = await fetch(`${cfg.restUrl}dracodesk/v1/forgot-password/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: emailTrim, n: cfg.forgotPasswordRequestNonce }),
      })
      const data = await res.json()
      await waitForMs(FORGOT_PASSWORD_REQUEST_MIN_MS - (Date.now() - startedAt))
      if (!res.ok || !data?.success) {
        setForgotPasswordError(mapAuthError(data?.error, data?.retry_after))
        return
      }
      setForgotPasswordEmail(emailTrim)
      setForgotPasswordCode('')
      setForgotPasswordStep('code')
      setForgotPasswordNotice(t('auth.forgotPassword.notice.sent', 'If the email address can receive reset codes, a verification code will arrive shortly.'))
    } catch {
      await waitForMs(FORGOT_PASSWORD_REQUEST_MIN_MS - (Date.now() - startedAt))
      setForgotPasswordError(t('auth.error.network', 'Unable to connect to the server. Check your internet connection and try again.'))
    } finally {
      setForgotPasswordLoading(false)
    }
  }

  const verifyForgotPasswordCode = async () => {
    await refreshAuthNonces()
    const cfg = (window as any).DracoDeskPro || {}
    const codeValue = String(forgotPasswordCode || '').trim().toUpperCase()
    setForgotPasswordError('')
    setForgotPasswordNotice('')
    if (codeValue.length !== forgotPasswordCodeLength) {
      setForgotPasswordError(interpolate(t('auth.forgotPassword.error.codeLength', 'Please enter the full {length}-character verification code.'), { length: forgotPasswordCodeLength }))
      return
    }

    if (isPreview) {
      setForgotPasswordResetToken('preview-reset-token')
      setForgotPasswordStep('reset')
      return
    }

    setForgotPasswordLoading(true)
    try {
      const res = await fetch(`${cfg.restUrl}dracodesk/v1/forgot-password/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: forgotPasswordEmail, code: codeValue, n: cfg.forgotPasswordVerifyNonce }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        setForgotPasswordError(mapAuthError(data?.error, data?.retry_after))
        return
      }
      setForgotPasswordResetToken(String(data?.reset_token || ''))
      setForgotPasswordStep('reset')
      setForgotPasswordCode('')
    } catch {
      setForgotPasswordError(t('auth.error.network', 'Unable to connect to the server. Check your internet connection and try again.'))
    } finally {
      setForgotPasswordLoading(false)
    }
  }

  const submitForgotPasswordReset = async () => {
    await refreshAuthNonces()
    const cfg = (window as any).DracoDeskPro || {}
    setForgotPasswordError('')
    setForgotPasswordNotice('')
    if (!forgotPasswordNewPassword) {
      setForgotPasswordError(t('auth.error.missingPassword', 'Please enter your password.'))
      return
    }
    if (forgotPasswordNewPassword !== forgotPasswordConfirmPassword) {
      setForgotPasswordError(t('auth.error.passwordMismatch', 'Passwords do not match. Please check and try again.'))
      return
    }
    if (!validatePassword(forgotPasswordNewPassword)) {
      setForgotPasswordError(passwordPolicyHint())
      return
    }

    if (isPreview) {
      setMode('login')
      setSuccess(t('auth.forgotPassword.success.reset', 'Your password has been reset successfully. You can now sign in.'))
      setPassword('')
      setConfirmPassword('')
      setForgotPasswordStep('success')
      setForgotPasswordCode('')
      setForgotPasswordResetToken('')
      setForgotPasswordNewPassword('')
      setForgotPasswordConfirmPassword('')
      return
    }

    setForgotPasswordLoading(true)
    try {
      const res = await fetch(`${cfg.restUrl}dracodesk/v1/forgot-password/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: forgotPasswordEmail, password: forgotPasswordNewPassword, reset_token: forgotPasswordResetToken, n: cfg.forgotPasswordResetNonce }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        setForgotPasswordError(mapAuthError(data?.error, data?.retry_after))
        return
      }
      setMode('login')
      setPassword('')
      setConfirmPassword('')
      setSuccess(t('auth.forgotPassword.success.reset', 'Your password has been reset successfully. You can now sign in.'))
      setForgotPasswordStep('success')
      setForgotPasswordCode('')
      setForgotPasswordResetToken('')
      setForgotPasswordNewPassword('')
      setForgotPasswordConfirmPassword('')
    } catch {
      setForgotPasswordError(t('auth.error.network', 'Unable to connect to the server. Check your internet connection and try again.'))
    } finally {
      setForgotPasswordLoading(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Guard against a second submit (Enter key / double click) while the first
    // request is still in flight. The ref covers the same-frame double click
    // before React has re-rendered the disabled button.
    if (loading || submitInFlightRef.current) return;
    setError('');
    setSuccess('');
    setBannedHtml('')

    if (isPreview) {
      setSuccess(mode === 'login' ? t('auth.success.login', 'Logged in successfully.') : t('auth.success.signup', 'Account created successfully.'))
      return
    }

    const emailTrim = String(email || '').trim()
    const phoneTrim = String(phone || '').trim()
    const passwordTrim = String(password || '')

    const rm = String(authSt?.registration_method || 'email')
    const phoneReq = rm === 'both' ? !!authSt?.signup_phone_required : false
    const nameReq = !!authSt?.signup_name_required

    const signupAllowsPhone = mode === 'signup' && rm === 'both'

    const okEmailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    let emailToSend = ''
    let phoneToSend = ''

    if (mode === 'login') {
      // الدخول دائماً بالبريد الإلكتروني فقط
      if (!emailTrim) {
        setError(t('auth.error.missingEmail', 'Please enter your email address.'))
        return
      }
      if (!okEmailRe.test(emailTrim)) {
        setError(t('auth.error.invalidEmail', 'Please enter a valid email address.'))
        return
      }
      emailToSend = emailTrim
    } else {
      // التسجيل: البريد إجباري دائماً
      if (!emailTrim) {
        setError(t('auth.error.missingEmail', 'Please enter your email address.'))
        return
      }
      if (!okEmailRe.test(emailTrim)) {
        setError(t('auth.error.invalidEmail', 'Please enter a valid email address.'))
        return
      }
      emailToSend = emailTrim

      // الهاتف: إجباري أو اختياري حسب الإعداد (فقط في وضع both)
      if (signupAllowsPhone) {
        if (phoneReq && !phoneTrim) {
          setError(t('auth.error.missingPhone', 'Please enter your phone number.'))
          return
        }
        if (phoneTrim) {
          try {
            const r = await normalizeAndValidatePhone(phone)
            if (!r.ok) {
              setError(r.msg || t('auth.phone.error.invalid', 'Please enter a valid phone number.'))
              return
            }
            phoneToSend = r.e164
          } catch {
            setError(t('auth.phone.error.invalid', 'Please enter a valid phone number.'))
            return
          }
        }
      }
    }

    if (!passwordTrim) {
      setError(t('auth.error.missingPassword', 'Please enter your password.'))
      return
    }

    if (mode === 'signup' && nameReq) {
      const nm = String(buildName() || '').trim()
      if (!nm) {
        setError(t('auth.error.missingName', 'Please enter your name.'))
        return
      }
    }

    // No method-based blocking here because signup mode can display both identity fields.

    if (mode === 'signup' && !validatePassword(password)) {
      setError(passwordPolicyHint());
      return;
    }

    if (mode === 'signup' && consentEnabled && consentType === 'explicit' && !consentChecked) {
      setError(t('auth.error.consent_required', 'You must agree to the terms and policies to continue.'));
      return;
    }

    submitInFlightRef.current = true;
    setLoading(true);

    // A cached page or a tab left open past the nonce lifetime otherwise
    // answers `invalid_nonce` forever. One tiny same-origin call keeps the
    // form usable without a hard refresh.
    await refreshAuthNonces()

    const cfg = (window as any).DracoDeskPro || {};
    const endpoint = mode === 'login' ? 'login' : 'register';
    const nonce = mode === 'login' ? cfg.loginNonce : cfg.registerNonce;
    const url = `${cfg.restUrl}dracodesk/v1/${endpoint}`;

    try {
      const body: any = {
        password,
        n: nonce,
      };

      if (recaptchaRequiredFor(mode)) {
        const recaptchaToken = await getRecaptchaToken(mode)
        if (!recaptchaToken) {
          setError(mapAuthError('missing_recaptcha'))
          return
        }
        body.recaptcha_token = recaptchaToken
      }

      if (mode === 'login') {
        // الدخول دائماً بالبريد
        body.email = emailToSend
      } else {
        body.email = emailToSend
        if (signupAllowsPhone && (phoneToSend || phoneTrim)) {
          body.phone = phoneToSend || buildPhoneToSend()
        }
      }

      if (mode === 'login') {
        body.remember = remember;
      } else {
        const showNameField = !iface || (iface && (iface.name_field_enabled ?? 1)) || nameReq
        if (showNameField) {
          const nm = String(buildName() || '').trim()
          if (nm) body.name = nm
        }
        body.locale = cfg.locale;
        if (consentEnabled) {
          body.consent_accepted = consentType === 'explicit' ? (consentChecked ? 1 : 0) : 1;
        }
      }

      // The public login/register routes verify the action nonce in the body.
      // Sending X-WP-Nonce here adds WordPress's cookie check on top, which can
      // answer 403 rest_cookie_invalid_nonce for a customer already signed into
      // WP (stale page nonce / cached page). The action nonce is the security
      // boundary; omit the cookie header.
      const doFetch = () => fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      })

      let res = await doFetch()
      let data: any = await res.json().catch(() => null)

      const firstCode = String((data && data.error) || '')
      if (!res.ok && (firstCode === 'invalid_nonce' || firstCode === 'rest_cookie_invalid_nonce')) {
        const refreshed = await refreshAuthNonces()
        if (refreshed) {
          body.n = mode === 'login' ? cfg.loginNonce : cfg.registerNonce
          res = await doFetch()
          data = await res.json().catch(() => null)
        }
      }

      if (!res.ok || !data || !data.success) {
        const code = String(data?.error || '').trim()
        if (code === 'banned' && typeof data?.ban_message_html === 'string' && String(data.ban_message_html).trim() !== '') {
          setBannedHtml(String(data.ban_message_html))
          setError('')
        } else {
          setError(mapAuthError(code, data?.retry_after));
        }
      } else {
        setSuccess(mode === 'login' ? t('auth.success.login', 'Logged in successfully.') : t('auth.success.signup', 'Account created successfully.'));
        setPassword('');
        setConfirmPassword('');
        if (mode === 'login') {
          const token = data.token;
          // MAIN login path (email+password): a scheduled-for-deletion account
          // must be gated HERE — never allow finishLogin before the user
          // explicitly confirms the cancellation.
          if (data.deletion_pending) {
            setBannedHtml('')
            setError('')
            setSuccess('')
            setDeletionPending({
              scheduledFor: formatScheduledDate(data.deletion_scheduled_for),
              pendingToken: typeof token === 'string' ? token : '',
            })
          } else if (token && typeof token === 'string') {
            try {
              const cfg2 = (window as any).DracoDeskPro || {};
              // Best-effort nonce refresh: a single fast attempt without
              // exponential backoff. If the freshly-set auth cookie isn't
              // visible yet, the dashboard's own nonce loop (main.tsx) will
              // pick it up shortly. This avoids a ~2s delay after success.
              const nonceRes = await fetch(`${cfg2.restUrl}dracodesk/v1/nonce`, { credentials: 'include' });
              const nonceData = await nonceRes.json();
              if (nonceRes.ok && nonceData && nonceData.success && nonceData.logged_in && typeof nonceData.nonce === 'string') {
                // 11.2-لوحة: دمج الـnonce على الكائن الحي — الاستبدال كان
                // يمسح مفاتيح الجسر (i18n/portal/templates) في بعض التوقيتات.
                try {
                  const w = window as any
                  const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object')
                    ? w.DracoDeskPro as Record<string, unknown>
                    : ((w.DracoDeskPro = {}) as Record<string, unknown>);
                  live['nonce'] = String(nonceData.nonce)
                } catch (_) {}
              }
            } catch (_) {}
            finishLogin(token);
          } else {
            setTimeout(() => window.location.reload(), 500);
          }
        } else {
          const token = data.token
          if (token && typeof token === 'string') {
            try {
              const cfg2 = (window as any).DracoDeskPro || {};
              // Single best-effort nonce refresh (no backoff loop).
              const nonceRes = await fetch(`${cfg2.restUrl}dracodesk/v1/nonce`, { credentials: 'include' });
              const nonceData = await nonceRes.json();
              if (nonceRes.ok && nonceData && nonceData.success && nonceData.logged_in && typeof nonceData.nonce === 'string') {
                // 11.2-لوحة: دمج الـnonce على الكائن الحي (لا استبدال).
                try {
                  const w = window as any
                  const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object')
                    ? w.DracoDeskPro as Record<string, unknown>
                    : ((w.DracoDeskPro = {}) as Record<string, unknown>);
                  live['nonce'] = String(nonceData.nonce)
                } catch (_) {}
              }
            } catch (_) {}
            finishLogin(token)
            return
          }

          const loginBody: any = { email: emailTrim, password, n: cfg.loginNonce };

          if (recaptchaRequiredFor('login')) {
            const tok = await getRecaptchaToken('login')
            if (!tok) {
              setError(mapAuthError('missing_recaptcha'))
              setMode('login')
              return
            }
            loginBody.recaptcha_token = tok
          }
          try {
            const loginRes = await fetch(`${cfg.restUrl}dracodesk/v1/login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify(loginBody)
            });
            const loginData = await loginRes.json();
            if (loginRes.ok && loginData && loginData.success) {
              // Account scheduled for deletion → show the pending modal, do NOT
              // complete the login yet. The customer must choose to confirm.
              // (Checked first, so a pending state can never fall through to login.)
              if (loginData.deletion_pending) {
                setBannedHtml('')
                setError('')
                setDeletionPending({
                  scheduledFor: formatScheduledDate(loginData.deletion_scheduled_for),
                  pendingToken: typeof loginData.token === 'string' ? loginData.token : '',
                })
              } else if (typeof loginData.token === 'string') {
              try {
                const cfg2 = (window as any).DracoDeskPro || {};
                // Single best-effort nonce refresh (no backoff loop).
                const nonceRes = await fetch(`${cfg2.restUrl}dracodesk/v1/nonce`, { credentials: 'include' });
                const nonceData = await nonceRes.json();
                if (nonceRes.ok && nonceData && nonceData.success && nonceData.logged_in && typeof nonceData.nonce === 'string') {
                  // 11.2-لوحة: دمج الـnonce على الكائن الحي (لا استبدال).
                  try {
                    const w = window as any
                    const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object')
                      ? w.DracoDeskPro as Record<string, unknown>
                      : ((w.DracoDeskPro = {}) as Record<string, unknown>);
                    live['nonce'] = String(nonceData.nonce)
                  } catch (_) {}
                }
              } catch (_) {}
              finishLogin(loginData.token);
              } else {
                setError(mapAuthError('', loginData?.retry_after))
                setMode('login')
              }
            } else {
              const code2 = String(loginData?.error || '').trim()
              if (code2 === 'banned' && typeof loginData?.ban_message_html === 'string' && String(loginData.ban_message_html).trim() !== '') {
                setBannedHtml(String(loginData.ban_message_html))
                setError('')
              } else {
                setError(mapAuthError(code2, loginData?.retry_after))
              }
              setMode('login')
            }
          } catch (e) {
            setError(t('auth.error.network', 'Unable to connect to the server. Check your internet connection and try again.'))
            setMode('login')
          }
        }
      }
    } catch (err) {
      setError(t('auth.error.network', 'Unable to connect to the server. Check your internet connection and try again.'));
    } finally {
      submitInFlightRef.current = false;
      setLoading(false);
    }
  };

  const registrationMethod = String(authSt?.registration_method || 'email')
  // البريد الإلكتروني إجباري ومتاح دائماً
  const signupAllowPhone = registrationMethod === 'both'
  const signupEmailRequired = true
  const signupPhoneRequired = registrationMethod === 'both' ? !!authSt?.signup_phone_required : false
  const signupNameRequired = !!authSt?.signup_name_required

  // الدخول دائماً بالبريد الإلكتروني فقط
  const allowPhone = mode === 'login' ? false : signupAllowPhone

  const signupShowsBothIdentity = mode === 'signup' && signupAllowPhone
  // لا تبويب اختيار في الدخول — البريد دائماً
  const showMethodToggle = false

  const rawAuthTemplate = isPreview
    ? previewTemplateId
    : String((iface as any)?.auth_template || 'basic_registration')
  const legacyTemplateMap: Record<string, string> = {
    'default': 'basic_registration',
    'default_registration': 'basic_registration',
  }
  const authTemplate = legacyTemplateMap[rawAuthTemplate] || rawAuthTemplate
  // While a paid form may still be arriving on the add-on bundle, keep the
  // neutral loader instead of flashing Basic first (see the wait above).
  const needsPaidForm = PAID_AUTH_FORM_IDS.has(authTemplate)
  const paidFormReady = !needsPaidForm || paidWaitDone || !!getInjectedAuthTemplate('forms', authTemplate)
  const isBasicTemplate = authTemplate === 'basic_registration'
  const isCobaltTemplate = authTemplate === 'cobalt_registration'
  const isVitrineTemplate = authTemplate === 'vitrine_registration'
  const isEcomAdsTemplate = authTemplate === 'ecom_ads_registration'
  const isProductFlowTemplate = authTemplate === 'productflow_registration'
  const isPrimeGatewayTemplate = authTemplate === 'prime_gateway_registration'
  const isAuraAuthTemplate = authTemplate === 'aura_auth_registration'
  const isMercatoTemplate = authTemplate === 'mercato_registration'
  const isPrismTemplate = authTemplate === 'prism_registration'
  const showCustomAuthBackground = (isBasicTemplate || isCobaltTemplate || isVitrineTemplate || isEcomAdsTemplate || isProductFlowTemplate || isPrimeGatewayTemplate || isAuraAuthTemplate || isMercatoTemplate || isPrismTemplate)
  // 11.2-تسجيل: الأربعة الباقية تُحقن من المدفوعة، والاحتياطي الأساسي
  // (يُرى فقط لو طُلب مدفوع بلا حزمة — المعاينة بلا مدفوعة — فلا شاشة بيضاء).
  // Vitrine وPrime Gateway صارا مجانيين: مكوّناتهما مستوردة مباشرةً.
  const VitrineView: any = AuthFormVitrine
  const CobaltView: any = AuthFormCobalt
  const EcomAdsView: any = getInjectedAuthTemplate('forms', 'ecom_ads_registration') ?? AuthForm_basic
  const ProductFlowView: any = getInjectedAuthTemplate('forms', 'productflow_registration') ?? AuthForm_basic
  const PrimeGatewayView: any = AuthFormPrimeGateway
  const AuraAuthView: any = getInjectedAuthTemplate('forms', 'aura_auth_registration') ?? AuthForm_basic
  const MercatoView: any = getInjectedAuthTemplate('forms', 'mercato_registration') ?? AuthForm_basic
  const PrismView: any = getInjectedAuthTemplate('forms', 'prism_registration') ?? AuthForm_basic
  // اختيار تصميم نافذة "نسيت كلمة المرور" حسب قالب التسجيل النشط
  const ForgotPasswordComponent: any = isCobaltTemplate
    ? ForgotPasswordCobalt
    : isVitrineTemplate
      ? ForgotPasswordVitrine
      : isEcomAdsTemplate
        ? (getInjectedAuthTemplate('forgot', 'ecom_ads_registration') ?? ForgotPasswordBasic)
        : isProductFlowTemplate
          ? (getInjectedAuthTemplate('forgot', 'productflow_registration') ?? ForgotPasswordBasic)
          : isPrimeGatewayTemplate
            ? ForgotPasswordPrimeGateway
            : isAuraAuthTemplate
              ? (getInjectedAuthTemplate('forgot', 'aura_auth_registration') ?? ForgotPasswordBasic)
              : isMercatoTemplate
                ? (getInjectedAuthTemplate('forgot', 'mercato_registration') ?? ForgotPasswordBasic)
                : ForgotPasswordBasic
  // اختيار تصميم نافذة "حسابك مجدول للحذف" حسب قالب التسجيل النشط
  // (Mercato بلا نافذة خاصة — يعيد استعمال الأساسية، كما كان).
  const DeletionPendingComponent: any = isVitrineTemplate
    ? DeletionPendingVitrine
    : isEcomAdsTemplate
      ? (getInjectedAuthTemplate('deletion', 'ecom_ads_registration') ?? DeletionPending_basic)
      : isProductFlowTemplate
        ? (getInjectedAuthTemplate('deletion', 'productflow_registration') ?? DeletionPending_basic)
        : isPrimeGatewayTemplate
          ? DeletionPendingPrimeGateway
          : isAuraAuthTemplate
            ? (getInjectedAuthTemplate('deletion', 'aura_auth_registration') ?? DeletionPending_basic)
            : DeletionPending_basic
  // اختيار هوية نافذة موافقة Google حسب قالب التسجيل النشط — بيانات ألوان
  // فقط، فسلوك النافذة واحد في GoogleConsentModal.tsx لكل القوالب.
  const googleConsentTheme = getGoogleConsentTheme(authTemplate)
  const closeGoogleConsentModal = () => {
    setGoogleConsentModalOpen(false)
    setPendingGoogleToken(null)
    setConsentChecked(false)
  }
  const runtimeTemplateCustomizations = (((window as any).DracoDeskPro || {}).templateCustomizations && typeof ((window as any).DracoDeskPro || {}).templateCustomizations === 'object'
    ? (((window as any).DracoDeskPro || {}).templateCustomizations as Record<string, unknown>)
    : {})
  const vitrineCustomization = isVitrineTemplate
    ? normalizeVitrineCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.vitrine_registration)
    : undefined
  const cobaltCustomization = isCobaltTemplate
    ? normalizeCobaltCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.cobalt_registration)
    : undefined
  const ecomAdsCustomization = isEcomAdsTemplate
    ? normalizeEcomAdsCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.ecom_ads_registration)
    : undefined
  const productFlowCustomization = isProductFlowTemplate
    ? normalizeProductFlowCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.product_flow_registration)
    : undefined
  const mercatoCustomization = isMercatoTemplate
    ? normalizeMercatoCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.mercato_registration)
    : undefined
  const basicCustomization = isBasicTemplate
    ? normalizeBasicCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.basic_registration)
    : undefined

  // Theme-only customizations for simple templates
  const getThemeOnlyCustomization = (templateId: string) => {
    const preview = previewOptions?.templateCustomizationOverride
    if (preview) return normalizeThemeOnlyCustomization(preview)
    return normalizeThemeOnlyCustomization(runtimeTemplateCustomizations[templateId])
  }
  const primeGatewayCustomization = isPrimeGatewayTemplate
    ? normalizePrimeGatewayCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.prime_gateway_registration)
    : undefined

  const auraAuthCustomization = isAuraAuthTemplate
    ? normalizeAuraAuthCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.aura_auth_registration)
    : undefined

  const prismCustomization = isPrismTemplate
    ? normalizePrismCustomization(previewOptions?.templateCustomizationOverride ?? runtimeTemplateCustomizations.prism_registration)
    : undefined

  // Prism keeps the forgot-password step inside the registration card (the
  // product showcase stays visible) instead of opening the global modal. The
  // object is shared with the modal path below so the two can never drift.
  const forgotPasswordBack = () => {
    if (forgotPasswordStep === 'reset') {
      setForgotPasswordStep('code')
    } else {
      setForgotPasswordStep('email')
      setForgotPasswordCode('')
    }
    setForgotPasswordResetToken('')
    setForgotPasswordNewPassword('')
    setForgotPasswordConfirmPassword('')
    setForgotPasswordError('')
    setForgotPasswordNotice('')
  }
  const forgotPasswordModalProps = {
    open: forgotPasswordOpen,
    loading: forgotPasswordLoading,
    step: forgotPasswordStep,
    email: forgotPasswordEmail,
    codeValue: forgotPasswordCode,
    codeLength: forgotPasswordCodeLength,
    codeType: forgotPasswordCodeType,
    password: forgotPasswordNewPassword,
    confirmPassword: forgotPasswordConfirmPassword,
    error: forgotPasswordError,
    notice: forgotPasswordNotice,
    passwordPolicy: iface?.password_policy,
    passwordCustomMinLength: iface?.password_custom_min_length,
    passwordRequireNumbers: iface?.password_require_numbers,
    passwordRequireLetters: iface?.password_require_letters,
    passwordRequireSymbols: iface?.password_require_symbols,
    passwordRequireMixedCase: iface?.password_require_mixed_case,
    onClose: closeForgotPassword,
    onEmailChange: setForgotPasswordEmail,
    onCodeValueChange: setForgotPasswordCode,
    onPasswordChange: setForgotPasswordNewPassword,
    onConfirmPasswordChange: setForgotPasswordConfirmPassword,
    onSubmitEmail: requestForgotPasswordCode,
    onSubmitCode: verifyForgotPasswordCode,
    onSubmitReset: submitForgotPasswordReset,
    onBackToEmail: forgotPasswordBack,
    onResendCode: requestForgotPasswordCode,
  }

  const vitrineEditorPreview = previewOptions?.editorPreview

  const recaptchaNode = iface && recaptchaRequired() && (iface.recaptcha_type || 'v2') === 'v2' && recaptchaActiveSiteKey() !== '' ? (
    <div className="dd-flex dd-justify-center dd-pt-1">
      <div
        ref={recaptchaContainerRef}
      />
    </div>
  ) : null

  const consentEnabled = !!(authSt?.consent_enabled)
  const consentType = consentEnabled ? (authSt?.consent_type || 'explicit') : null
  const consentPolicyType = consentEnabled ? (authSt?.consent_policy_type || 'both') : null
  const consentTermsUrl = String(authSt?.consent_terms_url || '')
  const consentPrivacyUrl = String(authSt?.consent_privacy_url || '')
  const consentAgreementKey = String(authSt?.consent_agreement_text || 'by_registering_you_agree')

  const consentAgreementPrefix = t(`auth.consent.agreement.${consentAgreementKey}`)
  const consentTermsLink = (consentPolicyType === 'terms' || consentPolicyType === 'both') && consentTermsUrl
  const consentPrivacyLink = (consentPolicyType === 'privacy' || consentPolicyType === 'both') && consentPrivacyUrl

  // 9.6: تأشيرُ الزائر على الموافقة يُنهي ما بدأه زر Google — فيُعاد إرسال الرمز
  // المحفوظ فوراً بدل أن يضطره إلى الضغط على الزر مرة ثانية. و`skipGuard`
  // ضروري لأن `consentChecked` في هذه اللحظة ما زال false داخل الإغلاق.
  const toggleConsent = (next?: boolean) => {
    const value = typeof next === 'boolean' ? next : !consentChecked
    setConsentChecked(value)
    const token = pendingGoogleToken
    if (value && token) {
      setPendingGoogleToken(null)
      setError('')
      handleGoogleCredential(token, true, value)
    }
  }

// 9.6: نص الموافقة نفسه مصدر واحد، لكن يُعرض في مكان واحد فقط في كل لحظة:
  // داخل النموذج عند التسجيل، أو داخل النافذة عند Google. والقوالب تستخدم <form>
  // واحداً للتبويبين وتعرض {consentNode} بلا شرط على mode، فلو وسّعنا بوابة
  // العقدة نفسها لتشمل النافذة لظهر مربعان معاً — واحد خلف النافذة. لذلك نُبقي
  // البوابة عند 'signup' ونصنع نسخة النافذة من نفس الدالة.
  const renderConsentNode = () => (
    <div className="dd-w-full">
      {consentType === 'explicit' ? (
        <label className={`dd-flex dd-items-start dd-gap-3 dd-cursor-pointer dd-select-none dd-group dd-rounded-lg dd-p-1 -dd-m-1 ${googleConsentTheme.focusRing}`}>
          <div
            className={`dd-w-5 dd-h-5 dd-rounded dd-border-2 dd-flex dd-items-center dd-justify-center dd-transition-all dd-shadow-sm dd-shrink-0 dd-mt-0.5 ${
              consentChecked
                ? `${googleConsentTheme.accentBg} ${googleConsentTheme.accentBorder}`
                : `${googleConsentTheme.checkboxIdleBorder} ${googleConsentTheme.checkboxIdleBg} ${googleConsentTheme.checkboxIdleHoverBorder}`
            }`}
            onClick={(e) => { e.preventDefault(); toggleConsent() }}
          >
            {consentChecked && (
              <svg className="dd-w-3 dd-h-3 dd-text-white" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2.5 6L5 8.5L9.5 3.5" />
              </svg>
            )}
          </div>
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => toggleConsent(e.target.checked)}
            className="dd-sr-only"
          />
          <span className="dd-text-sm dd-text-gray-600 dd-leading-relaxed">
            {consentAgreementPrefix}
            {consentTermsLink && (
              <> <a href={consentTermsUrl} className={`dd-underline dd-font-semibold ${googleConsentTheme.linkColor} ${googleConsentTheme.linkHoverColor}`} target="_blank" rel="noopener noreferrer">{t('auth.consent.terms', 'Terms & Conditions')}</a></>
            )}
            {consentTermsLink && consentPrivacyLink && (
              <> {t('auth.consent.and', 'and')}</>
            )}
            {consentPrivacyLink && (
              <><a href={consentPrivacyUrl} className={`dd-underline dd-font-semibold ${googleConsentTheme.linkColor} ${googleConsentTheme.linkHoverColor}`} target="_blank" rel="noopener noreferrer">{t('auth.consent.privacy', 'Privacy Policy')}</a></>
            )}
          </span>
        </label>
      ) : (
        <p className="dd-text-sm dd-text-gray-500 dd-leading-relaxed">
          {consentAgreementPrefix}
          {consentTermsLink && (
            <> <a href={consentTermsUrl} className={`dd-underline dd-font-semibold ${googleConsentTheme.linkColor} ${googleConsentTheme.linkHoverColor}`} target="_blank" rel="noopener noreferrer">{t('auth.consent.terms', 'Terms & Conditions')}</a></>
          )}
          {consentTermsLink && consentPrivacyLink && (
            <> {t('auth.consent.and', 'and')}</>
          )}
          {consentPrivacyLink && (
            <><a href={consentPrivacyUrl} className={`dd-underline dd-font-semibold ${googleConsentTheme.linkColor} ${googleConsentTheme.linkHoverColor}`} target="_blank" rel="noopener noreferrer">{t('auth.consent.privacy', 'Privacy Policy')}</a></>
          )}
        </p>
      )}
    </div>
  )
  // نموذج التسجيل: واحدة على حالها. نافذة Google: نسخة من نفس الدالة، لا
  // نسخة ثانية من النص. لا تُعرضان معاً أبداً.
  // الفتح لا يقيّد التبويب: زر Google موجود في التبويبين، فأيّهما كان قد يفتح
// النافذة فوق نموذج مسجَّل أصلاً. لذا نُخفي نسخة النموذج أثناء فتح النافذة
// وإلا ظهر مربعان يتشاركان حالة واحدة، press أحدهما يمسح أثر الآخر بصرياً.
  const consentNode: React.ReactNode = consentEnabled && mode === 'signup' && !googleConsentModalOpen ? renderConsentNode() : null
  const googleConsentNode: React.ReactNode = consentEnabled && googleConsentModalOpen ? renderConsentNode() : null

  const googleSignInNode: React.ReactNode = googleAuthEnabled && !googleBlockingReason && googleClientId ? (
    <div className="dd-w-full dd-space-y-4">
      <GoogleSignInButton
        enabled={true}
        clientId={googleClientId}
        onCredential={handleGoogleCredential}
        loading={googleAuthLoading}
        dir={uiDir}
        locale={getUiLang()}
        variant="compact"
      />
      <GoogleDivider dir={uiDir} />
    </div>
  ) : null

  const onPhoneChange = (rawValue: string) => {
    setBannedHtml('')
    const raw = String(rawValue || '')
    const mode2 = iface?.phone_country_mode || 'none'
    if (mode2 === 'list') setPhone(raw.replace(/\D+/g, ''))
    else setPhone(normalizeNoneInput(raw))
  }

  // Build CSS variables for theme-only templates using type-safe helper
  const buildThemeCssVars = (templateId: string, customization: ReturnType<typeof normalizeThemeOnlyCustomization> | undefined) => {
    return toCssVars(customization, getTemplateThemeDefaults(templateId))
  }

  let content: React.ReactNode

  if (ifaceLoading || authStLoading || !paidFormReady) {
    content = (
      <div className="dd-min-h-screen dd-w-full dd-flex dd-items-center dd-justify-center" style={{ direction: uiDir }}>
        <div className="dd-w-full dd-max-w-[520px] dd-p-8">
          <div className="dd-bg-white/80 dd-backdrop-blur dd-rounded-3xl dd-border dd-border-white/60 dd-shadow-xl dd-p-8 dd-text-center">
            <div className="dd-w-10 dd-h-10 dd-rounded-full dd-border-2 dd-border-indigo-300 dd-border-t-indigo-600 dd-animate-spin dd-mx-auto" />
            <div className="dd-mt-4 dd-text-gray-700 dd-font-bold">{t('common.loading', 'Loading...')}</div>
          </div>
        </div>
      </div>
    )
  } else if (isBasicTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <AuthForm_basic
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}

          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          phoneLiveError={phoneLiveError}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
        />
      </div>
    )
  } else if (isCobaltTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <CobaltView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}
          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}
          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}
          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}
          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}
          phoneLiveError={phoneLiveError}
          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}
          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}
          phone={phone}
          onPhoneChange={onPhoneChange}
          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}
          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}
          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={cobaltCustomization}
        />
      </div>
    )
  } else if (isPrimeGatewayTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <PrimeGatewayView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}

          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          phoneLiveError={phoneLiveError}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={primeGatewayCustomization}
        />
      </div>
    )
  // 11.2-تسجيل (ق11-6): فرع midnight_gateway محذوف مع قالبه — القالب غير
  // معروض في المكتبة ولا مسجّل ولا محرَّر (كود ميت).
  } else if (isAuraAuthTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <AuraAuthView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}

          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          phoneLiveError={phoneLiveError}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={auraAuthCustomization}
        />
      </div>
    )
  } else if (isMercatoTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <MercatoView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess('') }}

          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          phoneLiveError={phoneLiveError}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={mercatoCustomization}
          editorPreview={previewOptions?.editorPreview}
        />
      </div>
    )
  } else if (isPrismTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <PrismView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}

          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          phoneLiveError={phoneLiveError}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={prismCustomization}
          forgotPasswordOpen={forgotPasswordOpen}
          forgotPasswordProps={forgotPasswordModalProps}
          previewMode={isPreview}
        />
      </div>
    )
  } else if (isVitrineTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <VitrineView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}
          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}

          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}

          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}

          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}

          phoneLiveError={phoneLiveError}
          phoneNoneTargetCountry={noneTargetCountry as any}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}

          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}

          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}

          phone={phone}
          onPhoneChange={onPhoneChange}


          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}

          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}

          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          customization={vitrineCustomization}
          editorPreview={vitrineEditorPreview}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
        />
      </div>
    )
  } else if (isEcomAdsTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <EcomAdsView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}
          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}
          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}
          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}
          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}
          phoneLiveError={phoneLiveError}
          noneTargetCountry={noneTargetCountry}
          phoneNoneTargetDial={iface?.phone_none_target_dial || noneTargetCountry?.dial || '+1'}
          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}
          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}
          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}
          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}
          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          customization={ecomAdsCustomization}
          editorPreview={vitrineEditorPreview}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
        />
      </div>
    )
  } else if (isProductFlowTemplate) {
    content = (
      <div className="dd-min-h-screen dd-w-full" style={{ direction: uiDir }}>
        <ProductFlowView
          mode={mode}
          setMode={(m: AuthMode) => { setMode(m); setError(''); setSuccess(''); }}
          method={method}
          setMethod={(m: InputMethod) => { setBannedHtml(''); setMethod(m) }}
          showMethodToggle={showMethodToggle}
          signupShowsBothIdentity={signupShowsBothIdentity}
          signupEmailRequired={signupEmailRequired}
          signupPhoneRequired={signupPhoneRequired}
          signupNameRequired={signupNameRequired}
          nameFieldEnabled={!iface || Boolean(iface?.name_field_enabled ?? 1)}
          nameFieldMode={(iface?.name_field_mode || 'full') as any}
          phoneCountryMode={(iface?.phone_country_mode || 'none') as any}
          enabledCountries={enabledCountries as any}
          selectedCountry={selectedCountry as any}
          phoneCountryIso={phoneCountryIso}
          setPhoneCountryIso={setPhoneCountryIso}
          phoneCountryDial={phoneCountryDial}
          setPhoneCountryDial={setPhoneCountryDial}
          countryOpen={countryOpen}
          setCountryOpen={setCountryOpen}
          countrySearch={countrySearch}
          setCountrySearch={setCountrySearch}
          countryDropdownRef={countryDropdownRef}

          phoneLiveError={phoneLiveError}
          noneTargetCountry={noneTargetCountry}
          noneTargetDial={iface?.phone_none_target_dial || '+1'}
          name={name}
          setName={setName}
          firstName={firstName}
          setFirstName={setFirstName}
          fatherName={fatherName}
          setFatherName={setFatherName}
          lastName={lastName}
          setLastName={setLastName}
          email={email}
          setEmail={(v: string) => { setBannedHtml(''); setEmail(v) }}
          phone={phone}
          onPhoneChange={onPhoneChange}

          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          passwordRequirements={signupPasswordRequirements}
          passwordPolicyHint={signupPasswordHint}
          remember={remember}
          setRemember={setRemember}
          loading={loading}
          error={error}
          success={success}
          bannedHtml={bannedHtml}
          recaptchaNode={recaptchaNode}
          consentNode={consentNode}
          googleSignInNode={googleSignInNode}
          showBackground={showCustomAuthBackground}
          onForgotPassword={openForgotPassword}
          onSubmit={submit}
          customization={productFlowCustomization}
          editorPreview={vitrineEditorPreview}
        />
      </div>
    )
  } else {
    content = (
      <div className="dd-min-h-screen dd-w-full dd-bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] dd-from-indigo-100 dd-via-purple-50 dd-to-white dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6" style={{ direction: uiDir }}>
      
      {/* Main Card Container */}
      <div className="dd-bg-white dd-w-full dd-max-w-[500px] sm:dd-max-w-[520px] dd-rounded-3xl dd-shadow-2xl dd-shadow-indigo-100 dd-overflow-hidden dd-border dd-border-white/50 dd-backdrop-blur-sm dd-relative dd-flex dd-flex-col">
        
        {/* Decorative Top Gradient */}
        <div className="dd-h-2 dd-w-full dd-bg-gradient-to-r dd-from-indigo-500 dd-via-purple-500 dd-to-pink-500"></div>

        <div className="dd-p-6 sm:dd-p-10 dd-flex-1 dd-flex dd-flex-col">
          
          {/* Header */}
          <div className="dd-text-center dd-mb-10">
            <h1 className="dd-text-3xl dd-font-extrabold dd-text-gray-900 dd-mb-2">
              {mode === 'login' ? t('auth.header.welcomeBack', 'Welcome back') : t('common.create_new_account', 'Create a new account')}
            </h1>
            <p className="dd-text-gray-500">
              {mode === 'login' 
                ? t('auth.header.loginDescription', 'Please enter your details to access your account')
                : t('auth.header.signupDescription', 'Join us today and start your digital journey')}
            </p>
          </div>

          {/* Login/Signup Tabs */}
          <div className="dd-tabs dd-bg-gray-100/80 dd-p-1.5 dd-rounded-xl dd-flex dd-mb-8 dd-relative">
            <button
              onClick={() => { setMode('login'); setError(''); setSuccess(''); }}
              className={`dd-flex-1 dd-py-2.5 dd-text-sm dd-font-bold dd-rounded-lg dd-transition-all dd-duration-300 focus:dd-outline-none focus:dd-ring-0 focus-visible:dd-outline-none focus-visible:dd-ring-0 ${
                mode === 'login' 
                  ? 'dd-bg-white dd-text-indigo-600 dd-shadow-sm' 
                  : 'dd-text-gray-500 hover:dd-text-gray-700'
              }`}
            >
              {t('common.sign_in', 'Login')}
            </button>
            <button
              onClick={() => { setMode('signup'); setError(''); setSuccess(''); }}
              className={`dd-flex-1 dd-py-2.5 dd-text-sm dd-font-bold dd-rounded-lg dd-transition-all dd-duration-300 focus:dd-outline-none focus:dd-ring-0 focus-visible:dd-outline-none focus-visible:dd-ring-0 ${
                mode === 'signup' 
                  ? 'dd-bg-white dd-text-indigo-600 dd-shadow-sm' 
                  : 'dd-text-gray-500 hover:dd-text-gray-700'
              }`}
            >
              {t('auth.tab.signup', 'Sign up')}
            </button>
          </div>

          {/* Google Sign In */}
          {googleAuthEnabled && !googleBlockingReason && googleClientId && (
            <div className="dd-mb-6">
              <GoogleSignInButton
                enabled={true}
                clientId={googleClientId}
                onCredential={handleGoogleCredential}
                loading={googleAuthLoading}
                dir={uiDir}
                locale={getUiLang()}
              />
              <GoogleDivider dir={uiDir} />
            </div>
          )}

          <form className="dd-space-y-6" onSubmit={submit}>
            
            {/* Name Input (Signup Only) */}
            {mode === 'signup' && (!iface || Boolean(iface?.name_field_enabled ?? 1) || signupNameRequired) && (
              <div className="dd-animate-in dd-fade-in dd-slide-in-from-bottom-4 dd-duration-500">
                {(iface?.name_field_mode || 'full') === 'full' ? (
                  <CustomInput 
                    label={signupNameRequired ? t('common.full_name', 'Full name') : t('auth.name.full.optional', 'Full name (optional)')} 
                    type="text" 
                    placeholder={t('auth.name.full.placeholder', 'Example: John Doe')}
                    icon={User} 
                    value={name}
                    onChange={(e: any) => setName(e.target.value)}
                    dir={uiDir}
                  />
                ) : (iface?.name_field_mode === 'first_last' ? (
                  <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 dd-gap-4">
                    <CustomInput 
                      label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')} 
                      type="text" 
                      placeholder={t('auth.name.first.placeholder', 'Example: John')}
                      icon={User} 
                      value={firstName}
                      onChange={(e: any) => setFirstName(e.target.value)}
                      dir={uiDir}
                    />
                    <CustomInput 
                      label={signupNameRequired ? t('common.last_name', 'Last name') : t('auth.name.last.optional', 'Last name (optional)')} 
                      type="text" 
                      placeholder={t('auth.name.last.placeholder', 'Example: Doe')}
                      icon={User} 
                      value={lastName}
                      onChange={(e: any) => setLastName(e.target.value)}
                      dir={uiDir}
                    />
                  </div>
                ) : (
                  <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-3 dd-gap-4">
                    <CustomInput 
                      label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')} 
                      type="text" 
                      placeholder={t('auth.name.first.placeholder', 'Example: John')}
                      icon={User} 
                      value={firstName}
                      onChange={(e: any) => setFirstName(e.target.value)}
                      dir={uiDir}
                    />
                    <CustomInput 
                      label={signupNameRequired ? t('auth.prism.name.father', "Father's name") : t('auth.name.father.optional', "Father's name (optional)")} 
                      type="text" 
                      placeholder={t('auth.name.father.placeholder', 'Example: Michael')}
                      icon={User} 
                      value={fatherName}
                      onChange={(e: any) => setFatherName(e.target.value)}
                      dir={uiDir}
                    />
                    <CustomInput 
                      label={signupNameRequired ? t('common.last_name', 'Last name') : t('auth.name.last.optional', 'Last name (optional)')} 
                      type="text" 
                      placeholder={t('auth.name.last.placeholder', 'Example: Doe')}
                      icon={User} 
                      value={lastName}
                      onChange={(e: any) => setLastName(e.target.value)}
                      dir={uiDir}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Method Toggle (Email/Phone) */}
            {showMethodToggle ? (
              <div className="dd-flex dd-gap-4">
                <label className={`dd-flex-1 dd-cursor-pointer dd-border dd-rounded-xl dd-p-4 sm:dd-p-3 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-transition-all ${method === 'email' ? 'dd-border-purple-500 dd-bg-purple-50 dd-text-purple-700' : 'dd-border-gray-200 hover:dd-border-gray-300'}`}>
                  <input type="radio" name="method" className="dd-hidden" checked={method === 'email'} onChange={() => { setBannedHtml(''); setMethod('email') }} />
                  <Mail size={18} />
                  <span className="dd-text-sm dd-font-bold">{t('common.email', 'Email')}</span>
                </label>
                <label className={`dd-flex-1 dd-cursor-pointer dd-border dd-rounded-xl dd-p-4 sm:dd-p-3 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-transition-all ${method === 'phone' ? 'dd-border-purple-500 dd-bg-purple-50 dd-text-purple-700' : 'dd-border-gray-200 hover:dd-border-gray-300'}`}>
                  <input type="radio" name="method" className="dd-hidden" checked={method === 'phone'} onChange={() => { setBannedHtml(''); setMethod('phone') }} />
                  <Smartphone size={18} />
                  <span className="dd-text-sm dd-font-bold">{t('common.phone', 'Phone')}</span>
                </label>
              </div>
            ) : null}

            {/* Identity Inputs */}
            <div className="dd-space-y-6">
              {signupShowsBothIdentity ? (
                <>
                  <CustomInput
                    label={signupEmailRequired ? t('common.email', 'Email') : t('auth.identity.email.optional', 'Email (optional)')}
                    type="email"
                    placeholder="name@company.com"
                    icon={Mail}
                    value={email}
                    onChange={(e: any) => {
                      setBannedHtml('')
                      setEmail(e.target.value)
                    }}
                    dir="ltr"
                  />

                  {iface?.phone_country_mode === 'list' ? (
                    <div className="dd-animate-in dd-fade-in dd-zoom-in-95 dd-duration-300">
                      <div className="dd-space-y-2">
                        <label className="dd-text-sm dd-font-bold dd-text-gray-700 dd-block">{signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)')}</label>
                        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[160px_1fr] dd-gap-3">
                          <div className="dd-relative" ref={countryDropdownRef}>
                            <button
                              type="button"
                              onClick={() => setCountryOpen((x) => !x)}
                              className="dd-block dd-w-full dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-py-3.5 dd-px-4 dd-text-gray-900 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 dd-transition-all dd-duration-200 dd-font-medium dd-text-right"
                            >
                              {selectedCountry ? (
                                <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                                  <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                                    <CountryFlag iso={selectedCountry.iso} />
                                    <span className="dd-truncate">{selectedCountry.name}</span>
                                  </span>
                                  <span className="dd-text-xs dd-text-gray-500">{selectedCountry.dial}</span>
                                </span>
                              ) : (
                                <span>{t('auth.country.select', 'Select country')}</span>
                              )}
                            </button>

                            {countryOpen ? (
                              <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[320px] sm:dd-w-[360px] dd-max-w-[80vw] dd-border dd-border-gray-200 dd-rounded-2xl dd-shadow-xl dd-overflow-hidden" style={{ background: '#ffffff' }}>
                                <div className="dd-p-3 dd-border-b dd-border-gray-100">
                                  <input
                                    value={countrySearch}
                                    onChange={(e) => setCountrySearch(e.target.value)}
                                    className="dd-w-full dd-border dd-border-gray-200 dd-rounded-xl dd-p-3 dd-text-sm dd-font-bold"
                                    style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none', background: '#f9fafb', color: '#111827', WebkitTextFillColor: '#111827' }}
                                    placeholder={t('auth.country.searchPlaceholder', 'Search by name, code, or dial...')}
                                    autoFocus
                                  />
                                </div>
                                <div className="dd-max-h-72 dd-overflow-auto">
                                  {enabledCountries
                                    .filter((c) => {
                                      const q = String(countrySearch || '').trim().toLowerCase()
                                      if (!q) return true
                                      return c.name.toLowerCase().includes(q) || c.iso.toLowerCase().includes(q) || c.dial.toLowerCase().includes(q)
                                    })
                                    .slice(0, 250)
                                    .map((c) => {
                                      const active = String(phoneCountryIso || '').toUpperCase() === c.iso
                                      return (
                                        <button
                                          key={c.iso}
                                          type="button"
                                          onClick={() => {
                                            setPhoneCountryIso(c.iso)
                                            setPhoneCountryDial(c.dial)
                                            setCountryOpen(false)
                                          }}
                                          onMouseEnter={() => setHoveredCountry(c.iso)}
                                          onMouseLeave={() => setHoveredCountry(null)}
                                          className="dd-w-full dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-4 dd-py-3 dd-text-sm dd-font-bold dd-border-b dd-border-gray-50"
                                          style={{
                                            appearance: 'none',
                                            WebkitAppearance: 'none',
                                            backgroundImage: 'none',
                                            background: active ? '#eef2ff' : (hoveredCountry === c.iso ? '#f9fafb' : 'transparent'),
                                            color: active ? '#4338ca' : '#374151',
                                          }}
                                        >
                                          <span className="dd-flex dd-items-center dd-gap-2 dd-truncate" style={{ color: 'inherit' }}>
                                            <CountryFlag iso={c.iso} />
                                            <span className="dd-truncate">{c.name}</span>
                                          </span>
                                          <span className="dd-flex dd-items-center dd-gap-2">
                                            <span className="dd-text-xs" style={{ color: '#9ca3af' }}>{c.iso}</span>
                                            <span className="dd-text-xs" style={{ color: '#6b7280' }}>{c.dial}</span>
                                          </span>
                                        </button>
                                      )
                                    })}
                                </div>
                              </div>
                            ) : null}
                          </div>

                          <div className="dd-relative dd-group">
                            <div className="dd-absolute dd-inset-y-0 dd-right-0 dd-pr-4 dd-flex dd-items-center dd-pointer-events-none">
                              <Smartphone className="dd-h-5 dd-w-5 dd-text-gray-400 group-focus-within:dd-text-gray-500 dd-transition-colors" />
                            </div>
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => {
                                setBannedHtml('')
                                const raw = String(e.target.value || '')
                                const mode2 = iface?.phone_country_mode || 'none'
                                if (mode2 === 'list') setPhone(raw.replace(/\D+/g, ''))
                                else setPhone(normalizeNoneInput(raw))
                              }}
                              className="dd-block dd-w-full dd-pr-16 dd-pl-14 dd-py-3.5 dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-text-gray-900 dd-text-right dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-transition-all dd-duration-200 dd-font-medium dd-text-base"
                              placeholder={t('auth.phone.placeholder.local', 'Example: 5xxxxxxxx')}
                              autoComplete="off"
                            />
                          </div>
                        </div>
                        {phoneLiveError ? <div className="dd-text-xs dd-font-bold dd-text-rose-600">{phoneLiveError}</div> : null}
                      </div>
                    </div>
                  ) : (
                    <div className="dd-animate-in dd-fade-in dd-zoom-in-95 dd-duration-300">
                      <label className="dd-text-sm dd-font-bold dd-text-gray-700 dd-block">{signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)')}</label>
                      <div className="dd-flex dd-items-stretch dd-gap-0 dd-border dd-border-gray-200 dd-rounded-xl dd-mt-1" style={{ background: '#f9fafb' }}>
                        <span className="dd-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-3.5 dd-whitespace-nowrap dd-select-none dd-border-r dd-border-gray-200" style={{ fontSize: '14px' }}>
                          <CountryFlag iso={noneTargetCountry.iso} />
                          <span className="dd-font-semibold dd-text-gray-500" style={{ fontSize: '14px' }}>{iface?.phone_none_target_dial || '+1'}</span>
                        </span>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => {
                            setBannedHtml('')
                            const raw = String(e.target.value || '')
                            setPhone(normalizeNoneInput(raw))
                          }}
                          className="dd-flex-1 dd-border-none dd-bg-transparent dd-py-3.5 dd-px-3 dd-text-gray-900 dd-text-right dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 dd-font-medium dd-text-base"
                          placeholder={getLocalPhonePlaceholder(String(iface?.phone_none_target_country || 'US'))}
                          autoComplete="off"
                          dir="ltr"
                        />
                      </div>
                      <p className="dd-text-xs dd-text-gray-400 dd-font-medium dd-mt-1">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry.name}</p>
                      {phoneLiveError ? <div className="dd-text-xs dd-font-bold dd-text-rose-600 dd-mt-1">{phoneLiveError}</div> : null}
                    </div>
                  )}
                </>
              ) : (
                <div className="dd-animate-in dd-fade-in dd-zoom-in-95 dd-duration-300">
                  {method === 'phone' && iface?.phone_country_mode === 'list' ? (
                    <div className="dd-space-y-2">
                      <label className="dd-text-sm dd-font-bold dd-text-gray-700 dd-block">{t('common.phone_number', 'Phone number')}</label>
                      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[160px_1fr] dd-gap-3">
                        <div className="dd-relative" ref={countryDropdownRef}>
                          <button
                            type="button"
                            onClick={() => setCountryOpen((x) => !x)}
                            className="dd-block dd-w-full dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-py-3.5 dd-px-4 dd-text-gray-900 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 dd-transition-all dd-duration-200 dd-font-medium dd-text-right"
                          >
                            {selectedCountry ? (
                              <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                                <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                                  <CountryFlag iso={selectedCountry.iso} />
                                  <span className="dd-truncate">{selectedCountry.name}</span>
                                </span>
                                <span className="dd-text-xs dd-text-gray-500">{selectedCountry.dial}</span>
                              </span>
                            ) : (
                              <span>{t('auth.country.select', 'Select country')}</span>
                            )}
                          </button>

                          {countryOpen ? (
                            <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[320px] sm:dd-w-[360px] dd-max-w-[80vw] dd-border dd-border-gray-200 dd-rounded-2xl dd-shadow-xl dd-overflow-hidden" style={{ background: '#ffffff' }}>
                              <div className="dd-p-3 dd-border-b dd-border-gray-100">
                                <input
                                  value={countrySearch}
                                  onChange={(e) => setCountrySearch(e.target.value)}
                                  className="dd-w-full dd-border dd-border-gray-200 dd-rounded-xl dd-p-3 dd-text-sm dd-font-bold"
                                  style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none', background: '#f9fafb', color: '#111827', WebkitTextFillColor: '#111827' }}
                                  placeholder={t('auth.country.searchPlaceholder', 'Search by name, code, or dial...')}
                                  autoFocus
                                />
                              </div>
                              <div className="dd-max-h-72 dd-overflow-auto">
                                {enabledCountries
                                  .filter((c) => {
                                    const q = String(countrySearch || '').trim().toLowerCase()
                                    if (!q) return true
                                    return c.name.toLowerCase().includes(q) || c.iso.toLowerCase().includes(q) || c.dial.toLowerCase().includes(q)
                                  })
                                  .slice(0, 250)
                                  .map((c) => {
                                    const active = String(phoneCountryIso || '').toUpperCase() === c.iso
                                    return (
                                      <button
                                        key={c.iso}
                                        type="button"
                                        onClick={() => {
                                          setPhoneCountryIso(c.iso)
                                          setPhoneCountryDial(c.dial)
                                          setCountryOpen(false)
                                        }}
                                        onMouseEnter={() => setHoveredCountry(c.iso)}
                                        onMouseLeave={() => setHoveredCountry(null)}
                                        className="dd-w-full dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-4 dd-py-3 dd-text-sm dd-font-bold dd-border-b dd-border-gray-50"
                                        style={{
                                          appearance: 'none',
                                          WebkitAppearance: 'none',
                                          backgroundImage: 'none',
                                          background: active ? '#eef2ff' : (hoveredCountry === c.iso ? '#f9fafb' : 'transparent'),
                                          color: active ? '#4338ca' : '#374151',
                                        }}
                                      >
                                        <span className="dd-flex dd-items-center dd-gap-2 dd-truncate" style={{ color: 'inherit' }}>
                                          <CountryFlag iso={c.iso} />
                                          <span className="dd-truncate">{c.name}</span>
                                        </span>
                                        <span className="dd-flex dd-items-center dd-gap-2">
                                          <span className="dd-text-xs" style={{ color: '#9ca3af' }}>{c.iso}</span>
                                          <span className="dd-text-xs" style={{ color: '#6b7280' }}>{c.dial}</span>
                                        </span>
                                      </button>
                                    )
                                  })}
                              </div>
                            </div>
                          ) : null}
                        </div>

                        <div className="dd-relative dd-group">
                          <div className="dd-absolute dd-inset-y-0 dd-right-0 dd-pr-4 dd-flex dd-items-center dd-pointer-events-none">
                            <Smartphone className="dd-h-5 dd-w-5 dd-text-gray-400 group-focus-within:dd-text-gray-500 dd-transition-colors" />
                          </div>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => {
                              setBannedHtml('')
                              const raw = String(e.target.value || '')
                              const mode2 = iface?.phone_country_mode || 'none'
                              if (mode2 === 'list') setPhone(raw.replace(/\D+/g, ''))
                              else setPhone(normalizeNoneInput(raw))
                            }}
                            className="dd-block dd-w-full dd-pr-16 dd-pl-14 dd-py-3.5 dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-text-gray-900 dd-text-right dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 focus:dd-border-gray-300 focus-visible:dd-outline-none focus-visible:dd-ring-0 dd-transition-all dd-duration-200 dd-font-medium dd-text-base"
                            placeholder={t('auth.phone.placeholder.local', 'Example: 5xxxxxxxx')}
                            autoComplete="off"
                          />
                        </div>
                      </div>
                      {phoneLiveError ? <div className="dd-text-xs dd-font-bold dd-text-rose-600">{phoneLiveError}</div> : null}
                    </div>
                  ) : method === 'email' ? (
                    <CustomInput
                      label={t('common.email', 'Email')}
                      type="email"
                      placeholder="name@company.com"
                      icon={Mail}
                      value={email}
                      onChange={(e: any) => { setBannedHtml(''); setEmail(e.target.value) }}
                      dir="ltr"
                    />
                  ) : (
                    <div>
                      <label className="dd-text-sm dd-font-bold dd-text-gray-700 dd-block">{t('common.phone_number', 'Phone number')}</label>
                      <div className="dd-flex dd-items-stretch dd-gap-0 dd-border dd-border-gray-200 dd-rounded-xl dd-mt-1" style={{ background: '#f9fafb' }}>
                        <span className="dd-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-3.5 dd-whitespace-nowrap dd-select-none dd-border-r dd-border-gray-200" style={{ fontSize: '14px' }}>
                          <CountryFlag iso={noneTargetCountry.iso} />
                          <span className="dd-font-semibold dd-text-gray-500" style={{ fontSize: '14px' }}>{iface?.phone_none_target_dial || '+1'}</span>
                        </span>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => {
                            setBannedHtml('')
                            const raw = String(e.target.value || '')
                            setPhone(normalizeNoneInput(raw))
                          }}
                          className="dd-flex-1 dd-border-none dd-bg-transparent dd-py-3.5 dd-px-3 dd-text-gray-900 dd-text-right dd-placeholder-gray-400 focus:dd-outline-none focus:dd-ring-0 dd-font-medium dd-text-base"
                          placeholder={getLocalPhonePlaceholder(String(iface?.phone_none_target_country || 'US'))}
                          autoComplete="off"
                          dir="ltr"
                        />
                      </div>
                      <p className="dd-text-xs dd-text-gray-400 dd-font-medium dd-mt-1">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry.name}</p>
                      {phoneLiveError ? <div className="dd-text-xs dd-font-bold dd-text-rose-600 dd-mt-1">{phoneLiveError}</div> : null}
                    </div>
                  )}

                  {method === 'phone' && iface?.phone_country_mode !== 'list' && phoneLiveError ? (
                    null
                  ) : null}
                </div>
              )}
            </div>

            {/* Password Input */}
            <CustomInput 
              label={t('common.password', 'Password')}
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              icon={Lock}
              isPasswordToggle={true}
              showPassState={showPassword}
              onTogglePass={() => setShowPassword(!showPassword)}
              value={password}
              onChange={(e: any) => setPassword(e.target.value)}
              dir="ltr"
            />

            {/* Extras: Remember Me & Forgot Password (Login Only) */}
            {mode === 'login' && (
              <div className="dd-flex dd-items-center dd-justify-between dd-text-sm dd-animate-in dd-fade-in dd-duration-500">
                <label className="dd-flex dd-items-center dd-gap-2 dd-cursor-pointer dd-group">
                  <div className="dd-relative dd-flex dd-items-center">
                    <input 
                      type="checkbox" 
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="dd-peer dd-appearance-none dd-h-5 dd-w-5 dd-rounded-md dd-border-2 dd-border-gray-400 dd-bg-white dd-shadow-sm checked:dd-bg-purple-600 checked:dd-border-purple-600 focus:dd-ring-2 focus:dd-ring-purple-500/30 dd-transition-all dd-cursor-pointer" 
                    />
                    <span className="dd-pointer-events-none dd-absolute dd-inset-0 dd-flex dd-items-center dd-justify-center dd-text-white dd-text-[12px] dd-font-black dd-opacity-0 peer-checked:dd-opacity-100">✓</span>
                  </div>
                  <span className="dd-text-gray-600 dd-font-medium group-hover:dd-text-gray-800">{t('auth.remember_me', 'Remember me')}</span>
                </label>
                <button type="button" onClick={openForgotPassword} className="dd-alt-link dd-text-indigo-600 dd-font-bold hover:dd-text-indigo-700 hover:dd-underline">
                  {t('common.forgot_password', 'Forgot password?')}
                </button>
              </div>
            )}

            {/* Messages */}
            {bannedHtml && !error ? (
              <div className="dd-p-4 dd-bg-amber-50 dd-text-amber-800 dd-rounded-lg dd-text-sm dd-text-center dd-border dd-border-amber-200" dangerouslySetInnerHTML={{ __html: bannedHtml }} />
            ) : null}
            {error && <div className="dd-p-3 dd-bg-red-50 dd-text-red-600 dd-rounded-lg dd-text-sm dd-text-center">{error}</div>}
            {success && <div className="dd-p-3 dd-bg-green-50 dd-text-green-600 dd-rounded-lg dd-text-sm dd-text-center">{success}</div>}

            {/* reCAPTCHA V2 */}
            {recaptchaNode}

            {/* Legal Consent */}
            {consentNode}

            {/* Action Button */}
            <button 
              type="submit"
              disabled={loading}
              className="dd-w-full dd-bg-gradient-to-r dd-from-indigo-600 dd-to-purple-600 dd-text-white dd-py-4 dd-rounded-xl dd-font-bold dd-text-lg dd-shadow-lg dd-shadow-indigo-200 hover:dd-shadow-indigo-300 dd-transform hover:dd--translate-y-0.5 dd-transition-all dd-duration-200 dd-flex dd-items-center dd-justify-center dd-gap-2 disabled:dd-opacity-70 disabled:dd-cursor-not-allowed"
            >
              {loading ? t('auth.loading.processing', 'Processing...') : (mode === 'login' ? t('auth.loginButton', 'Log in') : t('auth.signupButton', 'Create account'))}
              {!loading && <ArrowLeft size={20} className="dd-mt-1" />}
            </button>
            
          </form>
        </div>
        
        {/* Footer */}
        <div className="dd-bg-gray-50 dd-p-6 dd-text-center dd-border-t dd-border-gray-100">
          <p className="dd-text-gray-500 dd-text-sm">
            {mode === 'login' ? t('common.dont_have_account', "Don't have an account?") : t('common.already_have_account', 'Already have an account?')}
            <button 
              onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setSuccess(''); }}
              className="dd-alt-link dd-mr-2 dd-text-indigo-700 dd-font-bold hover:dd-underline"
            >
              {mode === 'login' ? t('auth.footer.createNow', 'Create one now') : t('auth.footer.loginNow', 'Log in now')}
            </button>
          </p>
        </div>
      </div>

      </div>
    )
  }

  return (
    <div className="dd-auth">
      {content}
      {!isPrismTemplate ? <ForgotPasswordComponent {...forgotPasswordModalProps} /> : null}

      {/* Account scheduled for deletion modal (per auth template) */}
      <DeletionPendingComponent
        open={!!deletionPending}
        scheduledFor={deletionPending ? deletionPending.scheduledFor : null}
        cancelling={deletionCancelling}
        error={deletionError}
        onConfirm={cancelDeletionAndLogin}
        onNotNow={continueDeletionAndExit}
      />

      {/* Google consent prompt: the server asked for explicit consent, which
          means an account is about to be created. Shown in place, over the
          login tab, with the page's own consent control. */}
      <GoogleConsentModal
        isOpen={googleConsentModalOpen}
        busy={googleAuthLoading}
        theme={googleConsentTheme}
        title={t('auth.consent.google_modal_title', 'Confirm account creation')}
        description={t('auth.error.google_consent_signup_required', 'Please agree to the Terms and Policies to finish creating your account.')}
        cancelLabel={t('common.cancel', 'Cancel')}
        onCancel={closeGoogleConsentModal}
      >
        {googleConsentNode}
      </GoogleConsentModal>
    </div>
  )
}
