/**
 * useCustomerContext — سياق العميل المشترك (base + token + config)
 *
 * يوفر قيم base و token و config من window.DracoDeskPro بطريقة موحدة لكل القوالب.
 * يُستدعى مرة واحدة في مكوّن القالب الرئيسي ثم تُمرَّر القيم للتبويبات.
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useMemo } from 'react'

export type CustomerContext = {
  base: string
  token: string
  config: Record<string, any>
}

export function useCustomerContext(token: string): CustomerContext {
  const cfg = (window as any).DracoDeskPro || {}
  const base = String(cfg.restUrl || window.location.origin)

  return useMemo(() => ({ base, token, config: cfg }), [base, token])
}