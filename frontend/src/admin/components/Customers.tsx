import React, { useEffect, useMemo, useRef, useState } from 'react'
import { X, User, Users, Info, Mail, Phone, Calendar, ShoppingBag, Activity, Gift, Globe, ShieldBan, MessageCircle, PackageSearch, AlertOctagon, TrendingUp, TrendingDown, Package, Search, Filter, Eye, Unlock, CheckCircle2, Download, FileText, FileSpreadsheet, ChevronDown, RefreshCw, Lock, Clock, ArrowUpDown, List } from 'lucide-react'
import { getUiDir, getUiLang, t } from '../../shared/i18n'
import { usePermissions } from '../hooks/usePermissions'
import { useLoyaltyStatus } from '../context/LoyaltyStatusContext'
import { useModules } from '../../shared/ModulesContext'
import {
  requestExport,
  useExportEngine,
  type ExportTable,
  type PrintKpi,
  type PrintSection,
} from '../../shared/exportBridge'
import { useInterfaceSettings } from '../context/InterfaceSettingsContext'
import { getProUpgradeUrl, ProBadge, LockedField } from '../../shared/components/LockedField'
import { ProLockCard } from './ProLockNotice'
import { cacheGet, cacheSet, REST_CACHE_TTL } from '../../shared/restCache'
import CustomerOrdersModal from './CustomerOrdersModal'
import NotesSection from './NotesSection'
import LockedProCard from './LockedProCard'
import { formatDate, formatDateTime } from '../../shared/datetime'

type CustomerRow = {
  id: number
  name: string
  avatar?: string | null
  email: string | null
  phone: string | null
  status: string
  registered_at: string
  loyalty_balance: number
  orders_count: number
  orders_total?: number | null
  banned?: boolean
  ban_type?: string | null
  ban_reason?: string | null
  ban_expires_at?: string | null
  hard_ip_banned?: boolean
  auth_ip_banned?: boolean
  ip_ban?: any | null
  ip_ban_site_wide?: any | null
  ip_ban_auth_only?: any | null
  deletion_scheduled_at?: string | null
}

type BannedRow = {
  id: number
  name: string
  avatar?: string | null
  email: string | null
  phone: string | null
  reason: string | null
  banned_at: string | null
  expires_at: string | null
}

type ApiResponse = {
  success: boolean
  data?: {
    items: CustomerRow[]
    total: number
    page: number
    per_page: number
  }
}

type NoteItem = {
  id: number
  author_id: number
  author_name: string
  note: string
  created_at: string
}

type CustomerPeriod = 'all' | 'today' | 'this_week' | 'this_month' | 'this_year' | 'custom'

function buildRestUrl(base: string, route: string, query?: Record<string, string | number>) {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/,'')
  if (u.searchParams.has('rest_route')){
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : v + '/') + r
    u.searchParams.set('rest_route', joined)
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/'
    u.pathname = path + r
  }
  if (query){
    for (const [k,v] of Object.entries(query)){ u.searchParams.set(k, String(v)) }
  }
  return u.toString()
}


const statusLabel = (s?: string) => {
  const v = String(s || '').toLowerCase()
  if (v === 'active') return t('common.active')
  if (v === 'banned') return t('admin.customers.banned')
  if (v === 'comprehensive_ban') return t('admin.customers.comprehensive_ban')
  if (v === 'inactive') return t('common.inactive')
  return v || '-'
}
const isComprehensiveBan = (obj: any) => {
  if (!obj) return false
  if (obj.hard_ip_banned) return true
  const s1 = String(obj?.ip_ban_site_wide?.scope || '').toLowerCase()
  if (s1 === 'site_wide') return true
  const s2 = String(obj?.ip_ban?.scope || '').toLowerCase()
  if (s2 === 'site_wide') return true
  return false
}

const isAuthOnlyIpBan = (obj: any) => {
  if (!obj) return false
  if (isComprehensiveBan(obj)) return false
  if (obj.auth_ip_banned) return true
  const s1 = String(obj?.ip_ban_auth_only?.scope || '').toLowerCase()
  if (s1 === 'auth_only') return true
  const s2 = String(obj?.ip_ban?.scope || '').toLowerCase()
  if (s2 === 'auth_only') return true
  if (obj?.ip_ban_auth_only?.ip) return true
  if (obj?.ip_ban?.ip && s2 !== 'site_wide') return true
  return false
}

const displayStatusText = (obj: any) => {
  if (isComprehensiveBan(obj)) return t('admin.customers.comprehensive_ban')
  if (obj?.banned) {
    const banType = String(obj?.ban_type || '').toLowerCase()
    if (banType === 'auto') return t('admin.customers.auto_banned')
    if (banType === 'manual') return t('admin.customers.manual_banned')
    return t('admin.customers.banned')
  }
  if (isAuthOnlyIpBan(obj)) return t('admin.customers.normal_ip_ban')
  if (obj?.deletion_scheduled_at) return t('admin.customers.scheduled_deletion')
  return statusLabel(obj?.status)
}

function getIntlLocale(): string {
  const lang = getUiLang();
  if (lang === 'ar') return 'ar-SA';
  if (lang === 'de') return 'de-DE';
  if (lang === 'es') return 'es-ES';
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'pt') return 'pt-BR';
  if (lang === 'ru') return 'ru-RU';
  return 'en-US';
}

function formatCurrencyIntl(amount: number | undefined | null, currencyCode: string | undefined | null, fallbackSymbol: string | undefined | null): string {
  const safeAmount = (typeof amount === 'number' && !Number.isNaN(amount)) ? amount : 0;
  const code = (currencyCode && String(currencyCode).trim()) || '';
  if (code) {
    try {
      return new Intl.NumberFormat(getIntlLocale(), { style: 'currency', currency: code }).format(safeAmount);
    } catch {
      // Invalid currency code – fall through to symbol fallback
    }
  }
  const sym = (fallbackSymbol && String(fallbackSymbol).trim()) || '';
  return `${safeAmount.toLocaleString(getIntlLocale())}${sym ? ' ' + sym : ''}`;
}

// Silent refresh for customers list without showing loading state
// Used to update fields such as banned/status periodically
// Reuses the same active filter/sort query params
// Runs only when "All Customers" tab is active
function noop(){}

