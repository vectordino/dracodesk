import { t } from '../../../shared/i18n'
import React from 'react'

// ============================================
// TYPES
// ============================================

export type LoyaltySettings = {
  enabled: number
  earn_rate: number
  exclude_shipping: number
  exclude_tax: number
  min_order_total: number
  award_statuses: string[]
  redeem_enabled: number
  redeem_points_per_currency: number
  redeem_coupon_expiry_days: number
  redeem_min_points: number
}

export type AuthSettings = {
  enable_email_login: number
  registration_method?: 'email' | 'both'
  signup_email_required?: number
  signup_phone_required?: number
  signup_name_required?: number
  forgot_password_code_type?: 'numeric' | 'letters' | 'alphanumeric'
  forgot_password_code_length?: number
  ban_message_html?: string
  ban_message_last_warning?: number
  support_page_url?: string
  support_notify_admin?: number
  support_notify_email?: string
}

export type InterfaceTab = { id: 'messages' | 'orders' | 'coupons' | 'rewards' | 'favorites' | 'details'; enabled: number }

export type InterfaceSettings = {
  dashboard_template: string
  auth_template: string
  favorites_button_template: string
  password_reset_template?: string
  password_reset_header_type?: 'site_logo' | 'site_name'
  password_reset_logo_id?: number
  password_reset_custom_name?: string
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
  phone_custom_min_length: number
  phone_custom_max_length: number
  phone_custom_allowed_prefixes: string[]
  recaptcha_status: 'enabled' | 'disabled'
  recaptcha_type: 'v2' | 'v3'
  recaptcha_v2_site_key: string
  recaptcha_v2_secret_key: string
  recaptcha_v3_site_key: string
  recaptcha_v3_secret_key: string
  recaptcha_v3_score_threshold: number
  recaptcha_show_on: 'login' | 'signup' | 'both'
  dashboard_tabs: InterfaceTab[]
}

export type SmtpSettings = {
  mail_service?: 'custom' | 'gmail' | 'outlook'
  enabled: number
  host: string
  port: number
  user: string
  from_name: string
  from_email: string
  encryption: '' | 'ssl' | 'tls' | 'none'
  auth: number
  password?: string
  password_present?: number
  password_needs_reset?: number
}

export type CustomerTxn = {
  id: number
  customer_id: number
  points: number
  type: string
  note: string | null
  created_at: string
  coupon_code?: string | null
  coupon_value?: number | null
  coupon_is_used?: number | null
  coupon_expires_at?: string | null
}

export type TxList = { items: CustomerTxn[]; total: number; page: number; per_page: number; pages?: number }

// ============================================
// UTILITY FUNCTIONS
// ============================================

export function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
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

export function getConfig() {
  const cfg = (window as any).DracoDeskPro || {}
  return { restUrl: String(cfg.restUrl || window.location.origin), nonce: String(cfg.nonce || '') }
}

export async function adminFetch(url: string, init?: RequestInit) {
  const cfg = getConfig()
  const headers: Record<string, string> = {
    ...(init?.headers as any),
    'X-WP-Nonce': cfg.nonce,
    'Content-Type': 'application/json'
  }
  return fetch(url, { ...init, headers, credentials: 'include' })
}

// ============================================
// SHARED COMPONENTS
// ============================================

export { default as SaveButton } from './SaveButton'
export type { SaveButtonProps } from './SaveButton'


export const Card: React.FC<{ title: string; desc?: string; children: React.ReactNode }> = ({ title, desc, children }) => (
  <div className="dd-bg-white dd-rounded-2xl dd-shadow-sm dd-border dd-border-gray-100 dd-overflow-hidden">
    <div className="dd-p-6 dd-border-b dd-border-gray-100">
      <h3 className="dd-text-lg dd-font-black dd-text-gray-900">{title}</h3>
      {desc ? <p className="dd-text-sm dd-text-gray-500 dd-mt-1 dd-font-medium">{desc}</p> : null}
    </div>
    <div className="dd-p-6">{children}</div>
  </div>
)

