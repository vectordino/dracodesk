import React, { useEffect, useState, useMemo, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/base.css'
import { MessageCircle, Sparkles } from 'lucide-react'
import { Overview, Stats } from './types'
import Statistics from './components/Statistics'
import Customers from './components/Customers'
// Live chat is paid: `chat/main` registers itself through AdminTabContainer.
import Orders from './components/Orders'
import Coupons from './components/Coupons'
// Settings carries ~40% of the admin stylesheet and every template editor/preview.
// Loading it on demand keeps the first admin paint light; the chunk is cached
// after the first visit.
const Settings = lazy(() => import('./components/Settings'))
import SupportLogs from './components/SupportLogs'
import AdminTickets from './components/AdminTickets'
import { PermissionsProvider, usePermissions } from './context/PermissionsContext'
import { InterfaceSettingsProvider, useInterfaceSettings } from './context/InterfaceSettingsContext'
import { LoyaltyStatusProvider } from './context/LoyaltyStatusContext'
import { ModulesProvider, useModules } from '../shared/ModulesContext'
import dracodeskLogo from '../assets/dracodesk-logo/dracodesk-logo.webp'
import { AdminTabContainer } from '../shared/components/AdminTabContainer'
import { AppErrorBoundary } from '../shared/components/AppErrorBoundary'
import { useRegisteredAdminTabIcon } from '../shared/tabRegistry'
import '../shared/statsExportProviders'
import { SetupPreparingScreen, useSetupStatus } from './components/SetupStatus'
import { getUiDir, t } from '../shared/i18n'


// --- Icons ---
const Icons = {
  Overview: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>,
  Stats: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
  Customers: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>,
  Orders: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>,
  Coupons: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" /></svg>,
  SupportLogs: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636A9 9 0 105.636 18.364M9 10h.01M15 10h.01M8 15c1.2-1.2 2.4-1.8 4-1.8s2.8.6 4 1.8" /></svg>,
  Settings: () => <svg className="dd-w-5 dd-h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  Menu: () => <svg className="dd-w-6 dd-h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>,
  Chat: () => <svg className="dd-w-10 dd-h-10 dd-opacity-20" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" /></svg>,
  Clock: () => <svg className="dd-w-10 dd-h-10 dd-opacity-20" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" /></svg>,
  Star: () => <svg className="dd-w-10 dd-h-10 dd-opacity-20" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" /></svg>,
}

// Top-level admin tab ids owned by the free app (dynamic ones included).
// Any other id = injected slot (registered via dracodesk_admin_tabs, Phase 1).
const BASE_ADMIN_TAB_IDS = new Set<string>(['stats', 'customers', 'support_logs', 'orders', 'coupons', 'tickets', 'messages', 'settings'])

// Editorial grouping for the thin separators in the top nav bar
// (insights | clients | support | sales | system). Unknown/extension ids
// fall back to 'system' so an injected tab never gets its own stray divider.
const NAV_GROUP: Record<string, string> = {
  stats: 'insights',
  customers: 'clients',
  messages: 'support',
  tickets: 'support',
  support_logs: 'support',
  orders: 'sales',
  coupons: 'sales',
  settings: 'system',
}

// Icon for injected tabs: the paid add-on may register one (via the same registry);
// generic sparkles otherwise.
function ExtraTabIcon({ tabId }: { tabId: string }) {
  const Icon = useRegisteredAdminTabIcon(tabId)
  if (Icon) return <Icon size={16} />
  return <Sparkles size={16} />
}

// Branding badge: show "PRO" only while paid features are actually unlocked.
// The paid add-on registers its provider behind a valid license, so any
// unlocked module means PRO is genuinely active. The free app never reads
// license state itself (safe fallback: no flags => no badge). Kept as its own
// component so a features refresh re-renders the badge, not the whole app.
function ProBadge() {
  const { modules, loaded } = useModules()
  const isPro = loaded && Object.values(modules).some((flag) => flag === 1)
  return isPro ? <span className="dd-nb-logoname-pro">PRO</span> : null
}

// --- Components ---

function StatCard({ title, value, color, icon: Icon }: { title: string; value: React.ReactNode; color: 'blue' | 'green' | 'purple' | 'orange'; icon: React.ComponentType }) {
  const gradients = {
    blue: 'dd-from-blue-500 dd-to-blue-600',
    green: 'dd-from-emerald-500 dd-to-emerald-600',
    purple: 'dd-from-violet-500 dd-to-violet-600',
    orange: 'dd-from-amber-500 dd-to-amber-600',
  }
  return (
    <div className="dd-bg-white dd-rounded-xl dd-shadow-sm dd-border dd-border-gray-100 dd-p-6 dd-relative dd-overflow-hidden dd-transition-all dd-hover:dd-shadow-md">
      <div className="dd-flex dd-justify-between dd-items-start dd-relative dd-z-10">
        <div>
          <p className="dd-text-sm dd-font-medium dd-text-gray-500 dd-mb-1">{title}</p>
          <h3 className="dd-text-3xl dd-font-bold dd-text-gray-800">{value}</h3>
        </div>
        <div className={`dd-p-3 dd-rounded-lg dd-bg-gradient-to-br ${gradients[color]} dd-text-white dd-shadow-lg dd-shadow-${color}-500/30`}>
           <Icon />
        </div>
      </div>
    </div>
  )
}

// --- Main App & Layout ---

function App() {
  const uiDir = getUiDir()
  const { canAccessTab, can, isAdmin, loading: permLoading } = usePermissions()
  const { complete: setupComplete, loading: setupLoading } = useSetupStatus()

  // DB setup gate: while the background DB setup is in progress, show the
  // preparing screen instead of attempting to load data from endpoints whose
  // backing tables may not exist yet.
  const dbNotReady = !setupLoading && !setupComplete

  // Read initial tab from hash
  const getInitialTab = () => {
    const hash = window.location.hash.replace('#', '')
    if (hash) return hash
    return 'stats'
  }

  const [activeTab, setActiveTabState] = useState(getInitialTab())
  const [customerDetailsId, setCustomerDetailsId] = useState<number | null>(null)
  const [initialOpenCustomer, setInitialOpenCustomer] = useState<{ id: number; name: string; email: string | null; phone: string | null } | null>(null)
  const [initialOpenOrderId, setInitialOpenOrderId] = useState<number | null>(null)
  const [data, setData] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Relay the pending customer-details request to <Customers> via a dedicated
  // window event. This decouples opening details from prop/mount timing races:
  // by the time this effect runs (after render), <Customers> has mounted and
  // registered its own listener, so the open is guaranteed.
  useEffect(() => {
    if (customerDetailsId && activeTab === 'customers') {
      window.dispatchEvent(new CustomEvent('dracodesk-open-customer-details', {
        detail: { customerId: customerDetailsId }
      }))
    }
  }, [customerDetailsId, activeTab])

  // Helper to update tab and hash
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab)
    window.location.hash = tab
  }

  // Listen for hash changes from browser navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '')
      if (hash && hash !== activeTab) {
        setActiveTabState(hash)
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [activeTab])
  
  // Stats State
  const [stats, setStats] = useState<Stats | null>(null)
  const [period, setPeriod] = useState<'1d' | '7d' | '14d' | '30d' | '90d'>('14d')
  const [useRange, setUseRange] = useState(false)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  // Initial Data Fetch - runs once after permissions finish loading
  useEffect(() => {
    if (permLoading) return
    if (!canAccessTab('stats')) {
      setLoading(false)
      return
    }
    const cfg = (window as any).DracoDeskPro || {}
    const url = buildRestUrl(String(cfg.restUrl || window.location.origin), 'dracodesk/v1/admin/overview')
    const nonce = String(cfg.nonce || '')
    fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success && j.data) setData(j.data as Overview)
        else setError('failed')
      })
      .catch(() => setError('network'))
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permLoading])

  const refreshOverview = () => {
    if (!canAccessTab('stats')) return
    const cfg = (window as any).DracoDeskPro || {}
    const url = buildRestUrl(String(cfg.restUrl || window.location.origin), 'dracodesk/v1/admin/overview')
    const nonce = String(cfg.nonce || '')
    fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      .then((r) => r.json())
      .then((j) => { if (j && j.success && j.data) setData(j.data as Overview) })
      .catch(() => {})
  }

  useEffect(() => { if (activeTab==='overview') { refreshOverview() } }, [activeTab])

  // Statistics fetches /admin/stats itself and does not read the `stats` prop,
  // so the duplicate request that ran here on every tab visit was removed.
  // refreshStats() is kept for callers that explicitly want a post-action
  // refresh (Customers passes it through onStatsRefresh).
  const refreshStats = () => {
    if (!canAccessTab('stats')) return
    const cfg = (window as any).DracoDeskPro || {}
    const query: Record<string, string> = useRange && fromDate && toDate ? { from: fromDate, to: toDate } : { period: period }
    const url = buildRestUrl(String(cfg.restUrl || window.location.origin), 'dracodesk/v1/admin/stats', query)
    const nonce = String(cfg.nonce || '')
    fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      .then((r) => r.json())
      .then((j) => { if (j && j.success && j.data) setStats(j.data as Stats) })
      .catch(() => {})
  }

  const [supportMode, setSupportMode] = useState<'live_chat' | 'tickets'>('tickets')
  const [complaintEnabled, setComplaintEnabled] = useState(false)
    
  // Read support mode from shared InterfaceSettings context (single fetch for whole admin)
  const { data: ifaceData, loading: ifaceLoading } = useInterfaceSettings();
  useEffect(() => {
    if (!ifaceData) return;
    if (ifaceData.support_mode) setSupportMode(ifaceData.support_mode as 'live_chat' | 'tickets');
  }, [ifaceData]);

  // Read complaint (support form) enable flag — controls the "Support Logs" tab visibility.
  // Uses the public auth settings route so users without settings.edit_auth still see/hide the tab correctly.
  useEffect(() => {
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const nonce = String(cfg.nonce || '')
    const url = buildRestUrl(base, 'dracodesk/v1/auth/settings')
    fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success && j.data) setComplaintEnabled(!!j.data.complaint_enabled)
      })
      .catch(() => {})
  }, [])

  // Live sync when the complaint toggle changes inside Settings (same SPA session).
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail && typeof detail.enabled === 'number') setComplaintEnabled(!!detail.enabled)
    }
    window.addEventListener('dracodesk-complaint-changed', handler as EventListener)
    return () => window.removeEventListener('dracodesk-complaint-changed', handler as EventListener)
  }, [])
  
  const [unread, setUnread] = useState(0)
  const [unreadTickets, setUnreadTickets] = useState(0)
  const [unreadOrders, setUnreadOrders] = useState(0)
  const [unreadSupportLogs, setUnreadSupportLogs] = useState(0)
  useEffect(()=>{
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const nonce = String(cfg.nonce || '')
    const url = buildRestUrl(base,'dracodesk/v1/admin/badges')

    // V-16 — one shared poll for all four badges.
    // • 60s cadence: the counters are cosmetic; the section pages refresh
    //   themselves when opened.
    // • Always fetch once when the tab becomes visible/focused, so returning
    //   from another tab never shows a stale badge for up to a minute.
    // • Back off on failure (60 → 120 → 300s max) instead of hammering a
    //   broken network or an expired nonce.
    const BASE_MS = 60000
    const MAX_MS = 300000
    let timer: number | null = null
    let delay = BASE_MS
    let stopped = false

    const clearTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const schedule = (ms: number) => {
      clearTimer()
      if (stopped) return
      timer = window.setTimeout(tick, ms)
    }

    const applyCounts = (counts: Record<string, unknown> | null | undefined) => {
      const read = (key: string) => {
        const v = counts ? Number((counts as any)[key]) : 0
        return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0
      }
      // ق10-1.1: لا طلب عدّاد شات على المقفل — الوضع تذاكر يعني لا شات أصلاً.
      setUnread(supportMode === 'live_chat' ? read('messages') : 0)
      setUnreadTickets(read('tickets'))
      setUnreadOrders(read('orders'))
      setUnreadSupportLogs(complaintEnabled ? read('support_logs') : 0)
    }

    const tick = async () => {
      clearTimer()
      if (stopped) return
      if (document.visibilityState !== 'visible') {
        // Hidden tab: stop the network entirely; `visibilitychange` restarts it.
        delay = BASE_MS
        schedule(BASE_MS)
        return
      }
      let failed = false
      try {
        const res = await fetch(url, { headers: { 'X-WP-Nonce': nonce }, credentials: 'include' })
        if (!res.ok) throw new Error('http_' + res.status)
        const json = await res.json().catch(() => null)
        if (!json || !json.success || !json.data) throw new Error('bad_payload')
        applyCounts(json.data.counts)
        delay = BASE_MS
      } catch {
        failed = true
        delay = Math.min(Math.max(delay * 2, BASE_MS), MAX_MS)
      }
      schedule(failed ? delay : BASE_MS)
    }

    const onVisible = () => {
      if (document.visibilityState !== 'visible') {
        // Cancel the pending timer; no background traffic while hidden.
        clearTimer()
        return
      }
      delay = BASE_MS
      void tick()
    }

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    void tick()

    return () => {
      stopped = true
      clearTimer()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  },[complaintEnabled, supportMode])

  // Event listeners for cross-component navigation
  useEffect(() => {
    const handleOpenChat = (e: CustomEvent) => {
      const customerId = e.detail?.customerId
      if (customerId) {
        // Fetch customer data then open messages
        const cfg = (window as any).DracoDeskPro || {}
        const url = buildRestUrl(String(cfg.restUrl || window.location.origin), `dracodesk/v1/admin/customers/${customerId}`)
        fetch(url, { headers: { 'X-WP-Nonce': String(cfg.nonce || '') } })
          .then(r => r.json())
          .then(j => {
            if (j && j.success && j.data) {
              setInitialOpenCustomer({
                id: j.data.id,
                name: j.data.name,
                email: j.data.email,
                phone: j.data.phone
              })
              setActiveTab('messages')
            }
          })
          .catch(() => {})
      }
    }

    const handleOpenCustomer = (e: CustomEvent) => {
      const customerId = e.detail?.customerId
      if (customerId) {
        setCustomerDetailsId(customerId)
        setActiveTab('customers')
      }
    }

    const handleOpenOrder = (e: CustomEvent) => {
      const orderId = e.detail?.orderId
      if (orderId) {
        setInitialOpenOrderId(Number(orderId))
        setActiveTab('orders')
      }
    }

    window.addEventListener('dracodesk-open-chat', handleOpenChat as EventListener)
    window.addEventListener('dracodesk-open-customer', handleOpenCustomer as EventListener)
    window.addEventListener('dracodesk-open-order', handleOpenOrder as EventListener)

    return () => {
      window.removeEventListener('dracodesk-open-chat', handleOpenChat as EventListener)
      window.removeEventListener('dracodesk-open-customer', handleOpenCustomer as EventListener)
      window.removeEventListener('dracodesk-open-order', handleOpenOrder as EventListener)
    }
  }, [])
  const menuItems = useMemo(() => {
    const items: Array<{id: string; label: string; icon: React.ComponentType<{size?: number}>; perm: string; extra?: boolean}> = [
      { id: 'stats', label: t('admin.statistics.reports_analytics'), icon: Icons.Stats, perm: 'stats' },
      { id: 'customers', label: t('admin.nav.customers'), icon: Icons.Customers, perm: 'customers' },
      ...(complaintEnabled ? [{ id: 'support_logs', label: t('admin.nav.support_logs'), icon: Icons.SupportLogs, perm: 'support' }] : []),
      { id: 'orders', label: t('common.orders'), icon: Icons.Orders, perm: 'orders' },
      { id: 'coupons', label: t('common.coupons'), icon: Icons.Coupons, perm: 'coupons' },
      { id: 'settings', label: t('admin.nav.settings'), icon: Icons.Settings, perm: 'settings' },
    ]
    
    // Insert support tab based on support_mode setting
    if (supportMode === 'live_chat') {
      items.splice(2, 0, { id: 'messages', label: t('admin.nav.messages'), icon: Icons.Chat, perm: 'messages' })
    } else {
      items.splice(2, 0, { id: 'tickets', label: t('common.support_tickets', 'Support Tickets'), icon: Icons.SupportLogs, perm: 'tickets' })
    }
    
    return items
  }, [supportMode, complaintEnabled])

  // Filter items based on permissions
  const visibleMenuItems = menuItems.filter(item => canAccessTab(item.perm as any))

  // Extension top-level tabs registered by the paid add-on via apply_filters('dracodesk_admin_tabs')
  // (Phase 1). Purely additive: ids overlapping the free base are ignored.
  const extensionAdminTabs = useMemo(() => {
    const cfg = (window as any).DracoDeskPro || {}
    const raw: any[] = Array.isArray(cfg.adminTabs) ? cfg.adminTabs : []
    return raw
      .filter((x: any) => x && typeof x.id === 'string' && x.id && !BASE_ADMIN_TAB_IDS.has(x.id))
      .map((x: any) => ({
        id: String(x.id),
        label: String(x.label || x.id),
        perm: String(x.permission || 'manage_options'),
        icon: Sparkles,
        extra: true as const,
      }))
  }, [])

  // 'manage_options' entries are admin-gated; anything else uses its dot-permission.
  const visibleExtensionTabs = useMemo(
    () => extensionAdminTabs.filter(item => item.perm === 'manage_options' ? isAdmin : can(item.perm)),
    [extensionAdminTabs, can, isAdmin]
  )

  const navItems = useMemo(
    () => [...visibleMenuItems, ...visibleExtensionTabs],
    [visibleMenuItems, visibleExtensionTabs]
  )

  // Handle case when active tab is not accessible (switch to first available).
  // Hardened post-10.2: wait for the interface fetch too — supportMode starts
  // as 'tickets' and flips to 'live_chat' only when settings arrive, so an
  // early run could mistake a reachable tab for a removed one and bounce the
  // user to stats. ifaceLoading always settles (finally), so no stuck state.
  useEffect(() => {
    if (permLoading || ifaceLoading || navItems.length === 0) return

    // Check if current hash tab is valid and visible
    const hash = window.location.hash.replace('#', '')
    const current = hash || activeTab
    if (!navItems.some(item => item.id === current)) {
      // Redirect to first allowed tab
      const firstAllowed = navItems[0]
      setActiveTabState(firstAllowed.id)
      window.location.hash = firstAllowed.id
    }
  }, [permLoading, ifaceLoading, activeTab, navItems])

  return (
    <div className="dd-nb-root dd-min-h-screen dd-font-sans dd-text-gray-900 notranslate" translate="no" style={{ direction: uiDir }}>
      {dbNotReady ? (
        <SetupPreparingScreen />
      ) : (
      <>
      <header className="dd-nb-header">
        <div className="dd-nb-shell">

          {/* الصف الأول: الهوية + الوردية */}
          <div className="dd-nb-brandrow">
            <div className="dd-nb-brand">
              {/* شعار الإضافة الرسمي (CP + التاج) */}
              <div className="dd-nb-logomark">
                <img src={dracodeskLogo} alt="DracoDesk" draggable={false} />
              </div>
              <div className="dd-nb-logoname">
                <div className="dd-nb-logoname-name">
                  DracoDesk
                  <ProBadge />
                </div>
                <span className="dd-nb-logoname-tag">{t('admin.app.admin_panel')}</span>
              </div>
            </div>

            <div className="dd-nb-spacer" />
          </div>

          {/* القواعد التحريرية: غليظ ثم رقيق */}
          <div className="dd-nb-rules"><div className="dd-nb-rule-a" /><div className="dd-nb-rule-b" /></div>

          {/* الصف الثاني: التبويبات — متوسطة دائمًا مع فواصل المجموعات */}
          <nav className="dd-nb-tabrow">
            {navItems.map((item, idx) => {
              const isActive = activeTab === item.id
              const iconSize = 16
              // فاصل رفيع بين المجموعات المعنوية المتجاورة
              const showSep = idx > 0 && (NAV_GROUP[item.id] || 'system') !== (NAV_GROUP[navItems[idx - 1].id] || 'system')
              return (
                <React.Fragment key={item.id}>
                  {showSep && <span className="dd-nb-catsep" aria-hidden="true" />}
                  <button
                    onClick={() => setActiveTab(item.id)}
                    className={`dd-nb-tab ${isActive ? 'is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="dd-nb-ic">{item.extra ? <ExtraTabIcon tabId={item.id} /> : (item.id==='messages' ? <MessageCircle size={iconSize} /> : <item.icon size={iconSize} />)}</span>
                    <span className="dd-whitespace-nowrap">{item.label}</span>
                    {item.id==='messages' && unread>0 && (
                      <span className="dd-nb-badge">{unread}</span>
                    )}
                    {item.id==='tickets' && unreadTickets>0 && (
                      <span className="dd-nb-badge">{unreadTickets}</span>
                    )}
                    {item.id==='orders' && unreadOrders>0 && (
                      <span className="dd-nb-badge">{unreadOrders}</span>
                    )}
                    {item.id==='support_logs' && unreadSupportLogs>0 && (
                      <span className={`dd-nb-badge ${unreadSupportLogs > 99 ? 'i99' : ''}`}>{unreadSupportLogs > 99 ? '99+' : unreadSupportLogs}</span>
                    )}
                  </button>
                </React.Fragment>
              )
            })}
          </nav>

          {/* الخط الرقيق السفلي */}
          <div className="dd-nb-rules"><div className="dd-nb-rule-b" /></div>
        </div>
      </header>

      {/* Main Content */}
      <main className="dd-max-w-7xl dd-mx-auto dd-px-4 sm:dd-px-6 lg:dd-px-8 dd-py-8 dd-overflow-x-hidden">
        
        {/* key={activeTab}: switching tabs remounts the boundary, so one broken
            tab (e.g. a DOM mutation from a translator) never traps the shell. */}
        <AppErrorBoundary key={activeTab} scope={activeTab}>

        {activeTab === 'stats' && (
            <Statistics stats={stats} period={period} setPeriod={(p: string) => setPeriod(p as any)} />
          )}

          {activeTab === 'customers' && (
            <Customers onOverviewRefresh={refreshOverview} onStatsRefresh={refreshStats} initialDetailsId={customerDetailsId} onInitialDetailsConsumed={()=> setCustomerDetailsId(null)} onOpenConversation={(c)=>{ setActiveTab('messages'); setInitialOpenCustomer(c); window.dispatchEvent(new CustomEvent('dracodesk-open-chat', { detail: { customerId: (c as any)?.id ?? (c as any)?.customer_id } })) }} />
          )}

          {/* q10-9: messages renders from the injected paid component (or the
              locked card, unreachable in practice: tickets mode hides the tab).
              Deep-link state still switches the tab via the global event; the
              paid entry resolves the customer itself. */}
          {activeTab === 'messages' && (
            <AdminTabContainer tabId="messages" />
          )}

          {complaintEnabled && activeTab === 'support_logs' && (
            <SupportLogs onOpenCustomerFullDetails={(id:number)=>{ setCustomerDetailsId(id); setActiveTab('customers') }} onUnreadChange={setUnreadSupportLogs} />
          )}

          {activeTab === 'orders' && (
            <Orders 
              onOpenCustomerChat={(customer) => { 
                setActiveTab('messages'); 
                setInitialOpenCustomer(customer); 
              }}
              onOpenCustomerProfile={(customerId) => { 
                setCustomerDetailsId(customerId); 
                setActiveTab('customers'); 
              }}
              initialOpenOrderId={initialOpenOrderId}
              onInitialOpenOrderConsumed={() => setInitialOpenOrderId(null)}
              onUnreadOrdersChange={setUnreadOrders}
            />
          )}

          {activeTab === 'coupons' && (
            <Coupons />
          )}

          {activeTab === 'tickets' && (
            /* onUnreadChange هوية ثابتة (setter مباشر): إن كان inline أُعاد
               بناء fetchTickets في AdminTickets مع كل رسم في_shell — وكان
               يعيد الجلب المنوّر (اسبن) كل بضع ثوانٍ بعد كل استطلاع عدّادات. */
            <AdminTickets onUnreadChange={setUnreadTickets} />
          )}

          {activeTab === 'settings' && (
            <Suspense fallback={<div className="dd-p-10 dd-text-center dd-text-sm dd-text-gray-500">{t('common.loading')}</div>}>
              <Settings />
            </Suspense>
          )}

          {/* Injected (non-original) top-level slots: paid component if registered, else the paid-feature card. */}
          {visibleExtensionTabs.some(t => t.id === activeTab) && (
            <AdminTabContainer tabId={activeTab} />
          )}

        </AppErrorBoundary>
      </main>
      </>
      )}
    </div>
  )
}

const mountNode = document.getElementById('dracodesk-admin-app')
if (mountNode) {
  // Browser translators rewrite text nodes and make React's removeChild/insertBefore
  // fail mid-commit. Keep the whole React tree out of translation.
  mountNode.setAttribute('translate', 'no')
  mountNode.classList.add('notranslate')
}

const root = createRoot(mountNode!)
root.render(
  <AppErrorBoundary scope="admin">
    <ModulesProvider>
      <PermissionsProvider>
        <InterfaceSettingsProvider>
          <LoyaltyStatusProvider>
            <App />
          </LoyaltyStatusProvider>
        </InterfaceSettingsProvider>
      </PermissionsProvider>
    </ModulesProvider>
  </AppErrorBoundary>
)

function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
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
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      u.searchParams.set(k, v)
    }
  }
  return u.toString()
}