const Customers: React.FC<{ onOverviewRefresh?: () => void; onStatsRefresh?: () => void; initialDetailsId?: number | null; onInitialDetailsConsumed?: () => void; onOpenConversation?: (c: { id: number; name: string; email: string | null; phone: string | null }) => void }> = ({ onOverviewRefresh, onStatsRefresh, initialDetailsId, onInitialDetailsConsumed, onOpenConversation }) => {
  const { canCustomer, canShowBanButton, canShowIpBanButton } = usePermissions()
  const { loyaltyEnabled } = useLoyaltyStatus()
  const { isLocked } = useModules()
  const { data: ifaceData } = useInterfaceSettings()
  const isLiveChat = ifaceData?.support_mode === 'live_chat'
  const exportReportsLocked = isLocked('export_reports')
  const notesLocked = isLocked('customer_notes')
  const phoneLocked = isLocked('phone_auth')
  // The module flag drives the visible lock; the engine handshake only guards the
  // click, so the menu never flashes a Pro badge while the engine is still booting.
  const exportEngineReady = useExportEngine()
  // Hide all loyalty UI when the system is disabled. While loading (null),
  // keep the previous behavior (visible) to avoid flicker.
  const loyaltyVisible = loyaltyEnabled !== false
  const [tab, setTab] = useState<'all'|'banned'>('all')
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [sort, setSort] = useState<'newest'|'oldest'|'most_orders'|'highest_points'>('newest')
  const [period, setPeriod] = useState<CustomerPeriod>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [isCustomRangeOpen, setIsCustomRangeOpen] = useState(false)
  const [pendingPeriod, setPendingPeriod] = useState<CustomerPeriod | null>(null)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(10)
  const [items, setItems] = useState<CustomerRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bq, setBQ] = useState('')
  const [debouncedBQ, setDebouncedBQ] = useState('')
  const [bPage, setBPage] = useState(1)
  const [bPerPage, setBPerPage] = useState(10)
  const [bSort, setBSort] = useState<'newest'|'oldest'>('newest')
  const [bItems, setBItems] = useState<BannedRow[]>([])
  const [bTotal, setBTotal] = useState(0)
  const [bLoading, setBLoading] = useState(false)
  const [bError, setBError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [details, setDetails] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [notes, setNotes] = useState<NoteItem[]>([])
  const [notesLoading, setNotesLoading] = useState(false)
  const [loyaltyMsg, setLoyaltyMsg] = useState<string | null>(null)
  const [loyaltyResetTick, setLoyaltyResetTick] = useState(0)
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)
  const [cstMenu, setCstMenu] = useState<'sort' | 'period' | 'perPage' | null>(null)
  const toggleCstMenu = (k: 'sort' | 'period' | 'perPage') => setCstMenu((cur) => (cur === k ? null : k))
  const closeCstMenu = () => setCstMenu(null)

  const cfg = (window as any).DracoDeskPro || {}
  const base = String(cfg.restUrl || window.location.origin)
  const nonce = String(cfg.nonce || '')
  const isArabicUi = getUiLang() === 'ar'
  const uiDir = getUiDir()
  const uiDateLocale = getIntlLocale()
  // The store currency already ships with the admin config (dracodesk.php passes
  // currencyCode/currencySymbol). The tab used to call the full all_time orders
  // statistics just to read these two strings, which cost ~20s on first open.
  const storeCurrencyCode = String(cfg.currencyCode || '')
  const storeCurrencySymbol = String(cfg.currencySymbol || '')
  const cstSortLabels: Record<string, string> = {
    newest: t('admin.customers.newest_registered'),
    oldest: t('admin.customers.oldest'),
    most_orders: t('admin.customers.most_orders'),
    highest_points: t('admin.customers.highest_points'),
  }
  const cstBSortLabels: Record<string, string> = { newest: t('admin.customers.newest_banned'), oldest: t('admin.customers.oldest_banned') }
  const cstPeriodLabels: Record<CustomerPeriod, string> = {
    all: t('common.all'),
    today: t('common.today'),
    this_week: t('admin.coupons.this_week'),
    this_month: t('common.this_month'),
    this_year: t('common.this_year'),
    custom: t('admin.customers.custom_range'),
  }

  const buildCustomersQuery = (override?: Partial<{ q: string; page: number; per_page: number; sort: string }>) => {
    const query: Record<string, string | number> = {
      q: debouncedQ,
      page,
      per_page: perPage,
      sort,
      period
    }
    if (period === 'custom' && customFrom && customTo) {
      query.from = customFrom
      query.to = customTo
    }
    if (override) {
      for (const [k, v] of Object.entries(override)) {
        ;(query as any)[k] = v as any
      }
    }
    return query
  }

  const fetchAllCustomersForReport = async () => {
    const acc: CustomerRow[] = []
    let p = 1
    let totalCount = Infinity
    let guard = 0

    while (acc.length < totalCount) {
      guard++
      if (guard > 200) break
      // `export=1` lets the server return 500 rows per call (10x fewer requests
      // for large stores) while the visible table keeps its own page size.
      const url = buildRestUrl(base, 'dracodesk/v1/admin/customers', { ...buildCustomersQuery({ page: p, per_page: 500 }), export: 1 })
      const res = await fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      const j: ApiResponse = await res.json()
      if (!(j && j.success && j.data)) break
      acc.push(...(j.data.items || []))
      totalCount = typeof j.data.total === 'number' ? j.data.total : acc.length
      if (!j.data.items || j.data.items.length === 0) break
      p++
    }
    return acc
  }

  // ── Phase 4: free shell collects the snapshot, the paid engine generates the file ──

  /** Raw period token for filenames (never translated). */
  const exportPeriodToken = () => {
    if (period === 'custom') return customFrom && customTo ? `${customFrom}-${customTo}` : 'custom';
    return String(period);
  };

  const customersReportTable = (items: CustomerRow[]): ExportTable => ({
    columns: [
      { label: t('admin.customers.customer_id') },
      { label: t('common.name') },
      { label: t('common.email') },
      { label: t('common.phone'), text: true },
      { label: t('admin.customers.account_status') },
      { label: t('admin.statistics.orders_count') },
      { label: `${t('admin.customers.total_spending')} (${storeCurrencyCode || storeCurrencySymbol || cfg.currencySymbol || ''})` },
      { label: t('admin.customers.created_date') },
    ],
    rows: items.map((customer) => [
      customer.id || 0,
      customer.name || '-',
      customer.email || '-',
      { value: customer.phone || '-', style: { text: customer.phone !== '-' } },
      displayStatusText(customer),
      customer.orders_count || 0,
      Number(customer.orders_total || 0).toFixed(2),
      customer.registered_at ? new Date(customer.registered_at).toISOString().split('T')[0] : '-',
    ]),
  });

  const customersPrintTable = (items: CustomerRow[]): ExportTable => ({
    columns: [
      { label: t('admin.customers.customer_id'), align: 'center' },
      { label: t('common.name') },
      { label: t('common.email') },
      { label: t('common.phone'), align: 'center' },
      { label: t('insights.status'), align: 'center' },
      { label: t('common.orders'), align: 'center' },
      { label: t('admin.customers.total_spending'), align: 'center' },
      { label: t('admin.customers.created_date') },
    ],
    rows: items.map((customer) => {
      const statusColor = isComprehensiveBan(customer)
        ? '#1C1815'
        : (customer.banned ? '#D6336C' : (isAuthOnlyIpBan(customer) ? '#2E6E7E' : (customer.status === 'active' ? '#2E9E5B' : '#B98A00')));
      return [
        { value: customer.id, style: { bold: true } },
        customer.name || '-',
        customer.email || '-',
        { value: customer.phone || '-', style: { dir: 'ltr' } },
        { value: displayStatusText(customer), style: { pill: true, color: statusColor, background: statusColor + '20' } },
        customer.orders_count || 0,
        formatCurrencyIntl((customer as any).orders_total, storeCurrencyCode || cfg.currencyCode, storeCurrencySymbol || cfg.currencySymbol || ''),
        customer.registered_at ? formatDate(customer.registered_at, uiDateLocale) : '-',
      ];
    }),
    headerColor: '#FF6B35',
  });

  // Download CSV Report
  const downloadCustomersCSV = async () => {
    setIsDownloadMenuOpen(false);
    if (exportReportsLocked || !exportEngineReady) return; // الحماية: لا تصدير عند القفل
    const reportItems = await fetchAllCustomersForReport();
    await requestExport({
      kind: 'csv',
      report: 'customers_report',
      period: exportPeriodToken(),
      table: customersReportTable(reportItems),
    });
  };

  // Download PDF Report — the heavy part (data fetch + chart/render) runs inside
  // runCustomersPdf so the button can show a spinner and stay disabled meanwhile.
  const runCustomersPdf = async () => {
    const reportDate = new Date().toLocaleDateString(uiDateLocale, {
      year: 'numeric', month: 'long', day: 'numeric',
    });
    const reportItems = await fetchAllCustomersForReport();

    const activeCount = reportItems.filter((c) =>
      !c.banned && !isComprehensiveBan(c) && !isAuthOnlyIpBan(c) && String(c.status || '').toLowerCase() === 'active'
    ).length;
    const bannedItems = reportItems.filter((c) => c.banned || isComprehensiveBan(c));
    const ordersTotal = reportItems.reduce((sum, c) => sum + Number(c.orders_count || 0), 0);
    const spendingTotal = reportItems.reduce((sum, c) => sum + Number(c.orders_total || 0), 0);
    const money = (amount: number) => formatCurrencyIntl(amount, storeCurrencyCode || cfg.currencyCode, storeCurrencySymbol || cfg.currencySymbol || '');

    const kpis: PrintKpi[] = [
      { label: t('admin.customers.total_customers'), value: String(reportItems.length) },
      { label: t('common.active'), value: String(activeCount) },
      { label: t('admin.customers.banned'), value: String(bannedItems.length) },
      { label: t('common.orders'), value: String(ordersTotal) },
      { label: t('admin.customers.total_spending'), value: money(spendingTotal) },
    ];

    const sections: PrintSection[] = [
      { kind: 'table', title: t('admin.nav.customers'), table: customersPrintTable(reportItems) },
    ];

    if (bannedItems.length > 0) {
      sections.push({
        kind: 'highlight',
        title: t('admin.customers.banned_customers'),
        subtitle: `${t('common.total')}: ${bannedItems.length}`,
        tone: 'rose',
        table: {
          columns: [
            { label: t('admin.customers.customer_id'), align: 'center' },
            { label: t('common.name') },
            { label: t('common.email') },
            { label: t('common.phone'), align: 'center' },
            { label: t('insights.status'), align: 'center' },
          ],
          rows: bannedItems.map((customer) => {
            const statusColor = isComprehensiveBan(customer) ? '#1C1815' : '#D6336C';
            return [
              { value: customer.id, style: { bold: true } },
              customer.name || '-',
              customer.email || '-',
              { value: customer.phone || '-', style: { dir: 'ltr' } },
              { value: displayStatusText(customer), style: { pill: true, color: statusColor, background: statusColor + '20' } },
            ];
          }),
          headerColor: '#D6336C',
        },
      });
    }

    await requestExport({
      kind: 'print',
      report: 'customers_report',
      period: exportPeriodToken(),
      print: {
        theme: 'editorial',
        title: t('admin.customers.customers_report'),
        subtitle: `${t('admin.statistics.report_date')}: ${reportDate} | ${t('admin.customers.total_customers')}: ${reportItems.length}`,
        direction: isArabicUi ? 'rtl' : 'ltr',
        lang: getUiLang(),
        locale: uiDateLocale,
        kpis,
        sections,
        footer: t('admin.customers.report_was_generated_dracodesk'),
      },
    });
  };

  const downloadCustomersPDF = async () => {
    setIsDownloadMenuOpen(false);
    if (exportReportsLocked || !exportEngineReady) return; // الحماية: لا تصدير عند القفل
    setIsGeneratingPDF(true);
    try {
      await runCustomersPdf();
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Debounce typing: the list used to fire one REST request per keystroke.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(q), 300)
    return () => window.clearTimeout(id)
  }, [q])
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedBQ(bq), 300)
    return () => window.clearTimeout(id)
  }, [bq])

  useEffect(() => {
    if (tab !== 'all') return
    const controller = new AbortController()
    const url = buildRestUrl(base,'dracodesk/v1/admin/customers', buildCustomersQuery())
    // Instant paint when the tab is revisited, then refresh in the background.
    const cached = cacheGet<{ items: CustomerRow[]; total: number }>(url, REST_CACHE_TTL)
    if (cached) {
      setItems(cached.items)
      setTotal(cached.total)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError(null)
    fetch(url,{ headers: { 'X-WP-Nonce': nonce }, signal: controller.signal })
      .then(r => r.json())
      .then((j: ApiResponse) => {
        if (j && j.success && j.data){
          setItems(j.data.items)
          setTotal(j.data.total)
          cacheSet(url, { items: j.data.items, total: j.data.total })
        } else {
          setError('failed')
        }
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return
        setError('network')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [debouncedQ, page, perPage, sort, tab, period, customFrom, customTo])

  useEffect(() => { if (tab==='all') setPage(1) }, [debouncedQ, perPage, sort, tab, period, customFrom, customTo])

  useEffect(() => {
    if (tab !== 'banned') return
    const controller = new AbortController()
    const url = buildRestUrl(base,'dracodesk/v1/admin/customers/banned',{ q: debouncedBQ, page: bPage, per_page: bPerPage, sort: bSort })
    const cached = cacheGet<{ items: BannedRow[]; total: number }>(url, REST_CACHE_TTL)
    if (cached) {
      setBItems(cached.items)
      setBTotal(cached.total)
      setBLoading(false)
    } else {
      setBLoading(true)
    }
    setBError(null)
    fetch(url,{ headers: { 'X-WP-Nonce': nonce }, signal: controller.signal })
      .then(r => r.json())
      .then((j: any) => {
        if (j && j.success && j.data){
          setBItems(j.data.items as BannedRow[])
          setBTotal(j.data.total as number)
          cacheSet(url, { items: j.data.items, total: j.data.total })
        } else {
          setBError('failed')
        }
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return
        setBError('network')
      })
      .finally(() => { if (!controller.signal.aborted) setBLoading(false) })
    return () => controller.abort()
  }, [debouncedBQ, bPage, bPerPage, bSort, tab])

  useEffect(() => { if (tab==='banned') setBPage(1) }, [debouncedBQ, bPerPage, bSort, tab])

  // Fetch banned count on initial mount (for tab badge display)
  useEffect(() => {
    // Fetch banned count on mount regardless of active tab
    const fetchBannedCount = async () => {
      const url = buildRestUrl(base,'dracodesk/v1/admin/customers/banned',{ q: '', page: 1, per_page: 1, sort: 'newest' })
      try {
        const res = await fetch(url, { headers: { 'X-WP-Nonce': nonce } })
        const j = await res.json()
        if (j && j.success && j.data && typeof j.data.total === 'number') {
          setBTotal(j.data.total)
        }
      } catch {
        // Silently fail - count will show as 0 until user switches to banned tab
      }
    }
    fetchBannedCount()
  }, [base, nonce])

  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / perPage)), [total, perPage])

  const listPollRef = useRef<number | null>(null)
  const refreshLockRef = useRef(false)
  const refreshAll = (opts?: { silent?: boolean }) => {
    if (tab !== 'all') return Promise.resolve()
    if (refreshLockRef.current) return Promise.resolve()
    if (opts?.silent) {
      if (selectedId || busy || isCustomRangeOpen || isDownloadMenuOpen) return Promise.resolve()
    }

    refreshLockRef.current = true
    if (!opts?.silent) {
      setIsRefreshing(true)
    }
    const url = buildRestUrl(base,'dracodesk/v1/admin/customers', buildCustomersQuery())
    return fetch(url,{ headers: { 'X-WP-Nonce': nonce } })
      .then(r => r.json())
      .then((j: ApiResponse) => { if (j && j.success && j.data){ setItems(j.data.items); setTotal(j.data.total); cacheSet(url, { items: j.data.items, total: j.data.total }) } })
      .catch(noop)
      .finally(() => {
        refreshLockRef.current = false
        if (!opts?.silent) {
          setIsRefreshing(false)
        }
      })
  }
  useEffect(() => {
    if (tab === 'all') {
      if (listPollRef.current) { window.clearInterval(listPollRef.current) }
      listPollRef.current = window.setInterval(() => { refreshAll({ silent: true }) }, 600000)
      return () => { if (listPollRef.current) { window.clearInterval(listPollRef.current); listPollRef.current = null } }
    } else {
      if (listPollRef.current) { window.clearInterval(listPollRef.current); listPollRef.current = null }
    }
  }, [tab, debouncedQ, page, perPage, sort, period, customFrom, customTo, selectedId, busy, isCustomRangeOpen, isDownloadMenuOpen])

  // The list endpoint and the details endpoint must never disagree. Every
  // ban/unban action already re-reads `/customers/{id}` so the modal reflects
  // the server truth; this mirrors the same snapshot into the visible table
  // row, which is why the status column no longer stays stale until a reload.
  const applyCustomerSnapshotToLists = (snap: any) => {
    if (!snap || typeof snap.id === 'undefined') return
    const id = Number(snap.id)
    if (!id) return

    const siteWideIpBan = snap.ip_ban_site_wide && typeof snap.ip_ban_site_wide === 'object' ? snap.ip_ban_site_wide : null
    const authOnlyIpBan = snap.ip_ban_auth_only && typeof snap.ip_ban_auth_only === 'object' ? snap.ip_ban_auth_only : null
    const authOnlyScope = String(authOnlyIpBan?.scope || '').toLowerCase()
    const authIpBanned = !!(authOnlyIpBan && (authOnlyIpBan.ip || authOnlyScope === 'auth_only'))

    const patch: Partial<CustomerRow> = {
      status: snap.status,
      banned: !!snap.banned,
      ban_type: snap.ban_type ?? null,
      ban_reason: snap.ban_reason ?? null,
      ban_expires_at: snap.ban_expires_at ?? null,
      hard_ip_banned: !!snap.hard_ip_banned,
      auth_ip_banned: authIpBanned,
      ip_ban_site_wide: siteWideIpBan,
      ip_ban_auth_only: authOnlyIpBan,
      ip_ban: snap.ip_ban ?? siteWideIpBan ?? authOnlyIpBan,
      deletion_scheduled_at: snap.deletion_scheduled_at ?? null,
    }

    setItems(arr => arr.map(it => (it.id === id ? { ...it, ...patch } : it)))
    setBItems(arr => {
      if (!snap.banned) return arr.filter(it => it.id !== id)
      return arr.map(it => (it.id === id
        ? { ...it, reason: snap.ban_reason ?? it.reason, expires_at: snap.ban_expires_at ?? it.expires_at }
        : it))
    })
    setDetails((d: any) => (d && Number(d.id) === id ? { ...d, ...snap } : d))
  }

  const syncCustomerRow = (id: number) => {
    if (!id) return Promise.resolve()
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${id}`)
    return fetch(url, { cache: 'no-store', headers: { 'X-WP-Nonce': nonce } })
      .then(r => r.json())
      .then((j: any) => { if (j && j.success && j.data) applyCustomerSnapshotToLists(j.data) })
      .catch(noop)
  }

  const refreshBannedCount = () => {
    const url = buildRestUrl(base, 'dracodesk/v1/admin/customers/banned', { q: '', page: 1, per_page: 1, sort: 'newest' })
    fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      .then(r => r.json())
      .then((j: any) => { if (j && j.success && j.data && typeof j.data.total === 'number') setBTotal(j.data.total) })
      .catch(noop)
  }

  const openDetails = (id: number) => {
    setSelectedId(id)
    setDetails(null)
    setMsg(null)
    setLoyaltyMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${id}`)
    setBusy(true)
    fetch(url, { cache: 'no-store', headers: { 'X-WP-Nonce': nonce } })
      .then(r => r.json())
      .then(j => {
        if (j && j.success && j.data) {
          setDetails(j.data)
          applyCustomerSnapshotToLists(j.data)
        } else {
          setMsg(t('admin.customers.failed_load_details'))
        }
      })
      .catch(() => setMsg(t('admin.customers.network_error')))
      .finally(() => setBusy(false))
    setNotes([])
    // No notes request while the feature is locked (ق6-5: no call, no data, no claim).
    if (notesLocked) { setNotesLoading(false); return }
    setNotesLoading(true)
    const notesUrl = buildRestUrl(base, `dracodesk/v1/admin/customers/${id}/notes`)
    fetch(notesUrl, { headers: { 'X-WP-Nonce': nonce } })
      .then(r => r.json())
      .then(j => { if (j && j.success && Array.isArray(j.data)) setNotes(j.data as NoteItem[]); })
      .finally(() => setNotesLoading(false))
  }

  const closeDetails = () => { setSelectedId(null); setDetails(null); setMsg(null); setBusy(false) }

  // Guard against re-opening the same initialDetailsId multiple times before
  // the parent clears it, and ensure openDetails runs before consumption.
  const lastInitialDetailsIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (typeof initialDetailsId === 'number' && initialDetailsId > 0 && lastInitialDetailsIdRef.current !== initialDetailsId) {
      lastInitialDetailsIdRef.current = initialDetailsId;
      openDetails(initialDetailsId);
      if (onInitialDetailsConsumed) onInitialDetailsConsumed();
    }
  }, [initialDetailsId])

  // Listen for a dedicated open-details event dispatched by the parent (main.tsx)
  // AFTER the customers tab has mounted. This guarantees the modal opens regardless
  // of prop/mount timing races, and also supports opening details while already
  // on the customers tab (no remount).
  useEffect(() => {
    const handleOpenCustomerDetails = (e: Event) => {
      const ev = e as CustomEvent<{ customerId: number }>
      const id = ev.detail?.customerId
      if (typeof id === 'number' && id > 0 && lastInitialDetailsIdRef.current !== id) {
        lastInitialDetailsIdRef.current = id
        openDetails(id)
      }
    }
    window.addEventListener('dracodesk-open-customer-details', handleOpenCustomerDetails as EventListener)
    return () => window.removeEventListener('dracodesk-open-customer-details', handleOpenCustomerDetails as EventListener)
  }, [])

  const banCustomer = async (reason: string, expires_at?: string) => {
    if (!selectedId) return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/ban`)
    const res = await fetch(url,{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify({ reason, expires_at }) })
    const j = await res.json()
    if (j && j.success){
      openDetails(selectedId)
      setItems(arr => arr.map(it => it.id===selectedId ? { ...it, banned: true, ban_type: 'manual' } : it))
      refreshBannedCount()
      if (onOverviewRefresh) onOverviewRefresh()
      if (onStatsRefresh) onStatsRefresh()
    } else {
      setBusy(false)
      // The temporary half validates and caps the duration on the server (6.2b), so
      // its two refusals get a real sentence instead of the generic failure text.
      const code = j && j.error ? String(j.error) : ''
      if (code === 'duration_too_long') setMsg(t('admin.customers.temporary_ban_cannot_longer_than_365'))
      else if (code === 'invalid_duration') setMsg(t('admin.customers.please_choose_valid_ban_duration'))
      else setMsg(t('admin.customers.could_not_apply_ban'))
    }
  }

  const unbanCustomer = async () => {
    if (!selectedId) return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/unban`)
    const res = await fetch(url,{ method:'POST', headers:{ 'X-WP-Nonce': nonce } })
    const j = await res.json()
    if (j && j.success){
      openDetails(selectedId)
      setItems(arr => arr.map(it => it.id===selectedId ? { ...it, banned: false, ban_type: null, ban_reason: null, ban_expires_at: null } : it))
      refreshBannedCount()
      if (onOverviewRefresh) onOverviewRefresh()
      if (onStatsRefresh) onStatsRefresh()
    } else { setBusy(false); setMsg(t('admin.customers.could_not_remove_ban')) }
  }

  const banCustomerIp = async (ip?: string, reason?: string, type: 'manual' | 'auto' = 'manual', scope: 'auth_only' | 'site_wide' = 'site_wide', expires_at?: string, permanent?: boolean) => {
    if (!selectedId) return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/ip-ban`)
    const body: any = { type, scope, reason: reason || '' }
    if (ip && String(ip).trim() !== '') body.ip = String(ip).trim()
    if (expires_at) body.expires_at = expires_at
    if (permanent) body.permanent = true
    const res = await fetch(url,{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify(body) })
    const j = await res.json()
    if (j && j.success){
      openDetails(selectedId)
      // Optimistically mark the right badge; the details re-read below replaces
      // this with the exact server snapshot (including an older ban on another
      // detected IP).
      setItems(arr => arr.map(it => it.id===selectedId ? {
        ...it,
        ...(scope === 'site_wide' ? { hard_ip_banned: true } : { auth_ip_banned: true }),
      } : it))
      setMsg(t('admin.customers.ip_ban_applied_successfully'))
    } else {
      setBusy(false)
      // 6.2b/6.2c validate and cap the duration server-side; the refusals get a
      // real sentence, reusing the keys the temporary ban already introduced.
      const code = j?.error
      if (code === 'no_ip_found') setMsg(t('admin.customers.no_ip_available_customer'))
      else if (code === 'duration_too_long') setMsg(t('admin.customers.temporary_ban_cannot_longer_than_365'))
      else if (code === 'invalid_duration') setMsg(t('admin.customers.please_choose_valid_ban_duration'))
      else if (code === 'own_ip') setMsg(t('admin.customers.you_cannot_ban_own_ip_address'))
      else if (code === 'protected_ip') setMsg(t('admin.customers.ip_address_protected_cannot_banned'))
      else if (code === 'invalid_ip') setMsg(t('admin.customers.invalid_ip_address'))
      else setMsg(t('admin.customers.could_not_apply_ip_ban'))
    }
  }

  const unbanCustomerIp = async (ip?: string) => {
    if (!selectedId) return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/ip-unban`)
    const body: any = {}
    if (ip && String(ip).trim() !== '') body.ip = String(ip).trim()
    const res = await fetch(url,{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify(body) })
    const j = await res.json()
    if (j && j.success){
      openDetails(selectedId)
      setMsg(t('admin.customers.ip_ban_removed_successfully'))
    } else {
      setBusy(false)
      setMsg(t('admin.customers.could_not_remove_ip_ban'))
    }
  }

  const unbanDirect = async (id: number) => {
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${id}/unban`)
    const res = await fetch(url,{ method:'POST', headers:{ 'X-WP-Nonce': nonce } })
    const j = await res.json()
    if (j && j.success){
      setMsg(t('admin.customers.ban_removed'))
      setItems(arr => arr.map(it => it.id===id ? { ...it, banned: false, ban_type: null, ban_reason: null, ban_expires_at: null } : it))
      // The account unban does not touch an IP ban, so re-read the customer
      // snapshot instead of guessing which IP badge (if any) must remain.
      syncCustomerRow(id)
      // refresh banned list
      const listUrl = buildRestUrl(base,'dracodesk/v1/admin/customers/banned',{ q: bq, page: bPage, per_page: bPerPage })
      fetch(listUrl,{ headers: { 'X-WP-Nonce': nonce } })
        .then(r => r.json())
        .then((jj:any)=>{ if (jj && jj.success && jj.data){ setBItems(jj.data.items as BannedRow[]); setBTotal(jj.data.total as number) } })
      if (onOverviewRefresh) onOverviewRefresh()
      if (onStatsRefresh) onStatsRefresh()
      setBusy(false)
    } else {
      setBusy(false); setMsg(t('admin.customers.could_not_remove_ban'))
    }
  }

  const adjustPoints = async (points: number, note: string, confirmed = false) => {
    if (!selectedId) return
    const absPoints = Math.abs(points)
    // Keep these in sync with dracodesk_loyalty_adjust_limits() on the server.
    const maxAdjust = 100000
    const confirmAbove = 1000
    if (absPoints > maxAdjust){
      setBusy(false)
      setLoyaltyMsg(t('admin.customers.points_limit_exceeded', 'The maximum adjustment is {max} points per operation.').replace('{max}', String(maxAdjust)))
      return
    }
    if (!confirmed && absPoints > confirmAbove){
      const ok = window.confirm(t('admin.customers.points_confirm_large', 'You are about to adjust {points} points. Continue?').replace('{points}', String(points)))
      if (!ok){ setBusy(false); return }
      confirmed = true
    }
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/loyalty/adjust`)
    const res = await fetch(url,{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify({ points, note, confirm: confirmed }) })
    const j = await res.json()
    if (j && j.error === 'confirmation_required' && !confirmed){
      const ok = window.confirm(t('admin.customers.points_confirm_large', 'You are about to adjust {points} points. Continue?').replace('{points}', String(points)))
      if (!ok){ setBusy(false); return }
      return adjustPoints(points, note, true)
    }
    if (j && j.success){
      const newBal = typeof j.balance !== 'undefined' ? (parseInt(String(j.balance)) || 0) : undefined
      if (typeof newBal !== 'undefined'){
        setDetails((d:any)=> d ? { ...d, loyalty_balance: newBal } : d)
        setItems(arr => arr.map(it => it.id===selectedId ? { ...it, loyalty_balance: newBal } : it))
      }
      setLoyaltyMsg(points>0 ? t('admin.customers.points_increased_successfully') : t('admin.customers.points_decreased_successfully'))
      setLoyaltyResetTick(t => t+1)
      if (onOverviewRefresh) onOverviewRefresh()
      if (onStatsRefresh) onStatsRefresh()
      setBusy(false)
    } else {
      setBusy(false)
      if (j && j.error === 'amount_too_large'){
        setLoyaltyMsg(t('admin.customers.points_limit_exceeded', 'The maximum adjustment is {max} points per operation.').replace('{max}', String((j && j.max) || maxAdjust)))
      } else if (j && j.error === 'insufficient_balance'){
        setLoyaltyMsg(t('admin.customers.insufficient_loyalty_balance', 'The customer does not have enough points for this deduction.'))
      } else {
        setMsg(t('admin.customers.could_not_adjust_points'))
      }
    }
  }

  const addNote = async (text: string) => {
    if (!selectedId) return
    const note = String(text || '').trim()
    if (note === '') return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/notes`)
    const res = await fetch(url,{ method:'POST', headers:{ 'Content-Type':'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify({ note }) })
    const j = await res.json()
    if (j && j.success && j.data){ setNotes(n => [j.data as NoteItem, ...n]) } else { setMsg(t('admin.customers.could_not_add_note')) }
    setBusy(false)
  }

  const deleteNote = async (nid: number) => {
    if (!selectedId) return
    setBusy(true); setMsg(null)
    const url = buildRestUrl(base, `dracodesk/v1/admin/customers/${selectedId}/notes/${nid}`)
    const res = await fetch(url,{ method:'DELETE', headers:{ 'X-WP-Nonce': nonce } })
    const j = await res.json()
    if (j && j.success){ setNotes(n => n.filter(x => x.id !== nid)) } else { setMsg(t('admin.customers.could_not_delete_note')) }
    setBusy(false)
  }

  return (
    <div className="dd-cst-root dd-min-h-screen dd-p-6 lg:dd-p-10 dd-pb-24" dir={uiDir}>

      <header className="dd-cst-header">
        <div>
          <h1 className="dd-cst-h1">{t('admin.nav.customers')}</h1>
          <p className="dd-cst-sub">{t('admin.customers.manage_customers_their_data')}</p>
        </div>
        <div className="dd-cst-actions">
          <button
            onClick={() => refreshAll({ silent: false })}
            disabled={isRefreshing}
            className="dd-cst-btn dd-border"
            title={t('admin.customers.refresh_data')}
          >
            <RefreshCw size={18} className={isRefreshing ? 'dd-cst-spin' : ''} />
            {t('common.refresh')}
          </button>
          {canCustomer('download_reports') && !exportReportsLocked && (
            <div className="dd-cst-drop">
              <button
                onClick={() => setIsDownloadMenuOpen(!isDownloadMenuOpen)}
                className="dd-cst-btn is-coral dd-border"
                disabled={isGeneratingPDF}
              >
                {isGeneratingPDF ? <RefreshCw size={18} className="dd-cst-spin" /> : <Download size={18} />}
                {isGeneratingPDF ? t('admin.customers.preparing_report') : t('admin.customers.download_report')}
                {!isGeneratingPDF && <ChevronDown size={16} className={`dd-transition-transform dd-duration-300 ${isDownloadMenuOpen ? 'dd-rotate-180' : ''}`} />}
              </button>
              {isDownloadMenuOpen && (
                <>
                  <div className="dd-fixed dd-inset-0 dd-z-40" onClick={() => setIsDownloadMenuOpen(false)}></div>
                  <div className="dd-cst-menu">
                    <div className="dd-cst-menu-inner">
                      <button className="dd-cst-menuitem" onClick={downloadCustomersPDF}>
                        <span className="dd-cst-mic"><FileText size={16} /></span>
                        <span className="dd-flex dd-flex-col dd-items-start">
                          <b>{t('admin.customers.pdf_report')}</b>
                          <small>{t('admin.customers.download_pdf_report')}</small>
                        </span>
                      </button>
                      <button className="dd-cst-menuitem" onClick={downloadCustomersCSV}>
                        <span className="dd-cst-mic" style={{ background: 'var(--clr-mint-soft)' }}><FileSpreadsheet size={16} /></span>
                        <span className="dd-flex dd-flex-col dd-items-start">
                          <b>{t('admin.customers.csv_reports')}</b>
                          <small>{t('admin.customers.download_csv_report')}</small>
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
          {canCustomer('download_reports') && exportReportsLocked && (
            <ProLockCard
              title={t('admin.customers.download_report', 'Download report')}
              hint={t('admin.statistics.export_pro_hint', 'Export is a Pro feature')}
            />
          )}
        </div>
      </header>

      <div className="dd-cst-insights">
        <div className="dd-cst-ins s1">
          <span className="dd-cst-ii" style={{ background: 'var(--clr-berry-soft)' }}><Users size={20} style={{ color: 'var(--clr-berry)' }} /></span>
          <div>
            <div className="dd-cst-iv dd-cst-num">{total}</div>
            <div className="dd-cst-il">{t('admin.customers.total_customers')}</div>
          </div>
        </div>
        <div className="dd-cst-ins s3">
          <span className="dd-cst-ii" style={{ background: 'var(--clr-berry-soft)' }}><ShieldBan size={20} style={{ color: 'var(--clr-berry)' }} /></span>
          <div>
            <div className="dd-cst-iv dd-cst-num">{bTotal}</div>
            <div className="dd-cst-il">{t('admin.customers.banned_customers')}</div>
          </div>
        </div>
      </div>

      <div className={`dd-cst-panel ${cstMenu ? 'is-menu-open' : ''}`}>
        <div className="dd-cst-tabs">
          <button
            onClick={() => setTab('all')}
            className={`dd-cst-tab dd-border ${tab==='all' ? 'on' : ''}`}
          >
            <Users size={16} />
            {t('admin.coupons.all_customers')}
            <span className="dd-cst-cnt">{total}</span>
          </button>
          <button
            onClick={() => setTab('banned')}
            className={`dd-cst-tab dd-border danger ${tab==='banned' ? 'on' : ''}`}
          >
            <ShieldBan size={16} />
            {t('admin.customers.banned_customers')}
            <span className="dd-cst-cnt">{bTotal}</span>
          </button>
        </div>

        <div className="dd-cst-filters">
          <div className="dd-cst-fgroup">
            <label className="dd-cst-search">
              <Search size={15} />
              <input
                type="text"
                placeholder={t('admin.customers.search_name_email_phone')}
                value={tab==='all'? q : bq}
                onChange={(e) => tab==='all'? setQ(e.target.value) : setBQ(e.target.value)}
              />
            </label>
            <span className="dd-cst-lbl"><Filter size={14} /> {t('admin.customers.filter_by')}</span>
            {tab==='all' ? (
              <div className="dd-cst-anchor">
                <button
                  type="button"
                  onClick={() => toggleCstMenu('sort')}
                  className={`dd-cst-selbtn dd-border ${cstMenu === 'sort' ? 'is-open' : ''}`}
                >
                  <ArrowUpDown size={13} />
                  {cstSortLabels[sort]}
                  <ChevronDown size={13} className={`dd-transition-transform ${cstMenu === 'sort' ? 'dd-rotate-180' : ''}`} />
                </button>
                {cstMenu === 'sort' && (
                  <>
                    <div className="dd-cst-scrim" onClick={closeCstMenu}></div>
                    <div className="dd-cst-menu">
                      <div className="dd-cst-menuh">{t('admin.customers.filter_by')}</div>
                      {(['newest', 'oldest', 'most_orders', 'highest_points'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`dd-cst-menuitem ${sort === s ? 'is-on' : ''}`}
                          onClick={() => { setSort(s); closeCstMenu() }}
                        >
                          <span className="dd-cst-mi-ic"><ArrowUpDown size={14} /></span>
                          {cstSortLabels[s]}
                          {sort === s && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="dd-cst-anchor">
                <button
                  type="button"
                  onClick={() => toggleCstMenu('sort')}
                  className={`dd-cst-selbtn dd-border ${cstMenu === 'sort' ? 'is-open' : ''}`}
                >
                  <ArrowUpDown size={13} />
                  {cstBSortLabels[bSort]}
                  <ChevronDown size={13} className={`dd-transition-transform ${cstMenu === 'sort' ? 'dd-rotate-180' : ''}`} />
                </button>
                {cstMenu === 'sort' && (
                  <>
                    <div className="dd-cst-scrim" onClick={closeCstMenu}></div>
                    <div className="dd-cst-menu">
                      <div className="dd-cst-menuh">{t('admin.customers.filter_by')}</div>
                      {(['newest', 'oldest'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`dd-cst-menuitem ${bSort === s ? 'is-on' : ''}`}
                          onClick={() => { setBSort(s); closeCstMenu() }}
                        >
                          <span className="dd-cst-mi-ic"><ArrowUpDown size={14} /></span>
                          {cstBSortLabels[s]}
                          {bSort === s && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {tab==='all' && (
              <>
                <span className="dd-cst-dotsep">•</span>
                <span className="dd-cst-lbl">{t('admin.customers.period')}</span>
                <div className="dd-cst-anchor">
                  <button
                    type="button"
                    onClick={() => toggleCstMenu('period')}
                    className={`dd-cst-selbtn dd-border ${cstMenu === 'period' ? 'is-open' : ''}`}
                  >
                    <Calendar size={13} />
                    {cstPeriodLabels[period]}
                    <ChevronDown size={13} className={`dd-transition-transform ${cstMenu === 'period' ? 'dd-rotate-180' : ''}`} />
                  </button>
                  {cstMenu === 'period' && (
                    <>
                      <div className="dd-cst-scrim" onClick={closeCstMenu}></div>
                      <div className="dd-cst-menu">
                        <div className="dd-cst-menuh">{t('admin.customers.period')}</div>
                        {(['all', 'today', 'this_week', 'this_month', 'this_year', 'custom'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            className={`dd-cst-menuitem ${period === v ? 'is-on' : ''}`}
                            onClick={() => {
                              closeCstMenu()
                              if (v === 'custom') {
                                setPendingPeriod('custom')
                                setIsCustomRangeOpen(true)
                              } else {
                                setPendingPeriod(null)
                                setPeriod(v)
                              }
                            }}
                          >
                            <span className="dd-cst-mi-ic">{v === 'custom' ? <List size={14} /> : <Calendar size={14} />}</span>
                            {v === 'custom' && period === 'custom' ? cstPeriodLabels.custom : cstPeriodLabels[v]}
                            {period === v && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
            <span className="dd-cst-dotsep">•</span>
            <span className="dd-cst-lbl">{t('admin.support_logs.per_page')}</span>
            {tab==='all' ? (
              <div className="dd-cst-anchor">
                <button
                  type="button"
                  onClick={() => toggleCstMenu('perPage')}
                  className={`dd-cst-selbtn dd-border ${cstMenu === 'perPage' ? 'is-open' : ''}`}
                >
                  <List size={13} />
                  {perPage}
                  <ChevronDown size={13} className={`dd-transition-transform ${cstMenu === 'perPage' ? 'dd-rotate-180' : ''}`} />
                </button>
                {cstMenu === 'perPage' && (
                  <>
                    <div className="dd-cst-scrim" onClick={closeCstMenu}></div>
                    <div className="dd-cst-menu">
                      <div className="dd-cst-menuh">{t('admin.support_logs.per_page')}</div>
                      {[10, 20, 50].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`dd-cst-menuitem ${perPage === n ? 'is-on' : ''}`}
                          onClick={() => { setPerPage(n); closeCstMenu() }}
                        >
                          <span className="dd-cst-mi-ic"><List size={14} /></span>
                          {n}
                          {perPage === n && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="dd-cst-anchor">
                <button
                  type="button"
                  onClick={() => toggleCstMenu('perPage')}
                  className={`dd-cst-selbtn dd-border ${cstMenu === 'perPage' ? 'is-open' : ''}`}
                >
                  <List size={13} />
                  {bPerPage}
                  <ChevronDown size={13} className={`dd-transition-transform ${cstMenu === 'perPage' ? 'dd-rotate-180' : ''}`} />
                </button>
                {cstMenu === 'perPage' && (
                  <>
                    <div className="dd-cst-scrim" onClick={closeCstMenu}></div>
                    <div className="dd-cst-menu">
                      <div className="dd-cst-menuh">{t('admin.support_logs.per_page')}</div>
                      {[10, 20, 50].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`dd-cst-menuitem ${bPerPage === n ? 'is-on' : ''}`}
                          onClick={() => { setBPerPage(n); closeCstMenu() }}
                        >
                          <span className="dd-cst-mi-ic"><List size={14} /></span>
                          {n}
                          {bPerPage === n && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {tab==='all' && (
          <div className="dd-cst-tblwrap">
            {loading && (<div className="dd-cst-loading"><div className="dd-cst-spinner"></div></div>)}
            {!loading && items.length === 0 && (
              <div className="dd-cst-empty">
                <div className="dd-cst-empty-ic"><Search size={28} /></div>
                <h3>{t('admin.customers.no_results')}</h3>
                <p>{t('admin.customers.no_customers_match_search')}</p>
              </div>
            )}
            {!loading && items.length > 0 && (
              <table className="dd-cst-tbl">
                <thead>
                  <tr>
                    <th>{t('admin.customers.customer')}</th>
                    <th>{t('admin.customers.contact_info')}</th>
                    <th className="dd-cst-cc">{t('admin.customers.stats')}</th>
                    <th className="dd-cst-cc">{t('insights.status')}</th>
                    <th>{t('admin.customers.registration_date')}</th>
                    <th className="dd-cst-cend">{t('admin.coupons.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td>
                        <div className="dd-cst-person">
                          <span className="dd-cst-rail" style={{ ['--c' as any]: (isComprehensiveBan(it) ? 'var(--clr-ink)' : (it.banned ? 'var(--clr-berry)' : (isAuthOnlyIpBan(it) ? 'var(--clr-teal)' : (String(it.status||'').toLowerCase()==='active' ? 'var(--clr-mint)' : 'var(--clr-honey)')))) }} />
                          <div className="dd-cst-person-txt">
                            <div className="dd-cst-person-name">{it.name || ('#' + it.id)}</div>
                            <div className="dd-cst-person-sub">#{it.id} • {t('admin.customers.customer')}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="dd-cst-contact">
                          <span className="dd-cst-ln"><Mail size={13} />{it.email || '—'}</span>
                          {it.phone ? (
                            <span className="dd-cst-ln"><Phone size={13} /><span dir="ltr">{it.phone}</span></span>
                          ) : !phoneLocked ? (
                            <span className="dd-cst-ln empty"><Phone size={13} />{t('admin.customers.no_phone_number')}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="dd-cst-cc">
                        <div className="dd-cst-stats">
                          {loyaltyVisible && (
                            <>
                              <div className="dd-cst-stat mint"><span className="dd-cst-sv dd-cst-num"><Gift size={14} />{it.loyalty_balance}</span><span className="dd-cst-sl">{t('admin.customers.loyalty_points')}</span></div>
                              <span className="dd-cst-statdiv"></span>
                            </>
                          )}
                          <div className="dd-cst-stat honey"><span className="dd-cst-sv dd-cst-num"><Package size={14} />{it.orders_count}</span><span className="dd-cst-sl">{t('common.orders')}</span></div>
                        </div>
                      </td>
                      <td className="dd-cst-cc">
                        {isComprehensiveBan(it) ? (
                          <span className="dd-cst-st dd-cst-st-comp"><ShieldBan size={13} />{t('admin.customers.comprehensive_ban')}</span>
                        ) : it.banned ? (
                          <span className="dd-cst-st dd-cst-st-banned"><ShieldBan size={13} />{displayStatusText(it)}</span>
                        ) : isAuthOnlyIpBan(it) ? (
                          <span className="dd-cst-st dd-cst-st-ip"><ShieldBan size={13} />{t('admin.customers.normal_ip_ban')}</span>
                        ) : !!it.deletion_scheduled_at ? (
                          <span className="dd-cst-st dd-cst-st-del"><Clock size={13} />{t('admin.customers.scheduled_deletion')}</span>
                        ) : String(it.status || '').toLowerCase() === 'inactive' ? (
                          <span className="dd-cst-st dd-cst-st-inactive"><Clock size={13} />{t('common.inactive')}</span>
                        ) : (
                          <span className="dd-cst-st dd-cst-st-active"><CheckCircle2 size={13} />{t('common.active')}</span>
                        )}
                      </td>
                      <td>
                        <span className="dd-cst-datecell">{formatDateTime(it.registered_at, uiDateLocale)}</span>
                      </td>
                      <td>
                        <div className="dd-cst-racts">
                          {isLiveChat && canCustomer('send_message') && (
                            <button onClick={() => onOpenConversation && onOpenConversation({ id: it.id, name: it.name, email: it.email, phone: it.phone })} className="dd-cst-rab chat dd-border" title={t('admin.customers.open_chat')}><MessageCircle size={15} /></button>
                          )}
                          {canCustomer('view') && (
                            <button onClick={() => openDetails(it.id)} className="dd-cst-rab dd-border" title={t('common.details')}><Eye size={15} />{t('common.details')}</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab==='banned' && (
          <div className="dd-cst-tblwrap">
            {bLoading && (<div className="dd-cst-loading"><div className="dd-cst-spinner" style={{ borderTopColor: 'var(--clr-berry)' }}></div></div>)}
            {!bLoading && bItems.length === 0 && (
              <div className="dd-cst-empty">
                <div className="dd-cst-empty-ic"><Search size={28} /></div>
                <h3>{t('admin.customers.no_results')}</h3>
                <p>{t('admin.customers.no_banned_customers_match_search')}</p>
              </div>
            )}
            {!bLoading && bItems.length > 0 && (
              <table className="dd-cst-tbl">
                <thead>
                  <tr>
                    <th>{t('admin.customers.customer')}</th>
                    <th>{t('admin.customers.ban_reason')}</th>
                    <th>{t('admin.customers.ban_date')}</th>
                    <th className="dd-cst-cc">{t('admin.customers.expires_at')}</th>
                    <th className="dd-cst-cend">{t('admin.customers.ban_actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {bItems.map((it) => (
                    <tr key={it.id}>
                      <td>
                        <div className="dd-cst-person">
                          <span className="dd-cst-rail" style={{ ['--c' as any]: 'var(--clr-berry)' }} />
                          <div className="dd-cst-person-txt">
                            <div className="dd-cst-person-name">{it.name || ('#' + it.id)}</div>
                            <div className="dd-cst-person-sub">#{it.id} • {it.email || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="dd-cst-reason"><AlertOctagon size={15} /><p>{it.reason || '—'}</p></div>
                      </td>
                      <td>
                        <span className="dd-cst-datecell">{it.banned_at ? formatDateTime(it.banned_at, uiDateLocale) : '—'}</span>
                      </td>
                      <td className="dd-cst-cc">
                        {it.expires_at ? (
                          <span className="dd-cst-st dd-cst-st-inactive"><Clock size={13} />{formatDateTime(it.expires_at, uiDateLocale)}</span>
                        ) : (
                          <span className="dd-cst-st dd-cst-st-banned"><ShieldBan size={13} />{t('admin.customers.permanent')}</span>
                        )}
                      </td>
                      <td>
                        <div className="dd-cst-racts">
                          {canShowBanButton(true) && (
                            <button onClick={() => unbanDirect(it.id)} className="dd-cst-rab unban dd-border"><Unlock size={14} />{t('admin.customers.unban')}</button>
                          )}
                          {canCustomer('view') && (
                            <button onClick={() => openDetails(it.id)} className="dd-cst-rab dd-border" title={t('common.details')}><Eye size={15} />{t('common.details')}</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab==='all' && !loading && totalPages > 1 && (
          <div className="dd-cst-pager">
            <div className="dd-cst-pg">{t('admin.customers.page')} <b>{page}</b> {t('admin.support_logs.of')} <b>{totalPages}</b></div>
            <div className="dd-cst-pgbtns">
              <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page<=1} className="dd-cst-pgbtn dd-border">{t('common.previous')}</button>
              <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page>=totalPages} className="dd-cst-pgbtn dd-border">{t('common.next')}</button>
            </div>
          </div>
        )}

        {tab==='banned' && !bLoading && (Math.max(1, Math.ceil(bTotal / bPerPage))) > 1 && (
          <div className="dd-cst-pager">
            <div className="dd-cst-pg">{t('admin.customers.page')} <b>{bPage}</b> {t('admin.support_logs.of')} <b>{Math.max(1, Math.ceil(bTotal / bPerPage))}</b></div>
            <div className="dd-cst-pgbtns">
              <button onClick={() => setBPage(p => Math.max(1, p-1))} disabled={bPage<=1} className="dd-cst-pgbtn dd-border">{t('common.previous')}</button>
              <button onClick={() => setBPage(p => Math.min(Math.max(1, Math.ceil(bTotal / bPerPage)), p+1))} disabled={bPage>=Math.max(1, Math.ceil(bTotal / bPerPage))} className="dd-cst-pgbtn dd-border">{t('common.next')}</button>
            </div>
          </div>
        )}
      </div>

      {selectedId !== null && (
        <CustomerDetailsModal
          isOpen={true}
          onClose={closeDetails}
          details={details}
          busy={busy}
          msg={msg}
          onBan={banCustomer}
          onUnban={unbanCustomer}
          onIpBan={banCustomerIp}
          onIpUnban={unbanCustomerIp}
          onAdjustPoints={adjustPoints}
          notes={notes}
          notesLoading={notesLoading}
          onAddNote={addNote}
          onDeleteNote={deleteNote}
          loyaltyMsg={loyaltyMsg}
          loyaltyResetTick={loyaltyResetTick}
        />
      )}

      {isCustomRangeOpen && (
        <div className="dd-cst-overlay" style={{ direction: uiDir }}>
          <div className="dd-cst-backdrop" onClick={() => { setIsCustomRangeOpen(false); setPendingPeriod(null); }}></div>
          <div className="dd-cst-modal is-sm">
            <div className="dd-cst-mhead">
              <div style={{ flex: 1 }}>
                <span className="dd-cst-mono dd-cst-eyebrow2">{t('admin.customers.filter_by')} — {t('admin.customers.period')}</span>
                <h2>{t('admin.customers.select_custom_range')}</h2>
              </div>
              <button onClick={() => { setIsCustomRangeOpen(false); setPendingPeriod(null); }} className="dd-cst-x dd-border" style={{ width: 34, height: 34 }}>
                <X size={18} />
              </button>
            </div>
            <div className="dd-cst-cr-body">
              <label className="dd-cst-field">
                <span className="dd-cst-lb">{t('admin.coupons.start_date')}</span>
                <input value={customFrom} onChange={e => setCustomFrom(e.target.value)} type="date" className="dd-cst-inp" />
              </label>
              <label className="dd-cst-field">
                <span className="dd-cst-lb">{t('admin.customers.end_date')}</span>
                <input value={customTo} onChange={e => setCustomTo(e.target.value)} type="date" className="dd-cst-inp" />
              </label>
              <div className="dd-cst-cr-actions">
                <button onClick={() => { setIsCustomRangeOpen(false); setPendingPeriod(null); }} className="dd-cst-btn dd-border">{t('common.cancel')}</button>
                <button
                  onClick={() => {
                    if (!customFrom || !customTo) {
                      setMsg(t('admin.customers.please_select_start_end_dates'))
                      return
                    }
                    setPeriod('custom')
                    setIsCustomRangeOpen(false)
                    setPendingPeriod(null)
                  }}
                  className="dd-cst-btn is-dark dd-border"
                >
                  {t('admin.customers.apply')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Customers

const CustomerDetailsModal: React.FC<{ isOpen: boolean; onClose: () => void; details: any; busy: boolean; msg: string | null; onBan: (reason: string, expires_at?: string) => void; onUnban: () => void; onIpBan: (ip?: string, reason?: string, type?: 'manual' | 'auto', scope?: 'auth_only' | 'site_wide', expires_at?: string, permanent?: boolean) => void; onIpUnban: (ip?: string) => void; onAdjustPoints: (points: number, note: string) => void; notes: NoteItem[]; notesLoading: boolean; onAddNote: (text: string) => void; onDeleteNote: (id: number) => void; loyaltyMsg: string | null; loyaltyResetTick: number; }> = ({ isOpen, onClose, details, busy, msg, onBan, onUnban, onIpBan, onIpUnban, onAdjustPoints, notes, notesLoading, onAddNote, onDeleteNote, loyaltyMsg, loyaltyResetTick }) => {
  const { canCustomer, canSupport, canShowBanButton, canShowIpBanButton } = usePermissions()
  const { loyaltyEnabled } = useLoyaltyStatus()
  const { isLocked } = useModules()
  const { data: modalIfaceData } = useInterfaceSettings()
  const modalIsLiveChat = modalIfaceData?.support_mode === 'live_chat'
  const loyaltyVisible = loyaltyEnabled !== false
  const isArabicUi = getUiLang() === 'ar'
  const uiDir = getUiDir()
  const uiDateLocale = isArabicUi ? 'ar-SA' : 'en-US'
  const [blockType, setBlockType] = useState<'permanent' | 'temporary' | null>(null)
  const [loyaltyAction, setLoyaltyAction] = useState<'increase' | 'decrease' | null>(null)
  const [tempDuration, setTempDuration] = useState<string>('24h')
  const [customDays, setCustomDays] = useState<number>(0)
  const [reason, setReason] = useState('')
  const [ipReason, setIpReason] = useState('')
  const [ipNormalReason, setIpNormalReason] = useState('')
  const [showOrdersModal, setShowOrdersModal] = useState(false)
  const [ipNormalBlockType, setIpNormalBlockType] = useState<'permanent' | 'temporary'>('temporary')
  const [ipNormalTempDuration, setIpNormalTempDuration] = useState<string>('24h')
  const [ipNormalCustomDays, setIpNormalCustomDays] = useState<number>(0)
  const [ipSiteWideDuration, setIpSiteWideDuration] = useState<string>('24h')
  const [ipSiteWideCustomDays, setIpSiteWideCustomDays] = useState<number>(0)
  const [ipSiteWidePermanent, setIpSiteWidePermanent] = useState(false)
  const [pendingIpBan, setPendingIpBan] = useState<null | { ip: string; reason: string; expires_at?: string; permanent: boolean }>(null)
  const [ipBanConfirmWord, setIpBanConfirmWord] = useState('')
  const [selectedIp, setSelectedIp] = useState('')
  const [pointsNote, setPointsNote] = useState('')
  const [pointsAmount, setPointsAmount] = useState<number>(0)
  const [openAcc, setOpenAcc] = useState<'account'|'normal'|'comp'|null>(null)
  useEffect(() => { if (loyaltyResetTick>0) { setPointsAmount(0); setPointsNote(''); setLoyaltyAction(null) } }, [loyaltyResetTick])
  useEffect(() => {
    const regIp = String(details?.registration_ip || '')
    const ips = Array.isArray(details?.detected_ips) ? details.detected_ips.map((x:any)=> String(x || '')).filter((x:string)=> x !== '') : []
    if (regIp && !ips.includes(regIp)) ips.unshift(regIp)
    const preferred = String(details?.ip_ban_site_wide?.ip || details?.ip_ban_auth_only?.ip || details?.ip_ban?.ip || '') || regIp || (ips.length ? ips[0] : '')
    setSelectedIp(preferred)
    setIpReason(String(details?.ip_ban_site_wide?.reason || ''))
    setIpNormalReason(String(details?.ip_ban_auth_only?.reason || ''))
    // Fresh, safe defaults per customer: a site-wide ban always starts as a
    // 24-hour temporary one, never permanent, and no confirmation stays open.
    setBlockType(null)
    setTempDuration('24h')
    setCustomDays(0)
    setReason('')
    setIpNormalBlockType('temporary')
    setIpNormalTempDuration('24h')
    setIpNormalCustomDays(0)
    setIpSiteWidePermanent(false)
    setIpSiteWideDuration('24h')
    setIpSiteWideCustomDays(0)
    setPendingIpBan(null)
    setIpBanConfirmWord('')
  }, [details?.id, details?.registration_ip, details?.ip_ban?.ip, details?.ip_ban?.reason, details?.ip_ban_site_wide?.ip, details?.ip_ban_site_wide?.reason, details?.ip_ban_auth_only?.ip, details?.ip_ban_auth_only?.reason, JSON.stringify(details?.detected_ips || [])])

  if (!isOpen) return null

  const phoneLocked = isLocked('phone_auth')
  const regMethod = String(details?.registration_method || 'email')
  const showPhoneCard = Boolean(details?.phone) || (!phoneLocked && regMethod !== 'email')
  const notesLocked = isLocked('customer_notes')
  const tempBanLocked = isLocked('manual_ban_temporary')
  const ipBanLocked = isLocked('manual_ip_ban')

  // The admin's current IP is localized by dracodesk.php. Both IP-ban cards
  // are disabled when the selected address is the one the operator is using now:
  // a site-wide ban would lock them out the moment their session ends.
  const currentIp = String((window as any)?.DracoDeskPro?.currentIp || '').trim().toLowerCase()
  const selectedIpKey = String(selectedIp || details?.registration_ip || '').trim().toLowerCase()
  const isOwnIpSelected = currentIp !== '' && selectedIpKey === currentIp

  const computeExpires = (): string | undefined => {
    if (blockType !== 'temporary') return undefined
    if (tempDuration === '24h') return new Date(Date.now() + 24 * 3600 * 1000).toISOString()
    if (tempDuration === '3d') return new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString()
    if (tempDuration === '1w') return new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    if (tempDuration === '1m') return new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
    if (tempDuration === 'custom' && customDays > 0) return new Date(Date.now() + customDays * 24 * 3600 * 1000).toISOString()
    return undefined
  }

  const computeIpNormalExpires = (): string | undefined => {
    if (ipNormalBlockType !== 'temporary') return undefined
    if (ipNormalTempDuration === '24h') return new Date(Date.now() + 24 * 3600 * 1000).toISOString()
    if (ipNormalTempDuration === '3d') return new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString()
    if (ipNormalTempDuration === '1w') return new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    if (ipNormalTempDuration === '1m') return new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
    if (ipNormalTempDuration === 'custom' && ipNormalCustomDays > 0) return new Date(Date.now() + ipNormalCustomDays * 24 * 3600 * 1000).toISOString()
    return undefined
  }

  // Site-wide bans default to 24 hours. A permanent one is a separate, explicit
  // choice that requires typing the word BLOCK in the confirmation window.
  const computeIpSiteWideExpires = (): string | undefined => {
    if (ipSiteWidePermanent) return undefined
    if (ipSiteWideDuration === '48h') return new Date(Date.now() + 48 * 3600 * 1000).toISOString()
    if (ipSiteWideDuration === '1w') return new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()
    if (ipSiteWideDuration === '1m') return new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
    if (ipSiteWideDuration === 'custom' && ipSiteWideCustomDays > 0) return new Date(Date.now() + ipSiteWideCustomDays * 24 * 3600 * 1000).toISOString()
    return new Date(Date.now() + 24 * 3600 * 1000).toISOString()
  }

  const requestSiteWideBan = () => {
    const ip = String(selectedIp || details?.registration_ip || '').trim()
    if (!ip || isOwnIpSelected) return
    setPendingIpBan({
      ip,
      reason: ipReason,
      expires_at: computeIpSiteWideExpires(),
      permanent: ipSiteWidePermanent,
    })
    setIpBanConfirmWord('')
  }

  const confirmSiteWideBan = () => {
    if (!pendingIpBan) return
    if (pendingIpBan.permanent && ipBanConfirmWord.trim().toUpperCase() !== 'BLOCK') return
    onIpBan(pendingIpBan.ip, pendingIpBan.reason, 'manual', 'site_wide', pendingIpBan.expires_at, pendingIpBan.permanent)
    setPendingIpBan(null)
    setIpBanConfirmWord('')
  }

  const formatRemaining = (expiresAt?: string | null) => {
    const raw = String(expiresAt || '')
    if (!raw) return t('admin.customers.permanent')
    const utcStr = raw.replace(' ', 'T').replace(/([^Z])$/, '$1Z')
    const ts = Date.parse(utcStr)
    if (!Number.isFinite(ts)) return t('admin.customers.unknown')
    const delta = ts - Date.now()
    if (delta <= 0) return t('common.expired')
    const totalMin = Math.floor(delta / 60000)
    const d = Math.floor(totalMin / (24 * 60))
    const h = Math.floor((totalMin % (24 * 60)) / 60)
    const m = totalMin % 60
    if (d > 0) return `${d} ${t('admin.customers.day')} ${h} ${t('admin.customers.hour')}`
    if (h > 0) return `${h} ${t('admin.customers.hour')} ${m} ${t('admin.customers.minute')}`
    return `${m} ${t('admin.customers.minute')}`
  }

  const confirmBan = () => { onBan(reason, computeExpires()) }
  const confirmAdjustPoints = () => { const pts = loyaltyAction === 'increase' ? Math.abs(pointsAmount) : -Math.abs(pointsAmount); onAdjustPoints(pts, pointsNote) }

  const accountPill = () => {
    if (isComprehensiveBan(details)) return { cls: 'dd-cst-st-comp', icon: <ShieldBan size={13} /> }
    if (details?.banned) return { cls: 'dd-cst-st-banned', icon: <ShieldBan size={13} /> }
    if (isAuthOnlyIpBan(details)) return { cls: 'dd-cst-st-ip', icon: <ShieldBan size={13} /> }
    if (String(details?.status || '').toLowerCase() === 'active') return { cls: 'dd-cst-st-active', icon: <CheckCircle2 size={13} /> }
    return { cls: 'dd-cst-st-inactive', icon: <Clock size={13} /> }
  }
  const loyaltyShown = canCustomer('adjust_loyalty') && loyaltyVisible
  const notesNum = loyaltyShown ? '05' : '04'

  return (
    <>
    <div className="dd-cst-overlay" style={{ direction: uiDir }}>
      <div className="dd-cst-backdrop" onClick={onClose} />
      <div className="dd-cst-modal">
        <div className="dd-cst-mhead">
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="dd-cst-mono dd-cst-eyebrow2">{t('common.customer_profile')}</span>
            <h2>{details?.name || ('#' + details?.id)}</h2>
            <div className="dd-cst-mhead-meta">
              <span className={`dd-cst-st ${accountPill().cls}`}>{accountPill().icon}{displayStatusText(details)}</span>
              <span className="dd-cst-idchip">#{details?.id}</span>
            </div>
          </div>
          <button onClick={onClose} className="dd-cst-x dd-border">
            <X size={20} />
          </button>
        </div>

        <div className="dd-cst-mbody">
          <div className="dd-cst-sec-h"><span className="dd-cst-sec-n">01</span><h3>{t('common.personal_information')}</h3><span className="dd-cst-sec-line"></span></div>
          <div className="dd-cst-pgrid">
            <div className="dd-cst-pcard pc-mail"><span className="dd-cst-pic"><Mail size={18} /></span><div><div className="dd-cst-pl">{t('common.email')}</div><div className="dd-cst-pv">{details?.email || '—'}</div></div></div>
            {showPhoneCard && (
              <div className="dd-cst-pcard pc-phone"><span className="dd-cst-pic"><Phone size={18} /></span><div><div className="dd-cst-pl">{t('common.phone')}</div><div className="dd-cst-pv" dir={details?.phone ? 'ltr' : undefined}>{details?.phone || t('admin.customers.no_phone_number', 'No phone number on file')}</div></div></div>
            )}
            <div className="dd-cst-pcard pc-cal"><span className="dd-cst-pic"><Calendar size={18} /></span><div><div className="dd-cst-pl">{t('admin.customers.registration_date')}</div><div className="dd-cst-pv">{details?.registered_at ? formatDate(details.registered_at, uiDateLocale) : '—'}</div></div></div>
            <div className="dd-cst-pcard pc-bag"><span className="dd-cst-pic"><ShoppingBag size={18} /></span><div><div className="dd-cst-pl">{t('admin.customers.total_purchases')}</div><div className="dd-cst-pv dd-cst-num">{Number(details?.orders_total || 0).toFixed(2)}</div></div></div>
            <div className="dd-cst-pcard pc-pack"><span className="dd-cst-pic"><Package size={18} /></span><div><div className="dd-cst-pl">{t('admin.statistics.orders_count')}</div><div className="dd-cst-pv dd-cst-num">{details?.orders_count || 0}</div></div></div>
            <div className="dd-cst-pcard pc-act"><span className="dd-cst-pic"><Activity size={18} /></span><div><div className="dd-cst-pl">{t('insights.status')}</div><div className="dd-cst-pv">{displayStatusText(details)}</div></div></div>
            <div className="dd-cst-pcard pc-globe"><span className="dd-cst-pic"><Globe size={18} /></span><div><div className="dd-cst-pl">{t('admin.customers.preferred_language')}</div><div className="dd-cst-pv">{details?.language || '—'}</div></div></div>
          </div>

          <div className="dd-cst-sec-h mt"><span className="dd-cst-sec-n">02</span><h3>{t('admin.customers.quick_actions')}</h3><span className="dd-cst-sec-line"></span></div>
          <div className="dd-cst-qa">
            {modalIsLiveChat && canCustomer('send_message') && (
              <button onClick={() => { window.dispatchEvent(new CustomEvent('dracodesk-open-chat', { detail: { customerId: details?.id } })); onClose(); }} className="dd-cst-btn dd-border">
                <MessageCircle size={18} style={{ color: 'var(--clr-mint)' }} /> {t('admin.customers.open_chat')}
              </button>
            )}
            <button onClick={() => setShowOrdersModal(true)} className="dd-cst-btn honey dd-border">
              <PackageSearch size={18} /> {t('admin.customers.view_previous_orders')}
            </button>
          </div>

          <div className="dd-cst-sec-h mt"><span className="dd-cst-sec-n">03</span><h3>{t('admin.customers.protection_access')}</h3><span className="dd-cst-sec-line"></span></div>

          <div className={`dd-cst-guard-strip${ipBanLocked ? ' is-solo' : ''}`}>
            <div className="dd-cst-gs">
              <span className="dd-cst-gs-ic" style={{ background: 'var(--clr-berry-soft)' }}><User size={18} style={{ color: 'var(--clr-berry)' }} /></span>
              <div>
                <div className="dd-cst-gs-l">{t('admin.customers.account_status')}</div>
                <div className="dd-cst-gs-v"><span className={`dd-cst-st ${accountPill().cls}`}>{accountPill().icon}{displayStatusText(details)}</span></div>
              </div>
            </div>
            {!ipBanLocked && (
              <>
                <div className="dd-cst-gs">
                  <span className="dd-cst-gs-ic" style={{ background: '#E4EEF0' }}><ShieldBan size={18} style={{ color: 'var(--clr-teal)' }} /></span>
                  <div>
                    <div className="dd-cst-gs-l">{t('admin.customers.normal_ip_ban')}</div>
                    <div className="dd-cst-gs-v">
                      {details?.ip_ban_auth_only?.ip ? (
                        <span className="dd-cst-st dd-cst-st-ip"><ShieldBan size={13} />{t('admin.customers.normal_ip_banned')}</span>
                      ) : (
                        <span className="dd-cst-st dd-cst-st-active"><CheckCircle2 size={13} />{t('admin.customers.not_banned')}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="dd-cst-gs">
                  <span className="dd-cst-gs-ic" style={{ background: '#FCE6D5' }}><ShieldBan size={18} style={{ color: 'var(--clr-coral-deep)' }} /></span>
                  <div>
                    <div className="dd-cst-gs-l">{t('admin.customers.comprehensive_ip_ban')}</div>
                    <div className="dd-cst-gs-v">
                      {isComprehensiveBan(details) ? (
                        <span className="dd-cst-st dd-cst-st-comp"><ShieldBan size={13} />{t('admin.customers.comprehensive_ip_banned')}</span>
                      ) : (
                        <span className="dd-cst-st dd-cst-st-active"><CheckCircle2 size={13} />{t('admin.customers.not_banned')}</span>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="dd-cst-acc">
            {(canCustomer('ban') || canCustomer('unban')) && (
              <div className={`dd-cst-acc-item ${openAcc==='account' ? 'open' : ''}`} data-accent="berry">
                <button className="dd-cst-acc-head dd-border" onClick={() => setOpenAcc(openAcc==='account' ? null : 'account')}>
                  <span className="dd-cst-acc-ic"><ShieldBan size={20} /></span>
                  <span className="dd-cst-acc-t"><b>{t('admin.customers.account_ban')}</b><small>{t('admin.customers.prevent_customer_signing_completely')}</small></span>
                  <span className={`dd-cst-st ${accountPill().cls} dd-cst-acc-st`}>{accountPill().icon}{displayStatusText(details)}</span>
                  <ChevronDown size={18} className="dd-cst-acc-caret" />
                </button>
                <div className="dd-cst-acc-body">
                  {!details?.banned && canCustomer('ban') && (
                    <>
                      <div className="dd-cst-frow mt">
                        <button onClick={() => setBlockType('permanent')} className={`dd-cst-toggle dd-border ${blockType==='permanent' ? 'on rose' : ''}`}>{t('admin.customers.permanent_ban')}</button>
                        {!tempBanLocked && (
                          <button
                            onClick={() => setBlockType('temporary')}
                            className={`dd-cst-toggle dd-border ${blockType==='temporary' ? 'on rose' : ''}`}
                          >
                            {t('admin.customers.temporary_ban')}
                          </button>
                        )}
                      </div>
                      {blockType === 'permanent' && (
                        <>
                          <div className="dd-cst-notice danger" style={{ marginTop: 12 }}><AlertOctagon size={16} /> {t('admin.customers.customer_will_fully_blocked_signing')}</div>
                          <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_reason')}</span>
                            <textarea rows={2} placeholder={t('admin.customers.please_provide_ban_reason')} value={reason} onChange={e=>setReason(e.target.value)} className="dd-cst-ta" />
                          </label>
                          <div className="dd-cst-submitrow"><button onClick={confirmBan} className="dd-cst-btn rose dd-border">{t('admin.customers.confirm_permanent_ban')}</button></div>
                        </>
                      )}
                      {blockType === 'temporary' && (
                        <>
                          <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_duration')}</span>
                            <select value={tempDuration} onChange={e=>setTempDuration(e.target.value)} className="dd-cst-sel2">
                              <option value="24h">{t('admin.customers.24_hours')}</option>
                              <option value="3d">{t('admin.customers.3_days')}</option>
                              <option value="1w">{t('admin.customers.1_week')}</option>
                              <option value="1m">{t('admin.customers.1_month')}</option>
                              <option value="custom">{t('admin.customers.custom_duration')}</option>
                            </select>
                          </label>
                          {tempDuration === 'custom' && (
                            <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.set_duration_days')}</span>
                              <input type="number" placeholder={t('admin.customers.example_45')} value={customDays} onChange={e=>setCustomDays(parseInt(e.target.value)||0)} className="dd-cst-inp" />
                            </label>
                          )}
                          <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_reason')}</span>
                            <textarea rows={2} placeholder={t('admin.customers.please_provide_temporary_ban_reason')} value={reason} onChange={e=>setReason(e.target.value)} className="dd-cst-ta" />
                          </label>
                          <div className="dd-cst-submitrow"><button onClick={confirmBan} className="dd-cst-btn rose dd-border">{t('admin.customers.apply_temporary_ban')}</button></div>
                        </>
                      )}
                    </>
                  )}
                  {details?.banned && canCustomer('unban') && (
                    <>
                      <div className="dd-cst-bsummary">
                        <div>{String(details?.ban_type || '').toLowerCase() === 'auto' ? t('admin.customers.automatic') : t('admin.customers.manual')} — {t('admin.customers.reason')}: <b>{details?.ban_reason || '—'}</b></div>
                      </div>
                      <div className="dd-cst-submitrow"><button onClick={onUnban} className="dd-cst-btn mint dd-border"><Unlock size={16} /> {t('admin.customers.unban')}</button></div>
                    </>
                  )}
                </div>
              </div>
            )}

            {(canSupport('ban_ip') || canSupport('unban_ip')) && ipBanLocked && (
              <LockedProCard
                icon={ShieldBan}
                title={t('admin.customers.ip_bans_locked_title', 'IP bans are available in DracoDesk Pro')}
                desc={t('admin.customers.ip_bans_locked_desc', 'Block sign-in and sensitive actions, or block full site access from a specific IP.')}
                points={[
                  { icon: ShieldBan, text: `${t('admin.customers.normal_ip_ban')} — ${t('admin.customers.blocks_sign_sensitive_actions_without_blocking')}` },
                  { icon: ShieldBan, text: `${t('admin.customers.comprehensive_ip_ban')} — ${t('admin.customers.blocks_full_site_browsing_ip_returns')}` },
                ]}
              />
            )}

            {!ipBanLocked && (canSupport('ban_ip') || canSupport('unban_ip')) && (
              <div className={`dd-cst-acc-item ${openAcc==='normal' ? 'open' : ''}`} data-accent="sky">
                <button className="dd-cst-acc-head dd-border" onClick={() => setOpenAcc(openAcc==='normal' ? null : 'normal')}>
                  <span className="dd-cst-acc-ic"><ShieldBan size={20} /></span>
                  <span className="dd-cst-acc-t"><b>{t('admin.customers.normal_ip_ban')}{ipBanLocked && <ProBadge className="dd-cst-acc-pro" />}</b><small>{t('admin.customers.blocks_sign_sensitive_actions_without_blocking')}</small></span>
                  <span className={`dd-cst-st ${details?.ip_ban_auth_only?.ip ? 'dd-cst-st-ip' : 'dd-cst-st-active'} dd-cst-acc-st`}>
                    {details?.ip_ban_auth_only?.ip ? (<><ShieldBan size={13} />{t('admin.customers.normal_ip_banned')}</>) : (<><CheckCircle2 size={13} />{t('admin.customers.not_banned')}</>)}
                  </span>
                  <ChevronDown size={18} className="dd-cst-acc-caret" />
                </button>
                <div className="dd-cst-acc-body">
                  <LockedField locked={ipBanLocked}>
                    <div className="dd-cst-notice sky" style={{ marginTop: 12 }}><Info size={16} /> {t('admin.customers.blocks_login_registration_sensitive_actions_ip')}</div>
                    {isOwnIpSelected && (
                      <div className="dd-cst-notice danger" style={{ marginTop: 12 }}><AlertOctagon size={16} /> {t('admin.customers.current_ip_address_cannot_banned')}</div>
                    )}
                    <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ip_address')}</span>
                      <select value={selectedIp} onChange={(e)=>setSelectedIp(e.target.value)} className="dd-cst-sel2">
                        {Array.isArray(details?.detected_ips) && details.detected_ips.length > 0 ? (
                          details.detected_ips.map((ip:string) => (
                            <option key={ip} value={ip}>{ip}</option>
                          ))
                        ) : (
                          <option value={String(details?.registration_ip || '')}>{String(details?.registration_ip || t('admin.customers.unavailable'))}</option>
                        )}
                      </select>
                    </label>
                    {canSupport('ban_ip') && (
                      <>
                        <div className="dd-cst-frow mt">
                          <button onClick={() => setIpNormalBlockType('permanent')} className={`dd-cst-toggle dd-border ${ipNormalBlockType==='permanent' ? 'on sky' : ''}`}>{t('admin.customers.permanent')}</button>
                          <button onClick={() => setIpNormalBlockType('temporary')} className={`dd-cst-toggle dd-border ${ipNormalBlockType==='temporary' ? 'on sky' : ''}`}>{t('admin.customers.temporary')}</button>
                        </div>
                        {ipNormalBlockType === 'temporary' && (
                          <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_duration')}</span>
                            <select value={ipNormalTempDuration} onChange={e=>setIpNormalTempDuration(e.target.value)} className="dd-cst-sel2">
                              <option value="24h">{t('admin.customers.24_hours')}</option>
                              <option value="3d">{t('admin.customers.3_days')}</option>
                              <option value="1w">{t('admin.customers.1_week')}</option>
                              <option value="1m">{t('admin.customers.1_month')}</option>
                              <option value="custom">{t('admin.customers.custom_duration')}</option>
                            </select>
                          </label>
                        )}
                        {ipNormalBlockType === 'temporary' && ipNormalTempDuration === 'custom' && (
                          <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.set_duration_days')}</span>
                            <input type="number" placeholder={t('admin.customers.example_7')} value={ipNormalCustomDays} onChange={e=>setIpNormalCustomDays(parseInt(e.target.value)||0)} className="dd-cst-inp" />
                          </label>
                        )}
                        <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_reason')}</span>
                          <textarea rows={2} value={ipNormalReason} onChange={e=>setIpNormalReason(e.target.value)} placeholder={t('admin.customers.ban_reason')} className="dd-cst-ta" />
                        </label>
                      </>
                    )}
                    <div className="dd-cst-submitrow">
                      {canSupport('ban_ip') && (
                        <button
                          onClick={() => onIpBan(selectedIp || String(details?.registration_ip || ''), ipNormalReason, 'manual', 'auth_only', computeIpNormalExpires())}
                          disabled={busy || isOwnIpSelected || !(selectedIp || details?.registration_ip) || (!!details?.ip_ban_auth_only?.ip && selectedIp === details.ip_ban_auth_only.ip)}
                          className="dd-cst-btn sky dd-border"
                        >
                          <ShieldBan size={16} /> {t('admin.customers.normal_ip_ban')}
                        </button>
                      )}
                      {canSupport('unban_ip') && (
                        <button
                          onClick={() => onIpUnban(selectedIp || String(details?.ip_ban_auth_only?.ip || ''))}
                          disabled={busy || !(details?.ip_ban_auth_only?.ip && selectedIp === details.ip_ban_auth_only.ip)}
                          className="dd-cst-btn ghost dd-border"
                        >
                          <Unlock size={16} /> {t('admin.support_logs.unban_ip')}
                        </button>
                      )}
                    </div>
                    {details?.ip_ban_auth_only?.ip && (
                      <div className="dd-cst-bsummary">
                        <div>{t('admin.customers.normal_ip_banned')}: <b>{details.ip_ban_auth_only.ip}</b> — {String(details.ip_ban_auth_only.type || '').toLowerCase() === 'manual' ? t('admin.customers.manual') : t('admin.customers.automatic')}</div>
                        <div>{t('admin.customers.expires')}: <b>{details.ip_ban_auth_only.expires_at ? formatDateTime(details.ip_ban_auth_only.expires_at, uiDateLocale) : t('admin.customers.permanent')}</b> — {t('admin.customers.remaining')}: {formatRemaining(details.ip_ban_auth_only.expires_at)}</div>
                      </div>
                    )}
                  </LockedField>
                </div>
              </div>
            )}

            {!ipBanLocked && (canSupport('ban_ip') || canSupport('unban_ip')) && (
              <div className={`dd-cst-acc-item ${openAcc==='comp' ? 'open' : ''}`} data-accent="coral">
                <button className="dd-cst-acc-head dd-border" onClick={() => setOpenAcc(openAcc==='comp' ? null : 'comp')}>
                  <span className="dd-cst-acc-ic"><ShieldBan size={20} /></span>
                  <span className="dd-cst-acc-t"><b>{t('admin.customers.comprehensive_ip_ban')}{ipBanLocked && <ProBadge className="dd-cst-acc-pro" />}</b><small>{t('admin.customers.blocks_full_site_browsing_ip_returns')}</small></span>
                  <span className={`dd-cst-st ${isComprehensiveBan(details) ? 'dd-cst-st-comp' : 'dd-cst-st-active'} dd-cst-acc-st`}>
                    {isComprehensiveBan(details) ? (<><ShieldBan size={13} />{t('admin.customers.comprehensive_ip_banned')}</>) : (<><CheckCircle2 size={13} />{t('admin.customers.not_banned')}</>)}
                  </span>
                  <ChevronDown size={18} className="dd-cst-acc-caret" />
                </button>
                <div className="dd-cst-acc-body">
                  <LockedField locked={ipBanLocked}>
                    <div className="dd-cst-notice honey" style={{ marginTop: 12 }}><AlertOctagon size={16} /> {t('admin.customers.ban_blocks_full_site_browsing_ip')}</div>
                    {isOwnIpSelected && (
                      <div className="dd-cst-notice danger" style={{ marginTop: 12 }}><AlertOctagon size={16} /> {t('admin.customers.current_ip_address_cannot_banned')}</div>
                    )}
                    <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ip_address')}</span>
                      <select value={selectedIp} onChange={(e)=>setSelectedIp(e.target.value)} className="dd-cst-sel2">
                        {Array.isArray(details?.detected_ips) && details.detected_ips.length > 0 ? (
                          details.detected_ips.map((ip:string) => (
                            <option key={ip} value={ip}>{ip}</option>
                          ))
                        ) : (
                          <option value={String(details?.registration_ip || '')}>{String(details?.registration_ip || t('admin.customers.unavailable'))}</option>
                        )}
                      </select>
                    </label>
                    <div className="dd-cst-frow mt">
                      <button
                        onClick={() => { setIpSiteWidePermanent(false) }}
                        className={`dd-cst-toggle dd-border ${!ipSiteWidePermanent ? 'on coral' : ''}`}
                      >
                        {t('admin.customers.temporary')}
                      </button>
                      <button
                        onClick={() => { setIpSiteWidePermanent(true) }}
                        className={`dd-cst-toggle dd-border ${ipSiteWidePermanent ? 'on rose' : ''}`}
                      >
                        {t('admin.customers.permanent')}
                      </button>
                    </div>
                    {!ipSiteWidePermanent && (
                      <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ban_duration')}</span>
                        <select value={ipSiteWideDuration} onChange={e=>setIpSiteWideDuration(e.target.value)} className="dd-cst-sel2">
                          <option value="24h">{t('admin.customers.24_hours')}</option>
                          <option value="48h">{t('admin.customers.48_hours')}</option>
                          <option value="1w">{t('admin.customers.1_week')}</option>
                          <option value="1m">{t('admin.customers.1_month')}</option>
                          <option value="custom">{t('admin.customers.custom_duration')}</option>
                        </select>
                      </label>
                    )}
                    {!ipSiteWidePermanent && ipSiteWideDuration === 'custom' && (
                      <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.set_duration_days')}</span>
                        <input type="number" placeholder={t('admin.customers.example_7')} value={ipSiteWideCustomDays} onChange={e=>setIpSiteWideCustomDays(parseInt(e.target.value)||0)} className="dd-cst-inp" />
                      </label>
                    )}
                    {ipSiteWidePermanent && (
                      <div className="dd-cst-notice danger" style={{ marginTop: 12 }}><AlertOctagon size={16} /> {t('admin.customers.permanent_ban_never_expires_you_will')}</div>
                    )}
                    {canSupport('ban_ip') && (
                      <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.ip_ban_reason')}</span>
                        <textarea rows={2} value={ipReason} onChange={e=>setIpReason(e.target.value)} placeholder={t('admin.customers.ban_reason')} className="dd-cst-ta" />
                      </label>
                    )}
                    <div className="dd-cst-submitrow">
                      {canSupport('ban_ip') && (
                        <button
                          onClick={requestSiteWideBan}
                          disabled={busy || isOwnIpSelected || !(selectedIp || details?.registration_ip) || (!!details?.ip_ban_site_wide?.ip && selectedIp === details.ip_ban_site_wide.ip)}
                          className="dd-cst-btn coraldeep dd-border"
                        >
                          <ShieldBan size={16} /> {t('admin.customers.ban_ip')}
                        </button>
                      )}
                      {canSupport('unban_ip') && (
                        <button
                          onClick={() => onIpUnban(selectedIp || String(details?.ip_ban_site_wide?.ip || ''))}
                          disabled={busy || !(details?.ip_ban_site_wide?.ip && selectedIp === details.ip_ban_site_wide.ip)}
                          className="dd-cst-btn ghost dd-border"
                        >
                          <Unlock size={16} /> {t('admin.support_logs.unban_ip')}
                        </button>
                      )}
                    </div>
                    {details?.ip_ban_site_wide?.ip && (
                      <div className="dd-cst-bsummary">
                        <div>{t('admin.customers.comprehensive_ip_banned')}: <b>{details.ip_ban_site_wide.ip}</b></div>
                        <div>{t('admin.customers.expires')}: <b>{details.ip_ban_site_wide.expires_at ? formatDateTime(details.ip_ban_site_wide.expires_at, uiDateLocale) : t('admin.customers.permanent')}</b> — {t('admin.customers.remaining')}: {formatRemaining(details.ip_ban_site_wide.expires_at)}</div>
                      </div>
                    )}
                  </LockedField>
                </div>
              </div>
            )}
          </div>

          {loyaltyShown && (
            <>
              <div className="dd-cst-sec-h mt"><span className="dd-cst-sec-n">04</span><h3>{t('admin.customers.loyalty_rewards')}</h3><span className="dd-cst-sec-line"></span></div>
              <div className="dd-cst-acard is-loyal">
                <div className="dd-cst-acard-h">
                  <span className="dd-cst-aic"><Gift size={20} /></span>
                  <div>
                    <h3>{t('admin.customers.adjust_loyalty_points')}</h3>
                    <p>{t('admin.customers.increase_deduct_customer_points')}</p>
                  </div>
                  <div className="dd-cst-loy-bal">
                    <span className="dd-cst-loy-bal-l">{t('admin.customers.loyalty_points')}</span>
                    <span className="dd-cst-loy-bal-v dd-cst-num"><Gift size={16} /> {Number(details?.loyalty_balance || 0)}</span>
                  </div>
                </div>
                <div className="dd-cst-frow" style={{ maxWidth: 320 }}>
                  <button onClick={() => setLoyaltyAction('increase')} className={`dd-cst-toggle dd-border ${loyaltyAction==='increase' ? 'on mint' : ''}`}><TrendingUp size={16} /> {t('common.increase')}</button>
                  <button onClick={() => setLoyaltyAction('decrease')} className={`dd-cst-toggle dd-border ${loyaltyAction==='decrease' ? 'on rose' : ''}`}><TrendingDown size={16} /> {t('common.decrease')}</button>
                </div>
                {loyaltyAction && (
                  <>
                    <div className="dd-cst-loy-fields">
                      <label className="dd-cst-field"><span className="dd-cst-lb">{loyaltyAction === 'increase' ? t('admin.customers.points_add') : t('admin.customers.points_deduct')}</span>
                        <input type="number" placeholder="0" value={pointsAmount} onChange={e=>setPointsAmount(parseInt(e.target.value)||0)} className="dd-cst-inp" />
                      </label>
                      <label className="dd-cst-field"><span className="dd-cst-lb">{t('admin.customers.reason_note')}</span>
                        <input type="text" placeholder={t('admin.customers.reason_note')} value={pointsNote} onChange={e=>setPointsNote(e.target.value)} className="dd-cst-inp" />
                      </label>
                    </div>
                    <div className="dd-cst-loy-actions">
                      <button onClick={confirmAdjustPoints} className={`dd-cst-btn dd-border ${loyaltyAction === 'increase' ? 'mint' : 'rose'}`}>{loyaltyAction === 'increase' ? t('admin.customers.confirm_increase') : t('admin.customers.confirm_deduction')}</button>
                    </div>
                  </>
                )}
                {loyaltyMsg && (<div className="dd-cst-notice sky" style={{ marginTop: 12 }}><Info size={16} /> {loyaltyMsg}</div>)}
              </div>
            </>
          )}

          {canCustomer('add_note') && (
            <>
              <div className="dd-cst-sec-h mt"><span className="dd-cst-sec-n">{notesNum}</span><h3>{t('admin.customers.admin_notes')}</h3><span className="dd-cst-sec-line"></span></div>
              {notesLocked ? (
                <LockedProCard
                  icon={FileText}
                  art="notes"
                  title={t('admin.customers.notes_locked_title', 'Customer notes are available in DracoDesk Pro')}
                  desc={t('admin.customers.notes_locked_desc', 'Keep private notes about each customer, visible only to your team.')}
                />
              ) : (
                <NotesSection
                  notes={notes}
                  notesLoading={notesLoading}
                  onAddNote={onAddNote}
                  onDeleteNote={onDeleteNote}
                  busy={busy}
                  dateLocale={uiDateLocale}
                />
              )}
            </>
          )}
        </div>

        <div className="dd-cst-mfoot">
          <span className="dd-cst-fmsg">{msg || ''}</span>
          <div className="dd-cst-pgbtns" style={{ alignItems: 'center' }}>
            {busy && <div className="dd-cst-spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></div>}
            <button onClick={onClose} className="dd-cst-btn is-dark dd-border">{t('common.close')}</button>
          </div>
        </div>
      </div>
    </div>
    <CustomerOrdersModal
      isOpen={showOrdersModal}
      onClose={() => setShowOrdersModal(false)}
      customerId={details?.id ?? null}
    />
    {pendingIpBan && (
      <div
        role="dialog"
        aria-modal="true"
        style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(15,23,42,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
        onClick={() => setPendingIpBan(null)}
      >
        <div
          className="dd-bg-white dd-rounded-2xl dd-shadow-2xl dd-w-full dd-p-6"
          style={{ direction: uiDir, maxWidth: 460 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="dd-flex dd-items-center dd-gap-2 dd-mb-3">
            <span className="dd-cst-acc-ic" style={{ background: '#FCE6D5' }}><ShieldBan size={20} style={{ color: 'var(--clr-coral-deep)' }} /></span>
            <h3 className="dd-text-lg dd-font-black dd-text-slate-900">{t('admin.customers.confirm_ip_ban')}</h3>
          </div>
          <p className="dd-text-sm dd-text-slate-600 dd-mb-3">
            {t('admin.customers.ban_blocks_every_visitor_ip_browsing')}
          </p>
          <div className="dd-cst-bsummary dd-mb-3">
            <div>{t('admin.customers.ip_address')}: <b>{pendingIpBan.ip}</b></div>
            <div>{t('admin.customers.ban_duration')}: <b>{pendingIpBan.permanent ? t('admin.customers.permanent') : formatRemaining(pendingIpBan.expires_at)}</b></div>
            {pendingIpBan.reason !== '' && <div>{t('admin.customers.ban_reason')}: <b>{pendingIpBan.reason}</b></div>}
          </div>
          {pendingIpBan.permanent && (
            <label className="dd-cst-field">
              <span className="dd-cst-lb">{t('admin.customers.type_block_confirm')}</span>
              <input
                type="text"
                value={ipBanConfirmWord}
                onChange={(e)=>setIpBanConfirmWord(e.target.value)}
                className="dd-cst-inp"
                autoFocus
              />
            </label>
          )}
          <div className="dd-cst-submitrow">
            <button onClick={() => setPendingIpBan(null)} className="dd-cst-btn ghost dd-border">{t('common.cancel')}</button>
            <button
              onClick={confirmSiteWideBan}
              disabled={busy || (pendingIpBan.permanent && ipBanConfirmWord.trim().toUpperCase() !== 'BLOCK')}
              className="dd-cst-btn coraldeep dd-border"
            >
              <ShieldBan size={16} /> {t('admin.customers.confirm_ip_ban')}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}
