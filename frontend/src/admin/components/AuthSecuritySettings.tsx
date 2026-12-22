import React, { useState, useEffect, useRef } from 'react'
import { 
  Shield, Users, Loader2, CheckCircle, AlertCircle, 
  Lock, AtSign, Phone, Edit3, X, Bold, Italic, Underline, 
  List, ListOrdered, Link as LinkIcon, Unlink, Type, 
  AlignLeft, Eraser, Info, AlertTriangle, User, Search, 
  Globe, Check, ShieldCheck, Scale, Copy, Chrome,
  Mail, Link2, ChevronDown, Eye, EyeOff, Plus, Minus,
  RotateCcw, Save, KeyRound, Hash, Shuffle, SlidersHorizontal
} from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import CountryFlag from '../../shared/components/CountryFlag'
import { useInterfaceSettings } from '../context/InterfaceSettingsContext'
import { useModules } from '../../shared/ModulesContext'
import { ProLockBadge, ProLockNotice } from './ProLockNotice'
import ProShowcase, { type ProShowcaseFeature } from './ProShowcase'
import { AdminTabContainer } from '../../shared/components/AdminTabContainer'

// --- Types & Helpers ---

const countriesData = [
  { name: "Afghanistan", iso: "AF", dial: "+93", flag: "AF" },
  { name: "Albania", iso: "AL", dial: "+355", flag: "AL" },
  { name: "Algeria", iso: "DZ", dial: "+213", flag: "DZ" },
  { name: "Andorra", iso: "AD", dial: "+376", flag: "AD" },
  { name: "Angola", iso: "AO", dial: "+244", flag: "AO" },
  { name: "Argentina", iso: "AR", dial: "+54", flag: "AR" },
  { name: "Armenia", iso: "AM", dial: "+374", flag: "AM" },
  { name: "Australia", iso: "AU", dial: "+61", flag: "AU" },
  { name: "Austria", iso: "AT", dial: "+43", flag: "AT" },
  { name: "Azerbaijan", iso: "AZ", dial: "+994", flag: "AZ" },
  { name: "Bahamas", iso: "BS", dial: "+1-242", flag: "BS" },
  { name: "Bahrain", iso: "BH", dial: "+973", flag: "BH" },
  { name: "Bangladesh", iso: "BD", dial: "+880", flag: "BD" },
  { name: "Barbados", iso: "BB", dial: "+1-246", flag: "BB" },
  { name: "Belarus", iso: "BY", dial: "+375", flag: "BY" },
  { name: "Belgium", iso: "BE", dial: "+32", flag: "BE" },
  { name: "Belize", iso: "BZ", dial: "+501", flag: "BZ" },
  { name: "Benin", iso: "BJ", dial: "+229", flag: "BJ" },
  { name: "Bhutan", iso: "BT", dial: "+975", flag: "BT" },
  { name: "Bolivia", iso: "BO", dial: "+591", flag: "BO" },
  { name: "Bosnia and Herzegovina", iso: "BA", dial: "+387", flag: "BA" },
  { name: "Botswana", iso: "BW", dial: "+267", flag: "BW" },
  { name: "Brazil", iso: "BR", dial: "+55", flag: "BR" },
  { name: "Brunei", iso: "BN", dial: "+673", flag: "BN" },
  { name: "Bulgaria", iso: "BG", dial: "+359", flag: "BG" },
  { name: "Burkina Faso", iso: "BF", dial: "+226", flag: "BF" },
  { name: "Burundi", iso: "BI", dial: "+257", flag: "BI" },
  { name: "Cambodia", iso: "KH", dial: "+855", flag: "KH" },
  { name: "Cameroon", iso: "CM", dial: "+237", flag: "CM" },
  { name: "Canada", iso: "CA", dial: "+1", flag: "CA" },
  { name: "Cape Verde", iso: "CV", dial: "+238", flag: "CV" },
  { name: "Central African Republic", iso: "CF", dial: "+236", flag: "CF" },
  { name: "Chad", iso: "TD", dial: "+235", flag: "TD" },
  { name: "Chile", iso: "CL", dial: "+56", flag: "CL" },
  { name: "China", iso: "CN", dial: "+86", flag: "CN" },
  { name: "Colombia", iso: "CO", dial: "+57", flag: "CO" },
  { name: "Comoros", iso: "KM", dial: "+269", flag: "KM" },
  { name: "Congo", iso: "CG", dial: "+242", flag: "CG" },
  { name: "Costa Rica", iso: "CR", dial: "+506", flag: "CR" },
  { name: "Croatia", iso: "HR", dial: "+385", flag: "HR" },
  { name: "Cuba", iso: "CU", dial: "+53", flag: "CU" },
  { name: "Cyprus", iso: "CY", dial: "+357", flag: "CY" },
  { name: "Czech Republic", iso: "CZ", dial: "+420", flag: "CZ" },
  { name: "Denmark", iso: "DK", dial: "+45", flag: "DK" },
  { name: "Djibouti", iso: "DJ", dial: "+253", flag: "DJ" },
  { name: "Dominica", iso: "DM", dial: "+1-767", flag: "DM" },
  { name: "Dominican Republic", iso: "DO", dial: "+1-809", flag: "DO" },
  { name: "Ecuador", iso: "EC", dial: "+593", flag: "EC" },
  { name: "Egypt", iso: "EG", dial: "+20", flag: "EG" },
  { name: "El Salvador", iso: "SV", dial: "+503", flag: "SV" },
  { name: "Equatorial Guinea", iso: "GQ", dial: "+240", flag: "GQ" },
  { name: "Eritrea", iso: "ER", dial: "+291", flag: "ER" },
  { name: "Estonia", iso: "EE", dial: "+372", flag: "EE" },
  { name: "Ethiopia", iso: "ET", dial: "+251", flag: "ET" },
  { name: "Fiji", iso: "FJ", dial: "+679", flag: "FJ" },
  { name: "Finland", iso: "FI", dial: "+358", flag: "FI" },
  { name: "France", iso: "FR", dial: "+33", flag: "FR" },
  { name: "Gabon", iso: "GA", dial: "+241", flag: "GA" },
  { name: "Gambia", iso: "GM", dial: "+220", flag: "GM" },
  { name: "Georgia", iso: "GE", dial: "+995", flag: "GE" },
  { name: "Germany", iso: "DE", dial: "+49", flag: "DE" },
  { name: "Ghana", iso: "GH", dial: "+233", flag: "GH" },
  { name: "Greece", iso: "GR", dial: "+30", flag: "GR" },
  { name: "Grenada", iso: "GD", dial: "+1-473", flag: "GD" },
  { name: "Guatemala", iso: "GT", dial: "+502", flag: "GT" },
  { name: "Guinea", iso: "GN", dial: "+224", flag: "GN" },
  { name: "Guinea-Bissau", iso: "GW", dial: "+245", flag: "GW" },
  { name: "Guyana", iso: "GY", dial: "+592", flag: "GY" },
  { name: "Haiti", iso: "HT", dial: "+509", flag: "HT" },
  { name: "Honduras", iso: "HN", dial: "+504", flag: "HN" },
  { name: "Hungary", iso: "HU", dial: "+36", flag: "HU" },
  { name: "Iceland", iso: "IS", dial: "+354", flag: "IS" },
  { name: "India", iso: "IN", dial: "+91", flag: "IN" },
  { name: "Indonesia", iso: "ID", dial: "+62", flag: "ID" },
  { name: "Iran", iso: "IR", dial: "+98", flag: "IR" },
  { name: "Iraq", iso: "IQ", dial: "+964", flag: "IQ" },
  { name: "Ireland", iso: "IE", dial: "+353", flag: "IE" },
  { name: "Israel", iso: "IL", dial: "+972", flag: "IL" },
  { name: "Italy", iso: "IT", dial: "+39", flag: "IT" },
  { name: "Jamaica", iso: "JM", dial: "+1-876", flag: "JM" },
  { name: "Japan", iso: "JP", dial: "+81", flag: "JP" },
  { name: "Jordan", iso: "JO", dial: "+962", flag: "JO" },
  { name: "Kazakhstan", iso: "KZ", dial: "+7", flag: "KZ" },
  { name: "Kenya", iso: "KE", dial: "+254", flag: "KE" },
  { name: "Kiribati", iso: "KI", dial: "+686", flag: "KI" },
  { name: "Kuwait", iso: "KW", dial: "+965", flag: "KW" },
  { name: "Kyrgyzstan", iso: "KG", dial: "+996", flag: "KG" },
  { name: "Laos", iso: "LA", dial: "+856", flag: "LA" },
  { name: "Latvia", iso: "LV", dial: "+371", flag: "LV" },
  { name: "Lebanon", iso: "LB", dial: "+961", flag: "LB" },
  { name: "Lesotho", iso: "LS", dial: "+266", flag: "LS" },
  { name: "Liberia", iso: "LR", dial: "+231", flag: "LR" },
  { name: "Libya", iso: "LY", dial: "+218", flag: "LY" },
  { name: "Liechtenstein", iso: "LI", dial: "+423", flag: "LI" },
  { name: "Lithuania", iso: "LT", dial: "+370", flag: "LT" },
  { name: "Luxembourg", iso: "LU", dial: "+352", flag: "LU" },
  { name: "Madagascar", iso: "MG", dial: "+261", flag: "MG" },
  { name: "Malawi", iso: "MW", dial: "+265", flag: "MW" },
  { name: "Malaysia", iso: "MY", dial: "+60", flag: "MY" },
  { name: "Maldives", iso: "MV", dial: "+960", flag: "MV" },
  { name: "Mali", iso: "ML", dial: "+223", flag: "ML" },
  { name: "Malta", iso: "MT", dial: "+356", flag: "MT" },
  { name: "Marshall Islands", iso: "MH", dial: "+692", flag: "MH" },
  { name: "Mauritania", iso: "MR", dial: "+222", flag: "MR" },
  { name: "Mauritius", iso: "MU", dial: "+230", flag: "MU" },
  { name: "Mexico", iso: "MX", dial: "+52", flag: "MX" },
  { name: "Micronesia", iso: "FM", dial: "+691", flag: "FM" },
  { name: "Moldova", iso: "MD", dial: "+373", flag: "MD" },
  { name: "Monaco", iso: "MC", dial: "+377", flag: "MC" },
  { name: "Mongolia", iso: "MN", dial: "+976", flag: "MN" },
  { name: "Montenegro", iso: "ME", dial: "+382", flag: "ME" },
  { name: "Morocco", iso: "MA", dial: "+212", flag: "MA" },
  { name: "Mozambique", iso: "MZ", dial: "+258", flag: "MZ" },
  { name: "Myanmar", iso: "MM", dial: "+95", flag: "MM" },
  { name: "Namibia", iso: "NA", dial: "+264", flag: "NA" },
  { name: "Nauru", iso: "NR", dial: "+674", flag: "NR" },
  { name: "Nepal", iso: "NP", dial: "+977", flag: "NP" },
  { name: "Netherlands", iso: "NL", dial: "+31", flag: "NL" },
  { name: "New Zealand", iso: "NZ", dial: "+64", flag: "NZ" },
  { name: "Nicaragua", iso: "NI", dial: "+505", flag: "NI" },
  { name: "Niger", iso: "NE", dial: "+227", flag: "NE" },
  { name: "Nigeria", iso: "NG", dial: "+234", flag: "NG" },
  { name: "North Korea", iso: "KP", dial: "+850", flag: "KP" },
  { name: "North Macedonia", iso: "MK", dial: "+389", flag: "MK" },
  { name: "Norway", iso: "NO", dial: "+47", flag: "NO" },
  { name: "Oman", iso: "OM", dial: "+968", flag: "OM" },
  { name: "Pakistan", iso: "PK", dial: "+92", flag: "PK" },
  { name: "Palau", iso: "PW", dial: "+680", flag: "PW" },
  { name: "Palestine", iso: "PS", dial: "+970", flag: "PS" },
  { name: "Panama", iso: "PA", dial: "+507", flag: "PA" },
  { name: "Papua New Guinea", iso: "PG", dial: "+675", flag: "PG" },
  { name: "Paraguay", iso: "PY", dial: "+595", flag: "PY" },
  { name: "Peru", iso: "PE", dial: "+51", flag: "PE" },
  { name: "Philippines", iso: "PH", dial: "+63", flag: "PH" },
  { name: "Poland", iso: "PL", dial: "+48", flag: "PL" },
  { name: "Portugal", iso: "PT", dial: "+351", flag: "PT" },
  { name: "Qatar", iso: "QA", dial: "+974", flag: "QA" },
  { name: "Romania", iso: "RO", dial: "+40", flag: "RO" },
  { name: "Russia", iso: "RU", dial: "+7", flag: "RU" },
  { name: "Rwanda", iso: "RW", dial: "+250", flag: "RW" },
  { name: "Saint Kitts and Nevis", iso: "KN", dial: "+1-869", flag: "KN" },
  { name: "Saint Lucia", iso: "LC", dial: "+1-758", flag: "LC" },
  { name: "Saint Vincent", iso: "VC", dial: "+1-784", flag: "VC" },
  { name: "Samoa", iso: "WS", dial: "+685", flag: "WS" },
  { name: "San Marino", iso: "SM", dial: "+378", flag: "SM" },
  { name: "Sao Tome and Principe", iso: "ST", dial: "+239", flag: "ST" },
  { name: "Saudi Arabia", iso: "SA", dial: "+966", flag: "SA" },
  { name: "Senegal", iso: "SN", dial: "+221", flag: "SN" },
  { name: "Serbia", iso: "RS", dial: "+381", flag: "RS" },
  { name: "Seychelles", iso: "SC", dial: "+248", flag: "SC" },
  { name: "Sierra Leone", iso: "SL", dial: "+232", flag: "SL" },
  { name: "Singapore", iso: "SG", dial: "+65", flag: "SG" },
  { name: "Slovakia", iso: "SK", dial: "+421", flag: "SK" },
  { name: "Slovenia", iso: "SI", dial: "+386", flag: "SI" },
  { name: "Solomon Islands", iso: "SB", dial: "+677", flag: "SB" },
  { name: "Somalia", iso: "SO", dial: "+252", flag: "SO" },
  { name: "South Africa", iso: "ZA", dial: "+27", flag: "ZA" },
  { name: "South Korea", iso: "KR", dial: "+82", flag: "KR" },
  { name: "South Sudan", iso: "SS", dial: "+211", flag: "SS" },
  { name: "Spain", iso: "ES", dial: "+34", flag: "ES" },
  { name: "Sri Lanka", iso: "LK", dial: "+94", flag: "LK" },
  { name: "Sudan", iso: "SD", dial: "+249", flag: "SD" },
  { name: "Suriname", iso: "SR", dial: "+597", flag: "SR" },
  { name: "Sweden", iso: "SE", dial: "+46", flag: "SE" },
  { name: "Switzerland", iso: "CH", dial: "+41", flag: "CH" },
  { name: "Syria", iso: "SY", dial: "+963", flag: "SY" },
  { name: "Taiwan", iso: "TW", dial: "+886", flag: "TW" },
  { name: "Tajikistan", iso: "TJ", dial: "+992", flag: "TJ" },
  { name: "Tanzania", iso: "TZ", dial: "+255", flag: "TZ" },
  { name: "Thailand", iso: "TH", dial: "+66", flag: "TH" },
  { name: "Timor-Leste", iso: "TL", dial: "+670", flag: "TL" },
  { name: "Togo", iso: "TG", dial: "+228", flag: "TG" },
  { name: "Tonga", iso: "TO", dial: "+676", flag: "TO" },
  { name: "Trinidad and Tobago", iso: "TT", dial: "+1-868", flag: "TT" },
  { name: "Tunisia", iso: "TN", dial: "+216", flag: "TN" },
  { name: "Turkey", iso: "TR", dial: "+90", flag: "TR" },
  { name: "Turkmenistan", iso: "TM", dial: "+993", flag: "TM" },
  { name: "Tuvalu", iso: "TV", dial: "+688", flag: "TV" },
  { name: "Uganda", iso: "UG", dial: "+256", flag: "UG" },
  { name: "Ukraine", iso: "UA", dial: "+380", flag: "UA" },
  { name: "United Arab Emirates", iso: "AE", dial: "+971", flag: "AE" },
  { name: "United Kingdom", iso: "GB", dial: "+44", flag: "GB" },
  { name: "United States", iso: "US", dial: "+1", flag: "US" },
  { name: "Uruguay", iso: "UY", dial: "+598", flag: "UY" },
  { name: "Uzbekistan", iso: "UZ", dial: "+998", flag: "UZ" },
  { name: "Vanuatu", iso: "VU", dial: "+678", flag: "VU" },
  { name: "Vatican City", iso: "VA", dial: "+379", flag: "VA" },
  { name: "Venezuela", iso: "VE", dial: "+58", flag: "VE" },
  { name: "Vietnam", iso: "VN", dial: "+84", flag: "VN" },
  { name: "Yemen", iso: "YE", dial: "+967", flag: "YE" },
  { name: "Zambia", iso: "ZM", dial: "+260", flag: "ZM" },
  { name: "Zimbabwe", iso: "ZW", dial: "+263", flag: "ZW" },
];

