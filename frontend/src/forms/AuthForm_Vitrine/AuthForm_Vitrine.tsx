import React, { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Lock, Mail, Phone, User, type LucideIcon } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { motion, AnimatePresence } from 'motion/react'
import { DEFAULT_VITRINE_SLIDE_ICONS, normalizeVitrineCustomization, type VitrineCustomization, type VitrineEditorPreview } from './customization'
import { getVitrineIcon } from './icons'
import countriesData from '../../data/countries.json'
import PasswordRequirements from '../../shared/PasswordRequirements'
import type { RequirementItem } from '../../shared/passwordPolicy'
import CountryFlag from '../../shared/components/CountryFlag'

function getStoreCurrency(): string {
  const cfg = (typeof window !== 'undefined' ? (window as any).DracoDeskPro : null) || {}
  return String(cfg.currencySymbol || cfg.currencyCode || '')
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

const allCountries: Country[] = (countriesData as any[]).map((c) => ({
  name: String(c?.name || '').trim(),
  iso: String(c?.iso || '').trim().toUpperCase(),
  dial: String(c?.dial || '').trim(),
  flag: String(c?.flag || '').trim(),
})).filter((c) => c.name && c.iso && c.dial)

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
  phoneNoneTargetCountry?: Country
  phoneNoneTargetDial?: string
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
  customization?: VitrineCustomization
  editorPreview?: VitrineEditorPreview
  onForgotPassword?: () => void
  onSubmit: (e: React.FormEvent) => void
  passwordRequirements?: RequirementItem[]
  passwordPolicyHint?: string
}

