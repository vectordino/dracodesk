import { useSyncExternalStore } from 'react'

/**
 * Export Bridge (المرحلة 4 — واجهة التصدير)
 *
 * هذا هو المقبس الوحيد بين واجهة المجانية ومحرك التصدير في الإضافة المدفوعة.
 *
 * المبدأ: المجانية تملك الشكل والبيانات، والمدفوعة تملك التوليد.
 * - المجاني: يجمع الصفوف والأعمدة والنصوص المترجمة، ويسلّم snapshot.
 * - المدفوع: يبني نص CSV واسم الملف وBOM وZIP ويلتقط الرسوم ويطبع.
 *
 * لا يقرأ المدفوع حالة المجانية إطلاقاً، ولا تملك المجانية أي مكتبة تصدير
 * (لا jszip ولا html2canvas داخل حزمة المجانية). إن لم يكن المحرك مسجّلاً
 * فإن الطلب لا يفعل شيئاً — والمقفول هو الحالة الافتراضية دائماً.
 *
 * ⚠️ نفس درس المرحلة 3: `window.DracoDeskPro` كائن عام تُلمسه WordPress
 * والواجهة معاً، فيمكن أن يُستبدل أثناء الإقلاع. لذلك نخزّن المزوّد في
 * globalThis (مخزن واحد يُشارَك بين كل الـ chunks مثل ModulesContext)،
 * ونعيد تثبيت المقبس على الكائن العام قبل كل طلب.
 */

export type ExportCellValue = string | number | null | undefined

export interface ExportCellStyle {
  color?: string
  background?: string
  bold?: boolean
  dir?: 'ltr' | 'rtl'
  /** شارة ملوّنة بدل النص العادي (مثل حالة العميل في التقرير المطبوع). */
  pill?: boolean
  /** يتجاوز إعداد العمود: يُجبَر النص أو يُلغى إجباره لهذه الخلية. */
  text?: boolean
}

/**
 * خلية إمّا قيمة ساذجة أو قيمة مع تنسيق. التنسيق بيانات دلالية (اللون
 * والاتجاه) لا HTML: التهريب والبناء من شأن المحرك المدفوع.
 */
export type ExportCell =
  | ExportCellValue
  | { value: ExportCellValue; style?: ExportCellStyle }

export interface ExportColumn {
  label: string
  /** إجبار Excel على قراءة العمود كنص (حفظ الأصفار الأولى في الهاتف). */
  text?: boolean
  align?: 'left' | 'center' | 'right'
  /**
   * عمود ترقيم تسلسلي يملؤه المحرك (يبدأ من 1).
   * مهم: الصف لا يحمل خلية لهذا العمود إطلاقاً، وإلا استهلك الرقم أول قيمة
   * وانزاحت الأعمدة كلها. أي أن عدد قيم الصف = عدد الأعمدة ناقص المرقّمة.
   */
  ordinal?: boolean
}

export interface ExportTable {
  columns: ExportColumn[]
  rows: ExportCell[][]
  /** عنوان الجدول داخل التقرير المطبوع (يُعرض في نمط الأعمدة المتجاورة). */
  title?: string
  /** لون رأس الجدول في التقرير المطبوع. */
  headerColor?: string
  /** تلوين متناوب لصفوف الجدول في التقرير المطبوع. */
  zebra?: string
  /** نص يظهر بدل الجدول الفارغ. */
  emptyText?: string
}

export type PrintTone = 'slate' | 'indigo' | 'emerald' | 'blue' | 'amber' | 'rose' | 'violet'

export interface PrintKpi {
  label: string
  value: string
  /** نسبة التغيّر؛ يعرضها المحرك سالباً أو موجباً. */
  trend?: number
  tone?: PrintTone
}

export interface PrintStatBox {
  label: string
  value: string
  tone?: PrintTone
}

export type PrintSectionKind = 'chart' | 'columns' | 'table' | 'highlight'

export interface PrintSection {
  kind: PrintSectionKind
  title?: string
  subtitle?: string
  /** عنصر الرسم البياني؛ يلتقطه المحرك بـ html2canvas ثم يحذفه من الـ DOM. */
  chart?: HTMLElement | null
  statBoxes?: PrintStatBox[]
  /** جدول واحد (kind = chart | table | highlight). */
  table?: ExportTable
  /** جدولان متجاوران (kind = columns). */
  tables?: ExportTable[]
  tone?: PrintTone
  /** نص يُعرض عند غياب الرسم البياني. */
  chartMissingText?: string
}

export interface PrintDocument {
  /**
   * 'classic' = جداول مسطّحة (عملاء)، 'card' = بطاقات مؤطّرة (طلبات)،
   * 'editorial' = هوية DracoDesk الجديدة (تقاريرالتحليلات).
   */
  theme: 'classic' | 'card' | 'editorial'
  title: string
  subtitle: string
  direction: 'rtl' | 'ltr'
  lang: string
  locale: string
  kpis: PrintKpi[]
  sections: PrintSection[]
  footer: string
}

export type ExportRequestKind = 'csv' | 'zip' | 'print'