type AuthSecuritySettingsType = {
  // Registration
  registration_method: 'email' | 'both'
  signup_email_required: number
  signup_phone_required: number
  signup_name_required: number
  
  // Signup Fields
  name_field_enabled: number
  name_field_mode: 'full' | 'first_last' | 'first_father_last'
  phone_country_mode: 'list' | 'none'
  phone_enabled_countries?: string[]
  phone_none_target_country?: string
  phone_none_target_dial?: string
  phone_no_country_min_length: number
  phone_no_country_max_length: number
  phone_custom_min_length: number
  phone_custom_max_length: number
  phone_custom_allowed_prefixes: string[]
  
  // Password
  password_policy: 'simple' | 'medium' | 'strong' | 'custom'
  password_custom_min_length: number
  password_require_numbers: number
  password_require_letters: number
  password_require_symbols: number
  password_require_mixed_case: number

  // Password-reset verification code
  forgot_password_code_type: 'numeric' | 'letters' | 'alphanumeric'
  forgot_password_code_length: number
  
  // reCAPTCHA
  recaptcha_status: 'enabled' | 'disabled'
  recaptcha_type: 'v2' | 'v3'
  recaptcha_v2_site_key: string
  recaptcha_v2_secret_key: string
  recaptcha_v3_site_key: string
  recaptcha_v3_secret_key: string
  recaptcha_v3_score_threshold: number
  recaptcha_show_on: 'login' | 'signup' | 'both'
  // V-11: the server never sends the plaintext secrets. These derived flags
  // tell the screen whether a secret is stored and whether the active type
  // still needs one. `*_secret_clear` is a submit-only instruction.
  recaptcha_v2_secret_present?: number
  recaptcha_v3_secret_present?: number
  recaptcha_v2_secret_needs_reset?: number
  recaptcha_v3_secret_needs_reset?: number
  recaptcha_v2_secret_clear?: number
  recaptcha_v3_secret_clear?: number
  
  // Ban
  ban_message_html?: string
  
  // Complaint / Support form
  complaint_enabled?: number
  support_page_url?: string
  support_notify_admin?: number
  support_notify_email?: string
  
  // Legal Consent
  consent_enabled?: number
  consent_type?: 'implicit' | 'explicit'
  consent_policy_type?: 'terms' | 'privacy' | 'both'
  consent_terms_url?: string
  consent_privacy_url?: string
  consent_agreement_text?: string
}

type SocialAuthSettingsType = {
  google_enabled: number
  google_client_id: string
  google_blocked_reason: string
  registration_method: string
}

function getConfig() {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
    upgradeUrl: String(cfg.upgradeUrl || ''),
  }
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

// --- UI Components ---


type AuthTab = 'registration_fields' | 'password' | 'recaptcha' | 'social_auth'

type AuthTone = 'coral' | 'honey' | 'mint' | 'berry' | 'sand'

const AuthHero: React.FC<{
  index: string
  title: React.ReactNode
  desc: string
  chips: string[]
  tone?: AuthTone
  badge?: React.ReactNode
  locked?: boolean
}> = ({ index, title, desc, chips, tone = 'coral', badge, locked }) => (
  <section className={`dd-auth-hero is-${tone}${locked ? ' is-pro-preview' : ''}`}>
    <div className="dd-auth-eyebrow">
      <span className="dd-auth-eyebrow-dot" />
      {index}
      {badge}
    </div>
    <h2 className="dd-auth-title">{title}</h2>
    <p className="dd-auth-desc">{desc}</p>
    {chips.length > 0 && (
      <div className="dd-auth-hero-chips">
        {chips.map((chip) => (
          <span key={chip} className="dd-auth-chip-static">
            {locked
              ? <Lock size={12} strokeWidth={2.5} />
              : <Check size={13} strokeWidth={2.5} />}
            {chip}
          </span>
        ))}
      </div>
    )}
  </section>
)

