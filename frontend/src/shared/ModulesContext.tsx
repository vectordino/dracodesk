import { useSyncExternalStore, useCallback } from 'react'

/**
 * Modules Store (المرحلة 9 — Frontend gating)
 *
 * يحمّل حالة الوحدات (modules) من `window.DracoDeskPro.modules` الممرّرة عبر
 * wp_localize_script، ويوفّرها لكل مكونات الواجهة. الحماية الفعلية في الـ API
 * (المرحلة 8/8b)، هذا المتجر للـ UX فقط (إظهار الحقول مقفولة باهتة + شارة + منع التفاعل).
 *
 * مبدأ الأمان: fallback افتراضي = مقفول لكل وحدة مدفوعة. لو فشل تحميل الحالة
 * لأي سبب، الواجهة تعامل الوحدات المدفوعة كمقفولة — لا تفترض مفتوحة أبداً.
 *
 * التسمية مموهة عمداً: "modules" بدل "featureFlags" / "pro" / "paid" — الهاكر
 * الذي يبحث عن "license" أو "pro" أو "paid" لا يجد شيئاً. يجد فقط "modules"
 * تبدو فهرس وحدات نظام عادي.
 *
 * ⚠️ هندسة حرجة — لماذا useSyncExternalStore وليس React Context؟
 *
 * Vite/Rollup code-splitting قد يُنشئ نسختين مختلفتين من وحدة Context عبر
 * lazy-loaded chunks. عندما يحمّل lazy chunk (مثل LoyaltySettings.tsx) يستورد
 * useModules، قد يحصل على كائن context مختلف عن الذي استخدمه الـ Provider في
 * main chunk، مما يسبب خطأ "useModules must be used within a ModulesProvider"
 * رغم أن الـ Provider مُحمّل بشكل صحيح.
 *
 * الحل: تخزين الحالة في module scope (مشترك بين كل الـ chunks) واستخدام
 * useSyncExternalStore الذي لا يعتمد على React Context (منيع ضد تكرار الوحدات).
 * هذا نفس النمط المُطبّق في LoyaltyStatusContext.tsx.
 */

function getConfig(): Record<string, any> {
  if (typeof window === 'undefined') return {}
  return (window as any).DracoDeskPro || {}
}

function buildRestUrl(base: string, route: string): string {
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
  return u.toString()
}

export type ModuleId =
  | 'loyalty'
  | 'staff_roles'
  | 'staff_shifts'
  | 'analytics_advanced'
  | 'chat'
  | 'registration_templates_extra'
  | 'dashboard_templates_extra'
  | 'favorites_button_templates'
  | 'template_editor'
  | 'google_auth'
  | 'phone_auth'
  | 'advanced_password_policy'
  | 'recaptcha_v3'
  | 'manual_ban_temporary'
  | 'manual_ip_ban'
  | 'custom_ban_message'
  | 'export_reports'
  | 'customer_notes'
  | 'gmail_api'

type ModuleFlags = Record<ModuleId, number>

// Keep in exact sync with dracodesk_core_modules_index() in
// includes/licensing/runtime.php (Phase 13: 18 shipped + 2 staff-beta).
const MODULE_IDS: ModuleId[] = [
  'loyalty',
  'staff_roles', 'staff_shifts', 'analytics_advanced', 'chat',
  'registration_templates_extra', 'dashboard_templates_extra', 'favorites_button_templates',
  'template_editor', 'google_auth', 'phone_auth',
  'advanced_password_policy', 'recaptcha_v3',
  'manual_ban_temporary', 'manual_ip_ban',
  'custom_ban_message', 'export_reports', 'customer_notes', 'gmail_api',
]

/**
 * الحالة الافتراضية: كلها مقفولة (0). هذا يضمن أن لو فشل تحميل الحالة لأي سبب،
 * الواجهة تعامل كل الوحدات المدفوعة كمقفولة — لا تفترض مفتوحة أبداً.
 * هذا هو مبدأ الأمان الأساسي (fallback آمن = مقفول).
 */
const DEFAULT_MODULES: ModuleFlags = MODULE_IDS.reduce((acc, id) => {
  acc[id] = 0
  return acc
}, {} as ModuleFlags)

// ── Module-level store (مشترك بين كل الـ chunks) ──
// هذا هو القلب: الحالة تُخزّن في module scope، فكل من يستورد هذا الملف
// (سواء main chunk أو lazy chunk) يحصل على نفس الحالة. لا تكرار.

type StoreState = {
  modules: ModuleFlags
  loaded: boolean
  error: boolean
}

let state: StoreState = {
  modules: { ...DEFAULT_MODULES },
  loaded: false,
  error: false,
}

