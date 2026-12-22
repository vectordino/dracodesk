/**
 * useDashboard — إدارة التبويبات + hash routing + إعدادات الواجهة
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب إعدادات الواجهة (interface/settings) لمعرفة التبويبات المفعّلة
 * - إدارة التبويب النشط + المزامنة مع location.hash
 * - تصفية التبويبات حسب الإعدادات + حالة تفعيل الولاء
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import { DEFAULT_TAB, DEFAULT_TABS, type DashboardTabId } from '../lib/utils'

export type InterfaceTab = { id: DashboardTabId; enabled: number }

export type InterfaceSettings = {
  dashboard_tabs: InterfaceTab[]
  support_mode?: 'live_chat' | 'tickets'
  loyalty_enabled?: number
}

export type DashboardHookResult = {
  iface: InterfaceSettings | null
  loading: boolean
  activeTab: DashboardTabId
  setActiveTab: (tab: DashboardTabId) => void
  tabs: InterfaceTab[]
  firstTab: DashboardTabId
  isMobileNavOpen: boolean
  setIsMobileNavOpen: (open: boolean) => void
  refresh: () => Promise<void>
}

export function useDashboard(base: string): DashboardHookResult {
  const [iface, setIface] = useState<InterfaceSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)

  const [activeTab, setActiveTabState] = useState<DashboardTabId>(() => {
    const hash = window.location.hash.replace('#', '') as DashboardTabId
    if (hash && DEFAULT_TABS.some((t) => t.id === hash)) return hash
    return DEFAULT_TAB
  })

  const fetchIface = useCallback(async () => {
    setLoading(true)
    const res = await apiRequest<{ dashboard_tabs?: InterfaceTab[]; support_mode?: string; loyalty_enabled?: number }>(
      base,
      '',
      'dracodesk/v1/interface/settings',
      { retryOnAuth: false },
    )
    if (res.ok && res.data && Array.isArray(res.data.dashboard_tabs)) {
      setIface({
        dashboard_tabs: res.data.dashboard_tabs as InterfaceTab[],
        support_mode: (res.data.support_mode as any) || 'tickets',
        loyalty_enabled: res.data.loyalty_enabled,
      })
    }
    setLoading(false)
  }, [base])

  useEffect(() => {
    fetchIface()
  }, [fetchIface])

  const tabs = useMemo(() => {
    return (iface && Array.isArray(iface.dashboard_tabs) ? iface.dashboard_tabs : DEFAULT_TABS)
      .filter((item) => !!item.enabled)
      .filter((item) => item.id !== 'rewards' || iface?.loyalty_enabled === 1)
  }, [iface])

  const firstTab = useMemo(() => (tabs[0]?.id || DEFAULT_TAB) as DashboardTabId, [tabs])

  const setActiveTab = useCallback((tab: DashboardTabId) => {
    setActiveTabState(tab)
    window.location.hash = tab
    setIsMobileNavOpen(false)
  }, [])

  // الاستماع لتغييرات الـ hash من تنقل المتصفح
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as DashboardTabId
      const valid = tabs.some((t) => t.id === hash)
      if (valid && hash !== activeTab) {
        setActiveTabState(hash)
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [activeTab, tabs])

  // إعادة التوجيه إذا كان التبويب النشط غير مسموح (بعد تحميل الإعدادات)
  const hasRunRedirectRef = useRef(false)
  useEffect(() => {
    if (!iface || hasRunRedirectRef.current) return
    hasRunRedirectRef.current = true
    const allowed = new Set(tabs.map((item) => item.id))
    const hash = window.location.hash.replace('#', '') as DashboardTabId
    if (hash && !allowed.has(hash)) {
      setActiveTabState(firstTab)
      window.location.hash = firstTab
    } else if (!allowed.has(activeTab)) {
      setActiveTabState(firstTab)
      window.location.hash = firstTab
    }
  }, [iface, tabs, firstTab, activeTab])

  return {
    iface,
    loading,
    activeTab,
    setActiveTab,
    tabs,
    firstTab,
    isMobileNavOpen,
    setIsMobileNavOpen,
    refresh: fetchIface,
  }
}