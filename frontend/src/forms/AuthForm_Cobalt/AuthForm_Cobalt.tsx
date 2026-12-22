import React, { useMemo, useState } from 'react'
import { Eye, EyeOff, Mail, Phone } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import CountryFlag from '../../shared/components/CountryFlag'
import CobaltPasswordRequirements from './CobaltPasswordRequirements'
import type { RequirementItem } from '../../shared/passwordPolicy'
import { getBrandIcon } from '../../shared/brandIcons'
import {
  getDefaultCobaltCustomization,
  normalizeCobaltCustomization,
  type CobaltCustomization,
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
  customization?: CobaltCustomization
}

type CobaltInputProps = {
  label?: string
  labelAction?: React.ReactNode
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
  WebkitTextFillColor: '#111827',
  color: '#111827',
}

const plainIconButtonStyle: React.CSSProperties = {
  appearance: 'none',
  WebkitAppearance: 'none',
  background: 'transparent',
  backgroundImage: 'none',
  boxShadow: 'none',
  zIndex: 2,
}

const inputClass =
  'dd-w-full dd-py-2.5 dd-bg-white dd-border dd-border-gray-300 dd-rounded-md dd-text-sm dd-text-gray-900 dd-placeholder-gray-400 hover:dd-border-gray-400 focus:dd-bg-white focus:dd-outline-none focus:dd-ring-2 focus:dd-ring-[var(--dd-accent-soft,rgba(37,99,235,0.18))] focus:dd-border-[var(--dd-accent,#2563eb)] dd-transition-all'

