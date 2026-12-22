import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
  type LucideIcon,
} from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { getUiDir, t } from '../../shared/i18n'
import CountryFlag from '../../shared/components/CountryFlag'
import PasswordRequirements from '../../shared/PasswordRequirements'
import type { RequirementItem } from '../../shared/passwordPolicy'
import {
  getDefaultPrimeGatewayCustomization,
  normalizePrimeGatewayCustomization,
  type PrimeGatewayCustomization,
} from './customization'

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
  customization?: PrimeGatewayCustomization
}

type PrimeInputProps = {
  label?: string
  icon?: LucideIcon
  type: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  dir?: 'rtl' | 'ltr'
  autoComplete?: string
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  isPassword?: boolean
  showPass?: boolean
  onTogglePass?: () => void
}

const inputProtectionStyle: React.CSSProperties = {
  appearance: 'none',
  WebkitAppearance: 'none',
  backgroundImage: 'none',
  WebkitTextFillColor: '#0f172a',
  color: '#0f172a',
}

const plainIconButtonStyle: React.CSSProperties = {
  appearance: 'none',
  WebkitAppearance: 'none',
  background: 'transparent',
  backgroundImage: 'none',
  boxShadow: 'none',
  zIndex: 2,
}

function hexToRgba(hex: string, alpha: number): string {
  let h = String(hex || '').trim()
  if (h.startsWith('rgb')) return h
  h = h.replace(/^#/, '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(15,23,42,${alpha})`
  return `rgba(${r},${g},${b},${alpha})`
}

const PrimeInput: React.FC<PrimeInputProps> = ({
  label,
  icon: Icon,
  type,
  placeholder,
  value,
  onChange,
  dir = 'ltr',
  autoComplete = 'off',
  onKeyDown,
  isPassword,
  showPass,
  onTogglePass,
}) => {
  const hasLeadingIcon = Boolean(Icon)
  return (
    <div className="dd-space-y-1.5">
      {label ? (
        <label className="dd-block dd-text-sm dd-font-medium dd-text-slate-700">{label}</label>
      ) : null}
      <div className="dd-relative dd-group">
        {hasLeadingIcon ? (
          <div className="dd-absolute dd-inset-y-0 dd-left-0 dd-pl-4 dd-flex dd-items-center dd-pointer-events-none dd-text-slate-400 group-focus-within:dd-text-[var(--dd-accent,#0f172a)] dd-transition-colors">
            {Icon ? <Icon className="dd-h-5 dd-w-5" /> : null}
          </div>
        ) : null}
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete={autoComplete}
          dir={dir}
          style={inputProtectionStyle}
          className={`dd-w-full dd-py-3 dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-text-base dd-text-slate-900 dd-placeholder-slate-400 hover:dd-border-slate-300 focus:dd-bg-white focus:dd-outline-none focus:dd-ring-4 focus:dd-ring-[var(--dd-accent-soft,rgba(15,23,42,0.12))] focus:dd-border-[var(--dd-accent,#0f172a)] dd-transition-all ${
            isPassword
              ? 'dd-pl-12 dd-pr-12'
              : hasLeadingIcon
                ? 'dd-pl-12 dd-pr-4'
                : 'dd-px-4'
          }`}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={onTogglePass}
            style={{ ...plainIconButtonStyle, color: 'var(--dd-accent, #0f172a)' }}
            aria-label={t('auth.password.toggleVisibility', 'Toggle password visibility')}
            className="dd-password-toggle dd-absolute dd-inset-y-0 dd-right-0 dd-pr-4 dd-flex dd-items-center dd-text-slate-400 hover:dd-text-slate-900 focus:dd-outline-none dd-transition-colors"
          >
            {showPass ? <EyeOff className="dd-h-5 dd-w-5" /> : <Eye className="dd-h-5 dd-w-5" />}
          </button>
        ) : null}
      </div>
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
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as const, staggerChildren: 0.05 } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.16, ease: 'easeIn' as const } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' as const } },
}