const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function setState(next: Partial<StoreState>) {
  state = { ...state, ...next }
  emit()
}

let inflight: Promise<void> | null = null

function mergeModules(data: Record<string, any>): ModuleFlags {
  const merged: ModuleFlags = { ...DEFAULT_MODULES }
  for (const id of MODULE_IDS) {
    if (Object.prototype.hasOwnProperty.call(data, id)) {
      merged[id] = data[id] ? 1 : 0
    }
  }
  return merged
}

async function fetchModules(): Promise<void> {
  if (inflight) return inflight
  inflight = (async () => {
    const cfg = getConfig()
    const base = String(cfg.restUrl || window.location.origin)
    const url = buildRestUrl(base, 'dracodesk/v1/features')
    try {
      const res = await fetch(url, {
        headers: { 'X-WP-Nonce': String(cfg.nonce || '') },
        credentials: 'same-origin',
      })
      if (!res.ok) {
        // فشل التحميل — اترك الحالة مقفولة (fallback آمن)
        setState({ error: true, modules: { ...DEFAULT_MODULES }, loaded: true })
        return
      }
      const j = await res.json()
      if (j && j.success && j.data && typeof j.data === 'object') {
        setState({ modules: mergeModules(j.data), error: false, loaded: true })
      } else {
        setState({ error: true, modules: { ...DEFAULT_MODULES }, loaded: true })
      }
    } catch {
      setState({ error: true, modules: { ...DEFAULT_MODULES }, loaded: true })
    } finally {
      inflight = null
    }
  })()
  return inflight
}

/**
 * تهيئة أولية: استخدم الحالة الممرّرة عبر wp_localize_script فوراً إن وُجدت.
 * هذا يمنع وميض الحقول المفتوحة قبل التحميل ويُوفر الأداء (لا طلب إضافي).
 * لو لم تُمرر (حالة نادرة)، احمّلها من endpoint /features.
 */
if (typeof window !== 'undefined') {
  const cfg = getConfig()
  const injected = cfg.modules
  if (injected && typeof injected === 'object') {
    setState({ modules: mergeModules(injected), loaded: true, error: false })
  } else {
    // Use a microtask so window.DracoDeskPro config is populated before fetch
    Promise.resolve().then(() => fetchModules())
  }
}

// Phase 12 seam: injected bundles (e.g. the paid license tab) cannot import
// this store without duplicating it, so they announce flag-affecting changes
// through this window event and the free app re-reads /features itself.
// Same cross-bundle pattern as `dracodesk:loyalty-status-changed`.
if (typeof window !== 'undefined') {
  window.addEventListener('dracodesk:features-changed', () => {
    fetchModules()
  })
}

// ── React binding via useSyncExternalStore (منيع ضد تكرار الوحدات) ──

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): StoreState {
  return state
}

export interface ModulesHook {
  /** خريطة كل الوحدات وحالتها (1 = مفتوحة، 0 = مقفولة). */
  modules: ModuleFlags
  /** هل تم تحميل الحالة بنجاح من الخادم. */
  loaded: boolean
  /** هل حدث خطأ أثناء التحميل. */
  error: boolean
  /** فحص وحدة محددة: true = مفتوحة، false = مقفولة. */
  isEnabled: (moduleId: ModuleId) => boolean
  /** فحص وحدة محددة: true = مقفولة (للاستخدام في إظهار شارة قفل). */
  isLocked: (moduleId: ModuleId) => boolean
  /** إعادة تحميل الحالة (يُستخدم بعد تفعيل الترخيص مثلاً). */
  refresh: () => Promise<void>
}

/**
 * Hook للوصول إلى حالة الوحدات. منيع ضد تكرار الوحدات في code-splitting.
 * لا يستخدم React Context — يستخدم useSyncExternalStore على module-level store.
 */
export function useModules(): ModulesHook {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const refresh = useCallback(() => fetchModules(), [])

  const isEnabled = useCallback((moduleId: ModuleId): boolean => {
    return snapshot.modules[moduleId] === 1
  }, [snapshot.modules])

  const isLocked = useCallback((moduleId: ModuleId): boolean => {
    return snapshot.modules[moduleId] !== 1
  }, [snapshot.modules])

  return {
    modules: snapshot.modules,
    loaded: snapshot.loaded,
    error: snapshot.error,
    isEnabled,
    isLocked,
    refresh,
  }
}

/**
 * مزوّد للتوافق الخلفي — الآن no-op لأن المتجر في module scope.
 * يُترك ليُبقي main.tsx يعمل بدون تعديل. يُرجع الأطفال كما هم.
 */
import type { ReactNode } from 'react'
export function ModulesProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}