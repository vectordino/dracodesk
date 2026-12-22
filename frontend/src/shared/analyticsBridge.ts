import { useSyncExternalStore } from 'react'

/**
 * Analytics Bridge (المرحلة 5.2ب — جسر حساب نمو العملاء)
 *
 * هذا هو المقبس الوحيد بين واجهة المجانية ومحرك النمو في الإضافة المدفوعة.
 *
 * المبدأ: المجانية تملك الشكل والبيانات الخام، والمدفوعة تملك الحساب.
 * - المجاني: يقرأ السلاسل الخام من `/admin/stats` ويرسم البطاقة والجدول.
 * - المدفوع: يبني السلسلة الزمنية ونِسب النمو ونِسب المقارنة.
 *
 * لا يستورد محركُ المدفوعة أي كود من هنا ولا يقرأ حالةَ الواجهة، والبيانات
 * تسير في اتجاه واحد فقط. إن لم يكن المحرك مسجّلاً فإن النتيجة `null`
 * والقيم البديلة (placeholder) هي المعروضة — والمقفول هو الحالة الافتراضية.
 *
 * ملاحظة: هذا الجسر لا يحمل عنصر الرسم البياني (chart element). التقاط الرسوم
 * مسؤولية محرك التصدير في المرحلة 4، ويبقى هناك إن احتاجه أحد.
 *
 * ⚠️ نفس درس المرحلة 3 و4: `window.DracoDeskPro` كائن عام تُلمسه WordPress
 * والواجهة معاً، فيمكن أن يُستبدل أثناء الإقلاع. لذلك نخزّن المزوّد في
 * globalThis (مخزن واحد يُشارَك بين كل الـ chunks مثل ModulesContext
 * وexportBridge)، ونعيد تثبيت المقبس على الكائن العام قبل كل طلب.
 */

export type AnalyticsInterval =
  | 'hourly'
  | 'daily_names'
  | 'daily_numbers'
  | 'monthly'
  | 'yearly'

/** نقطة خام كما يقرؤها المجاني من `/admin/stats` بلا أي معالجة. */
export interface AnalyticsSeriesPoint {
  date: string
  value: number
}

/**
 * ما يسلّمه المجاني للمحرك: أرقام خام + سياق العرض فقط (الفترة واللغة).
 * لا صيغ ولا نسب ولا تجميع — الحساب كله للمدفوع.
 */
export interface AnalyticsGrowthRequest {
  customers: AnalyticsSeriesPoint[]
  previous: AnalyticsSeriesPoint[]
  totalsCustomers: number
  previousTotalsCustomers: number
  interval: AnalyticsInterval
  allTimeMonthly: boolean
  allTimeYearly: boolean
  locale: string
  /** CONTRACT_VERSION of the sender; the engine refuses a version it doesn't know. */
  contract?: string
}

/** نقطة بعد الحساب: اسم المحور، النص الكامل، القيمة، قيمة المقارنة، النسبة. */
export interface AnalyticsGrowthPoint {
  name: string
  customers: number
  prevCustomers: number
  growth: number
  date: string
  fullDate: string
}

export interface AnalyticsGrowthResult {
  series: AnalyticsGrowthPoint[]
  /** نسبة نمو إجمالي العملاء مقارنة بالفترة السابقة. */
  growthRate: number
}

export interface AnalyticsResult {
  ok: boolean
  data?: AnalyticsGrowthResult
  error?: string
}

export interface AnalyticsEngine {
  id: string
  version: string
  run: (request: AnalyticsGrowthRequest) => Promise<AnalyticsResult>
}

/**
 * نسخة العقد. أي تغيير في AnalyticsGrowthRequest/AnalyticsGrowthPoint يستوجب
 * تعديلها في `dracodesk-pro/frontend/src/analytics/contract.ts` معاً،
 * وإلا رفضت المدفوعة كل الطلبات بـ contract-mismatch.
 */
export const ANALYTICS_CONTRACT_VERSION = '1.0.0'

// ── المخزن المشترك (globalThis) ──

const BRIDGE_KEY = '__dracodeskAnalyticsBridge'

type BridgeStore = {
  engine: AnalyticsEngine | null
  listeners: Set<() => void>
}

function createStore(): BridgeStore {
  return { engine: null, listeners: new Set<() => void>() }
}

function getStore(): BridgeStore {
  const g = globalThis as unknown as Record<string, BridgeStore | undefined>
  if (!g[BRIDGE_KEY]) g[BRIDGE_KEY] = createStore()
  return g[BRIDGE_KEY] as BridgeStore
}

function emit(): void {
  getStore().listeners.forEach((listener) => listener())
}