export interface ExportRequest {
  kind: ExportRequestKind
  /** رمز التقرير الخام لأسماء الملفات — بلا ترجمة (مثل sales_report). */
  report: string
  /** رمز الفترة الخام (مثل last_7_days) — التسمية المترجمة تبقى للعرض. */
  period?: string
  table?: ExportTable
  parts?: Array<{ report: string; table: ExportTable }>
  /** الاسم الخام لأرشيف ZIP (مثل dracodesk_reports). */
  archive?: string
  print?: PrintDocument
  /**
   * إصدار العقد بين المجانية والمدفوعة. تحقّقه المدفوعة عند كل طلب؛ أي اختلاف
   * في الأصناف أو نصوص الجدول يظهر كفشل صريح بدل أعمدة ناقصة.
   */
  contract?: string
}

export interface ExportResult {
  ok: boolean
  error?: string
}

export interface ExportEngine {
  id: string
  version: string
  run: (request: ExportRequest) => Promise<ExportResult>
}

/**
 * نسخة العقد. أي تغيير في ExportTable/ExportCell/PrintDocument يستوجب
 * تعديلها في `dracodesk-pro/frontend/src/exports/contract.ts` معاً،
 * وإلا رفضت المدفوعة كل الطلبات بـ contract-mismatch.
 */
export const EXPORT_CONTRACT_VERSION = '1.0.0'

// ── المخزن المشترك (globalThis) ──

const BRIDGE_KEY = '__dracodeskExportBridge'

type BridgeStore = {
  engine: ExportEngine | null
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

function isEngine(engine: unknown): engine is ExportEngine {
  const candidate = engine as ExportEngine | null
  return !!candidate && typeof candidate.run === 'function' && typeof candidate.id === 'string'
}

// ── المقبس العام (window.DracoDeskPro.export) ──

function socket(): {
  register: (engine: ExportEngine) => boolean
  unregister: (id: string) => boolean
  has: () => boolean
  isReady: () => boolean
  run: (request: ExportRequest) => Promise<ExportResult>
  version: string
} | null {
  return {
    register(engine: ExportEngine): boolean {
      if (!isEngine(engine)) return false
      const store = getStore()
      if (store.engine && store.engine.id === engine.id) return true
      store.engine = engine
      attachExportBridge()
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
    run(request: ExportRequest): Promise<ExportResult> {
      const engine = getStore().engine
      if (!engine) return Promise.resolve({ ok: false, error: 'no-export-engine' })
      return Promise.resolve()
        // الختم بإصدار العقد: ترفض المدفوعة أي لقطة من نواة أحدث منها بدل
        // تنفيذ نصف agreement.
        .then(() => engine.run({ ...request, contract: EXPORT_CONTRACT_VERSION }))
        .catch((error) => ({ ok: false, error: String(error) }))
    },
    version: EXPORT_CONTRACT_VERSION,
  }
}

/**
 * يثبّت المقبس على الكائن العام. تُستدعى عند الإقلاع وقبل كل طلب، لأن
 * `window.DracoDeskPro` قد يُستبدل أثناء الإقلاع فيفصل المقبس عن المخزن.
 */
export function attachExportBridge(): void {
  if (typeof window === 'undefined') return
  const target = window as unknown as { DracoDeskPro?: Record<string, unknown> }
  if (!target.DracoDeskPro || typeof target.DracoDeskPro !== 'object') return
  target.DracoDeskPro.export = socket()
}

// ── واجهة الاستعمال داخل المجانية ──

/** هل المحرك المدفوع مسجّل currently؟ */
export function hasExportEngine(): boolean {
  return !!getStore().engine
}

/**
 * يسلّم snapshot للمحرك المدفوع. يُرجع false إن لم يكن هناك محرك — أي أن
 * الحالة المقفولة لا تفعل شيئاً ولا تطبع ولا تحمّل أي مكتبة.
 */
export async function requestExport(request: ExportRequest): Promise<boolean> {
  attachExportBridge()
  const result = await socket()!.run(request)
  return result.ok
}

/** تسجيل المحرك — تستدعيه الإضافة المدفوعة فقط. */
export function registerExportEngine(engine: ExportEngine): boolean {
  attachExportBridge()
  return socket()!.register(engine)
}

/** إلغاء تسجيل المحرك (عند إغلاق الصفحة أو إزالة الإضافة). */
export function unregisterExportEngine(id: string): boolean {
  return socket()!.unregister(id)
}

/**
 * إعادة إسناد التقاط الرسوم مسؤولية المحرك المدفوع (لأنه صاحب html2canvas)،
 * فالمجانية تسلّم العنصر كما هو ولا تعرف شيئاً عن التقاطه.
 */

// ── ربط React ──

function subscribe(listener: () => void): () => void {
  const store = getStore()
  store.listeners.add(listener)
  return () => {
    store.listeners.delete(listener)
  }
}

function getSnapshot(): boolean {
  return hasExportEngine()
}

/**
 * يجعل الواجهة تستيقظ فور تسجيل المحرك، فتتحول حالة القفل إلى أزرار فعّالة
 * دون إعادة تحميل. القفل المرئي نفسه ما زال من `isLocked('export_reports')`.
 */
export function useExportEngine(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

if (typeof window !== 'undefined') {
  attachExportBridge()
}
