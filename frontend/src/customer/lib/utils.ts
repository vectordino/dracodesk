/**
 * دوال مساعدة نقيّة لطبقة العميل (Customer Utilities)
 *
 * تحتوي على:
 * - دوال تنسيق الوقت/التاريخ (من dashboardUtils.ts)
 * - دوال منطق الكوبونات/الولاء (من loyaltyUtils.ts)
 *
 * مهم: لا تحتوي على أي كود تصميم (UI/JSX) ولا على استيرادات React.
 */

import type { Coupon, LoyaltyTxn, LoyaltyCoupon } from '../types'
import { t, getUiLang, type LangCode } from '../../shared/i18n'

// ─── تنسيق الوقت/التاريخ (من dashboardUtils.ts) ───

/** تنسيق الوقت فقط (HH:mm بنظام 24 ساعة). */
export const fmtTime = (s: string): string => {
  const d = new Date(s)
  if (isNaN(d.getTime())) return s
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
}

/** خريطة لغة الواجهة إلى locale صالح لتنسيق التاريخ. */
function getUiDateLocale(): string {
  switch (getUiLang()) {
    case 'ar': return 'ar-SA'
    case 'de': return 'de-DE'
    case 'es': return 'es-ES'
    case 'fr': return 'fr-FR'
    case 'hi': return 'hi-IN'
    case 'pt': return 'pt-BR'
    case 'ru': return 'ru-RU'
    default: return 'en-US'
  }
}

/** تنسيق تاريخ الطلب حسب لغة الواجهة، مع fallback للنص الأصلي. */
export const fmtOrderDate = (dateStr: string): string => {
  const d = new Date(String(dateStr || '').replace(' ', 'T'))
  if (isNaN(d.getTime())) return String(dateStr || '')
  return d.toLocaleDateString(getUiDateLocale(), { year: 'numeric', month: 'short', day: 'numeric' })
}

/** تنسيق تاريخ عام حسب لغة الواجهة (ar-SA أو en-US). */
export const fmtLocaleDate = (raw: string, uiLocale: string = 'ar-SA'): string => {
  const dt = raw ? new Date(String(raw).replace(' ', 'T')) : null
  return dt && !isNaN(dt.getTime()) ? dt.toLocaleDateString(uiLocale) : raw || ''
}

/** تنسيق تاريخ ووقت حسب لغة الواجهة. */
export const fmtLocaleDateTime = (raw: string, uiLocale: string = 'ar-SA'): string => {
  const dt = raw ? new Date(String(raw).replace(' ', 'T')) : null
  return dt && !isNaN(dt.getTime()) ? dt.toLocaleString(uiLocale) : raw || ''
}

/** تحويل نص تاريخ منتهي إلى مسافة "متبقية" (اختياري، للعرض فقط). */
export const parseDate = (s: string): Date => {
  const ts = String(s || '').replace(' ', 'T')
  const d = new Date(ts)
  return isNaN(d.getTime()) ? new Date(s) : d
}

// ─── منطق الكوبونات/الولاء (من loyaltyUtils.ts) ───

const LOYALTY_REDEEM_NOTES = new Set(['redeem_loyalty_coupon'])

/** استخراج الطابع الزمني للكوبون (للترتيب). */
const getCouponTimestamp = (coupon: Coupon): number => {
  const rawCreatedAt = String(coupon.created_at || '').trim()
  if (rawCreatedAt !== '') {
    const createdAt = Date.parse(rawCreatedAt.replace(' ', 'T'))
    if (!Number.isNaN(createdAt)) {
      return createdAt
    }
  }
  return 0
}

/** ترتيب الكوبونات من الأحدث للأقدم. */
export const sortCouponsNewestFirst = (items: Coupon[]): Coupon[] => {
  return [...items].sort((a, b) => {
    const timeDiff = getCouponTimestamp(b) - getCouponTimestamp(a)
    if (timeDiff !== 0) {
      return timeDiff
    }
    return (Number(b.id) || 0) - (Number(a.id) || 0)
  })
}

