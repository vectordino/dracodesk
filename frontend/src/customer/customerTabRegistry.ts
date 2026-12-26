import React from 'react'
import { useSyncExternalStore } from 'react'

/**
 * سجل تبويبات لوحة العميل المحقونة — للقوالب المجانية (default وVellum)
 *
 * نفس نمط tabRegistry.ts الخاص بتبويبات الإدارة: المكوّنات المدفوعة (Pro)
 * تُسجّل نفسها عبر الجسر العام فتظهر مكان تبويبة معيّنة داخل القالب.
 *
 *   window.DracoDeskPro.registerCustomerTab('rewards', 'default', RewardsTab)
 *   window.DracoDeskPro.registerCustomerTab('rewards', 'vellum', VellumRewardsTab)
 *   window.DracoDeskPro.unregisterCustomerTab('rewards', 'default')
 *   window.DracoDeskPro.hasCustomerTab('rewards', 'default')
 *
 * السجل يعيش في نطاق عالمي (globalThis) لأن window.DracoDeskPro قد يُعاد
 * إنشاؤه/دمجه في أكثر من مسار إقلاع، بينما يجب ألا تضيع تسجيلات Pro.
 */

export type CustomerTabComponent = React.ComponentType<{ token: string; base: string }>

interface CustomerTabEntry {
  component: CustomerTabComponent
}

interface CustomerTabStore {
  registered: Map<string, CustomerTabEntry>
  listeners: Set<() => void>
  version: number
}

const STORE_KEY = '__dracodeskCustomerTabStore'

function resolveStore(): CustomerTabStore {
  const scope = globalThis as unknown as Record<string, unknown>
  const existing = scope[STORE_KEY] as CustomerTabStore | undefined
  if (existing && existing.registered instanceof Map && existing.listeners instanceof Set) {
    return existing
  }
  const created: CustomerTabStore = {
    registered: new Map<string, CustomerTabEntry>(),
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

function cleanId(value: string): string {
  return String(value || '').trim()
}

function entryKey(templateId: string, tabId: string): string {
  return `${cleanId(templateId)}::${cleanId(tabId)}`
}

/**
 * يسجّل مكوّن تبويبة لقالب عميل معيّن (يدعم 'default' و'vellum').
 * التسجيل اللاحق لنفس المفتاح يستبدل المكوّن.
 */
export function registerCustomerTab(
  tabId: string,
  templateId: string,
  component: CustomerTabComponent,
): boolean {
  const tab = cleanId(tabId)
  const tpl = cleanId(templateId)
  if (!tab || !tpl || typeof component !== 'function') return false
  store.registered.set(entryKey(tpl, tab), { component })
  emit()
  return true
}

export function unregisterCustomerTab(tabId: string, templateId: string): boolean {
  const tab = cleanId(tabId)
  const tpl = cleanId(templateId)
  if (!tab || !tpl) return false
  const removed = store.registered.delete(entryKey(tpl, tab))
  if (removed) emit()
  return removed
}

export function hasCustomerTab(tabId: string, templateId: string): boolean {
  const tab = cleanId(tabId)
  const tpl = cleanId(templateId)
  if (!tab || !tpl) return false
  return store.registered.has(entryKey(tpl, tab))
}

export function getRegisteredCustomerTab(tabId: string, templateId: string): CustomerTabComponent | null {
  const tab = cleanId(tabId)
  const tpl = cleanId(templateId)
  if (!tab || !tpl) return null
  return store.registered.get(entryKey(tpl, tab))?.component ?? null
}

/**
 * اشتراك React في السجل: يُعيد الرسم فور تسجيل Pro لمكوّن التبويبة
 * حتى لو كان القالب قد رسم قبل اكتمال تحميل حزمة Pro.
 */
export function useRegisteredCustomerTab(tabId: string, templateId: string): CustomerTabComponent | null {
  useSyncExternalStore(subscribe, getVersion)
  return getRegisteredCustomerTab(tabId, templateId)
}

export function attachCustomerTabRegistry(bridge: Record<string, unknown>): void {
  const target = bridge && typeof bridge === 'object' ? bridge : {}
  target.registerCustomerTab = registerCustomerTab
  target.unregisterCustomerTab = unregisterCustomerTab
  target.hasCustomerTab = hasCustomerTab
  target.getCustomerTab = getRegisteredCustomerTab
  target.__dracodeskCustomerTabRegistry = true
  target.__dracodeskCustomerTabStore = store
}

if (typeof window !== 'undefined') {
  const cfg = (window as unknown as { DracoDeskPro?: Record<string, unknown> }).DracoDeskPro
  const bridge = cfg && typeof cfg === 'object' ? cfg : {}
  ;(window as unknown as Record<string, unknown>).DracoDeskPro = bridge
  attachCustomerTabRegistry(bridge)
}
