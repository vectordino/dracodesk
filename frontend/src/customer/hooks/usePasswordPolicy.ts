/**
 * usePasswordPolicy — جلب سياسة كلمة المرور الفعّالة من الخادم للوحة العميل.
 *
 * يقرأ نفس إعدادات الواجهة (dracodesk/v1/interface/settings) التي يعتمد عليها
 * نموذج التسجيل، بحيث تكون متطلبات كلمة المرور في "تغيير كلمة المرور" مطابقة
 * تماماً للسياسة التي ضبطها المدير (بسيطة/متوسطة/قوية/مخصصة).
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX) — منطق نقي فقط.
 */

import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import { defaultPasswordPolicySettings, type PasswordPolicySettings } from '../../shared/passwordPolicy'

export function usePasswordPolicy(base: string): PasswordPolicySettings {
  const [settings, setSettings] = useState<PasswordPolicySettings>(() => defaultPasswordPolicySettings())

  useEffect(() => {
    let cancelled = false
    apiRequest<Record<string, any>>(base, '', 'dracodesk/v1/interface/settings', { retryOnAuth: false })
      .then((res) => {
        if (cancelled || !res.ok || !res.data) return
        const d = res.data
        setSettings(
          defaultPasswordPolicySettings({
            policy: (d.password_policy as PasswordPolicySettings['policy']) || 'medium',
            customMinLength: Number(d.password_custom_min_length),
            requireNumbers: !!d.password_require_numbers,
            requireLetters: !!d.password_require_letters,
            requireSymbols: !!d.password_require_symbols,
            requireMixedCase: !!d.password_require_mixed_case,
          }),
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [base])

  return settings
}