function hexToRgba(hex: string, alpha: number): string {
  let h = String(hex || '').trim()
  if (h.startsWith('rgb')) return h
  h = h.replace(/^#/, '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(37,99,235,${alpha})`
  return `rgba(${r},${g},${b},${alpha})`
}

/**
 * Pick a readable foreground for a colored badge: white on dark brand colors,
 * near-black on light ones. This replaces the old manual badge-text setting.
 */
function getReadableTextColor(hex: string): string {
  let h = String(hex || '').trim().replace(/^#/, '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff'
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.6 ? '#111827' : '#ffffff'
}

const CobaltInput: React.FC<CobaltInputProps> = ({
  label,
  labelAction,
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
  return (
    <div>
      {label || labelAction ? (
        <div className="dd-flex dd-items-center dd-justify-between dd-gap-2 dd-mb-1.5">
          {label ? (
            <label className="dd-block dd-text-sm dd-font-medium dd-text-gray-700">{label}</label>
          ) : <span />}
          {labelAction}
        </div>
      ) : null}
      <div className="dd-relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete={autoComplete}
          dir={dir}
          style={inputProtectionStyle}
          className={`${inputClass} ${isPassword ? 'dd-px-4 dd-pr-11' : 'dd-px-4'}`}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={onTogglePass}
            style={plainIconButtonStyle}
            aria-label={t('auth.password.toggleVisibility', 'Toggle password visibility')}
            className="dd-password-toggle dd-absolute dd-inset-y-0 dd-right-0 dd-pr-3.5 dd-flex dd-items-center dd-text-gray-400 hover:dd-text-gray-600 focus:dd-outline-none dd-transition-colors"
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

export default function AuthFormCobalt(props: Props) {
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
  const [showPassword, setShowPassword] = useState(false)
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)

  const customization: CobaltCustomization = useMemo(() => {
    if (customizationProp) {
      const normalized = normalizeCobaltCustomization(customizationProp)
      if (normalized.initialized) return normalized
    }
    return getDefaultCobaltCustomization()
  }, [customizationProp])

  const pageBgStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!showBackground) return undefined
    const { pageBgMode, pageBgColor1, pageBgColor2 } = customization
    if (pageBgMode === 'transparent') return { background: 'transparent' }
    if (pageBgMode === 'solid' && pageBgColor1) return { background: pageBgColor1 }
    const c1 = pageBgColor1 || '#f9fafb'
    const c2 = pageBgColor2 || '#f3f4f6'
    return { background: `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)` }
  }, [showBackground, customization.pageBgMode, customization.pageBgColor1, customization.pageBgColor2])

  const themeVarsStyle = useMemo<React.CSSProperties>(() => {
    const style: React.CSSProperties = {}
    const rec = style as Record<string, string>
    const accent = customization.accentColor || '#2563eb'
    rec['--dd-accent'] = accent
    rec['--dd-accent-soft'] = hexToRgba(accent, 0.18)
    rec['--dd-btn-bg'] = customization.buttonColor || '#2563eb'
    rec['--dd-btn-text'] = customization.buttonTextColor || '#ffffff'
    return style
  }, [customization.accentColor, customization.buttonColor, customization.buttonTextColor])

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

  const renderBrand = () => {
    if (!customization.brandShow) return null
    const BrandIcon = getBrandIcon(customization.brandIcon)
    const color = customization.brandColor || '#2563eb'
    const badgeContentColor = getReadableTextColor(color)
    const text = customization.brandText || t('admin.notifications.your_store', 'Your Store')
    const modeKind = customization.brandMode
    const styleKind = customization.brandStyle
    const showIcon = modeKind === 'icon' || modeKind === 'icon_text'
    const showText = modeKind === 'text' || modeKind === 'icon_text'
    if (!showIcon && !showText) return null

    if (styleKind === 'badge') {
      if (showIcon && showText) {
        return (
          <div className="dd-flex dd-items-center dd-justify-center dd-gap-3 dd-mb-4">
            <span className="dd-w-11 dd-h-11 dd-rounded-lg dd-flex dd-items-center dd-justify-center" style={{ background: color, color: badgeContentColor }}>
              <BrandIcon className="dd-w-6 dd-h-6" />
            </span>
            <span className="dd-text-xl dd-font-semibold" style={{ color }}>{text}</span>
          </div>
        )
      }
      if (showIcon) {
        return (
          <div className="dd-flex dd-justify-center dd-mb-4">
            <span className="dd-w-12 dd-h-12 dd-rounded-lg dd-flex dd-items-center dd-justify-center" style={{ background: color, color: badgeContentColor }}>
              <BrandIcon className="dd-w-6 dd-h-6" />
            </span>
          </div>
        )
      }
      return (
        <div className="dd-flex dd-justify-center dd-mb-4">
          <span className="dd-inline-flex dd-items-center dd-justify-center dd-px-5 dd-py-2 dd-rounded-lg dd-text-lg dd-font-semibold" style={{ background: color, color: badgeContentColor }}>
            {text}
          </span>
        </div>
      )
    }

    const content = (
      <span className="dd-inline-flex dd-items-center dd-justify-center dd-gap-2">
        {showIcon ? <BrandIcon className="dd-w-8 dd-h-8" style={{ color }} /> : null}
        {showText ? <span className="dd-text-xl dd-font-semibold" style={{ color }}>{text}</span> : null}
      </span>
    )

    if (styleKind === 'ornament') {
      return (
        <div className="dd-flex dd-items-center dd-justify-center dd-gap-3 dd-mb-4">
          <span className="dd-h-px dd-w-10 sm:dd-w-14" style={{ background: `linear-gradient(90deg, transparent, ${color})` }} />
          {content}
          <span className="dd-h-px dd-w-10 sm:dd-w-14" style={{ background: `linear-gradient(90deg, ${color}, transparent)` }} />
        </div>
      )
    }
    if (styleKind === 'underline') {
      return (
        <div className="dd-flex dd-flex-col dd-items-center dd-gap-2 dd-mb-4">
          {content}
          <span className="dd-h-0.5 dd-w-16 dd-rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
        </div>
      )
    }
    return <div className="dd-flex dd-justify-center dd-mb-4">{content}</div>
  }

  const renderPhoneListInput = (requiredLabel: string) => (
    <div>
      <label className="dd-block dd-text-sm dd-font-medium dd-text-gray-700 dd-mb-1.5">{requiredLabel}</label>
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[130px_1fr] dd-gap-2">
        <div className="dd-relative" ref={countryDropdownRef}>
          <button
            type="button"
            onClick={() => setCountryOpen(!countryOpen)}
            style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none', backgroundColor: '#ffffff', color: '#111827', outline: 'none', boxShadow: 'none' }}
            className="dd-block dd-w-full dd-bg-white dd-border dd-border-gray-300 dd-rounded-md dd-py-2.5 dd-px-3 dd-text-sm dd-text-gray-900 hover:dd-border-gray-400 focus:dd-outline-none focus:dd-ring-2 focus:dd-ring-[var(--dd-accent-soft,rgba(37,99,235,0.18))] focus:dd-border-[var(--dd-accent,#2563eb)] dd-transition-all dd-font-medium dd-truncate"
            onFocus={(e) => { e.currentTarget.style.outline = 'none'; e.currentTarget.style.boxShadow = 'none' }}
            onMouseDown={(e) => { e.preventDefault() }}
          >
            {selectedCountry ? (
              <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                  <CountryFlag iso={selectedCountry.iso} />
                  <span className="dd-truncate">{selectedCountry.iso}</span>
                </span>
                <span className="dd-text-xs dd-text-gray-500 dd-font-semibold">{selectedCountry.dial}</span>
              </span>
            ) : (
              <span>{t('auth.country.select', 'Select country')}</span>
            )}
          </button>
          {countryOpen ? (
            <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[300px] sm:dd-w-[340px] dd-max-w-[80vw] dd-bg-white dd-border dd-border-gray-200 dd-rounded-lg dd-shadow-xl dd-overflow-hidden" style={{ background: '#ffffff' }}>
              <div className="dd-p-3 dd-border-b dd-border-gray-100">
                <input
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  style={inputProtectionStyle}
                  className="dd-w-full dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-md dd-py-2 dd-px-3 dd-text-sm dd-font-medium dd-text-gray-900"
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
                        backgroundColor: active ? 'rgba(37,99,235,0.06)' : (hoveredCountry === country.iso ? '#f9fafb' : '#ffffff'),
                        color: active ? 'var(--dd-accent, #2563eb)' : '#374151',
                      }}
                      onMouseEnter={() => setHoveredCountry(country.iso)}
                      onMouseLeave={() => setHoveredCountry(null)}
                      className={`dd-w-full dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-3.5 dd-py-2.5 dd-text-sm dd-font-medium dd-border-b dd-border-gray-50 ${active ? 'dd-text-[var(--dd-accent,#2563eb)]' : 'dd-text-gray-700'}`}
                    >
                      <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                        <CountryFlag iso={country.iso} />
                        <span className="dd-truncate">{country.name}</span>
                      </span>
                      <span className="dd-flex dd-items-center dd-gap-2">
                        <span className="dd-text-xs dd-text-gray-400 dd-font-medium">{country.iso}</span>
                        <span className="dd-text-sm dd-text-gray-500 dd-font-semibold">{country.dial}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>

        <input
          type="tel"
          value={phone}
          onChange={(e) => onPhoneChange(String(e.target.value || ''))}
          onKeyDown={onPhoneKeyDown}
          style={inputProtectionStyle}
          className={inputClass + ' dd-px-4'}
          placeholder={t('auth.phone.placeholder.local', 'Example: 5xxxxxxxx')}
          autoComplete="off"
          dir="ltr"
        />
      </div>
      {phoneLiveError ? <div className="dd-text-sm dd-font-medium dd-text-rose-600 dd-pt-1">{phoneLiveError}</div> : null}
    </div>
  )

  const renderNoneModePhoneInput = () => (
    <div>
      <div
        className="dd-flex dd-items-stretch dd-rounded-md dd-border dd-border-gray-300 hover:dd-border-gray-400 focus-within:dd-ring-2 focus-within:dd-ring-[var(--dd-accent-soft,rgba(37,99,235,0.18))] focus-within:dd-border-[var(--dd-accent,#2563eb)] dd-transition-all dd-overflow-hidden dd-bg-white"
        style={{ direction: 'ltr' }}
      >
        <span className="dd-flex dd-items-center dd-gap-2 dd-px-3 dd-py-2.5 dd-bg-gray-50 dd-border-r dd-border-gray-200 dd-text-sm dd-font-medium dd-text-gray-700 dd-select-none dd-shrink-0">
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
          className="dd-block dd-w-full dd-py-2.5 dd-px-4 dd-text-sm dd-text-gray-900 dd-placeholder-gray-400 focus:dd-outline-none dd-bg-transparent"
        />
      </div>
      {noneTargetCountry ? (
        <p className="dd-text-xs dd-text-gray-500 dd-pt-1">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry?.name || ''}</p>
      ) : null}
      {phoneLiveError ? <div className="dd-text-sm dd-font-medium dd-text-rose-600 dd-pt-1">{phoneLiveError}</div> : null}
    </div>
  )

  const renderNameFields = () => {
    if (!(nameFieldEnabled || signupNameRequired)) return null
    if (nameFieldMode === 'full') {
      return (
        <CobaltInput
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
          <CobaltInput
            type="text"
            label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')}
            placeholder={t('auth.name.first.placeholder', 'Example: John')}
            value={firstName}
            onChange={setFirstName}
            dir={uiDir}
          />
          <CobaltInput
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
      <div className="dd-space-y-4">
        <CobaltInput
          type="text"
          label={signupNameRequired ? t('common.first_name', 'First name') : t('auth.name.first.optional', 'First name (optional)')}
          placeholder={t('auth.name.first.placeholder', 'Example: John')}
          value={firstName}
          onChange={setFirstName}
          dir={uiDir}
        />
        <CobaltInput
          type="text"
          label={signupNameRequired ? t('auth.prism.name.father', "Father's name") : t('auth.name.father.optional', "Father's name (optional)")}
          placeholder={t('auth.name.father.placeholder', 'Example: Michael')}
          value={fatherName}
          onChange={setFatherName}
          dir={uiDir}
        />
        <CobaltInput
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
      <CobaltInput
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

  const renderIdentityFields = () => {
    if (mode === 'signup' && signupShowsBothIdentity) {
      return (
        <>
          <CobaltInput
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
                <CobaltInput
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
      )
    }
    return renderSingleIdentityInput()
  }

  return (
    <div
      className={`dd-auth dd-min-h-screen dd-w-full dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6 dd-font-sans dd-relative ${
        showBackground && !pageBgStyle ? 'dd-pg-page-bg' : showBackground ? '' : 'dd-bg-transparent'
      }`}
      style={(() => {
        if (showBackground && !pageBgStyle) {
          return { direction: uiDir, colorScheme: 'light', backgroundColor: '#f9fafb', ...(themeVarsStyle || {}) } as React.CSSProperties
        }
        return { direction: uiDir, colorScheme: 'light', ...(pageBgStyle || {}), ...(themeVarsStyle || {}) }
      })()}
    >
      <div className="dd-w-full dd-max-w-md dd-bg-white dd-rounded-lg dd-shadow-sm dd-border dd-border-gray-100 dd-p-6 sm:dd-p-8">
        {renderBrand()}

        <div className="dd-text-center dd-mb-8">
          <h2 className="dd-text-2xl dd-font-semibold dd-text-gray-900">
            {mode === 'login' ? t('common.sign_in', 'Sign in') : t('common.create_account', 'Create account')}
          </h2>
          <p className="dd-text-sm dd-text-gray-500 dd-mt-1">
            {mode === 'login'
              ? t('auth.cobalt.subtitle.login', 'Welcome back. Please enter your details.')
              : t('auth.cobalt.subtitle.signup', 'Start your journey today by creating a new account.')}
          </p>
        </div>

        <form onSubmit={onSubmit} className="dd-space-y-4">
          {((mode === 'login' && showMethodToggle) || showSignupMethodToggle) ? (
            <div className="dd-flex dd-bg-gray-100 dd-p-1 dd-rounded-md">
              <button
                type="button"
                onClick={() => setMethod('email')}
                className={`dd-flex-1 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2 dd-text-sm dd-font-medium dd-rounded-md dd-transition-colors ${
                  method === 'email' ? 'dd-bg-white dd-text-gray-900 dd-shadow-sm' : 'dd-text-gray-500 hover:dd-text-gray-700'
                }`}
              >
                <Mail size={15} />
                <span>{t('common.email', 'Email')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMethod('phone')}
                className={`dd-flex-1 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-2 dd-text-sm dd-font-medium dd-rounded-md dd-transition-colors ${
                  method === 'phone' ? 'dd-bg-white dd-text-gray-900 dd-shadow-sm' : 'dd-text-gray-500 hover:dd-text-gray-700'
                }`}
              >
                <Phone size={15} />
                <span>{t('common.phone', 'Phone')}</span>
              </button>
            </div>
          ) : null}

          {mode === 'signup' ? renderNameFields() : null}
          {renderIdentityFields()}

          <CobaltInput
            type={showPassword ? 'text' : 'password'}
            label={t('common.password', 'Password')}
            labelAction={mode === 'login' && onForgotPassword ? (
              <button
                type="button"
                onClick={onForgotPassword}
                style={{ ...plainIconButtonStyle, color: 'var(--dd-accent, #2563eb)' }}
                className="dd-text-xs dd-font-medium hover:dd-underline dd-transition-all"
              >
                {t('common.forgot_password', 'Forgot password?')}
              </button>
            ) : undefined}
            placeholder="••••••••"
            value={password}
            onChange={setPassword}
            isPassword={true}
            showPass={showPassword}
            onTogglePass={() => setShowPassword((x) => !x)}
            dir="ltr"
          />

          {mode === 'signup' && passwordRequirements && passwordRequirements.length > 0 ? (
            <CobaltPasswordRequirements requirements={passwordRequirements} hint={passwordPolicyHint} showProgress />
          ) : null}

          {mode !== 'signup' && method === 'phone' && phoneCountryMode === 'none' && phoneLiveError ? (
            <div className="dd-text-sm dd-font-medium dd-text-rose-600">{phoneLiveError}</div>
          ) : null}

          {bannedHtml && !error ? (
            <div className="dd-p-3 dd-bg-amber-50 dd-text-amber-800 dd-rounded-md dd-text-sm dd-text-center dd-border dd-border-amber-200" dangerouslySetInnerHTML={{ __html: bannedHtml }} />
          ) : null}
          {error ? <div className="dd-p-3 dd-bg-rose-50 dd-text-rose-700 dd-rounded-md dd-text-sm dd-text-center dd-border dd-border-rose-200 dd-font-medium">{error}</div> : null}
          {success ? <div className="dd-p-3 dd-bg-emerald-50 dd-text-emerald-700 dd-rounded-md dd-text-sm dd-text-center dd-border dd-border-emerald-200">{success}</div> : null}

          {recaptchaNode}
          {consentNode}

          <button
            type="submit"
            disabled={loading}
            style={{
              appearance: 'none',
              WebkitAppearance: 'none',
              backgroundImage: 'none',
              background: 'var(--dd-btn-bg, #2563eb)',
              color: 'var(--dd-btn-text, #ffffff)',
              WebkitTextFillColor: 'var(--dd-btn-text, #ffffff)',
            }}
            className="dd-w-full dd-py-2.5 dd-rounded-md dd-text-sm dd-font-medium dd-transition-colors disabled:dd-opacity-70 disabled:dd-cursor-not-allowed hover:dd-brightness-95"
          >
            {loading
              ? t('auth.loading.processing', 'Processing...')
              : mode === 'login'
                ? t('auth.cobalt.action.login', 'Continue')
                : t('common.create_account', 'Create account')}
          </button>
        </form>

        {googleSignInNode ? <div className="dd-mt-6">{googleSignInNode}</div> : null}

        <div className="dd-mt-6 dd-text-center dd-text-sm dd-text-gray-500">
          {mode === 'login'
            ? t('common.dont_have_account', "Don't have an account?")
            : t('common.already_have_account', 'Already have an account?')}{' '}
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            style={{ ...plainIconButtonStyle, color: 'var(--dd-accent, #2563eb)' }}
            className="dd-font-medium hover:dd-underline dd-transition-all"
          >
            {mode === 'login'
              ? t('auth.signupNow', 'Create one')
              : t('common.sign_in', 'Sign in')}
          </button>
        </div>
      </div>
    </div>
  )
}