export default function AuthFormPrimeGateway(props: Props) {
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

  const [showPassword, setShowPassword] = useState(false)
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)

  const customization: PrimeGatewayCustomization = useMemo(() => {
    if (customizationProp) {
      const normalized = normalizePrimeGatewayCustomization(customizationProp)
      if (normalized.initialized) return normalized
    }
    return getDefaultPrimeGatewayCustomization()
  }, [customizationProp])

  const pageBgStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!showBackground) return undefined
    const { pageBgMode, pageBgColor1, pageBgColor2 } = customization
    if (pageBgMode === 'transparent') {
      return { background: 'transparent' }
    }
    if (pageBgMode === 'solid' && pageBgColor1) {
      return { background: pageBgColor1 }
    }
    if (pageBgColor1 || pageBgColor2) {
      const c1 = pageBgColor1 || '#f8fafc'
      const c2 = pageBgColor2 || '#f1f5f9'
      return { background: `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)` }
    }
    return undefined
  }, [
    showBackground,
    customization.pageBgMode,
    customization.pageBgColor1,
    customization.pageBgColor2,
  ])

  const themeVarsStyle = useMemo<React.CSSProperties>(() => {
    const style: React.CSSProperties = {}
    const rec = style as Record<string, string>
    const accent = customization.accentColor || '#0f172a'
    rec['--dd-accent'] = accent
    rec['--dd-accent-soft'] = hexToRgba(accent, 0.12)
    if (customization.buttonColor) rec['--dd-btn-bg'] = customization.buttonColor
    if (customization.buttonTextColor) rec['--dd-btn-text'] = customization.buttonTextColor
    return style
  }, [
    customization.buttonColor,
    customization.buttonTextColor,
    customization.accentColor,
  ])

  const noneTargetCountry = useMemo(() => {
    if (phoneNoneTargetCountry) return phoneNoneTargetCountry
    if (phoneCountryIso) {
      const found = enabledCountries.find((c) => c.iso === phoneCountryIso)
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
    <div className="dd-flex dd-bg-slate-100/80 dd-p-1 dd-rounded-xl dd-relative dd-border dd-border-slate-200/70">
      <div
        className={`dd-absolute dd-top-1 dd-bottom-1 dd-w-[calc(50%-4px)] dd-bg-white dd-rounded-lg dd-shadow-sm dd-border dd-border-slate-200/60 dd-transition-all dd-duration-300 dd-ease-out ${
          currentMethod === 'email'
            ? (isRtl ? 'dd-right-1' : 'dd-left-1')
            : (isRtl ? 'dd-right-[calc(50%+2px)]' : 'dd-left-[calc(50%+2px)]')
        }`}
      />
      <button
        type="button"
        onClick={() => setMethod('email')}
        style={{ color: currentMethod === 'email' ? '#0f172a' : '#64748b' }}
        className={`dd-flex-1 dd-relative dd-z-10 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2.5 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'email' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-700'
        }`}
      >
        <Mail size={16} />
        <span>{t('common.email', 'Email')}</span>
      </button>
      <button
        type="button"
        onClick={() => setMethod('phone')}
        style={{ color: currentMethod === 'phone' ? '#0f172a' : '#64748b' }}
        className={`dd-flex-1 dd-relative dd-z-10 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2.5 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'phone' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-700'
        }`}
      >
        <Phone size={16} />
        <span>{t('common.phone', 'Phone')}</span>
      </button>
    </div>
  )

  const renderPhoneListInput = (requiredLabel: string) => (
    <div className="dd-space-y-1.5">
      <label className="dd-block dd-text-sm dd-font-medium dd-text-slate-700">{requiredLabel}</label>
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[160px_1fr] dd-gap-2">
        <div className="dd-relative" ref={countryDropdownRef}>
          <button
            type="button"
            onClick={() => setCountryOpen(!countryOpen)}
            style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none', backgroundColor: '#ffffff', color: '#0f172a', outline: 'none', boxShadow: 'none' }}
            className="dd-block dd-w-full dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-py-3 dd-px-3.5 dd-text-sm dd-text-slate-900 hover:dd-border-slate-300 focus:dd-outline-none focus:dd-ring-4 focus:dd-ring-[var(--dd-accent-soft,rgba(15,23,42,0.12))] focus:dd-border-[var(--dd-accent,#0f172a)] dd-transition-all dd-font-medium dd-truncate"
            onFocus={(e) => { e.currentTarget.style.outline = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
            onMouseDown={(e) => { e.preventDefault(); }}
          >
            {selectedCountry ? (
              <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                  <CountryFlag iso={selectedCountry.iso} />
                  <span className="dd-truncate">{selectedCountry.name}</span>
                </span>
                <span className="dd-text-xs dd-text-slate-500 dd-font-semibold">{selectedCountry.dial}</span>
              </span>
            ) : (
              <span>{t('auth.country.select', 'Select country')}</span>
            )}
          </button>
          {countryOpen ? (
            <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[340px] sm:dd-w-[380px] dd-max-w-[80vw] dd-bg-white dd-border dd-border-slate-200 dd-rounded-2xl dd-shadow-2xl dd-overflow-hidden" style={{ background: '#ffffff' }}>
              <div className="dd-p-3 dd-border-b dd-border-slate-100">
                <input
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  style={inputProtectionStyle}
                  className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-py-2.5 dd-px-3.5 dd-text-sm dd-font-medium dd-text-slate-900"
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
                        ...plainIconButtonStyle,
                        backgroundColor: active ? 'rgba(15,23,42,0.06)' : (hoveredCountry === country.iso ? '#f8fafc' : '#ffffff'),
                        color: active ? 'var(--dd-accent, #0f172a)' : '#334155',
                      }}
                      onMouseEnter={() => setHoveredCountry(country.iso)}
                      onMouseLeave={() => setHoveredCountry(null)}
                      className={`dd-w-full dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-4 dd-py-2.5 dd-text-sm dd-font-medium dd-border-b dd-border-slate-50 ${active ? 'dd-text-[var(--dd-accent,#0f172a)]' : 'dd-text-slate-700'}`}
                    >
                      <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                        <CountryFlag iso={country.iso} />
                        <span className="dd-truncate">{country.name}</span>
                      </span>
                      <span className="dd-flex dd-items-center dd-gap-2">
                        <span className="dd-text-xs dd-text-slate-400 dd-font-medium">{country.iso}</span>
                        <span className="dd-text-sm dd-text-slate-500 dd-font-semibold">{country.dial}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="dd-relative dd-group">
          <div className="dd-absolute dd-inset-y-0 dd-left-0 dd-pl-4 dd-flex dd-items-center dd-pointer-events-none dd-text-slate-400 group-focus-within:dd-text-[var(--dd-accent,#0f172a)] dd-transition-colors">
            <Phone className="dd-h-5 dd-w-5" />
          </div>
          <input
            type="tel"
            value={phone}
            onChange={(e) => onPhoneChange(String(e.target.value || ''))}
            onKeyDown={onPhoneKeyDown}
            style={inputProtectionStyle}
            className="dd-block dd-w-full dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-py-3 dd-pl-12 dd-pr-4 dd-text-base dd-text-slate-900 dd-placeholder-slate-400 hover:dd-border-slate-300 focus:dd-bg-white focus:dd-outline-none focus:dd-ring-4 focus:dd-ring-[var(--dd-accent-soft,rgba(15,23,42,0.12))] focus:dd-border-[var(--dd-accent,#0f172a)] dd-transition-all"
            placeholder={t('auth.phone.placeholder.local', 'Example: 5xxxxxxxx')}
            autoComplete="off"
            dir="ltr"
          />
        </div>
      </div>
      {phoneLiveError ? <div className="dd-text-sm dd-font-medium dd-text-rose-600 dd-pt-1">{phoneLiveError}</div> : null}
    </div>
  )

  const renderNoneModePhoneInput = () => (
    <div className="dd-space-y-1.5">
      <div
        className="dd-flex dd-items-stretch dd-rounded-xl dd-border dd-border-slate-200 hover:dd-border-slate-300 focus-within:dd-ring-4 focus-within:dd-ring-[var(--dd-accent-soft,rgba(15,23,42,0.12))] focus-within:dd-border-[var(--dd-accent,#0f172a)] dd-transition-all dd-overflow-hidden dd-bg-white"
        style={{ direction: 'ltr' }}
      >
        <span className="dd-flex dd-items-center dd-gap-2 dd-px-4 dd-py-3 dd-bg-slate-50 dd-border-r dd-border-slate-200 dd-text-sm dd-font-medium dd-text-slate-700 dd-select-none dd-shrink-0">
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
          className="dd-block dd-w-full dd-py-3 dd-px-4 dd-text-base dd-text-slate-900 dd-placeholder-slate-400 focus:dd-outline-none dd-bg-transparent"
        />
      </div>
      {noneTargetCountry ? (
        <p className="dd-text-sm dd-text-slate-500">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry?.name || ''}</p>
      ) : null}
      {phoneLiveError ? <div className="dd-text-sm dd-font-medium dd-text-rose-600 dd-pt-1">{phoneLiveError}</div> : null}
    </div>
  )

  const renderNameFields = () => {
    if (!(nameFieldEnabled || signupNameRequired)) return null
    if (nameFieldMode === 'full') {
      return (
        <PrimeInput
          icon={User}
          type="text"
          label={signupNameRequired ? t('common.full_name', 'Full name') : t('auth.name.full.optional', 'Full name (optional)')}
          placeholder={t('auth.name.full.placeholder', 'Example: John Doe')}
          value={name}
          onChange={setName}
          dir={uiDir}
        />
      )
    }
    if (nameFieldMode === 'first_last') {
      return (
        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 dd-gap-3">
          <PrimeInput
            icon={User}
            type="text"
            label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')}
            placeholder={t('auth.name.first.placeholder', 'Example: John')}
            value={firstName}
            onChange={setFirstName}
            dir={uiDir}
          />
          <PrimeInput
            icon={User}
            type="text"
            label={signupNameRequired ? t('common.last_name', 'Last name') : t('auth.name.last.optional', 'Last name (optional)')}
            placeholder={t('auth.name.last.placeholder', 'Example: Doe')}
            value={lastName}
            onChange={setLastName}
            dir={uiDir}
          />
        </div>
      )
    }
    return (
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-3 dd-gap-3">
        <PrimeInput
          icon={User}
          type="text"
          label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')}
          placeholder={t('auth.name.first.placeholder', 'Example: John')}
          value={firstName}
          onChange={setFirstName}
          dir={uiDir}
        />
        <PrimeInput
          icon={User}
          type="text"
          label={signupNameRequired ? t('auth.prism.name.father', "Father's name") : t('auth.name.father.optional', "Father's name (optional)")}
          placeholder={t('auth.name.father.placeholder', 'Example: Michael')}
          value={fatherName}
          onChange={setFatherName}
          dir={uiDir}
        />
        <PrimeInput
          icon={User}
          type="text"
          label={signupNameRequired ? t('common.last_name', 'Last name') : t('auth.name.last.optional', 'Last name (optional)')}
          placeholder={t('auth.name.last.placeholder', 'Example: Doe')}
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
      <PrimeInput
        icon={method === 'email' ? Mail : Phone}
        type={method === 'email' ? 'email' : 'tel'}
        label={method === 'email' ? t('common.email', 'Email') : t('common.phone_number', 'Phone number')}
        placeholder={method === 'email' ? 'you@example.com' : '05xxxxxxxx'}
        value={method === 'email' ? email : phone}
        onChange={(value) => {
          if (method === 'email') return setEmail(value)
          onPhoneChange(value)
        }}
        onKeyDown={method === 'phone' ? onPhoneKeyDown : undefined}
        autoComplete={method === 'email' ? 'email' : 'off'}
        dir="ltr"
      />
    )
  }

  return (
    <div
      className={`dd-auth dd-min-h-screen dd-w-full dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6 dd-font-sans dd-relative ${
        showBackground && !pageBgStyle
          ? 'dd-pg-page-bg'
          : showBackground
            ? ''
            : 'dd-bg-transparent'
      }`}
      style={(() => {
        if (showBackground && !pageBgStyle) {
          return { direction: uiDir, colorScheme: 'light', backgroundColor: '#f8fafc', ...(themeVarsStyle || {}) } as React.CSSProperties
        }
        return { direction: uiDir, colorScheme: 'light', ...(pageBgStyle || {}), ...(themeVarsStyle || {}) }
      })()}
    >
      <div className="dd-relative dd-w-full dd-max-w-[460px]">
        <div className="dd-bg-white dd-rounded-3xl dd-border dd-border-slate-200/80 dd-shadow-[0_24px_60px_-24px_rgba(15,23,42,0.16)] dd-overflow-hidden">
          <div className="dd-px-7 dd-py-9 sm:dd-px-10 sm:dd-py-11">
            <form onSubmit={onSubmit} className="dd-space-y-5">
              {googleSignInNode}

              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="dd-space-y-5"
                >
                  <motion.div variants={itemVariants} className="dd-text-center dd-mb-2">
                    {customization.showHeaderText && customization.headerText ? (
                      <div
                        className="dd-inline-flex dd-items-center dd-justify-center dd-h-8 dd-px-3.5 dd-rounded-full dd-mb-5 dd-text-xs dd-font-semibold dd-tracking-wide dd-border"
                        style={{
                          background: customization.headerBgColor || 'rgba(15,23,42,0.06)',
                          color: customization.headerTextColor || 'var(--dd-accent, #0f172a)',
                          borderColor: customization.headerBgColor ? `${customization.headerBgColor}33` : 'rgba(15,23,42,0.12)',
                        }}
                      >
                        {customization.headerText}
                      </div>
                    ) : null}
                    <h1 className="dd-text-2xl sm:dd-text-3xl dd-font-bold dd-text-slate-900 dd-mb-2 dd-tracking-tight">
                      {mode === 'login' ? t('auth.header.welcomeBack', 'Welcome back') : t('common.create_new_account', 'Create a new account')}
                    </h1>
                    <p className="dd-text-slate-500 dd-text-sm sm:dd-text-base dd-leading-relaxed">
                      {mode === 'login'
                        ? t('auth.header.loginDescription', 'Welcome back! We are glad to see you again.')
                        : t('auth.header.signupDescription', 'Create your account now and get started with us.')}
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

                  <motion.div variants={itemVariants} className="dd-space-y-5">
                    {mode === 'signup' && signupShowsBothIdentity ? (
                      <>
                        <PrimeInput
                          icon={Mail}
                          type="email"
                          label={signupEmailRequired ? t('common.email', 'Email') : t('auth.identity.email.optional', 'Email (optional)')}
                          placeholder="you@example.com"
                          value={email}
                          onChange={setEmail}
                          autoComplete="email"
                          dir="ltr"
                        />
                        {phoneCountryMode === 'list'
                          ? renderPhoneListInput(signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)'))
                          : phoneCountryMode === 'none'
                            ? renderNoneModePhoneInput()
                            : (
                              <PrimeInput
                                icon={Phone}
                                type="tel"
                                label={signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)')}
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
                    <motion.div variants={itemVariants} className="dd-text-sm dd-font-medium dd-text-rose-600">{phoneLiveError}</motion.div>
                  ) : null}

                  <motion.div variants={itemVariants}>
                    <PrimeInput
                      icon={Lock}
                      type={showPassword ? 'text' : 'password'}
                      label={t('common.password', 'Password')}
                      placeholder="••••••••"
                      value={password}
                      onChange={setPassword}
                      isPassword={true}
                      showPass={showPassword}
                      onTogglePass={() => setShowPassword((x) => !x)}
                      dir="ltr"
                    />
                  </motion.div>

                  {mode === 'signup' && passwordRequirements && passwordRequirements.length > 0 ? (
                    <motion.div variants={itemVariants}>
                      <PasswordRequirements requirements={passwordRequirements} hint={passwordPolicyHint} variant="prime" showProgress />
                    </motion.div>
                  ) : null}

                  {mode === 'login' && onForgotPassword ? (
                    <motion.div variants={itemVariants} className="dd-flex dd-justify-end">
                      <button
                        type="button"
                        onClick={onForgotPassword}
                        style={{ ...plainIconButtonStyle, color: 'var(--dd-accent, #0f172a)' }}
                        className="dd-text-sm dd-font-medium hover:dd-underline dd-transition-all"
                      >
                        {t('common.forgot_password', 'Forgot password?')}
                      </button>
                    </motion.div>
                  ) : null}

                  {bannedHtml && !error ? (
                    <motion.div variants={itemVariants} className="dd-p-3.5 dd-bg-amber-50 dd-text-amber-800 dd-rounded-xl dd-text-sm dd-text-center dd-border dd-border-amber-200" dangerouslySetInnerHTML={{ __html: bannedHtml }} />
                  ) : null}
                  {error ? <motion.div variants={itemVariants} className="dd-p-3.5 dd-bg-rose-50 dd-text-rose-700 dd-rounded-xl dd-text-sm dd-text-center dd-border dd-border-rose-200 dd-font-medium">{error}</motion.div> : null}
                  {success ? <motion.div variants={itemVariants} className="dd-p-3.5 dd-bg-emerald-50 dd-text-emerald-700 dd-rounded-xl dd-text-sm dd-text-center dd-border dd-border-emerald-200">{success}</motion.div> : null}
                </motion.div>
              </AnimatePresence>

              {recaptchaNode}
              {consentNode}

              <div className="dd-pt-1">
                <motion.button
                  whileHover={{ scale: 1.01, y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={loading}
                  style={{
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    backgroundImage: 'none',
                    background: 'var(--dd-btn-bg, #0f172a)',
                    color: 'var(--dd-btn-text, #ffffff)',
                    WebkitTextFillColor: 'var(--dd-btn-text, #ffffff)',
                    boxShadow: '0 10px 24px -10px var(--dd-btn-bg, #0f172a)',
                  }}
                  className="dd-w-full dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-3.5 dd-rounded-xl dd-font-semibold dd-text-base dd-shadow-lg disabled:dd-opacity-70 disabled:dd-cursor-not-allowed dd-transition-all hover:dd-shadow-xl"
                >
                  <span>{loading ? t('auth.loading.processing', 'Processing...') : (mode === 'login' ? t('auth.loginButton', 'Log in') : t('auth.signupButton', 'Create account'))}</span>
                  {!loading ? (isRtl ? <ArrowLeft className="dd-h-5 dd-w-5" /> : <ArrowRight className="dd-h-5 dd-w-5" />) : null}
                </motion.button>
              </div>
            </form>

            <div className="dd-mt-7 dd-text-center">
              <p className="dd-text-sm dd-text-slate-500">
                {mode === 'login' ? t('common.dont_have_account', "Don't have an account?") : t('common.already_have_account', 'Already have an account?')}{' '}
                <button
                  type="button"
                  onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
                  style={{ ...plainIconButtonStyle, color: 'var(--dd-accent, #0f172a)' }}
                  className="dd-font-semibold hover:dd-underline dd-transition-all"
                >
                  {mode === 'login' ? t('auth.primeGateway.createOne', 'Create one') : t('common.sign_in', 'Sign in')}
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
