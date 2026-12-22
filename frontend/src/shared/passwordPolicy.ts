// منطق سياسة كلمة المرور الموحّد (المصدر الوحيد للحقيقة في الواجهة).
// يُستخدم في: نموذج التسجيل، نافذة "نسيت كلمة المرور"، ونافذة تغيير كلمة المرور في لوحة العميل.
// مطابق تماماً لمنطق الخادم (includes/settings/interface.php::dracodesk_interface_password_ok).

import { t } from './i18n'

export type PasswordPolicy = 'simple' | 'medium' | 'strong' | 'custom'

export type PasswordPolicySettings = {
  policy: PasswordPolicy
  customMinLength: number
  requireNumbers: boolean
  requireLetters: boolean
  requireSymbols: boolean
  requireMixedCase: boolean
}

export type RequirementItem = {
  key: string
  label: string
  met: boolean
}

export function clampCustomMinLength(raw: number | undefined): number {
  return Math.max(4, Math.min(20, Number(raw || 6) || 6))
}

export function defaultPasswordPolicySettings(
  partial?: Partial<PasswordPolicySettings>,
): PasswordPolicySettings {
  return {
    policy: partial?.policy || 'medium',
    customMinLength: clampCustomMinLength(partial?.customMinLength),
    requireNumbers: !!partial?.requireNumbers,
    requireLetters: !!partial?.requireLetters,
    requireSymbols: !!partial?.requireSymbols,
    requireMixedCase: !!partial?.requireMixedCase,
  }
}

export function isPasswordValid(password: string, settings: PasswordPolicySettings): boolean {
  const p = String(password || '')
  const len = p.length

  if (settings.policy === 'medium') {
    return len >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p)
  }
  if (settings.policy === 'strong') {
    return len >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p)
  }
  if (settings.policy === 'custom') {
    if (len < settings.customMinLength) return false
    if (settings.requireNumbers && !/\d/.test(p)) return false
    if (settings.requireLetters && !/[A-Za-z]/.test(p)) return false
    if (settings.requireSymbols && !/[^A-Za-z0-9]/.test(p)) return false
    if (settings.requireMixedCase && (!/[a-z]/.test(p) || !/[A-Z]/.test(p))) return false
    return true
  }
  return len >= 6
}

export function buildPasswordRequirements(
  password: string,
  confirmPassword: string,
  settings: PasswordPolicySettings,
  options?: { includeMatch?: boolean },
): RequirementItem[] {
  const p = String(password || '')
  const confirm = String(confirmPassword || '')
  const items: RequirementItem[] = []

  const pushLength = (min: number) => {
    items.push({
      key: `length-${min}`,
      label: t('auth.password.requirement.length', 'At least {min} characters').replace('{min}', String(min)),
      met: p.length >= min,
    })
  }

  if (settings.policy === 'simple') {
    pushLength(6)
  } else if (settings.policy === 'medium') {
    pushLength(8)
    items.push({ key: 'letters', label: t('auth.password.requirement.letters', 'letters'), met: /[A-Za-z]/.test(p) })
    items.push({ key: 'numbers', label: t('auth.password.requirement.numbers', 'numbers'), met: /\d/.test(p) })
  } else if (settings.policy === 'strong') {
    pushLength(10)
    items.push({ key: 'mixedCase', label: t('auth.password.requirement.mixedCase', 'lowercase and uppercase letters'), met: /[a-z]/.test(p) && /[A-Z]/.test(p) })
    items.push({ key: 'numbers', label: t('auth.password.requirement.numbers', 'numbers'), met: /\d/.test(p) })
    items.push({ key: 'symbols', label: t('auth.password.requirement.symbols', 'symbols'), met: /[^A-Za-z0-9]/.test(p) })
  } else {
    pushLength(settings.customMinLength)
    if (settings.requireMixedCase) {
      items.push({ key: 'mixedCase', label: t('auth.password.requirement.mixedCase', 'lowercase and uppercase letters'), met: /[a-z]/.test(p) && /[A-Z]/.test(p) })
    } else if (settings.requireLetters) {
      items.push({ key: 'letters', label: t('auth.password.requirement.letters', 'letters'), met: /[A-Za-z]/.test(p) })
    }
    if (settings.requireNumbers) {
      items.push({ key: 'numbers', label: t('auth.password.requirement.numbers', 'numbers'), met: /\d/.test(p) })
    }
    if (settings.requireSymbols) {
      items.push({ key: 'symbols', label: t('auth.password.requirement.symbols', 'symbols'), met: /[^A-Za-z0-9]/.test(p) })
    }
  }

  if (options?.includeMatch) {
    items.push({
      key: 'match',
      label: t('auth.password.requirement.match', 'Passwords match'),
      met: p.length > 0 && confirm.length > 0 && p === confirm,
    })
  }

  return items
}

export function buildPasswordPolicyHint(settings: PasswordPolicySettings): string {
  if (settings.policy === 'simple') {
    return t('auth.password.policy.simple', 'Password must be at least 6 characters.')
  }
  if (settings.policy === 'medium') {
    return t('auth.password.policy.medium', 'Password must be at least 8 characters and include letters and numbers.')
  }
  if (settings.policy === 'strong') {
    return t('auth.password.policy.strong', 'Password must be at least 10 characters and include lowercase, uppercase, number, and symbol.')
  }

  const min = settings.customMinLength
  const labels: string[] = []
  if (settings.requireMixedCase) labels.push(t('auth.password.requirement.mixedCase', 'lowercase and uppercase letters'))
  else if (settings.requireLetters) labels.push(t('auth.password.requirement.letters', 'letters'))
  if (settings.requireNumbers) labels.push(t('auth.password.requirement.numbers', 'numbers'))
  if (settings.requireSymbols) labels.push(t('auth.password.requirement.symbols', 'symbols'))

  const base = t('auth.password.policy.custom.base', 'Password must be at least {min} characters').replace('{min}', String(min))
  if (!labels.length) return `${base}.`
  return base + t('auth.password.policy.custom.withRequirements', ' and include: {requirements}.').replace('{requirements}', labels.join(', '))
}