function isEngine(engine: unknown): engine is AnalyticsEngine {
  const candidate = engine as AnalyticsEngine | null
  return !!candidate && typeof candidate.run === 'function' && typeof candidate.id === 'string'
}

function isGrowthPoint(value: unknown): value is AnalyticsGrowthPoint {
  const point = value as AnalyticsGrowthPoint | null
  return (
    !!point &&
    typeof point.name === 'string' &&
    typeof point.customers === 'number' &&
    typeof point.prevCustomers === 'number' &&
    typeof point.growth === 'number' &&
    typeof point.date === 'string' &&
    typeof point.fullDate === 'string'
  )
}

// ── المقبس العام (window.DracoDeskPro.analytics) ──

function socket(): {
  register: (engine: AnalyticsEngine) => boolean
  unregister: (id: string) => boolean
  has: () => boolean
  isReady: () => boolean
  run: (request: AnalyticsGrowthRequest) => Promise<AnalyticsResult>
  version: string
} | null {
  return {
    register(engine: AnalyticsEngine): boolean {
      if (!isEngine(engine)) return false
      const store = getStore()
      if (store.engine && store.engine.id === engine.id) return true
      store.engine = engine
      attachAnalyticsBridge()
      emit()
      return true
    },
    unregister(id: string): boolean {
      const store = getStore()
      if (!store.engine || store.engine.id !== id) return false
      store.engine = null
      emit()
      return true
    },
    has(): boolean {
      return !!getStore().engine
    },
    isReady(): boolean {
      return !!getStore().engine
    },
    run(request: AnalyticsGrowthRequest): Promise<AnalyticsResult> {
      const engine = getStore().engine
      if (!engine) return Promise.resolve({ ok: false, error: 'no-analytics-engine' })
      return Promise.resolve()
        // الختم بإصدار العقد: ترفض المدفوعة أي طلب من نواة أحدث منها بدل
        // تنفيذ اتفاق ناقص.
        .then(() => engine.run({ ...request, contract: ANALYTICS_CONTRACT_VERSION }))
        .catch((error) => ({ ok: false, error: String(error) }))
    },
    version: ANALYTICS_CONTRACT_VERSION,
  }
}

/**
 * يثبّت المقبس على الكائن العام. تُستدعى عند الإقلاع وقبل كل طلب، لأن
 * `window.DracoDeskPro` قد يُستبدل أثناء الإقلاع فيفصل المقبس عن المخزن.
 */
export function attachAnalyticsBridge(): void {
  if (typeof window === 'undefined') return
  const target = window as unknown as { DracoDeskPro?: Record<string, unknown> }
  if (!target.DracoDeskPro || typeof target.DracoDeskPro !== 'object') return
  target.DracoDeskPro.analytics = socket()
}

// ── واجهة الاستعمال داخل المجانية ──

/** هل المحرك المدفوع مسجّل حالياً؟ */
export function hasAnalyticsEngine(): boolean {
  return !!getStore().engine
}

/**
 * يسلّم الأرقام الخام للمحرك المدفوع ويعيد نتيجته. يُرجع `null` إن لم يكن هناك
 * محرك — أي أن الحالة المقفولة تعرض القيم البديلة ولا تحمّل أي مكتبة.
 */
export async function requestCustomerGrowth(
  request: AnalyticsGrowthRequest
): Promise<AnalyticsGrowthResult | null> {
  attachAnalyticsBridge()
  const result = await socket()!.run(request)
  if (!result.ok || !result.data || !Array.isArray(result.data.series)) return null
  if (!result.data.series.every(isGrowthPoint)) return null
  if (typeof result.data.growthRate !== 'number') return null
  return { series: result.data.series, growthRate: result.data.growthRate }
}

/** تسجيل المحرك — تستدعيه الإضافة المدفوعة فقط. */
export function registerAnalyticsEngine(engine: AnalyticsEngine): boolean {
  attachAnalyticsBridge()
  return socket()!.register(engine)
}

/** إلغاء تسجيل المحرك (عند إغلاق الصفحة أو إزالة الإضافة). */
export function unregisterAnalyticsEngine(id: string): boolean {
  attachAnalyticsBridge()
  return socket()!.unregister(id)
}

// ── ربط React ──

function subscribe(listener: () => void): () => void {
  const store = getStore()
  store.listeners.add(listener)
  return () => {
    store.listeners.delete(listener)
  }
}

function getSnapshot(): boolean {
  return hasAnalyticsEngine()
}

/**
 * يجعل الواجهة تستيقظ فور تسجيل المحرك، فتتحول القيم البديلة إلى رسم حقيقي
 * دون إعادة تحميل. القفل المرئي نفسه ما زال من `isLocked('analytics_advanced')`.
 */
export function useAnalyticsEngine(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

if (typeof window !== 'undefined') {
  attachAnalyticsBridge()
}
