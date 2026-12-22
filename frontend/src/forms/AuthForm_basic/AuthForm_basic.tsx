import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  type LucideIcon,
  CircleCheck,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { motion, AnimatePresence } from 'motion/react'
import CountryFlag from '../../shared/components/CountryFlag'
import PasswordRequirements from '../../shared/PasswordRequirements'
import type { RequirementItem } from '../../shared/passwordPolicy'
import {
  getDefaultBasicCustomization,
  normalizeBasicCustomization,
  type BasicCustomization,
} from './customization'

/**
 * هوية قالب Basic Glow (نسخة "Linen & Ink" على أبيض ناصع):
 * خلفية صفحة بيضاء + كارت أبيض بإطار كتان دافئ + حبر + لمسة Terra-cotta.
 * أي لون يمكن تجاوزه من المحرر عبر التخصيص (accentColor / glowColor /
 * buttonColor / pageBg...) — الافتراضيات هنا تطابق TEMPLATE_THEME_DEFAULTS
 * في themeCustomization.ts والافتراضي في PHP.
 */
const ACCENT_DEFAULT = '#b5533c' // لمسة Terra-cotta دافئة (اللون التمييزي الافتراضي)
const GLOW_FALLBACK = 'rgba(220, 195, 159, 0.35)' // توهج رملي دافئ

function hexRgb(hex: string): [number, number, number] {
  let h = String(hex || '').replace('#', '').trim()
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return [0, 0, 0]
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function darken(hex: string, amount: number): string {
  const [r, g, b] = hexRgb(hex)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amount))))
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`
}

type AuthMethod = 'email' | 'phone'
type Tab = 'login' | 'signup'
type NameFieldMode = 'full' | 'first_last' | 'first_father_last'

type Country = {
  name: string
  iso: string
  dial: string
  flag: string
}

type Props = {
  mode: Tab
  setMode: (m: Tab) => void
  method: AuthMethod
  setMethod: (m: AuthMethod) => void
  showMethodToggle: boolean
  signupShowsBothIdentity: boolean
  signupEmailRequired: boolean
  signupPhoneRequired: boolean
  signupNameRequired: boolean
  nameFieldEnabled: boolean
  nameFieldMode: NameFieldMode
  phoneCountryMode: 'list' | 'none'
  enabledCountries: Country[]
  selectedCountry: Country | null
  phoneCountryIso: string
  setPhoneCountryIso: (iso: string) => void
  phoneCountryDial: string
  setPhoneCountryDial: (dial: string) => void
  countryOpen: boolean
  setCountryOpen: (open: boolean) => void
  countrySearch: string
  setCountrySearch: (q: string) => void
  countryDropdownRef: React.RefObject<HTMLDivElement>
  phoneNoneTargetCountry?: Country
  phoneNoneTargetDial?: string
  phoneLiveError: string | null
  name: string
  setName: (v: string) => void
  firstName: string
  setFirstName: (v: string) => void
  fatherName: string
  setFatherName: (v: string) => void
  lastName: string
  setLastName: (v: string) => void
  email: string
  setEmail: (v: string) => void
  phone: string
  onPhoneChange: (raw: string) => void
  onPhoneKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  password: string
  setPassword: (v: string) => void
  confirmPassword: string
  setConfirmPassword: (v: string) => void
  remember: boolean
  setRemember: (v: boolean) => void
  loading: boolean
  error: string
  success: string
  bannedHtml: string
  recaptchaNode?: React.ReactNode
  consentNode?: React.ReactNode
  googleSignInNode?: React.ReactNode
  showBackground: boolean
  onForgotPassword?: () => void
  onSubmit: (e: React.FormEvent) => void
  passwordRequirements?: RequirementItem[]
  passwordPolicyHint?: string
  /**
   * Optional editor customization. When provided (live preview, editor
   * preview, or front-end runtime), it overrides the hard-coded defaults.
   * Mirrors the structure saved by the Basic editor and exposed via the
   * `templateCustomizations` JS global.
   */
  customization?: BasicCustomization
}

type BasicInputProps = {
  icon?: LucideIcon
  type: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  dir?: 'rtl' | 'ltr'
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  isPassword?: boolean
  showPass?: boolean
  onTogglePass?: () => void
}

const PasswordToggleGlyph: React.FC<{ revealed?: boolean }> = ({ revealed = false }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="dd-block dd-h-5 dd-w-5 dd-shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6Z" />
    <circle cx="12" cy="12" r="3" />
    {revealed ? <path d="M4 20 20 4" /> : null}
  </svg>
)

const BasicInput: React.FC<BasicInputProps> = ({
  icon: Icon,
  type,
  placeholder,
  value,
  onChange,
  dir = 'rtl',
  onKeyDown,
  isPassword,
  showPass,
  onTogglePass,
}) => {
  const rtl = dir === 'rtl'
  const LeadingIcon = Icon
  const hasLeadingIcon = Boolean(Icon)

  const inputProtectionStyle: React.CSSProperties = {
    appearance: 'none',
    WebkitAppearance: 'none',
    backgroundImage: 'none',
    WebkitTextFillColor: '#292524',
    color: '#292524',
  }
  const plainIconButtonStyle: React.CSSProperties = {
    appearance: 'none',
    WebkitAppearance: 'none',
    background: 'transparent',
    backgroundImage: 'none',
    boxShadow: 'none',
    color: 'var(--dd-accent, #b5533c)',
    zIndex: 2,
  }
  return (
    <div className="dd-group dd-relative">
      {hasLeadingIcon ? (
        <div className="dd-absolute dd-top-3.5 dd-left-4 dd-text-stone-400 group-focus-within:dd-text-[color:var(--dd-accent,#b5533c)] dd-transition-colors">
          {LeadingIcon ? <LeadingIcon size={20} /> : null}
        </div>
      ) : null}

      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        dir={dir}
        style={inputProtectionStyle}
        className={`dd-w-full dd-bg-white dd-border dd-border-[#e5dccd] dd-rounded-xl dd-py-3.5 ${
          isPassword
            ? 'dd-pl-12 dd-pr-12'
            : hasLeadingIcon
              ? 'dd-pl-12 dd-pr-4'
              : 'dd-px-4'
        } dd-text-stone-800 dd-placeholder:text-stone-400 focus:dd-outline-none focus:dd-border-[color:var(--dd-accent,#b5533c)] focus:dd-ring-2 focus:dd-ring-[color:var(--dd-accent-soft,rgba(181,83,60,0.14))] dd-transition-all`}
      />
      {isPassword ? (
        <button
          type="button"
          onClick={onTogglePass}
          style={plainIconButtonStyle}
          aria-label={t('auth.password.toggleVisibility', 'Toggle password visibility')}
          className="dd-password-toggle dd-absolute dd-inset-y-0 dd-right-1.5 dd-z-[3] dd-flex dd-h-full dd-w-11 dd-items-center dd-justify-center dd-rounded-lg dd-bg-transparent dd-p-0 dd-transition-colors focus:dd-outline-none"
        >
          <PasswordToggleGlyph revealed={showPass} />
        </button>
      ) : null}
    </div>
  )
}