/** هل هذا الكوبون مُولّد من استبدال نقاط الولاء؟ */
export const isLoyaltyCoupon = (coupon: Coupon): boolean => {
  return coupon.is_loyalty_coupon === true || coupon.source === 'loyalty_points'
}

/** وصف الكوبون المناسب (وصف مخصص أو وصف افتراضي لكوبون الولاء). */
export const getCouponDescription = (coupon: Coupon): string => {
  if (coupon.description && String(coupon.description).trim() !== '') {
    return coupon.description
  }

  if (isLoyaltyCoupon(coupon)) {
    return t('customer.coupons.loyalty_reward_desc', 'Coupon generated from redeeming your loyalty points')
  }

  return t('customer.coupons.default_description', 'Discount coupon')
}

/**
 * يقسم كوبونات الولاء إلى نشطة ومنتهية دون حذف أي منها.
 *
 * لماذا لا نحذف المنتهي: الخادم يرسله عمداً (includes/loyalty/ledger.php
 * list_unused_internal_coupons) لأن لوحات المكافآت تحتاجه للعرض بشارة
 * «Expired»، ولأن فيوزر الدفع (includes/woocommerce/integration.php:269)
 * يرفض الكود المنتهي فعلاً — فإخفاؤه يوعد العميل بكود ثم يرفضه عند الدفع.
 *
 * مصدر الحقيقة هو `can_use` القادم من الخادم لأنه محسوب بنفس تعبير بوابة
 * الدفع بالضبط.when لا يكون الحقل موجوداً (خادم قديم / معاينة) نحسب محلياً
 * بنفس الصيغة حتى لا نُظهر «نشطاً» لكود سيُرفض.
 */
export const isLoyaltyCouponExpired = (coupon: LoyaltyCoupon, now: number = Date.now()): boolean => {
  if (typeof coupon.can_use === 'boolean') return !coupon.can_use
  if (coupon.status === 'expired') return true
  if (coupon.status === 'active') return false

  const expiresAt = coupon.expires_at
  if (expiresAt === null || expiresAt === undefined || String(expiresAt).trim() === '') return false

  const expiryTime = new Date(String(expiresAt).replace(' ', 'T')).getTime()
  // تاريخ غير قابل للتحليل => نعتبره منتهياً، تماماً كما يفعل PHP حيث
  // `strtotime(...) === false` و`false <= $now` تُقيَّم true.
  if (Number.isNaN(expiryTime)) return true

  return expiryTime <= now
}

export const splitLoyaltyCoupons = (
  coupons: LoyaltyCoupon[],
  now: number = Date.now(),
): { activeCoupons: LoyaltyCoupon[]; expiredCoupons: LoyaltyCoupon[] } => {
  const activeCoupons: LoyaltyCoupon[] = []
  const expiredCoupons: LoyaltyCoupon[] = []

  for (const coupon of coupons || []) {
    if (isLoyaltyCouponExpired(coupon, now)) expiredCoupons.push(coupon)
    else activeCoupons.push(coupon)
  }

  return { activeCoupons, expiredCoupons }
}

/** عنوان معاملة الولاء (تحويل/كوبون/ملاحظة أو افتراضي). */
export const getLoyaltyTransactionTitle = (tx: LoyaltyTxn): string => {
  const rawNote = String(tx.note || '').trim()

  if (tx.coupon_code) {
    return `${t('customer.rewards.tx.converted_to_coupon', 'Converted to coupon')}: ${tx.coupon_code}`
  }

  if (LOYALTY_REDEEM_NOTES.has(rawNote)) {
    return t('customer.rewards.tx.redeemed_coupon', 'Redeemed points for coupon')
  }

  if (rawNote !== '') {
    return rawNote
  }

  return tx.type === 'earned'
    ? t('customer.rewards.tx.earned', 'Points earned')
    : t('admin.dashboard_charts.points_redeemed', 'Points redeemed')
}