const AuthCard: React.FC<{
  title?: string
  desc?: string
  icon?: React.ElementType
  tone?: AuthTone
  tag?: React.ReactNode
  children: React.ReactNode
  className?: string
}> = ({ title, desc, icon: Icon, tone = 'sand', tag, children, className = '' }) => (
  <section className={`dd-auth-card ${className}`}>
    {(title || desc || Icon) && (
      <div className="dd-auth-card-head">
        {Icon && (
          <span className={`dd-auth-card-ic is-${tone}`}>
            <Icon size={20} />
          </span>
        )}
        <div className="dd-auth-card-titles">
          <div className="dd-auth-card-title-row">
            {title && <h3>{title}</h3>}
            {tag}
          </div>
          {desc && <p>{desc}</p>}
        </div>
      </div>
    )}
    <div className="dd-auth-card-body">{children}</div>
  </section>
)

const AuthField: React.FC<{
  label?: React.ReactNode
  hint?: React.ReactNode
  children: React.ReactNode
  className?: string
}> = ({ label, hint, children, className = '' }) => (
  <div className={`dd-auth-field ${className}`}>
    {label && <div className="dd-auth-label">{label}</div>}
    {children}
    {hint && <div className="dd-auth-hint">{hint}</div>}
  </div>
)

const AuthInput: React.FC<{
  value: string
  onChange: (value: string) => void
  label?: React.ReactNode
  placeholder?: string
  hint?: React.ReactNode
  type?: 'text' | 'url' | 'email' | 'password'
  revealable?: boolean
  icon?: React.ElementType
  dir?: 'rtl' | 'ltr' | 'auto'
  ltr?: boolean
  disabled?: boolean
  maxLength?: number
  autoComplete?: string
}> = ({ value, onChange, label, placeholder, hint, type = 'text', revealable, icon: Icon, dir, ltr, disabled, maxLength, autoComplete }) => {
  const [revealed, setRevealed] = useState(false)
  const inputType = revealable && revealed ? 'text' : type
  return (
    <AuthField label={label} hint={hint}>
      <div className="dd-auth-input-wrap">
        {Icon && <span className="dd-auth-input-ic"><Icon size={16} /></span>}
        <input
          className={`dd-auth-input${Icon ? ' dd-auth-input--icon' : ''}${revealable ? ' dd-auth-input--eye' : ''}${ltr ? ' dd-auth-ltr' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          type={inputType}
          dir={dir}
          disabled={disabled}
          maxLength={maxLength}
          autoComplete={autoComplete}
          spellCheck={false}
        />
        {revealable && (
          <button
            type="button"
            className={`dd-auth-eye dd-border${revealed ? ' is-on' : ''}`}
            onClick={() => setRevealed((v) => !v)}
            disabled={disabled}
            aria-label={revealed ? t('admin.auth_security.hide_value') : t('admin.auth_security.show_value')}
          >
            {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </AuthField>
  )
}

const AuthSelect: React.FC<{
  value: string
  onChange: (value: string) => void
  label?: React.ReactNode
  hint?: React.ReactNode
  options: { value: string; label: string; disabled?: boolean }[]
  icon?: React.ElementType
  disabled?: boolean
}> = ({ value, onChange, label, hint, options, icon: Icon, disabled }) => (
  <AuthField label={label} hint={hint}>
    <div className="dd-auth-select">
      {Icon && <span className="dd-auth-input-ic"><Icon size={16} /></span>}
      <select
        className={Icon ? 'dd-auth-select-native dd-auth-input--icon' : 'dd-auth-select-native'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={15} className="dd-auth-select-chevron" />
    </div>
  </AuthField>
)

const AuthNumber: React.FC<{
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  label?: React.ReactNode
  hint?: React.ReactNode
  suffix?: string
  allowed?: number[]
  disabled?: boolean
}> = ({ value, onChange, min, max, label, hint, suffix, allowed, disabled }) => {
  const canUse = (n: number) => n >= min && n <= max && (!allowed || allowed.includes(n))
  const step = (delta: number) => {
    let next = value + delta
    while (next >= min && next <= max && !canUse(next)) next += delta
    if (canUse(next)) onChange(next)
  }
  return (
    <AuthField label={label} hint={hint}>
      <div className={`dd-auth-stepper${disabled ? ' is-disabled' : ''}`}>
        <button type="button" className="dd-auth-step dd-border" onClick={() => step(-1)} disabled={disabled || !canUse(value - 1)}>
          <Minus size={15} />
        </button>
        <input
          type="number"
          className="dd-auth-step-input"
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => {
            const n = parseInt(e.target.value, 10)
            if (Number.isFinite(n) && canUse(n)) onChange(n)
          }}
        />
        <button type="button" className="dd-auth-step dd-border" onClick={() => step(1)} disabled={disabled || !canUse(value + 1)}>
          <Plus size={15} />
        </button>
        {suffix && <span className="dd-auth-suffix">{suffix}</span>}
      </div>
    </AuthField>
  )
}

const AuthChoice: React.FC<{
  selected: boolean
  onClick: () => void
  title: React.ReactNode
  desc?: React.ReactNode
  icon?: React.ElementType
  tone?: AuthTone
  pro?: boolean
  disabled?: boolean
}> = ({ selected, onClick, title, desc, icon: Icon, tone = 'sand', pro, disabled }) => (
  <button
    type="button"
    className={`dd-auth-choice dd-border${selected ? ' is-on' : ''}${disabled ? ' is-locked' : ''}`}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={selected}
  >
    {Icon && (
      <span className={`dd-auth-choice-ic is-${tone}`}>
        <Icon size={19} />
      </span>
    )}
    <span className="dd-auth-choice-tx">
      <strong>
        {title}
        {pro && <span className="dd-auth-pro">{t('common.pro_badge', 'PRO').toUpperCase()}</span>}
      </strong>
      {desc && <small>{desc}</small>}
    </span>
    <span className="dd-auth-radio">{selected && <Check size={12} strokeWidth={3} />}</span>
  </button>
)

const AuthPills: React.FC<{
  options: { value: string; label: string; pro?: boolean; disabled?: boolean; icon?: React.ElementType }[]
  selected: string[]
  onSelect: (value: string) => void
  disabled?: boolean
}> = ({ options, selected, onSelect, disabled }) => (
  <div className="dd-auth-pills">
    {options.map((o) => {
      const on = selected.includes(o.value)
      const off = disabled || o.disabled
      return (
        <button
          key={o.value}
          type="button"
          className={`dd-auth-pill dd-border${on ? ' is-on' : ''}${off ? ' is-disabled' : ''}`}
          onClick={() => !off && onSelect(o.value)}
          disabled={off}
          aria-pressed={on}
        >
          {o.icon && <o.icon size={14} />}
          {o.label}
          {o.pro && <span className="dd-auth-pro">{t('common.pro_badge', 'PRO').toUpperCase()}</span>}
          {on && <Check size={13} strokeWidth={3} className="dd-auth-pill-tick" />}
        </button>
      )
    })}
  </div>
)

const AuthToggleRow: React.FC<{
  checked: boolean
  onChange: (next: boolean) => void
  label: React.ReactNode
  desc?: React.ReactNode
  icon?: React.ElementType
  tone?: AuthTone
  disabled?: boolean
  pro?: boolean
}> = ({ checked, onChange, label, desc, icon: Icon, tone = 'mint', disabled, pro }) => (
  <div className={`dd-auth-toggle-row${checked ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}>
    {Icon && (
      <span className={`dd-auth-toggle-ic is-${tone}`}>
        <Icon size={18} />
      </span>
    )}
    <div className="dd-auth-toggle-tx">
      <strong>
        {label}
        {pro && <span className="dd-auth-pro">{t('common.pro_badge', 'PRO').toUpperCase()}</span>}
      </strong>
      {desc && <small>{desc}</small>}
    </div>
    <button
      type="button"
      className={`dd-auth-switch dd-border${checked ? ' is-on' : ''}`}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      role="switch"
      aria-checked={checked}
    >
      <span className="dd-auth-knob" />
    </button>
  </div>
)

const AuthNote: React.FC<{
  tone?: 'info' | 'warn' | 'mint' | 'berry'
  icon?: React.ElementType
  children: React.ReactNode
}> = ({ tone = 'info', icon: Icon, children }) => {
  const Fallback = tone === 'warn' ? AlertTriangle : tone === 'mint' ? CheckCircle : tone === 'berry' ? ShieldCheck : Info
  const I = Icon || Fallback
  return (
    <div className={`dd-auth-note is-${tone}`}>
      <I size={15} />
      <span>{children}</span>
    </div>
  )
}

const AuthBadge: React.FC<{ on: boolean; children: React.ReactNode }> = ({ on, children }) => (
  <span className={`dd-auth-card-tag ${on ? 'is-on' : 'is-off'}`}>
    <span className="dd-auth-card-tag-dot" />
    {children}
  </span>
)

const AuthFlag: React.FC<{ iso: string }> = ({ iso }) => (
  <span className="dd-auth-flag">
    <CountryFlag iso={iso} />
  </span>
)

/**
 * The UI kit handed to the paid panels through the slot's `renderProps`.
 * Keeps the paid markup on the free design system without duplicating it in
 * the add-on bundle (separate build, separate React instance).
 */
const authUiKit = {
  AuthCard,
  AuthField,
  AuthInput,
  AuthSelect,
  AuthNumber,
  AuthChoice,
  AuthPills,
  AuthToggleRow,
  AuthNote,
  AuthBadge,
  AuthFlag,
}

const AuthToolButton: React.FC<{
  onClick: () => void
  icon: React.ElementType
  label: string
}> = ({ onClick, icon: Icon, label }) => (
  <button
    type="button"
    className="dd-auth-tool dd-border"
    title={label}
    aria-label={label}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
  >
    <Icon size={15} />
    <span>{label}</span>
  </button>
)
// --- Main Component ---

interface AuthSecuritySettingsProps {
  onToast?: (message: string) => void
  onError?: (message: string) => void
}

const AuthSecuritySettings: React.FC<AuthSecuritySettingsProps> = ({ onToast, onError }) => {
  const cfg = getConfig()
  const dir = getUiDir()
  const defaultBanHtml = t('admin.auth_security.default_ban_html', '<p>Sorry, your account is disabled. Please contact support.</p>')
  const { data: sharedIface, loading: sharedLoading, mergeUpdate } = useInterfaceSettings()
  const { isLocked } = useModules()
  const phoneLocked = isLocked('phone_auth')
  const passwordPolicyLocked = isLocked('advanced_password_policy')
  const recaptchaV3Locked = isLocked('recaptcha_v3')
  const googleAuthLocked = isLocked('google_auth')
  // Explicit consent and every agreement wording are free since the review
  // pass: there is no `advanced_consent` module to lock any more.
  const consentAdvancedLocked = false
  
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<AuthSecuritySettingsType | null>(null)
  const [savedSettings, setSavedSettings] = useState<AuthSecuritySettingsType | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [activeTab, setActiveTab] = useState<AuthTab>('registration_fields')
  const [localMsg, setLocalMsg] = useState<{type: 'success'|'error', text: string} | null>(null)
  const initialSocialAuth: SocialAuthSettingsType = {
    google_enabled: 0,
    google_client_id: '',
    google_blocked_reason: '',
    registration_method: 'email',
  }
  const [socialAuthSettings, setSocialAuthSettings] = useState<SocialAuthSettingsType>(initialSocialAuth)
  const [savedSocialAuth, setSavedSocialAuth] = useState<SocialAuthSettingsType>(initialSocialAuth)
  const [scoreDraft, setScoreDraft] = useState<string | null>(null)
  const baselineReady = useRef(false)

  const updateSettings = (patch: Record<string, unknown>) =>
    setSettings((cur) => (cur ? ({ ...cur, ...patch } as AuthSecuritySettingsType) : cur))
  const updateSocial = (patch: Record<string, unknown>) =>
    setSocialAuthSettings((cur) => ({ ...cur, ...patch } as SocialAuthSettingsType))

  const handleToast = (msg: string) => {
    if (onToast) onToast(msg)
    else { setLocalMsg({type: 'success', text: msg}); setTimeout(() => setLocalMsg(null), 3000) }
  }

  const handleError = (msg: string) => {
    if (onError) onError(msg)
    else { setLocalMsg({type: 'error', text: msg}); setTimeout(() => setLocalMsg(null), 3000) }
  }

  useEffect(() => {
    if (sharedLoading) return
    let active = true
    const loadSettings = async () => {
      try {
        setLoading(true)
        baselineReady.current = false
        // Load auth settings (interface settings come from shared context)
        const authUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/auth/settings')
        const authRes = await adminFetch(authUrl)
        const authData = await authRes.json()
        const iface = sharedIface || {}

        if (!active) return

        if (authData?.success) {
          const auth = authData.data || {}
          
          setSettings({
            // Registration
            registration_method: auth.registration_method || 'email',
            signup_email_required: auth.signup_email_required ?? 1,
            signup_phone_required: auth.signup_phone_required ?? 1,
            signup_name_required: (iface.name_field_enabled ?? 1) ? (auth.signup_name_required ?? 1) : 0,
            
            // Signup Fields
            name_field_enabled: iface.name_field_enabled ?? 1,
            name_field_mode: iface.name_field_mode || 'full',
            phone_country_mode: iface.phone_country_mode === 'manual' ? 'none' : (iface.phone_country_mode || 'list'),
            phone_enabled_countries: iface.phone_enabled_countries || [],
            phone_none_target_country: iface.phone_none_target_country || 'US',
            phone_none_target_dial: iface.phone_none_target_dial || '+1',
            phone_no_country_min_length: iface.phone_no_country_min_length || 8,
            phone_no_country_max_length: iface.phone_no_country_max_length || 15,
            phone_custom_min_length: iface.phone_custom_min_length || 9,
            phone_custom_max_length: iface.phone_custom_max_length || 10,
            phone_custom_allowed_prefixes: iface.phone_custom_allowed_prefixes || [],
            
            // Password
            password_policy: iface.password_policy || 'medium',
            password_custom_min_length: iface.password_custom_min_length ?? 6,
            password_require_numbers: iface.password_require_numbers ?? 0,
            password_require_letters: iface.password_require_letters ?? 0,
            password_require_symbols: iface.password_require_symbols ?? 0,
            password_require_mixed_case: iface.password_require_mixed_case ?? 0,

            // Password-reset verification code (free for all types and lengths 4..8)
            forgot_password_code_type: (auth.forgot_password_code_type === 'letters' || auth.forgot_password_code_type === 'alphanumeric') ? auth.forgot_password_code_type : 'numeric',
            forgot_password_code_length: Math.max(4, Math.min(8, Number(auth.forgot_password_code_length || 6) || 6)),

            // reCAPTCHA
            recaptcha_status: iface.recaptcha_status || 'disabled',
            recaptcha_type: iface.recaptcha_type || 'v2',
            recaptcha_v2_site_key: iface.recaptcha_v2_site_key || '',
            recaptcha_v2_secret_key: '',
            recaptcha_v3_site_key: iface.recaptcha_v3_site_key || '',
            recaptcha_v3_secret_key: '',
            recaptcha_v3_score_threshold: typeof iface.recaptcha_v3_score_threshold === 'number' ? iface.recaptcha_v3_score_threshold : 0.5,
            recaptcha_show_on: iface.recaptcha_show_on || 'both',
            recaptcha_v2_secret_present: Number(iface.recaptcha_v2_secret_present || 0),
            recaptcha_v3_secret_present: Number(iface.recaptcha_v3_secret_present || 0),
            recaptcha_v2_secret_needs_reset: Number(iface.recaptcha_v2_secret_needs_reset || 0),
            recaptcha_v3_secret_needs_reset: Number(iface.recaptcha_v3_secret_needs_reset || 0),
            
            // Ban (fixed default; custom wording belongs to the add-on)
            ban_message_html: auth.ban_message_html || defaultBanHtml,
            complaint_enabled: auth.complaint_enabled ?? 0,
            support_page_url: auth.support_page_url || '',
            support_notify_admin: auth.support_notify_admin ?? 0,
            support_notify_email: auth.support_notify_email || '',
            consent_enabled: auth.consent_enabled ?? 0,
            consent_type: auth.consent_type || 'explicit',
            consent_policy_type: auth.consent_policy_type || 'both',
            consent_terms_url: auth.consent_terms_url || '',
            consent_privacy_url: auth.consent_privacy_url || '',
            consent_agreement_text: auth.consent_agreement_text || 'by_registering_you_agree',
          })
        } else {
          // Mock fallback
          setSettings({
            registration_method: 'email',
            signup_email_required: 1,
            signup_phone_required: 1,
            signup_name_required: 1,
            name_field_enabled: 1,
            name_field_mode: 'full',
            phone_country_mode: 'list',
            phone_enabled_countries: [],
            phone_none_target_country: 'US',
            phone_none_target_dial: '+1',
            phone_no_country_min_length: 8,
            phone_no_country_max_length: 15,
            phone_custom_min_length: 9,
            phone_custom_max_length: 10,
            phone_custom_allowed_prefixes: [],
            password_policy: 'medium',
            password_custom_min_length: 6,
            password_require_numbers: 0,
            password_require_letters: 0,
            password_require_symbols: 0,
            password_require_mixed_case: 0,
            forgot_password_code_type: 'numeric',
            forgot_password_code_length: 6,
            recaptcha_status: 'disabled',
            recaptcha_type: 'v2',
            recaptcha_v2_site_key: '',
            recaptcha_v2_secret_key: '',
            recaptcha_v3_site_key: '',
            recaptcha_v3_secret_key: '',
            recaptcha_v3_score_threshold: 0.5,
            recaptcha_show_on: 'both',
            ban_message_html: defaultBanHtml,
            complaint_enabled: 0,
            support_page_url: '',
            support_notify_admin: 0,
            support_notify_email: '',
            consent_enabled: 0,
            consent_type: 'explicit',
            consent_policy_type: 'both',
            consent_terms_url: '',
            consent_privacy_url: '',
            consent_agreement_text: 'by_registering_you_agree',
          })
        }
      } catch {
        if (!active) return
        setSettings({
          registration_method: 'email',
          signup_email_required: 1,
          signup_phone_required: 1,
          signup_name_required: 1,
          name_field_enabled: 1,
          name_field_mode: 'full',
          phone_country_mode: 'list',
          phone_enabled_countries: [],
          phone_none_target_country: 'US',
          phone_none_target_dial: '+1',
          phone_no_country_min_length: 8,
          phone_no_country_max_length: 15,
          phone_custom_min_length: 9,
          phone_custom_max_length: 10,
          phone_custom_allowed_prefixes: [],
          password_policy: 'medium',
          password_custom_min_length: 6,
          password_require_numbers: 0,
          password_require_letters: 0,
          password_require_symbols: 0,
          password_require_mixed_case: 0,
          forgot_password_code_type: 'numeric',
          forgot_password_code_length: 6,
          recaptcha_status: 'disabled',
          recaptcha_type: 'v2',
          recaptcha_v2_site_key: '',
          recaptcha_v2_secret_key: '',
          recaptcha_v3_site_key: '',
          recaptcha_v3_secret_key: '',
          recaptcha_v3_score_threshold: 0.5,
          recaptcha_show_on: 'both',
          ban_message_html: defaultBanHtml,
          complaint_enabled: 0,
          support_page_url: '',
          support_notify_admin: 0,
          support_notify_email: '',
          consent_enabled: 0,
          consent_type: 'explicit',
          consent_policy_type: 'both',
          consent_terms_url: '',
          consent_privacy_url: '',
          consent_agreement_text: 'by_registering_you_agree',
        })
      } finally {
        if (active) setLoading(false)
      }
    }
    loadSettings()
    return () => { active = false }
  }, [cfg.restUrl, defaultBanHtml, sharedIface, sharedLoading])

  useEffect(() => {
    const loadSocialAuth = async () => {
      try {
        const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/social-auth/settings')
        const res = await adminFetch(url)
        const data = await res.json()
        if (data?.success && data.data) {
          const nextSocial: SocialAuthSettingsType = {
            google_enabled: data.data.google_enabled ?? 0,
            google_client_id: data.data.google_client_id || '',
            google_blocked_reason: data.data.google_blocked_reason || '',
            registration_method: data.data.registration_method || 'email',
          }
          setSocialAuthSettings(nextSocial)
          setSavedSocialAuth(nextSocial)
        }
      } catch {
        // silent - social auth settings are optional
      }
    }
    loadSocialAuth()
  }, [cfg.restUrl])

  // UX lock: if phone_auth is locked, force registration_method to email locally.
  // UX lock: if recaptcha_v3 is locked, force recaptcha_type to v2 locally.
  // UX lock: if advanced_password_policy is locked, force strong/custom to medium (the strongest free tier).
  useEffect(() => {
    if (!settings) return
    let next = settings
    if (phoneLocked && next.registration_method !== 'email') {
      next = { ...next, registration_method: 'email', signup_phone_required: 0 }
    }
    if (recaptchaV3Locked && next.recaptcha_type !== 'v2') {
      next = { ...next, recaptcha_type: 'v2' }
    }
    if (passwordPolicyLocked && (next.password_policy === 'strong' || next.password_policy === 'custom')) {
      next = { ...next, password_policy: 'medium' }
    }
    if (next !== settings) setSettings(next)
  }, [settings, phoneLocked, recaptchaV3Locked, passwordPolicyLocked])

  useEffect(() => {
    if (loading || !settings || baselineReady.current) return
    const timer = window.setTimeout(() => {
      baselineReady.current = true
      setSavedSettings(settings)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loading, settings])

  const dirty = !!settings && !!savedSettings && (
    JSON.stringify(settings) !== JSON.stringify(savedSettings) ||
    JSON.stringify(socialAuthSettings) !== JSON.stringify(savedSocialAuth) ||
    scoreDraft !== null
  )

  const undoChanges = () => {
    if (!settings || !savedSettings || saving) return
    setSettings(savedSettings)
    setSocialAuthSettings(savedSocialAuth)
    setScoreDraft(null)
  }

  const save = async () => {
    if (!settings || saving || !dirty) return
    setSaving(true)

    const finalSettings = scoreDraft !== null
      ? {
          ...settings,
          recaptcha_v3_score_threshold: (() => {
            const raw = scoreDraft.trim()
            const parsed = raw === '' ? NaN : parseFloat(raw)
            return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0.5
          })(),
        }
      : settings

    const authUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/auth/settings')
    const authPayload = {
      registration_method: settings.registration_method,
      signup_email_required: settings.signup_email_required,
      signup_phone_required: settings.signup_phone_required,
      signup_name_required: settings.signup_name_required,
      complaint_enabled: settings.complaint_enabled,
      forgot_password_code_type: settings.forgot_password_code_type,
      forgot_password_code_length: settings.forgot_password_code_length,
      support_page_url: settings.support_page_url,
      support_notify_admin: settings.support_notify_admin,
      support_notify_email: settings.support_notify_email,
      consent_enabled: settings.consent_enabled,
      consent_type: settings.consent_type,
      consent_policy_type: settings.consent_policy_type,
      consent_terms_url: settings.consent_terms_url,
      consent_privacy_url: settings.consent_privacy_url,
      consent_agreement_text: settings.consent_agreement_text,
    }

    const interfaceUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/interface/settings')
    const interfacePayload = {
      name_field_enabled: settings.name_field_enabled,
      name_field_mode: settings.name_field_mode,
      phone_country_mode: settings.phone_country_mode,
      phone_enabled_countries: settings.phone_enabled_countries,
      phone_none_target_country: settings.phone_none_target_country,
      phone_none_target_dial: settings.phone_none_target_dial,
      password_policy: settings.password_policy,
      password_custom_min_length: settings.password_custom_min_length,
      password_require_numbers: settings.password_require_numbers,
      password_require_letters: settings.password_require_letters,
      password_require_symbols: settings.password_require_symbols,
      password_require_mixed_case: settings.password_require_mixed_case,
      recaptcha_status: settings.recaptcha_status,
      recaptcha_type: settings.recaptcha_type,
      recaptcha_v2_site_key: settings.recaptcha_v2_site_key,
      recaptcha_v2_secret_key: settings.recaptcha_v2_secret_key,
      recaptcha_v3_site_key: settings.recaptcha_v3_site_key,
      recaptcha_v3_secret_key: settings.recaptcha_v3_secret_key,
      recaptcha_v2_secret_clear: settings.recaptcha_v2_secret_clear || 0,
      recaptcha_v3_secret_clear: settings.recaptcha_v3_secret_clear || 0,
      recaptcha_v3_score_threshold: finalSettings.recaptcha_v3_score_threshold,
      recaptcha_show_on: settings.recaptcha_show_on,
    }

    const socialAuthUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/social-auth/settings')
    const socialAuthPayload: Record<string, any> = {
      google_enabled: socialAuthSettings.google_enabled,
      google_client_id: socialAuthSettings.google_client_id,
    }

    try {
      const [authRes, interfaceRes, socialAuthRes] = await Promise.all([
        adminFetch(authUrl, { method: 'POST', body: JSON.stringify(authPayload) }),
        adminFetch(interfaceUrl, { method: 'POST', body: JSON.stringify(interfacePayload) }),
        adminFetch(socialAuthUrl, { method: 'POST', body: JSON.stringify(socialAuthPayload) }),
      ])

      const [authData, interfaceData, socialAuthData] = await Promise.all([
        authRes.json(),
        interfaceRes.json(),
        socialAuthRes.json(),
      ])

      const allSucceeded =
        authData?.success === true &&
        interfaceData?.success === true &&
        socialAuthData?.success === true

      if (!allSucceeded) {
        const failedParts: string[] = []
        if (authData?.success !== true) failedParts.push('auth')
        if (interfaceData?.success !== true) failedParts.push('interface')
        if (socialAuthData?.success !== true) failedParts.push('social auth')
        handleError(t('admin.auth_security.save_partial_failed', 'Save failed. Some settings could not be saved. Please try again.'))
        return
      }

      const socialAfterSave: SocialAuthSettingsType = {
        ...socialAuthSettings,
        google_blocked_reason: socialAuthData.data?.google_blocked_reason ?? socialAuthSettings.google_blocked_reason,
        registration_method: socialAuthData.data?.registration_method ?? socialAuthSettings.registration_method,
      }
      // V-11: the secrets are never echoed back. Keep the screen in the same
      // "stored / not stored" state the server reported, and drop the local
      // plaintext plus the one-shot clear instructions so the form is clean.
      const ifaceAfterSave = interfaceData?.data || {}
      const savedSnapshot: AuthSecuritySettingsType = {
        ...finalSettings,
        recaptcha_v2_secret_key: '',
        recaptcha_v3_secret_key: '',
        recaptcha_v2_secret_clear: 0,
        recaptcha_v3_secret_clear: 0,
        recaptcha_v2_secret_present: Number(ifaceAfterSave.recaptcha_v2_secret_present ?? 0),
        recaptcha_v3_secret_present: Number(ifaceAfterSave.recaptcha_v3_secret_present ?? 0),
        recaptcha_v2_secret_needs_reset: Number(ifaceAfterSave.recaptcha_v2_secret_needs_reset ?? 0),
        recaptcha_v3_secret_needs_reset: Number(ifaceAfterSave.recaptcha_v3_secret_needs_reset ?? 0),
      }
      setSocialAuthSettings(socialAfterSave)
      setSavedSocialAuth(socialAfterSave)
      setSettings(savedSnapshot)
      setSavedSettings(savedSnapshot)
      setScoreDraft(null)
      setLastSavedAt(new Date())

      // Sync shared interface settings context with the saved interface payload
      if (interfaceData?.success && interfaceData.data) {
        // V-11: never place a secret (typed or stored) into shared React state.
        const {
          recaptcha_v2_secret_key: _v2Secret,
          recaptcha_v3_secret_key: _v3Secret,
          recaptcha_v2_secret_clear: _v2Clear,
          recaptcha_v3_secret_clear: _v3Clear,
          ...sharedPayload
        } = interfacePayload as Record<string, any>
        mergeUpdate(sharedPayload)
      }

      handleToast(t('admin.general.settings_saved_successfully', 'Settings saved successfully'))
    } catch (err) {
      handleError(t('admin.auth_security.save_error', 'Save failed due to a network or server error. Please try again.'))
    } finally {
      setSaving(false)
    }
  }
  if (loading) {
    return (
      <div className="dd-auth-settings dd-auth-state" dir={dir}>
        <div className="dd-auth-skeleton" aria-hidden="true">
          <span className="dd-auth-skel dd-auth-skel--hero" />
          <div className="dd-auth-skel-row">
            <span className="dd-auth-skel" />
            <span className="dd-auth-skel" />
          </div>
          <span className="dd-auth-skel dd-auth-skel--bar" />
        </div>
        <p>{t('admin.auth_security.loading', 'Loading auth & security settings...')}</p>
      </div>
    )
  }

  if (!settings) {
    return (
      <div className="dd-auth-settings dd-auth-state" dir={dir}>
        <span className="dd-auth-state-ic"><AlertCircle size={24} /></span>
        <p>{t('admin.auth_security.load_failed', 'Failed to load settings')}</p>
      </div>
    )
  }

  const tabs: { id: AuthTab; label: string; icon: React.ElementType; pro?: boolean }[] = [
    { id: 'registration_fields', label: t('admin.auth_security.nav.registration_fields', 'Registration & Fields'), icon: Users },
    { id: 'password', label: t('admin.auth_security.nav.password', 'Password Policy'), icon: Lock },
    { id: 'recaptcha', label: t('admin.auth_security.nav.recaptcha', 'reCAPTCHA'), icon: Shield },
    { id: 'social_auth', label: t('admin.auth_security.nav.social_auth', 'Google Login'), icon: Chrome, pro: googleAuthLocked },
  ]

  type HeroConfig = { index: string; title: React.ReactNode; desc: string; chips: string[]; tone: AuthTone; pro?: boolean }
  const heroByTab: Record<AuthTab, HeroConfig> = {
    registration_fields: {
      index: '01 / REGISTRATION',
      title: <>{t('admin.auth_security.hero.registration.title_1')} <em>{t('admin.auth_security.hero.registration.title_2')}</em> {t('admin.auth_security.hero.registration.title_3')}</>,
      desc: t('admin.auth_security.set_signup_method_required_fields_recovery'),
      chips: [
        phoneLocked
          ? t('admin.auth_security.chip.email_signup', 'Email signup')
          : t('admin.auth_security.email_phone'),
        t('admin.auth_security.password_recovery_code'),
        consentAdvancedLocked
          ? t('admin.auth_security.chip.implicit_consent', 'Implicit consent')
          : t('admin.auth_security.legal_consent'),
      ],
      tone: 'coral',
    },
    password: {
      index: '02 / PASSWORDS',
      title: <>{t('admin.auth_security.hero.password.title_1')} <em>{t('admin.auth_security.hero.password.title_2')}</em></>,
      desc: t('admin.auth_security.choose_ready_made_policy_build_own'),
      chips: passwordPolicyLocked
        ? [t('admin.auth_security.chip.simple_medium', 'Simple & medium')]
        : [t('admin.auth_security.simple_strong'), t('admin.auth_security.password.policy.custom')],
      tone: 'honey',
    },
    recaptcha: {
      index: '03 / RECAPTCHA',
      title: <>{t('admin.auth_security.hero.bots.title_1')} <em>{t('admin.auth_security.hero.bots.title_2')}</em> {t('admin.auth_security.hero.bots.title_3')}</>,
      desc: t('admin.auth_security.protect_signup_login_forms_automated_attempts'),
      chips: [recaptchaV3Locked ? 'v2' : 'v2 / v3'],
      tone: 'mint',
    },
    social_auth: {
      index: '04 / GOOGLE SIGN-IN',
      title: <>{t('admin.auth_security.hero.google.title_1')} <em>{t('admin.auth_security.hero.google.title_2')}</em> {t('admin.auth_security.hero.google.title_3')}</>,
      desc: t('admin.auth_security.reduce_friction_one_click_signup_no'),
      chips: [t('admin.auth_security.one_click'), t('admin.auth_security.verified_email')],
      tone: 'berry',
      pro: googleAuthLocked,
    },
  }

  const hero = heroByTab[activeTab]
  const method = String(settings.registration_method || 'email')
  const methodBoth = method === 'both'
  const hasTerms = settings.consent_policy_type === 'terms' || settings.consent_policy_type === 'both'
  const hasPrivacy = settings.consent_policy_type === 'privacy' || settings.consent_policy_type === 'both'
  const agreementText = t(
    `auth.consent.agreement.${settings.consent_agreement_text || 'by_creating_account_you_accept'}`,
    'By creating an account, you accept our'
  )
  const termsLabel = t('auth.consent.terms', 'Terms & Conditions')
  const privacyLabel = t('auth.consent.privacy', 'Privacy Policy')
  const andLabel = t('auth.consent.and', 'and')
  const consentPreview = (
    <>
      {agreementText}{' '}
      {hasTerms && (
        <a href={settings.consent_terms_url || '#'} target="_blank" rel="noopener noreferrer">
          {termsLabel}
        </a>
      )}
      {settings.consent_policy_type === 'both' && <> {andLabel} </>}
      {hasPrivacy && (
        <a href={settings.consent_privacy_url || '#'} target="_blank" rel="noopener noreferrer">
          {privacyLabel}
        </a>
      )}
    </>
  )
  const recaptchaMissingKeys = !!settings.recaptcha_status && settings.recaptcha_status === 'enabled' && (
    settings.recaptcha_type === 'v3'
      ? (!settings.recaptcha_v3_site_key || (!settings.recaptcha_v3_secret_present && !settings.recaptcha_v3_secret_key))
      : (!settings.recaptcha_v2_site_key || (!settings.recaptcha_v2_secret_present && !settings.recaptcha_v2_secret_key))
  )

  const recaptchaSecretState = (type: 'v2' | 'v3') => {
    const present = type === 'v2' ? !!settings.recaptcha_v2_secret_present : !!settings.recaptcha_v3_secret_present
    const clearing = type === 'v2' ? !!settings.recaptcha_v2_secret_clear : !!settings.recaptcha_v3_secret_clear
    return { stored: present && !clearing, clearing }
  }

  const clearRecaptchaSecret = (type: 'v2' | 'v3') => {
    if (type === 'v2') {
      setSettings({ ...settings, recaptcha_v2_secret_key: '', recaptcha_v2_secret_clear: 1 })
    } else {
      setSettings({ ...settings, recaptcha_v3_secret_key: '', recaptcha_v3_secret_clear: 1 })
    }
  }

  const undoRecaptchaSecretClear = (type: 'v2' | 'v3') => {
    if (type === 'v2') {
      setSettings({ ...settings, recaptcha_v2_secret_clear: 0 })
    } else {
      setSettings({ ...settings, recaptcha_v3_secret_clear: 0 })
    }
  }
  const scoreValue = scoreDraft !== null ? scoreDraft : String(settings.recaptcha_v3_score_threshold ?? 0.5)
  const scoreNumber = Number.isFinite(parseFloat(scoreValue)) ? parseFloat(scoreValue) : 0.5
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : ''

  const googleProFeatures: ProShowcaseFeature[] = [
    {
      icon: CheckCircle,
      title: t('admin.auth_security.social_auth.pro_f1_title', 'One-click signup'),
      desc: t('admin.auth_security.social_auth.pro_f1_desc', 'Customers create an account without leaving the form.'),
    },
    {
      icon: Mail,
      title: t('admin.auth_security.social_auth.pro_f2_title', 'Verified Google email'),
      desc: t('admin.auth_security.social_auth.pro_f2_desc', 'Every new account starts with an email Google has already verified.'),
    },
    {
      icon: KeyRound,
      title: t('admin.auth_security.social_auth.pro_f3_title', 'No password to remember'),
      desc: t('admin.auth_security.social_auth.pro_f3_desc', 'Fewer resets and fewer support requests.'),
    },
    {
      icon: SlidersHorizontal,
      title: t('admin.auth_security.social_auth.pro_f4_title', 'Fits your registration flow'),
      desc: t('admin.auth_security.social_auth.pro_f4_desc', 'Works with Email only and with Email + Phone.'),
    },
  ]

  return (
    <div className={`dd-auth-settings${dirty || saving ? ' has-floating-savebar' : ''}`} dir={dir}>
      {localMsg && (
        <div className={`dd-auth-local-toast is-${localMsg.type}`}>
          {localMsg.type === 'success' ? <CheckCircle size={17} /> : <AlertCircle size={17} />}
          {localMsg.text}
        </div>
      )}

      <nav className="dd-auth-subnav" aria-label={t('admin.auth_security.auth_security_sections')}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            className={`dd-auth-subtab dd-border${activeTab === tab.id ? ' is-on' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            title={tab.pro ? t('admin.auth_security.social_auth.locked_title', 'Google Login is a Pro feature') : undefined}
          >
            <span className="dd-auth-subtab-num">{String(index + 1).padStart(2, '0')}</span>
            <tab.icon size={16} />
            <span>{tab.label}</span>
            {tab.pro && <ProLockBadge />}
          </button>
        ))}
      </nav>

      <AuthHero
        index={hero.index}
        title={hero.title}
        desc={hero.desc}
        chips={hero.chips}
        tone={hero.tone}
        badge={hero.pro ? <ProLockBadge label={t('common.pro_badge', 'PRO').toUpperCase()} /> : undefined}
        locked={hero.pro}
      />

      {activeTab === 'registration_fields' && (
        <div className="dd-auth-panel">
          <div className="dd-auth-grid2">
            <AuthCard
              title={t('admin.auth_security.registration.title', 'Registration Settings')}
              desc={t('admin.auth_security.registration.desc', 'Configure registration methods and options')}
              icon={Users}
              tone="coral"
            >
              <AuthField label={t('admin.auth_security.registration.method_label', 'Registration Method')}>
                <div className="dd-auth-choice-grid">
                  <AuthChoice
                    selected={method === 'email'}
                    onClick={() => setSettings({ ...settings, registration_method: 'email', signup_phone_required: 0 })}
                    icon={AtSign}
                    tone="coral"
                    title={t('admin.auth_security.registration.method.email', 'Email Only')}
                    desc={t('admin.auth_security.simplest_path_one_verified_credential')}
                  />
                  <AdminTabContainer
                    tabId="auth_phone_choice"
                    renderProps={{
                      method,
                      onChange: (v: string) => setSettings({ ...settings, registration_method: v as any }),
                      ui: authUiKit,
                    }}
                    fallback={
                      phoneLocked ? (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <ProShowcase
                            compact
                            eyebrow="DRACODESK PRO"
                            title={t('admin.auth_security.phone_pro_title', 'Email + phone registration is available in Pro.')}
                            desc={t('admin.auth_security.phone_pro_desc', 'Email stays required. Pro adds a verified phone number at signup and phone sign-in.')}
                            features={[
                              { icon: Mail, title: t('admin.auth_security.phone_pro_f1', 'Email + phone'), desc: '' },
                              { icon: Phone, title: t('admin.auth_security.phone_pro_f2', 'Phone sign-in'), desc: '' },
                            ]}
                            note={t('common.pro_install_note', 'The full controls appear here automatically once the Pro add-on is installed and licensed.')}
                            art="phone"
                          />
                        </div>
                      ) : null
                    }
                  />
                </div>
              </AuthField>

              {methodBoth && (
                <AuthField
                  label={t('admin.auth_security.required.identity', 'Identity Required')}
                  hint={t('admin.auth_security.required.hint', 'Email is always required. Defines whether the phone number is also required.')}
                >
                  <AuthPills
                    options={[
                      { value: 'email_required', label: t('common.email', 'Email required'), icon: Mail },
                      { value: 'both_required', label: t('admin.auth_security.recaptcha.both', 'Both required'), icon: Phone },
                    ]}
                    selected={[settings.signup_phone_required ? 'both_required' : 'email_required']}
                    onSelect={(v) => setSettings({
                      ...settings,
                      signup_email_required: 1,
                      signup_phone_required: v === 'both_required' ? 1 : 0,
                    })}
                  />
                </AuthField>
              )}
            </AuthCard>

            <AuthCard
              title={t('admin.auth_security.forgot_password.title', 'Forgot Password Code Settings')}
              desc={t('admin.auth_security.forgot_password.desc', 'Configure password recovery code options')}
              icon={KeyRound}
              tone="honey"
            >
              <AuthField
                label={t('admin.auth_security.forgot_password.type', 'Code type')}
                hint={t('admin.auth_security.forgot_password.type_hint', 'Letters omit I and O, and mixed codes omit 0 and 1, to avoid typing mistakes.')}
              >
                <AuthPills
                  options={[
                    { value: 'numeric', label: t('admin.auth_security.forgot_password.type.numeric', 'Numbers only'), icon: Hash },
                    { value: 'letters', label: t('admin.auth_security.forgot_password.type.letters', 'Letters only'), icon: Type },
                    { value: 'alphanumeric', label: t('admin.auth_security.forgot_password.type.alphanumeric', 'Numbers and letters'), icon: Shuffle },
                  ]}
                  selected={[settings.forgot_password_code_type]}
                  onSelect={(v) => setSettings({
                    ...settings,
                    forgot_password_code_type: (v === 'letters' || v === 'alphanumeric') ? v : 'numeric',
                  })}
                />
              </AuthField>

              <AuthField
                label={t('admin.auth_security.forgot_password.length', 'Code length')}
                hint={t('admin.auth_security.forgot_password.length_hint', 'Choose between 4 and 8 characters.')}
              >
                <AuthPills
                  options={[4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) }))}
                  selected={[String(settings.forgot_password_code_length)]}
                  onSelect={(v) => setSettings({
                    ...settings,
                    forgot_password_code_length: Math.max(4, Math.min(8, Number(v) || 6)),
                  })}
                />
              </AuthField>

              <AuthNote tone="info" icon={ShieldCheck}>
                {t('admin.auth_security.codes_hashed_expire_automatically_customers_can')}
              </AuthNote>
            </AuthCard>
          </div>

          <div className={`dd-auth-grid2${(methodBoth && !phoneLocked) ? '' : ' is-single'}`}>
            <AuthCard
              title={t('admin.auth_security.signup_fields.name_title', 'Name Settings')}
              desc={t('admin.auth_security.control_whether_name_field_appears_how')}
              icon={User}
              tone="mint"
              tag={<AuthBadge on={!!settings.name_field_enabled}>{settings.name_field_enabled ? t('admin.auth_security.visible') : t('common.hidden')}</AuthBadge>}
            >
              <AuthToggleRow
                checked={!!settings.name_field_enabled}
                onChange={(v) => setSettings({
                  ...settings,
                  name_field_enabled: v ? 1 : 0,
                  // A hidden name field cannot be required; keep both flags in sync.
                  ...(v ? {} : { signup_name_required: 0 }),
                })}
                label={t('admin.auth_security.signup_fields.show_name', 'Show name field in signup')}
                desc={t('admin.auth_security.customers_enter_their_name_registration_form')}
                icon={User}
                tone="mint"
              />
              {!!settings.name_field_enabled && (
                <>
                  <AuthToggleRow
                    checked={!!settings.signup_name_required}
                    onChange={(v) => setSettings({ ...settings, signup_name_required: v ? 1 : 0 })}
                    label={t('admin.auth_security.required.name', 'Name Required')}
                    desc={t('admin.auth_security.ask_customer_name_during_signup')}
                    icon={User}
                    tone="honey"
                  />
                  <AuthField label={t('admin.auth_security.signup_fields.name_split', 'Field naming pattern')}>
                    <AuthPills
                      options={[
                        { value: 'full', label: t('common.full_name', 'Full Name') },
                        { value: 'first_last', label: t('admin.auth_security.signup_fields.name_mode.first_last', 'First + Last Name') },
                        { value: 'first_father_last', label: t('admin.auth_security.signup_fields.name_mode.first_father_last', 'First + Father + Last Name') },
                      ]}
                      selected={[String(settings.name_field_mode || 'full')]}
                      onSelect={(v) => setSettings({ ...settings, name_field_mode: v as any })}
                    />
                  </AuthField>
                </>
              )}
              <AuthNote tone="info">
                {t('admin.auth_security.field_labels_update_automatically_match_selected')}
              </AuthNote>
            </AuthCard>

            {methodBoth && !phoneLocked && (
              <AdminTabContainer
                tabId="auth_phone_settings"
                renderProps={{
                  settings,
                  update: updateSettings,
                  countries: countriesData,
                  ui: authUiKit,
                }}
              />
            )}
          </div>

          <AuthCard
            title={t('admin.auth_security.consent.title', 'Legal Consent')}
            desc={t('admin.auth_security.consent.desc', 'Configure legal compliance and consent for the registration form')}
            icon={Scale}
            tone="berry"
            tag={<AuthBadge on={!!settings.consent_enabled}>{settings.consent_enabled ? t('common.enabled') : t('common.disabled')}</AuthBadge>}
          >
            <AuthToggleRow
              checked={!!settings.consent_enabled}
              onChange={(v) => setSettings({ ...settings, consent_enabled: v ? 1 : 0 })}
              label={t('admin.auth_security.consent.enabled', 'Enable Legal Consent')}
              desc={t('admin.auth_security.show_consent_notice_policy_links_under')}
              icon={Scale}
              tone="berry"
            />

            {settings.consent_enabled ? (
              <div className="dd-auth-grid2 dd-auth-consent-grid">
                <div className="dd-auth-stack">
                  <AuthField label={t('admin.auth_security.consent.type_label', 'Consent Type')}>
                    <div className="dd-auth-choice-grid">
                      <AuthChoice
                        selected={settings.consent_type === 'implicit'}
                        onClick={() => setSettings({ ...settings, consent_type: 'implicit' })}
                        icon={AlignLeft}
                        tone="mint"
                        title={t('admin.auth_security.consent.type.implicit', 'Implicit (text notice only)')}
                        desc={t('admin.auth_security.short_notice_appears_below_form')}
                      />
                      <AuthChoice
                        selected={settings.consent_type === 'explicit'}
                        onClick={() => !consentAdvancedLocked && setSettings({ ...settings, consent_type: 'explicit' })}
                        icon={CheckCircle}
                        tone="coral"
                        title={t('admin.auth_security.consent.type.explicit', 'Explicit (checkbox required)')}
                        desc={t('admin.auth_security.customers_must_tick_box_before_continuing')}
                        pro={consentAdvancedLocked}
                        disabled={consentAdvancedLocked}
                      />
                    </div>
                  </AuthField>

                  <AuthField label={t('admin.auth_security.consent.policy_type_label', 'Policy Type')}>
                    <AuthPills
                      options={[
                        { value: 'terms', label: t('admin.auth_security.consent.policy_type.terms', 'Terms & Conditions only') },
                        { value: 'privacy', label: t('admin.auth_security.consent.policy_type.privacy', 'Privacy Policy only') },
                        { value: 'both', label: t('admin.auth_security.consent.policy_type.both', 'Terms & Conditions + Privacy Policy') },
                      ]}
                      selected={[String(settings.consent_policy_type || 'both')]}
                      onSelect={(v) => setSettings({ ...settings, consent_policy_type: v as any })}
                    />
                  </AuthField>

                  {hasTerms && (
                    <AuthInput
                      label={t('admin.auth_security.consent.terms_url', 'Terms & Conditions URL')}
                      value={String(settings.consent_terms_url || '')}
                      onChange={(v) => setSettings({ ...settings, consent_terms_url: v })}
                      placeholder="https://example.com/terms"
                      type="url"
                      ltr
                      icon={Link2}
                    />
                  )}
                  {hasPrivacy && (
                    <AuthInput
                      label={t('admin.auth_security.consent.privacy_url', 'Privacy Policy URL')}
                      value={String(settings.consent_privacy_url || '')}
                      onChange={(v) => setSettings({ ...settings, consent_privacy_url: v })}
                      placeholder="https://example.com/privacy"
                      type="url"
                      ltr
                      icon={Link2}
                    />
                  )}

                  <AuthField label={t('admin.auth_security.consent.agreement_text_label', 'Agreement Text')}>
                    <AuthPills
                      options={[
                        { value: 'by_creating_account_you_accept', label: t('admin.auth_security.creating_account') },
                        { value: 'by_registering_you_agree', label: t('admin.auth_security.by_registering'), pro: consentAdvancedLocked, disabled: consentAdvancedLocked },
                        { value: 'continuing_means_your_consent', label: t('admin.auth_security.by_continuing'), pro: consentAdvancedLocked, disabled: consentAdvancedLocked },
                      ]}
                      selected={[String(settings.consent_agreement_text || 'by_creating_account_you_accept')]}
                      onSelect={(v) => setSettings({ ...settings, consent_agreement_text: v })}
                    />
                  </AuthField>
                  {consentAdvancedLocked && (
                    <ProLockNotice
                      compact
                      title={t('admin.auth_security.consent.agreement_advanced_locked', 'Additional agreement text options are available in Pro.')}
                    />
                  )}
                </div>

                <div className="dd-auth-preview">
                  <div className="dd-auth-preview-label">
                    <span>{t('admin.auth_security.live_preview', 'LIVE PREVIEW')}</span>
                    <span>{t('admin.auth_security.signup_form')}</span>
                  </div>
                  <div className="dd-auth-consent-box">
                    {settings.consent_type === 'explicit' ? (
                      <label className="dd-auth-consent-row">
                        <span className="dd-auth-check" aria-hidden="true" />
                        <span className="dd-auth-consent-text">{consentPreview}</span>
                      </label>
                    ) : (
                      <p className="dd-auth-consent-text">{consentPreview}</p>
                    )}
                    <span className="dd-auth-consent-submit">{t('common.create_account')}</span>
                  </div>
                  <AuthNote tone="mint">
                    {t('admin.auth_security.preview_mirrors_what_customers_see_live')}
                  </AuthNote>
                </div>
              </div>
            ) : (
              <AuthNote tone="info">
                {t('admin.auth_security.consent.disabled_hint', 'Legal consent is currently disabled. Enable it to show consent options on the registration form.')}
              </AuthNote>
            )}
          </AuthCard>
        </div>
      )}
      {activeTab === 'password' && (
        <div className="dd-auth-panel">
          <AuthCard
            title={t('admin.auth_security.nav.password', 'Password Policy')}
            desc={t('admin.auth_security.password.desc', 'Configure password strength requirements')}
            icon={Lock}
            tone="honey"
            tag={<AuthBadge on={settings.password_policy !== 'simple'}>{String(settings.password_policy || 'medium').toUpperCase()}</AuthBadge>}
          >
            <AuthField label={t('admin.auth_security.password.policy', 'Password Policy')}>
              <div className="dd-auth-choice-grid dd-auth-choice-grid--four">
                <AuthChoice
                  selected={settings.password_policy === 'simple'}
                  onClick={() => setSettings({ ...settings, password_policy: 'simple' })}
                  icon={Lock}
                  tone="sand"
                  title={t('admin.auth_security.password.policy.simple', 'Simple (minimum 6 characters)')}
                  desc={t('admin.auth_security.lightest_option_good_low_friction_signup')}
                />
                <AuthChoice
                  selected={settings.password_policy === 'medium'}
                  onClick={() => setSettings({ ...settings, password_policy: 'medium' })}
                  icon={Shield}
                  tone="mint"
                  title={t('admin.auth_security.password.policy.medium', 'Medium (8+ chars, letters + numbers)')}
                  desc={t('admin.auth_security.balanced_default_most_stores')}
                />
                <AdminTabContainer
                  tabId="auth_password_choice"
                  renderProps={{
                    value: settings.password_policy,
                    onChange: (v: string) => setSettings({ ...settings, password_policy: v as any }),
                    ui: authUiKit,
                  }}
                  fallback={
                    passwordPolicyLocked ? (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <ProShowcase
                          compact
                          eyebrow="DRACODESK PRO"
                          title={t('admin.auth_security.password.advanced_locked', 'Strong and custom password policies are available in Pro.')}
                          desc={t('admin.auth_security.password.pro_desc', 'Require mixed case, numbers and symbols, or define exactly what a password must include.')}
                          features={[
                            { icon: ShieldCheck, title: t('admin.auth_security.password.pro_f1', 'Strong policy'), desc: '' },
                            { icon: SlidersHorizontal, title: t('admin.auth_security.password.pro_f2', 'Custom rules'), desc: '' },
                          ]}
                          note={t('common.pro_install_note', 'The full controls appear here automatically once the Pro add-on is installed and licensed.')}
                          art="password"
                        />
                      </div>
                    ) : null
                  }
                />
              </div>
            </AuthField>
                      </AuthCard>

          {settings.password_policy === 'custom' && !passwordPolicyLocked && (
            <AdminTabContainer
              tabId="auth_password_rules"
              renderProps={{ settings, update: updateSettings, ui: authUiKit }}
            />
          )}
        </div>
      )}

      {activeTab === 'recaptcha' && (
        <div className="dd-auth-panel">
          <div className="dd-auth-grid2">
            <AuthCard
              title={t('admin.auth_security.recaptcha.status', 'reCAPTCHA Status')}
              desc={t('admin.auth_security.turn_protection_choose_where_required')}
              icon={Shield}
              tone="mint"
              tag={<AuthBadge on={settings.recaptcha_status === 'enabled'}>{settings.recaptcha_status === 'enabled' ? t('common.active') : t('common.off')}</AuthBadge>}
            >
              <AuthToggleRow
                checked={settings.recaptcha_status === 'enabled'}
                onChange={(v) => setSettings({ ...settings, recaptcha_status: v ? 'enabled' : 'disabled' })}
                label={t('common.enabled', 'Enabled')}
                desc={t('admin.auth_security.challenge_automated_requests_before_they_reach')}
                icon={ShieldCheck}
                tone="mint"
              />

              {settings.recaptcha_status === 'enabled' && (
                <>
                  <AuthField label={t('admin.auth_security.recaptcha.type', 'Type')}>
                    <div className="dd-auth-choice-grid">
                      <AuthChoice
                        selected={settings.recaptcha_type === 'v2'}
                        onClick={() => setSettings({ ...settings, recaptcha_type: 'v2' })}
                        icon={CheckCircle}
                        tone="mint"
                        title={t('admin.auth_security.v2_checkbox', 'V2 Checkbox')}
                        desc={t('admin.auth_security.visible_checkbox_challenge_familiar_simple')}
                      />
                      <AdminTabContainer
                        tabId="auth_recaptcha_v3_choice"
                        renderProps={{
                          value: settings.recaptcha_type,
                          onChange: (v: string) => setSettings({ ...settings, recaptcha_type: v as any }),
                          ui: authUiKit,
                        }}
                        fallback={
                          recaptchaV3Locked ? (
                            <div style={{ gridColumn: '1 / -1' }}>
                              <ProShowcase
                                compact
                                eyebrow="DRACODESK PRO"
                                title={t('admin.auth_security.recaptcha.v3_advanced_locked', 'Invisible reCAPTCHA (V3) is available in Pro.')}
                                desc={t('admin.auth_security.recaptcha.pro_desc', 'Score every request silently in the background, with your own threshold and no checkbox.')}
                                features={[
                                  { icon: Shield, title: t('admin.auth_security.recaptcha.pro_f1', 'Invisible challenge'), desc: '' },
                                  { icon: CheckCircle, title: t('admin.auth_security.recaptcha.pro_f2', 'Score threshold'), desc: '' },
                                ]}
                                note={t('common.pro_install_note', 'The full controls appear here automatically once the Pro add-on is installed and licensed.')}
                                art="captcha"
                              />
                            </div>
                          ) : null
                        }
                      />
                    </div>
                  </AuthField>

                  <AuthField label={t('admin.auth_security.recaptcha.show_on', 'Show On')}>
                    <AuthPills
                      options={[
                        { value: 'signup', label: t('admin.auth_security.recaptcha.signup', 'Signup Only') },
                        { value: 'login', label: t('admin.auth_security.recaptcha.login', 'Login Only') },
                        { value: 'both', label: t('admin.auth_security.recaptcha.both', 'Both') },
                      ]}
                      selected={[String(settings.recaptcha_show_on || 'both')]}
                      onSelect={(v) => setSettings({ ...settings, recaptcha_show_on: v as any })}
                    />
                  </AuthField>

                                    {recaptchaMissingKeys && (
                    <AuthNote tone="warn">
                      {t('admin.auth_security.recaptcha.keys_missing', 'Enter both the Site Key and Secret Key for the selected type, otherwise reCAPTCHA will be skipped and the forms will stay unprotected.')}
                    </AuthNote>
                  )}
                </>
              )}
            </AuthCard>

            <AuthCard
              title={settings.recaptcha_type === 'v3' ? t('admin.auth_security.recaptcha.v3_section', 'V3 Invisible Keys') : t('admin.auth_security.recaptcha.v2_section', 'V2 Checkbox Keys')}
              desc={t('admin.auth_security.paste_keys_google_recaptcha_admin_console')}
              icon={KeyRound}
              tone="honey"
              tag={<AuthBadge on={!recaptchaMissingKeys}>{recaptchaMissingKeys ? t('admin.auth_security.missing') : t('admin.auth_security.ready')}</AuthBadge>}
            >
              {settings.recaptcha_status !== 'enabled' ? (
                <AuthNote tone="info">
                  {t('admin.auth_security.enable_recaptcha_configure_its_keys')}
                </AuthNote>
              ) : settings.recaptcha_type === 'v3' && !recaptchaV3Locked ? (
                <AdminTabContainer
                  tabId="auth_recaptcha_v3_fields"
                  renderProps={{ settings, update: updateSettings, ui: authUiKit }}
                />
              ) : (
                <>
                  <AuthInput
                    label={t('admin.auth_security.recaptcha.v2_site_key', 'Site Key')}
                    value={String(settings.recaptcha_v2_site_key || '')}
                    onChange={(v) => setSettings({ ...settings, recaptcha_v2_site_key: v })}
                    placeholder={t('admin.auth_security.paste_site_key')}
                    ltr
                    icon={Globe}
                  />
                  <AuthInput
                    label={t('admin.auth_security.recaptcha.v2_secret_key', 'Secret Key')}
                    value={String(settings.recaptcha_v2_secret_key || '')}
                    onChange={(v) => {
                      // Typing a new secret replaces the "clear" instruction.
                      setSettings({ ...settings, recaptcha_v2_secret_key: v })
                    }}
                    placeholder={recaptchaSecretState('v2').stored
                      ? t('admin.auth_security.recaptcha.secret_stored_keep_blank', 'Secret stored — leave blank to keep it')
                      : t('admin.auth_security.paste_secret_key')}
                    type="password"
                    revealable
                    ltr
                    icon={Lock}
                    hint={t('admin.auth_security.stored_securely_never_shown_storefront')}
                  />
                  {recaptchaSecretState('v2').stored && (
                    <div className="dd-auth-secret-row">
                      <span className="dd-auth-secret-ok">
                        <CheckCircle size={14} />
                        {t('admin.auth_security.recaptcha.secret_stored', 'Secret key stored')}
                      </span>
                      <button
                        type="button"
                        className="dd-auth-btn dd-auth-btn--ghost dd-border"
                        onClick={() => clearRecaptchaSecret('v2')}
                      >
                        {t('admin.auth_security.recaptcha.clear_secret', 'Clear stored secret')}
                      </button>
                    </div>
                  )}
                  {recaptchaSecretState('v2').clearing && (
                    <div className="dd-auth-secret-row is-warn">
                      <span className="dd-auth-secret-warn">
                        <AlertTriangle size={14} />
                        {t('admin.auth_security.recaptcha.secret_will_clear', 'The stored secret will be removed when you save.')}
                      </span>
                      <button
                        type="button"
                        className="dd-auth-btn dd-auth-btn--ghost dd-border"
                        onClick={() => undoRecaptchaSecretClear('v2')}
                      >
                        {t('common.undo', 'Undo')}
                      </button>
                    </div>
                  )}
                  {settings.recaptcha_v2_secret_needs_reset ? (
                    <AuthNote tone="warn">
                      {t('admin.auth_security.recaptcha.secret_needs_reset', 'reCAPTCHA is enabled but no secret key is stored. Paste a secret key to start verifying visitors.')}
                    </AuthNote>
                  ) : null}
                  <AuthNote tone="info">
                    {t('admin.auth_security.v2_displays_checkbox_visitors_who_pass')}
                  </AuthNote>
                </>
              )}
            </AuthCard>
          </div>
        </div>
      )}

      {activeTab === 'social_auth' && (
        <div className="dd-auth-panel">
          {googleAuthLocked ? (
            <ProShowcase
              eyebrow="DRACODESK PRO"
              title={t('admin.auth_security.social_auth.locked_title', 'Google Login is a Pro feature')}
              desc={t('admin.auth_security.social_auth.locked_desc', 'Unlock it to let customers sign in with one click using their Google account — no password to remember.')}
              features={googleProFeatures}
              ctaLabel={t('admin.auth_security.social_auth.locked_cta', 'Unlock with Pro')}
              note={t('admin.auth_security.social_auth.pro_fields_note', 'The setup fields appear here automatically once the DracoDesk Pro add-on is installed and active.')}
              art="google"
            />
          ) : (
            <AdminTabContainer
              tabId="auth_google"
              renderProps={{
                settings: socialAuthSettings,
                update: updateSocial,
                siteOrigin,
                onToast: handleToast,
                ui: authUiKit,
              }}
            />
          )}
        </div>
      )}
      {dirty || saving ? (
        <div className={`dd-auth-savebar${dirty ? ' is-dirty' : ''}${saving ? ' is-saving' : ''}`}>
          <div className="dd-auth-save-meta">
            <span className="dd-auth-save-dot" />
            <div>
              <strong>{saving ? t('common.saving', 'Saving...') : t('common.you_have_unsaved_changes')}</strong>
              <small>{saving ? t('admin.auth_security.applying_settings_safely') : t('common.save_apply_changes')}</small>
            </div>
          </div>
          <div className="dd-auth-actions">
            <button
              type="button"
              className="dd-auth-btn dd-auth-btn--ghost dd-border"
              onClick={undoChanges}
              disabled={saving || !dirty}
            >
              <RotateCcw size={15} />
              {t('common.undo')}
            </button>
            <button
              type="button"
              className="dd-auth-btn dd-auth-btn--primary dd-border"
              onClick={save}
              disabled={saving}
            >
              {saving ? <Loader2 size={16} className="dd-auth-spin-icon" /> : <Save size={16} />}
              {saving ? t('common.saving', 'Saving...') : t('common.save_changes', 'Save Changes')}
            </button>
          </div>
        </div>
      ) : (
        <div className="dd-auth-saved-note">
          <CheckCircle size={15} />
          <span>
            {lastSavedAt
              ? `${t('common.last_saved')} ${lastSavedAt.toLocaleTimeString(dir === 'rtl' ? 'ar-SA' : 'en-US', { hour: '2-digit', minute: '2-digit' })}`
              : t('admin.auth_security.you_working_latest_saved_settings')}
          </span>
        </div>
      )}

    </div>
  )
}

export default AuthSecuritySettings