export const Toggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; disabled?: boolean }> = ({ label, checked, onChange, hint, disabled }) => (
  <div className="dd-flex dd-items-center dd-justify-between dd-gap-6 dd-p-4 dd-rounded-xl dd-border dd-border-gray-100 dd-bg-gray-50">
    <div>
      <p className="dd-font-bold dd-text-gray-900">{label}</p>
      {hint ? <p className="dd-text-xs dd-text-gray-500 dd-mt-1">{hint}</p> : null}
    </div>
    <button
      type="button"
      onClick={() => {
        if (disabled) return
        onChange(!checked)
      }}
      disabled={disabled}
      className={`dd-w-14 dd-h-8 dd-rounded-full dd-transition-all dd-relative dd-border disabled:dd-opacity-60 ${checked ? 'dd-bg-emerald-500 dd-border-emerald-500' : 'dd-bg-gray-200 dd-border-gray-200'}`}
    >
      <span className={`dd-absolute dd-top-0.5 dd-w-7 dd-h-7 dd-bg-white dd-rounded-full dd-shadow dd-transition-all ${checked ? 'dd-right-0.5' : 'dd-right-6.5'}`}></span>
    </button>
  </div>
)

export const Input: React.FC<{ label: string; value: string; onChange: (v: string) => void; type?: string; hint?: string; disabled?: boolean }> = ({ label, value, onChange, type = 'text', hint, disabled }) => (
  <div className="dd-space-y-2">
    <div className="dd-flex dd-items-baseline dd-justify-between">
      <label className="dd-text-sm dd-font-bold dd-text-gray-700">{label}</label>
      {hint ? <span className="dd-text-[11px] dd-text-gray-400 dd-font-bold">{hint}</span> : null}
    </div>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="dd-w-full dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-p-3 dd-text-sm dd-font-bold dd-text-gray-900 disabled:dd-opacity-60"
    />
  </div>
)

export const Select: React.FC<{ label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; hint?: string; disabled?: boolean }> = ({ label, value, onChange, options, hint, disabled }) => (
  <div className="dd-space-y-2">
    <div className="dd-flex dd-items-baseline dd-justify-between">
      <label className="dd-text-sm dd-font-bold dd-text-gray-700">{label}</label>
      {hint ? <span className="dd-text-[11px] dd-text-gray-400 dd-font-bold">{hint}</span> : null}
    </div>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="dd-w-full dd-bg-gray-50 dd-border dd-border-gray-200 dd-rounded-xl dd-p-3 dd-text-sm dd-font-bold dd-text-gray-900 disabled:dd-opacity-60"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </div>
)

export const SelectMulti: React.FC<{ label: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; hint?: string }> = ({ label, options, value, onChange, hint }) => {
  const toggle = (v: string) => {
    const set = new Set(value)
    if (set.has(v)) set.delete(v)
    else set.add(v)
    onChange(Array.from(set))
  }
  return (
    <div className="dd-space-y-2">
      <div className="dd-flex dd-items-baseline dd-justify-between">
        <label className="dd-text-sm dd-font-bold dd-text-gray-700">{label}</label>
        {hint ? <span className="dd-text-[11px] dd-text-gray-400 dd-font-bold">{hint}</span> : null}
      </div>
      <div className="dd-grid dd-grid-cols-2 md:dd-grid-cols-4 dd-gap-2">
        {options.map((o) => {
          const active = value.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => toggle(o.value)}
              className={`dd-px-3 dd-py-2 dd-rounded-xl dd-border dd-text-xs dd-font-black dd-transition-all ${active ? 'dd-bg-indigo-600 dd-text-white dd-border-indigo-600' : 'dd-bg-white dd-text-gray-700 dd-border-gray-200 hover:dd-border-indigo-200'}`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const Modal: React.FC<{ open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }> = ({ open, title, onClose, children, footer }) => {
  if (!open) return null
  return (
    <div className="dd-fixed dd-inset-0 dd-z-[9999]">
      <div className="dd-absolute dd-inset-0 dd-bg-black/40" onClick={onClose} />
      <div className="dd-absolute dd-inset-0 dd-flex dd-items-center dd-justify-center dd-p-4">
        <div className="dd-w-full dd-max-w-[920px] dd-bg-white dd-rounded-3xl dd-shadow-2xl dd-border dd-border-gray-100 dd-overflow-hidden dd-flex dd-flex-col dd-max-h-[85vh]">
          <div className="dd-flex dd-items-center dd-justify-between dd-gap-4 dd-px-6 dd-py-4 dd-border-b dd-border-gray-100">
            <div className="dd-text-base dd-font-black dd-text-gray-900">{title}</div>
            <button type="button" onClick={onClose} className="dd-px-3 dd-py-2 dd-rounded-xl dd-bg-gray-100 dd-border dd-border-gray-200 dd-text-xs dd-font-black">{t('common.close', 'Close')}</button>
          </div>
          <div className="dd-flex-1 dd-overflow-y-auto dd-p-6">{children}</div>
          {footer ? <div className="dd-px-6 dd-py-4 dd-border-t dd-border-gray-100">{footer}</div> : null}
        </div>
      </div>
    </div>
  )
}