// ─── ثوابت مساعدة ───

// ─── العملة الديناميكية (Dynamic Currency) ───
//
// تستند إلى عملة WooCommerce المُمرّرة في window.DracoDeskPro (currencyCode + currencySymbol)
// عبر ملف dracodesk.php (dracodesk_get_customer_runtime_data).
// تنسخ نفس نمط لوحة المدير (admin/components/Coupons.tsx) لضمان الاتساق.

/** خريطة لغة الواجهة إلى locale صالح لـ Intl.NumberFormat. */
function getCurrencyIntlLocale(): string {
  const lang: LangCode = getUiLang()
  switch (lang) {
    case 'ar': return 'ar-SA'
    case 'de': return 'de-DE'
    case 'es': return 'es-ES'
    case 'fr': return 'fr-FR'
    case 'hi': return 'hi-IN'
    case 'pt': return 'pt-BR'
    case 'ru': return 'ru-RU'
    default: return 'en-US'
  }
}

/**
 * تنسيق مبلغ بالعملة الديناميكية للمتجر.
 * - إن وُجد `currencyCode` صالح (ISO 4217) يستخدم Intl.NumberFormat بنمط 'currency'
 *   (مثل "SAR 50.00" أو "٥٠٫٠٠ ر.س.‏" حسب اللغة).
 * - وإلا يستخدم رمز العملة النصي (currencySymbol) كلاحقة مع تنسيق الأرقام حسب اللغة.
 * - وإلا يُرجع الرقم فقط بدون أي رمز (لأن العملة غير معروفة).
 *
 * @param amount المبلغ المراد تنسيقه
 * @param currencyCode كود عملة ISO 4217 (مثل 'SAR'، 'USD') من window.DracoDeskPro.currencyCode
 * @param currencySymbol رمز العملة النصي (مثل 'ر.س'، '$') من window.DracoDeskPro.currencySymbol
 */
export function formatCurrencyIntl(
  amount: number | undefined | null,
  currencyCode: string | undefined | null,
  currencySymbol: string | undefined | null,
): string {
  const safeAmount = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0
  const locale = getCurrencyIntlLocale()
  const code = currencyCode && String(currencyCode).trim() ? String(currencyCode).trim() : ''
  if (code) {
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(safeAmount)
    } catch {
      // كود عملة غير صالح — ننتقل للرمز النصي
    }
  }
  const sym = currencySymbol && String(currencySymbol).trim() ? String(currencySymbol).trim() : ''
  return sym
    ? `${safeAmount.toLocaleString(locale)} ${sym}`
    : safeAmount.toLocaleString(locale)
}

/**
 * يُرجع لاحقة العملة المناسبة لكوبون/قيمة (مثل "ر.س" أو "$").
 * يستخدم رمز العملة الديناميكي إن وُجد، وإلا fallback للترجمة (SAR/ر.س).
 */
export function getCurrencySuffix(
  currencySymbol: string | undefined | null,
  fallbackKey: string = 'common.currency',
  fallbackText: string = '',
): string {
  const sym = currencySymbol && String(currencySymbol).trim() ? String(currencySymbol).trim() : ''
  if (sym) return sym
  return fallbackText ? t(fallbackKey, fallbackText) : ''
}

/** معرفات التبويبات المتاحة في لوحة العميل. */
export type DashboardTabId = 'messages' | 'orders' | 'coupons' | 'rewards' | 'favorites' | 'details'

/** التبويب الافتراضي عند فتح اللوحة. */
export const DEFAULT_TAB: DashboardTabId = 'orders'

/** قائمة التبويبات الافتراضية (كلها مفعّلة). */
export const DEFAULT_TABS: { id: DashboardTabId; enabled: number }[] = [
  { id: 'orders', enabled: 1 },
  { id: 'rewards', enabled: 1 },
  { id: 'coupons', enabled: 1 },
  { id: 'favorites', enabled: 1 },
  { id: 'messages', enabled: 1 },
  { id: 'details', enabled: 1 },
]