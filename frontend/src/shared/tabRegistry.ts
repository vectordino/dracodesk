import React from 'react'
import { useSyncExternalStore } from 'react'
import { getWpElement } from '../shims/wp-element'

/**
 * سجل التبويبات المحقونة — المرحلة 1.1 (Extension API في المجانية)
 *
 * المقبس الذي تفرّغ فيه المدفوعة مكوّنات تبويباتها (حقن، لا استبدال):
 *   window.DracoDeskPro.registerAdminTab('licensing', LicensingComponent, Icon)
 *   window.DracoDeskPro.unregisterAdminTab('licensing')
 *   window.DracoDeskPro.hasAdminTab('licensing')
 *
 * ملاحظات معمارية:
 * - السجل يعيش في نطاق الوحدة داخل حزمة المجانية، والجسر العام (window.DracoDeskPro)
 *   هو الوسيط الوحيد بين الحُزَم المنفصلة (المدفوعة تبني bundle خاصاً بها).
 *   لهذا آليّة الاشتراك هنا عبر useSyncExternalStore وليس عبر import مزدوج.
 * - أنماط القفل (LockedField/ModulesContext) والترجمات (i18n) تتبع نفس النسق.
 */

export type AdminTabIcon = React.ComponentType<{ size?: number; className?: string }>
export type AdminTabComponent = React.ComponentType<Record<string, unknown>>

export interface AdminTabEntry {
  component: AdminTabComponent
  icon?: AdminTabIcon
}

/**
 * المتجر المشترك للتسجيل.
 *
 * ليس تحسيناً اختيارياً بل شرط بقاء الوظيفة: التطبيق يعيد إسناد window.DracoDeskPro
 * في عدة مسارات (Auth/customer)، فتُركَّب نسخة الوحدة من جديد. لو بقي السجل في
 * نطاق الوحدة لأعادت كل نسخة Map فارغة، فتفقد المدفوعة تسجيلها وتظهر بطاقة
 * "ميزة مدفوعة" رغم نجاح الحقن.
 */
interface AdminTabStore {
  registered: Map<string, AdminTabEntry>
  listeners: Set<() => void>
  version: number
}

const STORE_KEY = '__dracodeskAdminTabStore'

function resolveStore(): AdminTabStore {
  const scope = globalThis as unknown as Record<string, unknown>
  const existing = scope[STORE_KEY] as AdminTabStore | undefined
  if (existing && existing.registered instanceof Map && existing.listeners instanceof Set) {
    return existing
  }
  const created: AdminTabStore = {
    registered: new Map<string, AdminTabEntry>(),
    listeners: new Set<() => void>(),
    version: 0,
  }
  scope[STORE_KEY] = created
  return created
}

const store = resolveStore()

function emit(): void {
  store.version += 1
  for (const listener of store.listeners) listener()
}

function subscribe(listener: () => void): () => void {
  store.listeners.add(listener)
  return () => {
    store.listeners.delete(listener)
  }
}

function getVersion(): number {
  return store.version
}

function validateTabId(tabId: string): string {
  return String(tabId || '').trim()
}

/**
 * يسجّل مكوّن تبويبة. لو التبويبة مسجّلة مسبقاً: يستبدل المكوّن ويُبقي الأيقونة.
 * يُرجع true عند النجاح (id صالح + مكوّن دالة).
 */
export function registerAdminTab(tabId: string, component: AdminTabComponent, icon?: AdminTabIcon): boolean {
  const id = validateTabId(tabId)
  if (!id || typeof component !== 'function') return false
  const prev = store.registered.get(id)
  store.registered.set(id, { component, icon: icon || (prev ? prev.icon : undefined) })
  emit()
  return true
}

/**
 * يحدّث أو يضيف أيقونة تبويبة دون لمس المكوّن (لفصل التسجيل عن الأيقونة).
 */
export function setAdminTabIcon(tabId: string, icon: AdminTabIcon): boolean {
  const id = validateTabId(tabId)
  if (!id || typeof icon !== 'function') return false
  const prev = store.registered.get(id)
  if (prev) {
    store.registered.set(id, { ...prev, icon })
  } else {
    store.registered.set(id, { component: EmptyTab, icon })
  }
  emit()
  return true
}

export function unregisterAdminTab(tabId: string): boolean {
  const id = validateTabId(tabId)
  if (!id) return false
  const removed = store.registered.delete(id)
  if (removed) emit()
  return removed
}

export function hasAdminTab(tabId: string): boolean {
  return store.registered.has(validateTabId(tabId))
}

export function getRegisteredAdminTab(tabId: string): AdminTabEntry | null {
  return store.registered.get(validateTabId(tabId)) ?? null
}

export function getRegisteredAdminTabComponent(tabId: string): AdminTabComponent | null {
  return getRegisteredAdminTab(tabId)?.component ?? null
}

export function getRegisteredAdminTabIcon(tabId: string): AdminTabIcon | null {
  return getRegisteredAdminTab(tabId)?.icon ?? null
}

/**
 * ضمانة عدم-التشعب بين حُزَم متعددة: يقرأ مكوّن تبويبة عبر اشتراك مباشر في
 * السجل، فتتحدّث الواجهة فور تسجيل المدفوعة لمكوّنها (حتى بعد أول رسم).
 */
export function useRegisteredAdminTab(tabId: string): AdminTabComponent | null {
  useSyncExternalStore(subscribe, getVersion)
  return getRegisteredAdminTabComponent(tabId)
}

export function useRegisteredAdminTabIcon(tabId: string): AdminTabIcon | null {
  useSyncExternalStore(subscribe, getVersion)
  return getRegisteredAdminTabIcon(tabId)
}

const EmptyTab: AdminTabComponent = () => null

/**
 * يثبّت الجسر على كائن التهيئة العام. لاغٍ وآمن: لو فُقد window (SSR) لا يحدث شيء.
 * يُكشَف React/RDOM هنا بغرض أن تبني المدفوعة حزمتها معتمداً على نفس نسخة React
 * (إلزامي لأن مكوّناتها تُرسم داخل شجرة React الخاصة بالمجانية).
 */
export function attachAdminTabRegistry(bridge: Record<string, unknown>): void {
  const target = bridge && typeof bridge === 'object' ? bridge : {}
  target.registerAdminTab = registerAdminTab
  target.unregisterAdminTab = unregisterAdminTab
  target.hasAdminTab = hasAdminTab
  target.getAdminTab = getRegisteredAdminTab
  target.getAdminTabComponent = getRegisteredAdminTabComponent
  target.getAdminTabIcon = getRegisteredAdminTabIcon
  // P8: publish the real WordPress React instance (not the shim) so the paid
  // add-on keeps sharing the exact same hooks/element factory.
  const wpElement = getWpElement()
  if (wpElement) {
    target.react = wpElement
    if (!target.portal && typeof wpElement.createPortal === 'function') {
      target.portal = { createPortal: wpElement.createPortal }
    }
  }
  target.__dracodeskAdminTabRegistry = true
  target.__dracodeskAdminTabStore = store
}

if (typeof window !== 'undefined') {
  const cfg = (window as unknown as { DracoDeskPro?: Record<string, unknown> }).DracoDeskPro
  const bridge = cfg && typeof cfg === 'object' ? cfg : {}
  ;(window as unknown as Record<string, unknown>).DracoDeskPro = bridge
  attachAdminTabRegistry(bridge)
}