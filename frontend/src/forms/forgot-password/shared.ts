// الأنواع والثوابت المشتركة لنافذة "نسيت كلمة المرور"
// طبقة نقيّة: لا React، لا JSX، لا Tailwind، لا t() — فقط الأنواع والثوابت المنطقية.

export type ForgotPasswordCodeType = 'numeric' | 'letters' | 'alphanumeric'
export type ForgotPasswordStep = 'email' | 'code' | 'reset' | 'success'

export type PasswordPolicy = 'simple' | 'medium' | 'strong' | 'custom'

export type RequirementItem = {
  key: string
  label: string
  met: boolean
}

// ترتيب الخطوات (يُستخدم لمؤشر التقدّم واتجاه الانتقال بين الخطوات)
export const STEP_ORDER: ForgotPasswordStep[] = ['email', 'code', 'reset', 'success']

// فلترة رمز التحقق حسب نوعه (أرقام فقط / حروف فقط / حروف وأرقام)
export function filterCode(value: string, type: ForgotPasswordCodeType): string {
  const raw = String(value || '').toUpperCase()
  if (type === 'letters') return raw.replace(/[^A-Z]/g, '')
  if (type === 'alphanumeric') return raw.replace(/[^A-Z0-9]/g, '')
  return raw.replace(/\D/g, '')
}

// الحد الأدنى/الأقصى لطول الرمز (مطابق لمنطق Auth.tsx)
export function clampCodeLength(raw: number | undefined): number {
  return Math.max(4, Math.min(8, Number(raw || 6) || 6))
}

// حدود الطول المخصص لكلمة المرور (للنهج custom)
export function clampCustomMinLength(raw: number | undefined): number {
  return Math.max(4, Math.min(20, Number(raw || 6) || 6))
}

// الحد الأقصى لطول رمز OTP المقبول للخلية الواحدة
export const OTP_MAX_LENGTH = 1