type AdsInputProps = {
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

const AdsInput: React.FC<AdsInputProps> = ({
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
  const inputProtectionStyle: React.CSSProperties = {
    appearance: 'none',
    WebkitAppearance: 'none',
    backgroundImage: 'none',
    WebkitTextFillColor: '#0f172a',
    color: '#0f172a',
  }
  const iconButtonStyle: React.CSSProperties = {
    appearance: 'none',
    WebkitAppearance: 'none',
    background: 'transparent',
    backgroundImage: 'none',
    boxShadow: 'none',
    color: '#2563eb',
    zIndex: 2,
  }

  return (
    <div className="dd-relative dd-group">
      {Icon ? (
        <div className="dd-pointer-events-none dd-absolute dd-top-1/2 dd-z-[1] dd--translate-y-1/2 dd-left-4 dd-text-slate-400 group-focus-within:dd-text-blue-600">
          <Icon size={18} />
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
        className={`dd-block dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-py-3.5 dd-text-sm dd-font-medium dd-transition-all focus:dd-border-blue-500 focus:dd-bg-white focus:dd-outline-none focus:dd-shadow-[0_0_0_4px_rgba(59,130,246,0.08)] ${
          isPassword
            ? 'dd-pl-12 dd-pr-12'
            : Icon
              ? 'dd-pl-12 dd-pr-4'
              : 'dd-px-4'
        } dd-placeholder:text-slate-400`}
      />
      {isPassword ? (
        <button
          type="button"
          onClick={onTogglePass}
          style={iconButtonStyle}
          aria-label={t('auth.password.toggleVisibility', 'Toggle password visibility')}
          className="dd-password-toggle dd-absolute dd-inset-y-0 dd-right-1.5 dd-z-[3] dd-flex dd-w-11 dd-items-center dd-justify-center dd-rounded-xl dd-bg-transparent dd-p-0 dd-text-blue-600 hover:dd-text-blue-700 dd-transition-colors focus:dd-outline-none"
        >
          <PasswordToggleGlyph revealed={showPass} />
        </button>
      ) : null}
    </div>
  )
}

export default function AuthVitrine(props: Props) {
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
    phoneLiveError,
    phoneNoneTargetCountry,
    phoneNoneTargetDial,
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
    customization,
    editorPreview,
    onForgotPassword,
    onSubmit,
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
    WebkitTextFillColor: '#0f172a',
    color: '#0f172a',
  }

  const [currentAd, setCurrentAd] = useState(0)
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [showSignupPassword, setShowSignupPassword] = useState(false)
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)

  const normalizedCustomization = normalizeVitrineCustomization(customization)
  const isEditorPreview = !!editorPreview?.disableAutoRotate
  // When the customization is not yet initialized (i.e. the admin has not
  // saved the template even once), fall back to the built-in default
  // content so the storefront shows meaningful slides without any editor
  // action. After the first save, respect the admin's saved values — even
  // if a field is intentionally cleared.
  const hasAnyCustomization = normalizedCustomization.initialized === true

  // Resolve the icon saved for a slide. When the template has never been
  // saved, fall back to the merchant defaults so a fresh install no longer
  // shows the old corporate icons. After the first save we respect the
  // admin's choice — including an intentionally cleared icon.
  const getSlideIcon = (index: number): LucideIcon | null => {
    const saved = normalizedCustomization.slides[index]?.icon || ''
    const fallback = hasAnyCustomization ? '' : (DEFAULT_VITRINE_SLIDE_ICONS[index] || '')
    return getVitrineIcon(saved || fallback) || null
  }

  const allAds = [
    {
      enabled: normalizedCustomization.slides[0]?.enabled !== false,
      title: hasAnyCustomization ? (normalizedCustomization.slides[0]?.title || '') : t('auth.vitrine.slide1.title', 'Up to 50% off on new arrivals'),
      desc: hasAnyCustomization ? (normalizedCustomization.slides[0]?.description || '') : t('auth.vitrine.slide1.desc', 'Discover the latest trends at unbeatable prices. Shop now and enjoy free shipping on your first order.'),
      titleColor: normalizedCustomization.slides[0]?.titleColor || '',
      descriptionColor: normalizedCustomization.slides[0]?.descriptionColor || '',
      icon: getSlideIcon(0),
      promoText: normalizedCustomization.slides[0]?.promoText || '',
      promoColor: normalizedCustomization.slides[0]?.promoColor || '',
    },
    {
      enabled: normalizedCustomization.slides[1]?.enabled !== false,
      title: hasAnyCustomization ? (normalizedCustomization.slides[1]?.title || '') : t('auth.vitrine.slide2.title', 'Free shipping over 200 {currency}').replace('{currency}', getStoreCurrency()).trim(),
      desc: hasAnyCustomization ? (normalizedCustomization.slides[1]?.description || '') : t('auth.vitrine.slide2.desc', 'We deliver your orders straight to your door — fast, safe, and free for every order over 200 {currency}.').replace('{currency}', getStoreCurrency()).trim(),
      titleColor: normalizedCustomization.slides[1]?.titleColor || '',
      descriptionColor: normalizedCustomization.slides[1]?.descriptionColor || '',
      icon: getSlideIcon(1),
      promoText: normalizedCustomization.slides[1]?.promoText || '',
      promoColor: normalizedCustomization.slides[1]?.promoColor || '',
    },
    {
      enabled: normalizedCustomization.slides[2]?.enabled !== false,
      title: hasAnyCustomization ? (normalizedCustomization.slides[2]?.title || '') : t('auth.ecomAds.slide3.title', '14-day money-back guarantee'),
      desc: hasAnyCustomization ? (normalizedCustomization.slides[2]?.description || '') : t('auth.vitrine.slide3.desc', 'Shop with confidence thanks to our flexible return policy and friendly customer support.'),
      titleColor: normalizedCustomization.slides[2]?.titleColor || '',
      descriptionColor: normalizedCustomization.slides[2]?.descriptionColor || '',
      icon: getSlideIcon(2),
      promoText: normalizedCustomization.slides[2]?.promoText || '',
      promoColor: normalizedCustomization.slides[2]?.promoColor || '',
    },
  ]
  // Filter out disabled slides. In editor preview, keep the forced slide
  // included so the user can edit its content while toggled off.
  const forcedIdx = typeof editorPreview?.forceSlideIndex === 'number' ? editorPreview.forceSlideIndex : -1
  const ads = allAds.filter((ad, i) => ad.enabled || i === forcedIdx)

  // Compute gradient style from customization (per-field fallback)
  const gradientFrom = normalizedCustomization.gradientFrom || '#f43f5e'
  const gradientTo = normalizedCustomization.gradientTo || '#f97316'
  const gradientStyle: React.CSSProperties = {}
  if (normalizedCustomization.gradientFrom || normalizedCustomization.gradientTo) {
    gradientStyle.background = `linear-gradient(to bottom right, ${gradientFrom}, ${gradientTo})`
  }

  // نمط خلفية الصفحة الكاملة خلف الكارد. يُطبَّق فقط عندما يكون showBackground مفعّلاً
  // (احترام إعدادات الموقع). في وضع "transparent" نُرجع transparent ليُظهر خلفية الموقع.
  const pageBgStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!showBackground) return undefined
    const { pageBgMode, pageBgColor1, pageBgColor2 } = normalizedCustomization
    if (pageBgMode === 'transparent') {
      return { background: 'transparent' }
    }
    if (pageBgMode === 'solid' && pageBgColor1) {
      return { background: pageBgColor1 }
    }
    // gradient (افتراضي): إما بلونين مخصصين، أو الـ fallback من CSS (slate-50).
    if (pageBgColor1 || pageBgColor2) {
      const c1 = pageBgColor1 || '#f8fafc'
      const c2 = pageBgColor2 || '#e2e8f0'
      return { background: `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)` }
    }
    return undefined
  }, [
    showBackground,
    normalizedCustomization.pageBgMode,
    normalizedCustomization.pageBgColor1,
    normalizedCustomization.pageBgColor2,
  ])

  // Theme colors from customization
  const buttonColor = normalizedCustomization.buttonColor || ''
  const buttonTextColor = normalizedCustomization.buttonTextColor || ''

  // Helper function to get button style based on customization
  const getButtonStyle = (): React.CSSProperties => {
    const style: React.CSSProperties = {}
    if (buttonColor) {
      style.backgroundColor = buttonColor
    }
    if (buttonTextColor) {
      style.color = buttonTextColor
    }
    return style
  }

  useEffect(() => {
    if (editorPreview?.disableAutoRotate) {
      return
    }
    const timer = window.setInterval(() => {
      setCurrentAd((prev) => (prev + 1) % ads.length)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [ads.length, editorPreview?.disableAutoRotate])

  useEffect(() => {
    if (typeof editorPreview?.forceSlideIndex !== 'number') {
      return
    }
    // Map the raw slide index (in allAds) to the filtered ads index.
    const rawIdx = Math.max(0, Math.min(allAds.length - 1, editorPreview.forceSlideIndex))
    const filteredIdx = ads.findIndex((_, i) => {
      // The filtered array preserves order; find which raw index maps here.
      return ads[i] === allAds[rawIdx]
    })
    setCurrentAd(filteredIdx >= 0 ? filteredIdx : 0)
  }, [ads, allAds, editorPreview?.forceSlideIndex])

  useEffect(() => {
    setShowLoginPassword(false)
    setShowSignupPassword(false)
  }, [mode])

  const filteredCountries = enabledCountries
    .filter((country) => {
      const q = String(countrySearch || '').trim().toLowerCase()
      if (!q) return true
      return country.name.toLowerCase().includes(q) || country.iso.toLowerCase().includes(q) || country.dial.toLowerCase().includes(q)
    })
    .slice(0, 250)

  const noneTargetCountry = useMemo(() => {
    const targetIso = String(phoneNoneTargetCountry?.iso || '').toUpperCase() || 'SA'
    return allCountries.find((c) => c.iso === targetIso) || allCountries[0]
  }, [phoneNoneTargetCountry])

  const noneLocalPlaceholder = useMemo(() => getLocalPhonePlaceholder(String(phoneNoneTargetCountry?.iso || 'SA')), [phoneNoneTargetCountry])

  const showSignupMethodToggle = mode === 'signup' && !signupShowsBothIdentity && signupEmailRequired === signupPhoneRequired

  const MethodToggle = ({ currentMethod }: { currentMethod: AuthMethod }) => (
    <div className="dd-relative dd-flex dd-rounded-2xl dd-bg-slate-100 dd-p-1">
      <div
        className={`dd-absolute dd-top-1 dd-bottom-1 dd-w-[calc(50%-4px)] dd-rounded-xl dd-bg-white dd-shadow-sm dd-transition-all dd-duration-300 ${
          currentMethod === 'email'
            ? (isRtl ? 'dd-right-1' : 'dd-left-1')
            : (isRtl ? 'dd-right-[calc(50%+2px)]' : 'dd-left-[calc(50%+2px)]')
        }`}
      />
      <button
        type="button"
        onClick={() => setMethod('email')}
        style={plainButtonStyle}
        className={`dd-relative dd-z-10 dd-flex-1 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-3 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'email' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-800'
        }`}
      >
        <Mail size={16} />
        <span>{t('common.email', 'Email')}</span>
      </button>
      <button
        type="button"
        onClick={() => setMethod('phone')}
        style={plainButtonStyle}
        className={`dd-relative dd-z-10 dd-flex-1 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-py-3 dd-text-sm dd-font-semibold dd-transition-colors ${
          currentMethod === 'phone' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-800'
        }`}
      >
        <Phone size={16} />
        <span>{t('common.phone', 'Phone')}</span>
      </button>
    </div>
  )

  const renderPhoneListInput = (requiredLabel: string) => (
    <div className="dd-space-y-2.5">
      <label className="dd-block dd-text-xs dd-font-semibold dd-uppercase dd-tracking-[0.18em] dd-text-slate-500">{requiredLabel}</label>
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-[165px_1fr] dd-gap-3">
        <div className="dd-relative" ref={countryDropdownRef}>
          <button
            type="button"
            onClick={() => setCountryOpen(!countryOpen)}
            style={{ ...plainButtonStyle, outline: 'none', boxShadow: 'none' }}
            className="dd-block dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-px-4 dd-py-3.5 dd-text-sm dd-font-medium dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-200"
            onFocus={(e) => { e.currentTarget.style.outline = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
            onMouseDown={(e) => { e.preventDefault(); }}
          >
            {selectedCountry ? (
              <span className="dd-flex dd-items-center dd-justify-between dd-gap-2">
                <span className="dd-flex dd-items-center dd-gap-2 dd-truncate">
                  <CountryFlag iso={selectedCountry.iso} />
                  <span className="dd-truncate">{selectedCountry.name}</span>
                </span>
                <span className="dd-text-xs dd-text-slate-500">{selectedCountry.dial}</span>
              </span>
            ) : (
              <span>{t('auth.country.select', 'Select country')}</span>
            )}
          </button>
          {countryOpen ? (
            <div className="dd-absolute dd-z-50 dd-mt-2 dd-w-[320px] sm:dd-w-[360px] dd-max-w-[80vw] dd-overflow-hidden dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-white dd-shadow-xl" style={{ background: '#ffffff' }}>
              <div className="dd-border-b dd-border-slate-100 dd-p-3">
                <input
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  style={{ ...inputProtectionStyle, background: '#f8fafc', color: '#0f172a', WebkitTextFillColor: '#0f172a' }}
                  className="dd-w-full dd-rounded-xl dd-border dd-border-slate-200 dd-p-3 dd-text-sm dd-font-medium dd-text-slate-900 focus:dd-outline-none focus:dd-border-blue-500"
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
                        background: active ? '#eff6ff' : (hoveredCountry === country.iso ? '#f8fafc' : 'transparent'),
                        color: active ? '#1d4ed8' : '#334155',
                      }}
                      onMouseEnter={() => setHoveredCountry(country.iso)}
                      onMouseLeave={() => setHoveredCountry(null)}
                      className={`dd-flex dd-w-full dd-items-center dd-justify-between dd-gap-3 dd-border-b dd-border-slate-100 dd-px-4 dd-py-3 dd-text-sm dd-font-medium`}
                    >
                      <span className="dd-flex dd-items-center dd-gap-2 dd-truncate" style={{ color: 'inherit' }}>
                        <CountryFlag iso={country.iso} />
                        <span className="dd-truncate" style={{ color: 'inherit' }}>{country.name}</span>
                      </span>
                      <span className="dd-flex dd-items-center dd-gap-2">
                        <span className="dd-text-xs" style={{ color: '#94a3b8' }}>{country.iso}</span>
                        <span className="dd-text-xs" style={{ color: '#64748b' }}>{country.dial}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
        <div className="dd-relative dd-group">
          <div className="dd-pointer-events-none dd-absolute dd-top-1/2 dd-z-[1] dd--translate-y-1/2 dd-text-slate-400 dd-left-4">
            <Phone size={18} />
          </div>
          <input
            type="tel"
            value={phone}
            onChange={(e) => onPhoneChange(String(e.target.value || ''))}
            onKeyDown={onPhoneKeyDown}
            style={inputProtectionStyle}
            className={`dd-block dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-py-3.5 dd-text-sm dd-font-medium dd-text-slate-900 focus:dd-outline-none focus:dd-border-blue-500 focus:dd-bg-white ${
              isRtl ? 'dd-pr-12 dd-pl-4 dd-text-right' : 'dd-pl-12 dd-pr-4 dd-text-left'
            } dd-placeholder:text-slate-400`}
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
    <div className="dd-space-y-2.5">
      <label className="dd-block dd-text-xs dd-font-semibold dd-uppercase dd-tracking-[0.18em] dd-text-slate-500">{t('common.phone_number', 'Phone number')}</label>
      <div className="dd-flex dd-items-stretch dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 focus-within:dd-border-blue-500 focus-within:dd-bg-white focus-within:dd-shadow-[0_0_0_4px_rgba(59,130,246,0.08)] dd-transition-all dd-overflow-hidden" style={{ direction: 'ltr' }}>
        <span className="dd-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-3.5 dd-whitespace-nowrap dd-select-none dd-border-r dd-border-slate-200" style={{ fontSize: '14px' }}>
          <CountryFlag iso={noneTargetCountry.iso} />
          <span className="dd-font-semibold dd-text-slate-500" style={{ fontSize: '14px' }}>{phoneNoneTargetDial || noneTargetCountry.dial || '+966'}</span>
        </span>
        <input
          type="tel"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          onKeyDown={onPhoneKeyDown}
          style={inputProtectionStyle}
          className="dd-flex-1 dd-border-none dd-bg-transparent dd-py-3.5 dd-px-3 dd-text-sm dd-font-medium dd-text-slate-900 dd-placeholder:text-slate-400 focus:dd-outline-none focus:dd-ring-0"
          placeholder={noneLocalPlaceholder}
          autoComplete="off"
          dir="ltr"
        />
      </div>
      <p className="dd-text-xs dd-text-slate-400 dd-font-medium dd-mt-1">{t('auth.phone.hint_local', 'Please enter a valid local phone number for')} {noneTargetCountry.name}</p>
      {phoneLiveError ? <div className="dd-text-xs dd-font-semibold dd-text-rose-600 dd-mt-1">{phoneLiveError}</div> : null}
    </div>
  )

  const nameExample = (key: string, fallback: string) => {
    const example = t(key, fallback)
    return signupNameRequired ? example : `${example} (${t('common.optional', 'Optional')})`
  }

  const renderNameFields = () => {
    if (!(nameFieldEnabled || signupNameRequired)) return null
    if (nameFieldMode === 'full') {
      return <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.full.placeholder', 'Example: John Doe')} value={name} onChange={setName} dir={uiDir} />
    }
    if (nameFieldMode === 'first_last') {
      return (
        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 dd-gap-4">
          <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.first.placeholder', 'Example: John')} value={firstName} onChange={setFirstName} dir={uiDir} />
          <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.last.placeholder', 'Example: Doe')} value={lastName} onChange={setLastName} dir={uiDir} />
        </div>
      )
    }
    return (
      <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-3 dd-gap-4">
        <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.first.placeholder', 'Example: John')} value={firstName} onChange={setFirstName} dir={uiDir} />
        <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.father.placeholder', 'Example: Michael')} value={fatherName} onChange={setFatherName} dir={uiDir} />
        <AdsInput icon={User} type="text" placeholder={nameExample('auth.name.last.placeholder', 'Example: Doe')} value={lastName} onChange={setLastName} dir={uiDir} />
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
      <AdsInput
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
      className={`dd-auth dd-min-h-screen dd-w-full dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6 ${showBackground && !pageBgStyle ? 'dd-bg-slate-50' : showBackground ? '' : 'dd-bg-transparent'}`}
      style={(() => {
        // عند عدم وجود pageBgStyle المخصص من JS نُبقي على السلوك الأصلي
        // (dd-bg-slate-50 من الكلاسات). في الحالة الأخرى نحقن الـ style المخصص.
        if (showBackground && !pageBgStyle) {
          return { direction: uiDir, colorScheme: 'light' }
        }
        return { direction: uiDir, colorScheme: 'light', ...(pageBgStyle || {}) }
      })()}
    >
      <div className="dd-w-full dd-max-w-[980px] dd-rounded-[2rem] dd-border dd-border-slate-200/80 dd-bg-white dd-shadow-[0_20px_80px_rgba(15,23,42,0.08)] dd-overflow-hidden">
        <div className={`dd-flex dd-flex-col ${isRtl ? 'md:dd-flex-row-reverse' : 'md:dd-flex-row'}`}>
          {/* Ad Slider Panel - hidden on mobile, shown on desktop */}
          <div className="dd-hidden md:dd-flex md:dd-w-5/12 dd-overflow-hidden dd-p-8 sm:dd-p-10 dd-flex-col dd-justify-between dd-relative" style={gradientStyle.background ? gradientStyle : { background: 'linear-gradient(to bottom right, #eff6ff, #ffffff, #eef2ff)' }}>
            {showBackground ? (
              <>
                <div className="dd-pointer-events-none dd-absolute dd--top-20 dd-right-0 dd-h-64 dd-w-64 dd-rounded-full dd-bg-blue-200/55 dd-blur-3xl" />
                <div className="dd-pointer-events-none dd-absolute dd-bottom-0 dd-left-0 dd-h-56 dd-w-56 dd-rounded-full dd-bg-indigo-200/45 dd-blur-3xl" />
              </>
            ) : null}
            <div className="dd-relative dd-z-10">
              {(() => {
                const CurrentSlideIcon = ads[currentAd]?.icon
                if (!CurrentSlideIcon) return null
                return (
                  <div className="dd-mb-8 dd-flex dd-h-14 dd-w-14 dd-items-center dd-justify-center dd-rounded-2xl dd-bg-blue-600 dd-text-white dd-shadow-lg dd-shadow-blue-600/20">
                    <CurrentSlideIcon size={24} />
                  </div>
                )
              })()}
              <div className="dd-relative dd-min-h-[180px]">
                {ads.map((ad, idx) => (
                  <div
                    key={idx}
                    className={`dd-absolute dd-inset-0 dd-transition-all dd-duration-500 ${
                      idx === currentAd ? 'dd-opacity-100 dd-translate-y-0' : 'dd-pointer-events-none dd-opacity-0 dd-translate-y-4'
                    }`}
                  >
                    {ad.title ? (
                      <h2 className="dd-mb-4 dd-text-2xl dd-font-bold dd-leading-tight dd-text-slate-950" style={ad.titleColor ? { color: ad.titleColor } : undefined}>{ad.title}</h2>
                    ) : null}
                    {ad.desc ? (
                      <p className="dd-text-sm dd-leading-7 dd-text-slate-700" style={ad.descriptionColor ? { color: ad.descriptionColor } : undefined}>{ad.desc}</p>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="dd-mt-8 dd-flex dd-gap-2">
                {ads.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (!isEditorPreview) setCurrentAd(idx)
                    }}
                    disabled={isEditorPreview}
                    style={plainButtonStyle}
                    className={idx === currentAd
                      ? 'dd-h-1.5 dd-w-8 dd-rounded-full dd-bg-blue-600 dd-transition-all dd-duration-300'
                      : `dd-h-1.5 dd-w-2 dd-rounded-full dd-transition-all dd-duration-300 ${isEditorPreview ? 'dd-bg-blue-200' : 'dd-bg-blue-200 hover:dd-bg-blue-300'}`}
                  />
                ))}
              </div>
            </div>
            {(() => {
              const currentPromoText = ads[currentAd]?.promoText
              const currentPromoColor = ads[currentAd]?.promoColor
              if (!currentPromoText) return null
              return (
                <div className="dd-relative dd-z-10 dd-mt-10">
                  <div className="dd-inline-flex dd-items-center dd-rounded-full dd-bg-white/80 dd-px-4 dd-py-2 dd-text-sm dd-font-semibold dd-text-slate-800 dd-shadow-sm">
                    <span style={currentPromoColor ? { color: currentPromoColor } : undefined}>{currentPromoText}</span>
                  </div>
                </div>
              )
            })()}
          </div>

          {/* Form Panel */}
          <div className="dd-w-full md:dd-w-7/12 dd-p-6 sm:dd-p-12 dd-flex dd-flex-col dd-justify-center">
            <div className="dd-mb-8">
              <h1 className="dd-mb-2 dd-text-3xl dd-font-bold dd-text-slate-900">
                {mode === 'login' ? t('common.sign_in', 'Login') : t('auth.tab.signup', 'Sign up')}
              </h1>
              <p className="dd-text-sm dd-text-slate-500">
                {mode === 'login'
                  ? t('auth.header.loginDescription', 'Welcome back! We are glad to see you again.')
                  : t('auth.header.signupDescription', 'Create your account now and get started with us.')}
              </p>
            </div>
            <div className="dd-mb-6 dd-grid dd-grid-cols-2 dd-gap-2 dd-rounded-2xl dd-bg-slate-100 dd-p-1 dd-relative">
              {/* Sliding capsule */}
              <div
                className={`dd-absolute dd-top-1 dd-bottom-1 dd-w-[calc(50%-4px)] dd-bg-white dd-rounded-xl dd-shadow-sm dd-transition-all dd-duration-300 dd-ease-out ${
                  isRtl
                    ? (mode === 'login' ? 'dd-right-1' : 'dd-right-[calc(50%+2px)]')
                    : (mode === 'login' ? 'dd-left-1' : 'dd-left-[calc(50%+2px)]')
                }`}
              />
              <button
                type="button"
                onClick={() => setMode('login')}
                style={plainButtonStyle}
                className={`dd-relative dd-z-10 dd-rounded-xl dd-py-3 dd-text-sm dd-font-semibold dd-transition-colors ${
                  mode === 'login' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-800'
                }`}
              >
                {t('common.sign_in', 'Login')}
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                style={plainButtonStyle}
                className={`dd-relative dd-z-10 dd-rounded-xl dd-py-3 dd-text-sm dd-font-semibold dd-transition-colors ${
                  mode === 'signup' ? 'dd-text-slate-900' : 'dd-text-slate-500 hover:dd-text-slate-800'
                }`}
              >
                {t('auth.tab.signup', 'Sign up')}
              </button>
            </div>
            <form className="dd-space-y-5" onSubmit={onSubmit}>
              {googleSignInNode}
              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="dd-space-y-5"
                >
                  {(mode === 'login' && showMethodToggle) || showSignupMethodToggle ? <MethodToggle currentMethod={method} /> : null}
                  {mode === 'signup' ? renderNameFields() : null}
                  {mode === 'signup' && signupShowsBothIdentity ? (
                    <>
                      <AdsInput icon={Mail} type="email" placeholder="name@company.com" value={email} onChange={setEmail} dir="ltr" />
                      {phoneCountryMode === 'list'
                        ? renderPhoneListInput(signupPhoneRequired ? t('common.phone_number', 'Phone number') : t('auth.identity.phone.optional', 'Phone number (optional)'))
                        : phoneCountryMode === 'none'
                          ? renderNoneModePhoneInput()
                          : <AdsInput icon={Phone} type="tel" placeholder="05xxxxxxxx" value={phone} onChange={onPhoneChange} onKeyDown={onPhoneKeyDown} dir="ltr" />}
                    </>
                  ) : (
                    renderSingleIdentityInput()
                  )}
                  {mode !== 'signup' && method === 'phone' && phoneCountryMode === 'none' && phoneLiveError ? (
                    <div className="dd-text-xs dd-font-semibold dd-text-rose-600">{phoneLiveError}</div>
                  ) : null}
                  <div>
                    <div className="dd-mb-2 dd-flex dd-items-center dd-justify-between">
                      <label className="dd-block dd-text-xs dd-font-semibold dd-uppercase dd-tracking-[0.18em] dd-text-slate-500">
                        {t('common.password', 'Password')}
                      </label>
                      {mode === 'login' ? (
                        <button type="button" onClick={onForgotPassword} style={plainButtonStyle} className="dd-text-xs dd-font-medium dd-text-blue-600 hover:dd-underline">
                          {t('common.forgot_password', 'Forgot password?')}
                        </button>
                      ) : null}
                    </div>
                    <AdsInput
                      icon={Lock}
                      type={mode === 'login' ? (showLoginPassword ? 'text' : 'password') : (showSignupPassword ? 'text' : 'password')}
                      placeholder="••••••••"
                      value={password}
                      onChange={setPassword}
                      isPassword={true}
                      showPass={mode === 'login' ? showLoginPassword : showSignupPassword}
                      onTogglePass={mode === 'login' ? (() => setShowLoginPassword((x) => !x)) : (() => setShowSignupPassword((x) => !x))}
                      dir="ltr"
                    />
                  </div>

                  {mode === 'signup' && passwordRequirements && passwordRequirements.length > 0 ? (
                    <PasswordRequirements requirements={passwordRequirements} hint={passwordPolicyHint} variant="vitrine" />
                  ) : null}

                  {bannedHtml && !error ? (
                    <div className="dd-rounded-2xl dd-border dd-border-amber-200 dd-bg-amber-50 dd-p-4 dd-text-center dd-text-sm dd-text-amber-800" dangerouslySetInnerHTML={{ __html: bannedHtml }} />
                  ) : null}
                  {error ? <div className="dd-rounded-2xl dd-bg-rose-50 dd-p-3 dd-text-center dd-text-sm dd-text-rose-600">{error}</div> : null}
                  {success ? <div className="dd-rounded-2xl dd-bg-emerald-50 dd-p-3 dd-text-center dd-text-sm dd-text-emerald-600">{success}</div> : null}
                </motion.div>
              </AnimatePresence>
              {recaptchaNode}
              {consentNode}
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                style={{ ...controlResetStyle, ...getButtonStyle() }}
                className={`dd-flex dd-w-full dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-px-4 dd-py-3.5 dd-text-sm dd-font-bold dd-transition-colors disabled:dd-cursor-not-allowed disabled:dd-opacity-70 ${
                  buttonColor ? '' : 'dd-bg-blue-600 hover:dd-bg-blue-700'
                } ${buttonTextColor ? '' : 'dd-text-white'}`}
              >
                <span>{loading ? t('auth.loading.processing', 'Processing...') : (mode === 'login' ? t('auth.loginButton', 'Log in') : t('auth.signupButton', 'Create account'))}</span>
                {!loading ? <ArrowLeft size={16} className={isRtl ? '' : 'dd-rotate-180'} /> : null}
              </motion.button>
            </form>
            <div className="dd-mt-8 dd-text-center">
              <p className="dd-text-sm dd-text-slate-500">
                {mode === 'login' ? t('auth.switch.noAccount', 'Need an account?') : t('common.already_have_account', 'Already have an account?')}
                <button
                  type="button"
                  onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
                  style={plainButtonStyle}
                  className="dd-font-bold dd-text-blue-600 hover:dd-underline"
                >
                  {mode === 'login' ? t('auth.switch.createAccount', 'Create one') : t('common.sign_in', 'Log in')}
                </button>
              </p>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}