function getLocalPhonePlaceholder(countryIso: string): string {
  const placeholders: Record<string, string> = {
    EG: '010xxxxxxxx', SA: '05xxxxxxxx', AE: '05xxxxxxxx',
    KW: 'XXXX XXXX', BH: 'XXXX XXXX', OM: '9XXX XXXX',
    QA: 'XXXX XXXX', JO: '07XXXXXXXX', IQ: '07XX XXX XXXX',
    LB: 'XX XXX XXX', MA: '06XXXXXXXX', DZ: '0X XX XX XX XX',
    TN: 'XX XXX XXX', TR: '5XX XXX XX XX',
    DE: '1XX XXXXXXX', FR: '6 XX XX XX XX', ES: '6XX XXX XXX',
    EN: '1XX XXX XXXX', PT: '9XX XXX XXX', RU: '9XX XXX XX XX',
    HI: '9XXXX XXXXX', BR: '9XXXX XXXX',
  }
  return placeholders[countryIso] || 'XXXXXXXXXXX'
}

const containerVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' as const, staggerChildren: 0.06 } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.18, ease: 'easeIn' as const } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
}

export default function AuthForm(props: Props) {
  const {
    mode,
    setMode,
    method,
    setMethod,
    showMethodToggle,
    signupShowsBothIdentity,
    signupEmailRequired,
    signupPhoneRequired,
    signupNameRequired,
    nameFieldEnabled,
    nameFieldMode,
    phoneCountryMode,
    enabledCountries,
    selectedCountry,
    phoneCountryIso,
    setPhoneCountryIso,
    phoneCountryDial,
    setPhoneCountryDial,
    countryOpen,
    setCountryOpen,
    countrySearch,
    setCountrySearch,
    countryDropdownRef,
    phoneNoneTargetCountry,
    phoneNoneTargetDial,
    phoneLiveError,
    name,
    setName,
    firstName,
    setFirstName,
    fatherName,
    setFatherName,
    lastName,
    setLastName,
    email,
    setEmail,
    phone,
    onPhoneChange,
    onPhoneKeyDown,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    passwordRequirements,
    passwordPolicyHint,
    remember,
    setRemember,
    loading,
    error,
    success,
    bannedHtml,
    recaptchaNode,
    consentNode,
    googleSignInNode,
    showBackground,
    onForgotPassword,
    onSubmit,
    customization: customizationProp,
  } = props

  const uiDir = getUiDir()
  const isRtl = uiDir === 'rtl'
  const controlResetStyle: React.CSSProperties = {
    appearance: 'none',
    WebkitAppearance: 'none',
    backgroundImage: 'none',
  }
  const plainButtonStyle: React.CSSProperties = {
    ...controlResetStyle,
    background: 'transparent',
    boxShadow: 'none',
    WebkitTextFillColor: 'currentColor',
    color: 'inherit',
  }
  const inputProtectionStyle: React.CSSProperties = {
    ...controlResetStyle,
    WebkitTextFillColor: '#1c1917',
    color: '#1c1917',
  }

  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [showSignupPassword, setShowSignupPassword] = useState(false)
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)

  // تطبيع بيانات التخصيص.
  // - عندما يمرر المستخدم تخصيصاً صالحاً ومُهيّأً (initialized=true) نستخدمه.
  // - عندما يكون التخصيص فارغاً أو غير مُهيّأ نعتمد على القيم الافتراضية
  //   المرفقة مع القالب بحيث تظهر نفس الصورة الأصلية.
  const customization: BasicCustomization = useMemo(() => {
    if (customizationProp) {
      const normalized = normalizeBasicCustomization(customizationProp)
      if (normalized.initialized) return normalized
    }
    return getDefaultBasicCustomization()
  }, [customizationProp])

  // نمط خلفية الصفحة الكاملة خلف الكارد. يُطبَّق فقط عندما يكون showBackground مفعّلاً
  // (احترام إعدادات الموقع). في وضع "transparent" نُرجع undefined بدلاً من
  // overlay شفاف حتى يعمل منطق showBackground الخارجي بسلاسة.
  const pageBgStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!showBackground) return undefined
    const { pageBgMode, pageBgColor1, pageBgColor2 } = customization
    if (pageBgMode === 'transparent') {
      return { background: 'transparent' }
    }
    if (pageBgMode === 'solid' && pageBgColor1) {
      return { background: pageBgColor1 }
    }
    // gradient (افتراضي): إما بلونين مخصصين، أو أبيض ناصع.
    if (pageBgColor1 || pageBgColor2) {
      const c1 = pageBgColor1 || '#ffffff'
      const c2 = pageBgColor2 || '#ffffff'
      return { background: `linear-gradient(160deg, ${c1} 0%, ${c2} 100%)` }
    }
    return undefined
  }, [
    showBackground,
    customization.pageBgMode,
    customization.pageBgColor1,
    customization.pageBgColor2,
  ])

  // ألوان مخصصة تُحقن كـ CSS variables على عنصر الجذر.
  const themeVarsStyle = useMemo<React.CSSProperties>(() => {
    const style: React.CSSProperties = {}
    const rec = style as Record<string, string>
    if (customization.buttonColor) rec['--dd-btn-bg'] = customization.buttonColor
    if (customization.buttonTextColor) rec['--dd-btn-text'] = customization.buttonTextColor
    // لون التمييز + درجاته المشتقة: لون حلقة التركيز الناعمة ودرجة داكنة للتمرير،
    // كلها تتبع اللون الذي يختاره المستخدم في المحرر.
    const accentHex = customization.accentColor || ACCENT_DEFAULT
    rec['--dd-accent'] = accentHex
    rec['--dd-accent-deep'] = darken(accentHex, 0.16)
    rec['--dd-accent-soft'] = withAlpha(accentHex, 0.14)
    // متغير الـ glow يُحوَّل إلى rgba() ليطابق الشكل الأصلي
    if (customization.glowColor) {
      const hex = customization.glowColor
      const alpha = (customization.glowOpacity ?? 35) / 100
      rec['--dd-glow'] = withAlpha(hex, alpha)
    }
    return style
  }, [
    customization.buttonColor,
    customization.buttonTextColor,
    customization.accentColor,
    customization.glowColor,
    customization.glowOpacity,
  ])

  const brandTitleStyle = useMemo<React.CSSProperties>(() => {
    if (customization.brandTitleColor) return { color: customization.brandTitleColor }
    return { color: '#1c1917' }
  }, [customization.brandTitleColor])

  useEffect(() => {
    setShowLoginPassword(false)
    setShowSignupPassword(false)
  }, [mode])

  const noneTargetCountry = useMemo(() => {
    if (phoneNoneTargetCountry) return phoneNoneTargetCountry
    if (phoneCountryIso) {
      const found = enabledCountries.find(c => c.iso === phoneCountryIso)
      if (found) return found
    }
    return null
  }, [phoneNoneTargetCountry, phoneCountryIso, enabledCountries])

  const noneLocalPlaceholder = useMemo(() => {
    if (noneTargetCountry) return getLocalPhonePlaceholder(noneTargetCountry.iso)
    return '05xxxxxxxx'
  }, [noneTargetCountry])

  const filteredCountries = enabledCountries
    .filter((country) => {
      const q = String(countrySearch || '').trim().toLowerCase()
      if (!q) return true
      return country.name.toLowerCase().includes(q) || country.iso.toLowerCase().includes(q) || country.dial.toLowerCase().includes(q)
    })
    .slice(0, 250)

  const showSignupMethodToggle = mode === 'signup' && !signupShowsBothIdentity && signupEmailRequired === signupPhoneRequired

  const MethodToggle = ({ currentMethod }: { currentMethod: AuthMethod }) => (
    <div className="dd-flex dd-relative dd-bg-[#f5efe4] dd-p-1 dd-rounded-full dd-border dd-border-[#e9e1d2]" role="tablist">
      <div
        className={`dd-absolute dd-top-1 dd-bottom-1 dd-w-[calc(50%-4px)] dd-bg-white dd-rounded-full dd-shadow-[0_1px_3px_rgba(28,25,23,0.12)] dd-transition-all dd-duration-300 dd-ease-out ${
          currentMethod === 'email'
            ? (isRtl ? 'dd-right-1' : 'dd-left-1')
            : (isRtl ? 'dd-right-[calc(50%+2px)]' : 'dd-left-[calc(50%+2px)]')
        }`}
      />
      <button
        type="button"
        onClick={() => setMethod('email')}
        style={{
          ...plainButtonStyle,
          color: currentMethod === 'email' ? '#1c1917' : '#78716c',
        }}
        className={`dd-flex-1 dd-relative dd-z-10 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2.5 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'email' ? '' : 'hover:dd-text-stone-600'
        }`}
      >
        <Mail size={15} />
        <span>{t('common.email', 'Email')}</span>
      </button>
      <button
        type="button"
        onClick={() => setMethod('phone')}
        style={{
          ...plainButtonStyle,
          color: currentMethod === 'phone' ? '#1c1917' : '#78716c',
        }}
        className={`dd-flex-1 dd-relative dd-z-10 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2.5 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'phone' ? '' : 'hover:dd-text-stone-600'
        }`}
      >
        <Phone size={15} />
        <span>{t('common.phone', 'Phone')}</span>
      </button>
    </div>
  )

  const renderPhoneListInput = (requiredLabel: string) => (
    <div className="dd-space-y-2">
      <label className="dd-text-sm dd-font-semibold dd-text-stone-700 dd-block">{requiredLabel}</label>
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[150px_1fr] dd-gap-3">
        <div className="dd-relative" ref={countryDropdownRef}>
          <button
            type="button"
            onClick={() => setCountryOpen(!countryOpen)}
            style={controlResetStyle}
            className="dd-block dd-w-full dd-bg-white dd-border dd-border-[#e5dccd] dd-rounded-xl dd-py-3.5 dd-px-4 dd-text-stone-800 focus:dd-outline-none focus:dd-border-[color:var(--dd-accent,#b5533c)] dd-transition-all dd-font-medium"
            onMouseDown={(e) => { e.preventDefault(); }}
          >
            {selectedCountry ? (
              <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                  <CountryFlag iso={selectedCountry.iso} />
                  <span className="dd-truncate">{selectedCountry.name}</span>
                </span>
                <span className="dd-text-xs dd-text-stone-500">{selectedCountry.dial}</span>
              </span>
            ) : (
              <span className="dd-text-stone-400">{t('auth.country.select', 'Select country')}</span>
            )}
          </button>
          {countryOpen ? (
            <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[320px] sm:dd-w-[360px] dd-max-w-[80vw] dd-bg-white dd-border dd-border-[#e9e1d2] dd-rounded-2xl dd-shadow-[0_20px_50px_-20px_rgba(28,25,23,0.35)] dd-overflow-hidden" style={{ background: '#ffffff' }}>
              <div className="dd-p-3 dd-border-b dd-border-[#f0eade]">
                <input
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  style={inputProtectionStyle}
                  className="dd-w-full dd-bg-white dd-border dd-border-[#e5dccd] dd-rounded-xl dd-p-3 dd-text-sm dd-font-medium dd-text-stone-800 dd-placeholder:text-stone-400 focus:dd-outline-none"
                  placeholder={t('auth.country.searchPlaceholder', 'Search by name, code, or dial...')}
                  autoFocus
                />
              </div>
              <div className="dd-max-h-72 dd-overflow-auto">
                {filteredCountries.map((country) => {
                  const active = String(phoneCountryIso || '').toUpperCase() === country.iso
                  return (
                    <button
                      key={country.iso}
                      type="button"
                      onClick={() => {
                        setPhoneCountryIso(country.iso)
                        setPhoneCountryDial(country.dial)
                        setCountryOpen(false)
                      }}
                      style={{
                        ...plainButtonStyle,
                        backgroundColor: active ? 'var(--dd-accent-soft, rgba(181,83,60,0.08))' : (hoveredCountry === country.iso ? '#faf8f4' : '#ffffff'),
                        color: active ? 'var(--dd-accent-deep, #9c4430)' : '#44403c',
                      }}
                      onMouseEnter={() => setHoveredCountry(country.iso)}
                      onMouseLeave={() => setHoveredCountry(null)}
                      className="dd-w-full dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-4 dd-py-3 dd-text-sm dd-font-medium dd-border-b dd-border-[#f4efe4]"
                    >
                      <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                        <CountryFlag iso={country.iso} />
                        <span className="dd-truncate">{country.name}</span>
                      </span>
                      <span className="dd-flex dd-items-center dd-gap-2">
                        <span className="dd-text-xs dd-text-stone-400">{country.iso}</span>
                        <span className="dd-text-xs dd-text-stone-500">{country.dial}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="dd-relative dd-group">
          <div className="dd-absolute dd-top-3.5 dd-left-4 dd-text-stone-400 group-focus-within:dd-text-[color:var(--dd-accent,#b5533c)] dd-transition-colors">
            <Phone size={20} />
          </div>
          <input
            type="tel"
            value={phone}
            onChange={(e) => onPhoneChange(String(e.target.value || ''))}
            onKeyDown={onPhoneKeyDown}
            style={inputProtectionStyle}
            className={`dd-block dd-w-full dd-bg-white dd-border dd-border-[#e5dccd] dd-rounded-xl dd-py-3.5 ${isRtl ? 'dd-pr-12 dd-pl-4 dd-text-right' : 'dd-pl-12 dd-pr-4 dd-text-left'} dd-text-stone-800 dd-placeholder:text-stone-400 focus:dd-outline-none focus:dd-border-[color:var(--dd-accent,#b5533c)] focus:dd-ring-2 focus:dd-ring-[color:var(--dd-accent-soft,rgba(181,83,60,0.14))] dd-transition-all`}
            placeholder={t('auth.phone.placeholder.local', 'Example: 5xxxxxxxx')}
            autoComplete="off"
            dir="ltr"
          />
        </div>
      </div>
      {phoneLiveError ? <div className="dd-text-xs dd-font-semibold dd-text-rose-600">{phoneLiveError}</div> : null}
    </div>
  )

  const renderNoneModePhoneInput = () => (
    <div className="dd-space-y-2">
      <div
        className="dd-flex dd-items-stretch dd-rounded-xl dd-border dd-border-[#e5dccd] focus-within:dd-ring-2 focus-within:dd-ring-[color:var(--dd-accent-soft,rgba(181,83,60,0.14))] focus-within:dd-border-[color:var(--dd-accent,#b5533c)] dd-transition-all dd-overflow-hidden dd-bg-white"
        style={{ direction: 'ltr' }}
      >
        <span className="dd-flex dd-items-center dd-gap-1.5 dd-px-4 dd-py-3.5 dd-bg-[#f5f2ea] dd-border-r dd-border-[#e5dccd] dd-text-sm dd-font-medium dd-text-stone-600 dd-select-none dd-shrink-0">
          <CountryFlag iso={noneTargetCountry?.iso || ''} />
          <span>{phoneNoneTargetDial || noneTargetCountry?.dial || ''}</span>
        </span>
        <input
          type="tel"
          value={phone}
          onChange={(e) => onPhoneChange(String(e.target.value || ''))}
          onKeyDown={onPhoneKeyDown}
          placeholder={noneLocalPlaceholder}
          autoComplete="off"
          dir="ltr"
          style={inputProtectionStyle}
          className="dd-block dd-w-full dd-py-3.5 dd-px-4 dd-text-stone-800 dd-placeholder:text-stone-400 focus:dd-outline-none dd-bg-transparent"
        />
      </div>
      {noneTargetCountry ? (
        <p className="dd-text-xs dd-text-stone-400">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry?.name || ''}</p>
      ) : null}
      {phoneLiveError ? <div className="dd-text-xs dd-font-semibold dd-text-rose-600">{phoneLiveError}</div> : null}
    </div>
  )

  const nameExample = (key: string, fallback: string) => {
    const example = t(key, fallback)
    return signupNameRequired ? example : `${example} (${t('common.optional', 'Optional')})`
  }

  const renderNameFields = () => {
    if (!(nameFieldEnabled || signupNameRequired)) return null
    if (nameFieldMode === 'full') {
      return (
        <BasicInput
          icon={User}
          type="text"
          placeholder={nameExample('auth.name.full.placeholder', 'Example: John Doe')}
          value={name}
          onChange={setName}
          dir={uiDir}
        />
      )
    }
    if (nameFieldMode === 'first_last') {
      return (
        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 dd-gap-4">
          <BasicInput
            icon={User}
            type="text"
            placeholder={nameExample('auth.name.first.placeholder', 'Example: John')}
            value={firstName}
            onChange={setFirstName}
            dir={uiDir}
          />
          <BasicInput
            icon={User}
            type="text"
            placeholder={nameExample('auth.name.last.placeholder', 'Example: Doe')}
            value={lastName}
            onChange={setLastName}
            dir={uiDir}
          />
        </div>
      )
    }
    return (
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-3 dd-gap-4">
        <BasicInput
          icon={User}
          type="text"
          placeholder={nameExample('auth.name.first.placeholder', 'Example: John')}
          value={firstName}
          onChange={setFirstName}
          dir={uiDir}
        />
        <BasicInput
          icon={User}
          type="text"
          placeholder={nameExample('auth.name.father.placeholder', 'Example: Michael')}
          value={fatherName}
          onChange={setFatherName}
          dir={uiDir}
        />
        <BasicInput
          icon={User}
          type="text"
          placeholder={nameExample('auth.name.last.placeholder', 'Example: Doe')}
          value={lastName}
          onChange={setLastName}
          dir={uiDir}
        />
      </div>
    )
  }

  const renderSingleIdentityInput = () => {
    if (method === 'phone' && phoneCountryMode === 'list') {
      return renderPhoneListInput(t('common.phone_number', 'Phone number'))
    }
    if (method === 'phone' && phoneCountryMode === 'none') {
      return renderNoneModePhoneInput()
    }
    return (
      <BasicInput
        icon={method === 'email' ? Mail : Phone}
        type={method === 'email' ? 'email' : 'tel'}
        placeholder={method === 'email' ? 'name@company.com' : '05xxxxxxxx'}
        value={method === 'email' ? email : phone}
        onChange={(value) => {
          if (method === 'email') return setEmail(value)
          onPhoneChange(value)
        }}
        onKeyDown={method === 'phone' ? onPhoneKeyDown : undefined}
        dir="ltr"
      />
    )
  }

  return (
    <div
      className={`dd-auth dd-min-h-screen dd-w-full dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6 ${showBackground && !pageBgStyle ? 'dd-bi-page-bg' : showBackground ? '' : 'dd-bg-transparent'}`}
      style={(() => {
        // خلفية الصفحة الافتراضية: أبيض ناصع (اللون يبقى لاختيار المستخدم من المحرر).
        if (showBackground && !pageBgStyle) {
          return {
            direction: uiDir,
            colorScheme: 'light',
            background: '#ffffff',
          } as React.CSSProperties
        }
        return { direction: uiDir, colorScheme: 'light', ...(pageBgStyle || {}), ...(themeVarsStyle || {}) }
      })()}
    >
      <div className="dd-relative dd-w-full dd-max-w-[500px]">
        {showBackground ? (
          <>
            {/* توهجات دافئة غير متناظرة — ضوء طبيعي يمس الكارت من زاويتين */}
            <div
              className="dd-pointer-events-none dd-absolute dd-rounded-full dd-blur-3xl"
              style={{ backgroundColor: 'var(--dd-glow, rgba(220, 195, 159, 0.35))', top: '-11rem', left: isRtl ? 'auto' : '-9rem', right: isRtl ? '-9rem' : 'auto', width: '26rem', height: '26rem' }}
            />
            <div
              className="dd-pointer-events-none dd-absolute dd-rounded-full dd-blur-3xl dd-opacity-70"
              style={{ backgroundColor: 'var(--dd-glow, rgba(220, 195, 159, 0.35))', bottom: '-13rem', left: isRtl ? '-10rem' : 'auto', right: isRtl ? 'auto' : '-10rem', width: '24rem', height: '24rem' }}
            />
          </>
        ) : null}

        <div className="dd-relative dd-bg-white dd-rounded-[28px] dd-border dd-border-[#e9e1d2] dd-shadow-[0_1px_2px_rgba(28,25,23,0.05),0_32px_64px_-28px_rgba(28,25,23,0.30)] dd-overflow-hidden">
          {/* خط التمييز العلوي — لون واحد نظيف بشفافية أطراف راقية */}
          <div className="dd-h-[3px] dd-w-full dd-opacity-90" style={{ background: 'linear-gradient(to right, transparent 0%, var(--dd-accent, #b5533c) 22%, var(--dd-accent, #b5533c) 78%, transparent 100%)' }} />

          {customization.showBrand && customization.brandTitle ? (
            <div className="dd-flex dd-justify-center dd-pt-6 dd-px-6">
              <span
                className="dd-text-[11px] dd-font-extrabold dd-tracking-[0.2em] dd-uppercase"
                style={brandTitleStyle}
              >
                {customization.brandTitle}
              </span>
            </div>
          ) : null}

          <div className="dd-flex dd-border-b dd-border-[#ece5d8]">
            <button
              type="button"
              onClick={() => setMode('login')}
              style={{
                ...plainButtonStyle,
                color: mode === 'login' ? '#1c1917' : '#b3aca0',
              }}
              className="dd-flex-1 dd-py-5 dd-text-[16px] sm:dd-text-lg dd-font-bold dd-relative"
            >
              {t('common.sign_in', 'Login')}
              {mode === 'login' ? (
                <span
                  className="dd-absolute dd-bottom-0 dd-left-4 dd-right-4 sm:dd-left-8 sm:dd-right-8 dd-h-[2.5px] dd-rounded-t-full"
                  style={{ backgroundColor: 'var(--dd-accent, #b5533c)' }}
                />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              style={{
                ...plainButtonStyle,
                color: mode === 'signup' ? '#1c1917' : '#b3aca0',
              }}
              className="dd-flex-1 dd-py-5 dd-text-[16px] sm:dd-text-lg dd-font-bold dd-relative"
            >
              {t('auth.tab.signup', 'Sign up')}
              {mode === 'signup' ? (
                <span
                  className="dd-absolute dd-bottom-0 dd-left-4 dd-right-4 sm:dd-left-8 sm:dd-right-8 dd-h-[2.5px] dd-rounded-t-full"
                  style={{ backgroundColor: 'var(--dd-accent, #b5533c)' }}
                />
              ) : null}
            </button>
          </div>

          <div className="dd-p-6 sm:dd-p-8 lg:dd-px-10">
            <form onSubmit={onSubmit} className="dd-space-y-5">
              {googleSignInNode}
              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="dd-space-y-4"
                >
                  <motion.div variants={itemVariants} className="dd-text-center dd-mb-6">
                    {/* زخرفة تحريرية صغيرة — تفصيل مصنوع يدوياً بدل الأيقونات الجاهزة */}
                    <div className="dd-mb-4 dd-flex dd-items-center dd-justify-center dd-gap-3" aria-hidden="true">
                      <span className="dd-h-px dd-w-7 dd-bg-[#e5ddcf]" />
                      <span className="dd-h-1.5 dd-w-1.5 dd-rotate-45" style={{ backgroundColor: 'var(--dd-accent, #b5533c)' }} />
                      <span className="dd-h-px dd-w-7 dd-bg-[#e5ddcf]" />
                    </div>
                    <h2
                      className="dd-text-[24px] sm:dd-text-[27px] dd-leading-tight dd-font-bold dd-text-[#1c1917] dd-mb-2"
                      style={{ fontFamily: "Georgia, 'Times New Roman', 'Noto Naskh Arabic', 'Amiri', serif" }}
                    >
                      {mode === 'login' ? t('auth.header.welcomeBack', 'Welcome back') : t('common.create_new_account', 'Create a new account')}
                    </h2>
                    <p className="dd-text-stone-500 dd-text-sm sm:dd-text-[15px]">
                      {mode === 'login'
                        ? t('auth.header.loginDescription', 'Please enter your details to access your account')
                        : t('auth.header.signupDescription', 'Join us today and start your digital journey')}
                    </p>
                  </motion.div>

                  {(mode === 'login' && showMethodToggle) || showSignupMethodToggle ? (
                    <motion.div variants={itemVariants}>
                      <MethodToggle currentMethod={method} />
                    </motion.div>
                  ) : null}

                  {mode === 'signup' ? (
                    <motion.div variants={itemVariants}>{renderNameFields()}</motion.div>
                  ) : null}

                  <motion.div variants={itemVariants} className="dd-space-y-4">
                    {mode === 'signup' && signupShowsBothIdentity ? (
                      <>
                        <BasicInput
                          icon={Mail}
                          type="email"
                          placeholder="name@company.com"
                          value={email}
                          onChange={setEmail}
                          dir="ltr"
                        />
                        {phoneCountryMode === 'list'
                          ? renderPhoneListInput(signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)'))
                          : phoneCountryMode === 'none'
                            ? renderNoneModePhoneInput()
                            : (
                              <BasicInput
                                icon={Phone}
                                type="tel"
                                placeholder="05xxxxxxxx"
                                value={phone}
                                onChange={onPhoneChange}
                                onKeyDown={onPhoneKeyDown}
                                dir="ltr"
                              />
                            )}
                      </>
                    ) : (
                      renderSingleIdentityInput()
                    )}
                  </motion.div>

                  {mode !== 'signup' && method === 'phone' && phoneCountryMode === 'none' && phoneLiveError ? (
                    <motion.div variants={itemVariants} className="dd-text-xs dd-font-semibold dd-text-rose-600">{phoneLiveError}</motion.div>
                  ) : null}

                  <motion.div variants={itemVariants}>
                    <BasicInput
                      icon={Lock}
                      type={mode === 'login' ? (showLoginPassword ? 'text' : 'password') : (showSignupPassword ? 'text' : 'password')}
                      placeholder={t('common.password', 'Password')}
                      value={password}
                      onChange={setPassword}
                      isPassword={true}
                      showPass={mode === 'login' ? showLoginPassword : showSignupPassword}
                      onTogglePass={mode === 'login' ? (() => setShowLoginPassword((x) => !x)) : (() => setShowSignupPassword((x) => !x))}
                      dir="ltr"
                    />
                  </motion.div>

                  {mode === 'signup' && passwordRequirements && passwordRequirements.length > 0 ? (
                    <motion.div variants={itemVariants}>
                      <PasswordRequirements requirements={passwordRequirements} hint={passwordPolicyHint} variant="basic" />
                    </motion.div>
                  ) : null}

                  {mode === 'login' && onForgotPassword ? (
                    <motion.div variants={itemVariants} className="dd-flex dd-justify-end dd-pt-1">
                      <button
                        type="button"
                        onClick={onForgotPassword}
                        style={{ ...plainButtonStyle, color: 'var(--dd-accent-deep, #9c4430)' }}
                        className="dd-text-sm dd-font-semibold hover:dd-underline dd-underline-offset-4"
                      >
                        {t('common.forgot_password', 'Forgot password?')}
                      </button>
                    </motion.div>
                  ) : null}

                  {bannedHtml && !error ? (
                    <motion.div
                      variants={itemVariants}
                      className="dd-flex dd-items-start dd-gap-2.5 dd-px-4 dd-py-3 dd-bg-amber-50/90 dd-text-amber-800 dd-rounded-xl dd-text-sm dd-text-center dd-border dd-border-amber-200/80"
                      dangerouslySetInnerHTML={{ __html: bannedHtml }}
                    />
                  ) : null}
                  {error ? (
                    <motion.div variants={itemVariants} className="dd-flex dd-items-center dd-gap-2.5 dd-px-4 dd-py-3 dd-bg-rose-50/90 dd-text-rose-700 dd-rounded-xl dd-text-sm dd-font-medium dd-border dd-border-rose-200/80">
                      <AlertCircle size={16} className="dd-shrink-0" />
                      <span>{error}</span>
                    </motion.div>
                  ) : null}
                  {success ? (
                    <motion.div variants={itemVariants} className="dd-flex dd-items-center dd-gap-2.5 dd-px-4 dd-py-3 dd-bg-emerald-50/90 dd-text-emerald-700 dd-rounded-xl dd-text-sm dd-font-medium dd-border dd-border-emerald-200/80">
                      <CircleCheck size={16} className="dd-shrink-0" />
                      <span>{success}</span>
                    </motion.div>
                  ) : null}
                </motion.div>
              </AnimatePresence>

              {recaptchaNode}
              {consentNode}

              <motion.button
                whileHover={{ scale: 1.012, y: -1 }}
                whileTap={{ scale: 0.985 }}
                type="submit"
                disabled={loading}
                style={{
                  ...controlResetStyle,
                  background: 'var(--dd-btn-bg, #1c1917)',
                  color: 'var(--dd-btn-text, #faf7f0)',
                  boxShadow: 'var(--dd-btn-shadow, 0 16px 30px -14px rgba(28, 25, 23, 0.45))',
                }}
                className="dd-w-full dd-h-[54px] dd-rounded-full dd-text-[15px] dd-font-bold dd-transition-all dd-duration-200 dd-flex dd-items-center dd-justify-center dd-gap-2 disabled:dd-opacity-60 disabled:dd-cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="dd-animate-spin" />
                    <span>{t('auth.loading.processing', 'Processing...')}</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'login' ? t('auth.loginButton', 'Log in') : t('auth.signupButton', 'Create account')}</span>
                    {isRtl ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
                  </>
                )}
              </motion.button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
