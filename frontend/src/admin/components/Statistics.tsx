import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  TrendingUp, DollarSign, ShoppingBag, 
  Target, Users, Info, Download, Calendar, 
  FileText, FileSpreadsheet, ChevronDown, Gift,
  CheckCircle2, Clock, Activity, ArrowLeftRight,
  Package, Award, MessageCircle, User, Star,
   AlertTriangle, ArrowRight, X, LayoutGrid,
   BarChart3, Layers, XCircle, Smartphone, Monitor, Plus, Zap, AlertOctagon, RefreshCw, Crown, Lock, Hash
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, BarChart, Bar, LineChart, Line,
  PieChart, Pie, Cell
} from 'recharts';
import { getUiDir, getUiLang, t } from '../../shared/i18n';
import { cacheGet, cacheSet, REST_CACHE_TTL } from '../../shared/restCache';
import { usePermissions } from '../hooks/usePermissions';
import { useLoyaltyStatus } from '../context/LoyaltyStatusContext';
import { useModules } from '../../shared/ModulesContext';
import {
  requestExport,
  useExportEngine,
  type ExportTable,
  type PrintDocument,
  type PrintKpi,
  type PrintSection,
} from '../../shared/exportBridge';
import {
  requestCustomerGrowth,
  useAnalyticsEngine,
  type AnalyticsGrowthPoint,
  type AnalyticsGrowthResult,
  type AnalyticsSeriesPoint,
} from '../../shared/analyticsBridge';
import { getProUpgradeUrl, ProBadge } from '../../shared/components/LockedField';
import ProShowcase from './ProShowcase';
import { ProLockCard } from './ProLockNotice';
import StockAlertsProCard from './StockAlertsProCard';

// --- Types ---
export type FilterPeriod = 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'last_month' | 'this_year' | 'all_time' | 'custom';
export type IntervalType = 'hourly' | 'daily_names' | 'daily_numbers' | 'monthly' | 'yearly';

export interface ChartPoint {
  name: string;
  date?: string;
  fullDate?: string;
  sales: number;
  prevSales: number;
  profit: number;
  ordersCount: number;
  growth: number;
  prevGrowth: number;
  given: number;
  redeemed: number;
}

export interface PeriodMeta {
  sales: string;
  orders: string;
  aov: string;
  profit: string;
  customers: string;
  growthRate: string;
  interval: IntervalType;
  compareLabel: string;
  label: string;
  devices: {
    mobile: number;
    desktop: number;
  };
}

export interface ProductRecord {
  id: number;
  name: string;
  sku?: string;
  category: string;
  image: string;
  salesCount: number;
  totalSales: number;
  netProfit: number;
  totalCost: number;
  hasCostData: boolean;
}

export interface CustomerRecord {
  id: number;
  name: string;
  avatar: string; // initials placeholder (avatar feature disabled)
  email?: string | null;
  phone?: string | null;
  ordersCount: number;
  totalSpent: number;
  registeredDate?: string | null;
}

export interface TopCategoryRecord {
  id: number;
  name: string;
  unitsSold: number;
  ordersCount: number;
  revenue: number;
}

export interface StockAlert {
  id: number;
  name: string;
  sku: string;
  category: string;
  stock: number;
  image: string;
  price: number;
  threshold: number;
}

interface ComprehensiveStatsProps {
  stats?: any;
  period?: string;
  setPeriod?: (period: string) => void;
}

// Helper function to build REST URL
function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
  const u = new URL(String(base));
  const r = route.replace(/^\/+/, '');
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/';
    const joined = (v.endsWith('/') ? v : v + '/') + r;
    u.searchParams.set('rest_route', joined);
  } else {
    const basePath = u.pathname.replace(/\/+$/, '');
    if (basePath.endsWith('/wp-json')) {
      u.pathname = basePath + '/' + r;
    } else {
      u.pathname = basePath + '/wp-json/' + r;
    }
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      u.searchParams.set(k, v);
    }
  }
  return u.toString();
}

let runtimeWpNonce = '';
const getConfig = () => {
  const cfg = (window as any).DracoDeskPro || {};
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || runtimeWpNonce || '')
  };
};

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
      // Invalid currency code � fall through to symbol fallback
    }
  }
  const sym = (fallbackSymbol && String(fallbackSymbol).trim()) || '';
  return `${safeAmount.toLocaleString(getIntlLocale())}${sym ? ' ' + sym : ''}`;
}

const formatCurrencyValue = (amount: number | undefined | null, currencyCode: string | undefined | null, fallbackSymbol: string | undefined | null): string => {
  return formatCurrencyIntl(amount, currencyCode, fallbackSymbol);
};

async function readResponseBody(res: Response): Promise<{ json: any | null; text: string }> {
  try {
    const text = await res.text();
    if (!text) return { json: null, text: '' };
    try {
      return { json: JSON.parse(text), text };
    } catch {
      return { json: null, text };
    }
  } catch {
    return { json: null, text: '' };
  }
}

async function refreshWpNonce(restUrl: string): Promise<string> {
  try {
    const url = buildRestUrl(restUrl, 'dracodesk/v1/nonce');
    const res = await fetch(url, { credentials: 'include' });
    const { json } = await readResponseBody(res);
    const n = json && json.success ? String(json.nonce || '') : '';
    if (n) runtimeWpNonce = n;
    return n;
  } catch {
    return '';
  }
}

async function adminFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const cfg = getConfig();
  const headers = new Headers(init.headers || {});
  let nonce = cfg.nonce;
  if (!nonce) {
    nonce = await refreshWpNonce(cfg.restUrl);
  }
  if (nonce) headers.set('X-WP-Nonce', nonce);

  const doReq = () => fetch(url, { ...init, headers, credentials: 'include' });
  let res = await doReq();

  if (res.status === 401 || res.status === 403) {
    const fresh = await refreshWpNonce(cfg.restUrl);
    if (fresh) headers.set('X-WP-Nonce', fresh);
    res = await doReq();
  }

  return res;
}


const buildPeriodLabels = (): Record<FilterPeriod, { label: string; compareLabel: string }> => ({
  today: { label: t('common.today'), compareLabel: t('common.yesterday') },
  yesterday: { label: t('common.yesterday'), compareLabel: t('admin.statistics.two_days_ago') },
  last_7_days: { label: t('admin.statistics.last_7_days'), compareLabel: t('admin.statistics.previous_week') },
  this_month: { label: t('common.this_month'), compareLabel: t('admin.statistics.last_month') },
  last_month: { label: t('admin.statistics.last_month'), compareLabel: t('admin.statistics.previous_month') },
  this_year: { label: t('common.this_year'), compareLabel: t('admin.statistics.last_year') },
  all_time: { label: t('admin.coupons.all_time'), compareLabel: '' },
  custom: { label: t('admin.customers.custom_range'), compareLabel: t('admin.statistics.previous_period') }
});

// Get interval type based on period
function getIntervalType(period: FilterPeriod): IntervalType {
  if (period === 'today' || period === 'yesterday') return 'hourly';
  if (period === 'this_year') return 'monthly';
  if (period === 'all_time') return 'yearly';
  if (period === 'custom') return 'daily_numbers';
  return 'daily_names';
}

// Avatar feature is temporarily disabled in statistics; render initials-only placeholders.
const getInitialsAvatar = (name?: string | null) => {
  const initial = name ? String(name).trim().charAt(0).toUpperCase() : '#'
  return initial
}

export default function ComprehensiveStats({
  period: externalPeriod
}: ComprehensiveStatsProps) {
  const { canAccessTab, canOrder, canStats, loading: permLoading } = usePermissions();
  const canViewStats = canAccessTab('stats');
  const canViewOrders = canAccessTab('orders');
  const canViewOrderStats = canOrder('view_stats');
  const canViewRevenue = canStats('view_revenue');
  const canViewCustomers = canStats('view_customers');
  const canViewOrdersStats = canStats('view_orders');
  const canViewLoyalty = canStats('view_loyalty');
  const canDownloadReports = canStats('download_reports');
  const { loyaltyEnabled } = useLoyaltyStatus();
  const { isLocked } = useModules();
  const analyticsLocked = isLocked('analytics_advanced');
  // The growth maths lives in the paid engine (phase 5.2b). Same rule as the
  // export handshake above: the module flag owns the visual lock, the engine only
  // has to be present for the numbers — never the other way round.
  const analyticsEngineReady = useAnalyticsEngine();
  const exportReportsLocked = isLocked('export_reports');
  // Visual lock comes from the module flag; the engine handshake only guards the
  // click, so the menu never flashes a Pro badge while the engine is still booting.
  const exportEngineReady = useExportEngine();
  // Loyalty widgets are shown only when the system is enabled AND the user has
  // permission. While the status is still loading (null), we keep the previous
  // behavior (visible) to avoid flicker.
  const loyaltyVisible = canViewLoyalty && (loyaltyEnabled !== false) && !analyticsLocked;
  
  const isArabicUi = getUiLang() === 'ar';
  const uiDateLocale = getIntlLocale();
  const uiDir = getUiDir();
  const periodLabels = buildPeriodLabels();

  // Period state
  const [period, setPeriod] = useState<FilterPeriod>('this_month');
  const isValidFilterPeriod = (v: any): v is FilterPeriod => {
    return v === 'today'
      || v === 'yesterday'
      || v === 'last_7_days'
      || v === 'this_month'
      || v === 'last_month'
      || v === 'this_year'
      || v === 'all_time'
      || v === 'custom';
  };
  useEffect(() => {
    if (isValidFilterPeriod(externalPeriod)) {
      setPeriod(externalPeriod);
    }
  }, [externalPeriod]);
  const onPeriodChange = (p: FilterPeriod) => setPeriod(p);
  
  // Loading state
  const [loading, setLoading] = useState(true);
  
  // Data states
  const [orderStats, setOrderStats] = useState<any>(null);
  const [loyaltyStats, setLoyaltyStats] = useState<any>(null);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  
  // UI states
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<'products' | 'customers' | 'categories' | 'stock' | null>(null);
  const [compareSales, setCompareSales] = useState(() => {
    const saved = localStorage.getItem('dracodesk_compare_sales');
    return saved === 'true';
  });
  const [compareCustomers, setCompareCustomers] = useState(() => {
    const saved = localStorage.getItem('dracodesk_compare_customers');
    return saved === 'true';
  });
  const [productsSortMode, setProductsSortMode] = useState<'qty' | 'revenue'>(() => {
    const saved = localStorage.getItem('dracodesk_products_sort_mode');
    return saved === 'revenue' ? 'revenue' : 'qty';
  });
  const [categoriesSortMode, setCategoriesSortMode] = useState<'revenue' | 'units'>(() => {
    const saved = localStorage.getItem('dracodesk_categories_sort_mode');
    return saved === 'units' ? 'units' : 'revenue';
  });
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isCustomRangeOpen, setIsCustomRangeOpen] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshLockRef = useRef(false);
  const [stockQuantityModal, setStockQuantityModal] = useState<{isOpen: boolean; product: StockAlert | null}>({isOpen: false, product: null});
  const [quantityToAdd, setQuantityToAdd] = useState('');
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);
  const [smartAlertEnabled, setSmartAlertEnabled] = useState(() => {
    const saved = localStorage.getItem('dracodesk_smart_alert_enabled');
    return saved === 'true';
  });
  const [showSmartAlertTooltip, setShowSmartAlertTooltip] = useState(false);
  const smartAlertInfoRef = useRef<HTMLButtonElement>(null);
  const [isCSVMenuOpen, setIsCSVMenuOpen] = useState(false);
  
  // Refs for charts
  const salesChartRef = useRef<HTMLDivElement>(null);
  const loyaltyChartRef = useRef<HTMLDivElement>(null);
  const customersChartRef = useRef<HTMLDivElement>(null);

  // Fetch orders stats
  const fetchOrderStats = useCallback(async (opts?: { silent?: boolean; force?: boolean }) => {
    if (!canViewOrderStats) return;
    const cfg = getConfig();
    const params: any = { period };

    // Add custom date range if period is 'custom'
    if (period === 'custom' && customStartDate && customEndDate) {
      params.start_date = customStartDate;
      params.end_date = customEndDate;
      params.from = customStartDate;
      params.to = customEndDate;
    }

    // Request more items to enable "View More" functionality (show 5, fetch 20)
    params.top_limit = 20;
    params.categories_limit = 20;
    if (opts?.force) {
      params.refresh = '1';
    }

    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders/stats', params);

    // Stale-while-revalidate: a tab revisit renders the previous payload at once.
    const cached = opts?.force ? undefined : cacheGet<any>(url, REST_CACHE_TTL);
    if (cached) {
      setOrderStats(cached);
      if (!opts?.silent) setLoading(false);
    }

    try {
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (json && json.success && json.data) {
        setOrderStats(json.data);
        cacheSet(url, json.data);
      }
    } catch {
    } finally {
      if (!opts?.silent) {
        setLoading(false);
      }
    }
  }, [period, customStartDate, customEndDate, canViewOrderStats]);

  // Fetch loyalty stats (for points chart and customers)
  const fetchLoyaltyStats = useCallback(async () => {
    if (!canViewStats) return;
    const cfg = getConfig();
    const params: any = { period };

    if (period === 'custom' && customStartDate && customEndDate) {
      params.from = customStartDate;
      params.to = customEndDate;
    }

    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/stats', params);

    const cached = cacheGet<any>(url, REST_CACHE_TTL);
    if (cached) setLoyaltyStats(cached);

    try {
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (json && json.success && json.data) {
        setLoyaltyStats(json.data);
        cacheSet(url, json.data);
      }
    } catch {
    }
  }, [period, customStartDate, customEndDate, canViewStats]);

  // Fetch stock alerts
  const fetchStockAlerts = useCallback(async () => {
    if (!canOrder('view')) return;
    const cfg = getConfig();
  const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/stock-alerts', {
    per_page: '20',
    smart_alert: smartAlertEnabled ? '1' : '0'
  });

    const cached = cacheGet<any>(url, REST_CACHE_TTL);
    if (cached) {
      setStockAlerts(cached.map((item: any) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        category: item.category || t('admin.statistics.not_available'),
        stock: item.stock,
        image: item.image,
        price: item.price || 0,
        threshold: item.threshold ?? 10
      })));
    }

    try {
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (json && json.success && json.data) {
        cacheSet(url, json.data);
        setStockAlerts(json.data.map((item: any) => ({
          id: item.id,
          name: item.name,
          sku: item.sku,
          category: item.category || t('admin.statistics.not_available'),
          stock: item.stock,
          image: item.image,
          price: item.price || 0,
          threshold: item.threshold ?? 10
        })));
      }
    } catch {
    }
  }, [smartAlertEnabled, canOrder]);

  const refreshAllData = useCallback(async (opts?: { silent?: boolean }) => {
    if (refreshLockRef.current) return;
    refreshLockRef.current = true;
    if (!opts?.silent) {
      setIsRefreshing(true);
    }
    try {
      await Promise.all([
        fetchOrderStats({ silent: true, force: !opts?.silent }),
        fetchLoyaltyStats(),
        fetchStockAlerts(),
      ]);
    } finally {
      refreshLockRef.current = false;
      if (!opts?.silent) {
        setIsRefreshing(false);
      }
    }
  }, [fetchOrderStats, fetchLoyaltyStats, fetchStockAlerts]);

  // Fetch data on period change
  useEffect(() => {
    if (!canViewOrderStats) return;
    setLoading(true);
    fetchOrderStats({ silent: false });
    fetchLoyaltyStats();
    fetchStockAlerts();
  }, [period, fetchOrderStats, fetchLoyaltyStats, fetchStockAlerts, canViewOrderStats]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (refreshLockRef.current) return;
      if (isGeneratingPDF || isCustomRangeOpen || activeModal) return;
      if (!canViewOrderStats) return;
      refreshAllData({ silent: true });
    }, 600000);
    return () => { window.clearInterval(id); };
  }, [refreshAllData, isGeneratingPDF, isCustomRangeOpen, activeModal, canViewOrderStats]);

  // Derived data from API response
  const currencyCode = orderStats?.currency_code as string | undefined;
  const currencySymbol = orderStats?.currency_symbol as string | undefined;

  const storeAgeMonths = loyaltyStats?.store_age_months || 0;
  // ������� �������: ����� �� ��� �������� (�������� orderStats ������� loyaltyStats)
  // ��� ����� ���� ������� (yearly/monthly)� ������ ����� ����� ������ �������.
  const groupByYear = (loyaltyStats?.group_by_year === true) || (orderStats?.group_by_year === true);
  const groupByMonth = (loyaltyStats?.group_by_month === true) || (orderStats?.group_by_month === true);
  const isAllTimeYearly = groupByYear;
  const isAllTimeMonthly = groupByMonth;

  const isCustomSingleDay = period === 'custom' && !!customStartDate && !!customEndDate && customStartDate === customEndDate;
  // interval �����: ���� ��� ������� ������ �� ������ (����� ��� ������ �������).
  const interval: IntervalType = isCustomSingleDay
    ? 'hourly'
    : (groupByYear ? 'yearly'
      : (groupByMonth ? 'monthly'
        : (period === 'today' || period === 'yesterday' ? 'hourly' : getIntervalType(period))));
  
  const activeMeta: PeriodMeta = {
    sales: formatCurrencyValue(orderStats?.total_sales, currencyCode, currencySymbol),
    orders: orderStats?.period_orders?.toString() || '0',
    aov: formatCurrencyValue(orderStats?.aov, currencyCode, currencySymbol),
    profit: formatCurrencyValue(orderStats?.net_profit, currencyCode, currencySymbol),
    customers: loyaltyStats?.totals?.customers?.toString() || '0',
    growthRate: orderStats?.sales_growth > 0 ? `+${orderStats.sales_growth}%` : `${orderStats?.sales_growth || 0}%`,
    interval,
    compareLabel: periodLabels[period]?.compareLabel || '',
    label: periodLabels[period]?.label || '',
    devices: { mobile: 0, desktop: 0 }
  };

  const earnedMap = new Map<string, number>();
  const spentMap = new Map<string, number>();
  if (loyaltyStats?.loyalty_earned && Array.isArray(loyaltyStats.loyalty_earned)) {
    loyaltyStats.loyalty_earned.forEach((e: any) => {
      if (e && e.date && typeof e.value === 'number') {
        earnedMap.set(e.date, e.value);
      }
    });
  }
  if (loyaltyStats?.loyalty_spent && Array.isArray(loyaltyStats.loyalty_spent)) {
    loyaltyStats.loyalty_spent.forEach((e: any) => {
      if (e && e.date && typeof e.value === 'number') {
        spentMap.set(e.date, e.value);
      }
    });
  }

  const rawChartData: ChartPoint[] = (orderStats?.daily_sales || []).map((item: any, idx: number, arr: any[]) => {
    const currentSales = item.current || 0;
    const previousSales = item.previous || 0;
    const profit = item.profit || 0;
    
    // Calculate growth rate: ((current - previous) / previous) * 100
    let growth = 0;
    if (previousSales > 0) {
      growth = Math.round(((currentSales - previousSales) / previousSales) * 100);
    } else if (currentSales > 0) {
      growth = 100; // 100% growth if no previous sales but current exists
    }
    
    // Calculate previous period growth (comparing previous to the one before)
    let prevGrowth = 0;
    if (idx > 0 && arr[idx - 1]) {
      const prevPrev = arr[idx - 1].previous || 0;
      if (prevPrev > 0) {
        prevGrowth = Math.round(((previousSales - prevPrev) / prevPrev) * 100);
      }
    }
    
    // ����� �����: ������ (name) ����ѡ Tooltip (fullDate) ���� �� �����.
    let displayName = item.name;
    let fullDateStr = item.date;
    if (activeMeta.interval === 'daily_names' || activeMeta.interval === 'daily_numbers') {
      const d = item?.date ? new Date(item.date) : null;
      if (d && !Number.isNaN(d.getTime())) {
        displayName = d.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long' });
        fullDateStr = d.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long', year: 'numeric' });
      }
    } else if (activeMeta.interval === 'monthly' || isAllTimeMonthly) {
      const d = item?.date ? new Date(item.date) : null;
      if (d && !Number.isNaN(d.getTime())) {
        displayName = d.toLocaleDateString(uiDateLocale, { month: 'long' });
        fullDateStr = d.toLocaleDateString(uiDateLocale, { month: 'long', year: 'numeric' });
      }
    } else if (activeMeta.interval === 'yearly' || isAllTimeYearly) {
      const d = item?.date ? new Date(item.date) : null;
      if (d && !Number.isNaN(d.getTime())) {
        displayName = d.getFullYear().toString();
        fullDateStr = d.getFullYear().toString();
      }
    } else if (activeMeta.interval === 'hourly') {
      // ��� ��� ���� "00:00" ��� tooltip (����� �� ������/�������)
      const hhmm = hourLabelFromAny(item.name || item.date);
      displayName = hhmm ? hhmm : (item.name || item.date);
      fullDateStr = hhmm ? hhmm : String(item.name || item.date || '');
    }

    return {
      name: displayName,
      date: item.date,
      fullDate: fullDateStr,
      sales: currentSales,
      prevSales: previousSales,
      profit: profit,
      ordersCount: item.orders_count || 0,
      growth: growth,
      prevGrowth: prevGrowth,
      given: earnedMap.get(item.date) || 0,
      redeemed: spentMap.get(item.date) || 0
    };
  });

  const chartData: ChartPoint[] = isAllTimeYearly
    ? rawChartData.reduce((acc: ChartPoint[], curr: ChartPoint) => {
        const existing = acc.find(item => item.name === curr.name);
        if (existing) {
          existing.sales += curr.sales;
          existing.prevSales += curr.prevSales;
          existing.profit += curr.profit;
          existing.ordersCount += curr.ordersCount;
          existing.given += curr.given;
          existing.redeemed += curr.redeemed;
        } else {
          acc.push({ ...curr });
        }
        return acc;
      }, [])
    : rawChartData;

  const loyaltyEarnedSeries = Array.isArray(loyaltyStats?.loyalty_earned) ? loyaltyStats.loyalty_earned : [];
  const loyaltySpentSeries = Array.isArray(loyaltyStats?.loyalty_spent) ? loyaltyStats.loyalty_spent : [];

  const loyaltySpentMap = new Map<string, number>();
  loyaltySpentSeries.forEach((e: any) => {
    if (e && e.date && typeof e.value === 'number') {
      loyaltySpentMap.set(e.date, e.value);
    }
  });

  const loyaltyBaseSeries = loyaltyEarnedSeries.length ? loyaltyEarnedSeries : loyaltySpentSeries;
  const rawLoyaltyData = loyaltyBaseSeries.map((e: any) => {
    const d = String(e?.date || '');
    const dateObj = d ? new Date(d) : null;
    let label = d;
    let fullDate = d;
    if (activeMeta.interval === 'hourly') {
      const hhmm = hourLabelFromAny(d);
      label = hhmm ? hhmm : d;
      // ��� ���� �� Tooltip (����� �� ��������). ������ ������� ��� �� ����� CSV.
      fullDate = label;
    } else if (activeMeta.interval === 'daily_names' || activeMeta.interval === 'daily_numbers') {
      label = dateObj ? dateObj.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long' }) : '';
      fullDate = dateObj ? dateObj.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long', year: 'numeric' }) : d;
    } else if (activeMeta.interval === 'monthly' || isAllTimeMonthly) {
      label = dateObj ? dateObj.toLocaleDateString(uiDateLocale, { month: 'long' }) : '';
      fullDate = dateObj ? dateObj.toLocaleDateString(uiDateLocale, { month: 'long', year: 'numeric' }) : d;
    } else if (activeMeta.interval === 'yearly' || isAllTimeYearly) {
      label = dateObj ? dateObj.getFullYear().toString() : '';
      fullDate = label;
    }

    return {
      name: label,
      date: d,
      fullDate: fullDate,
      given: typeof e?.value === 'number' ? e.value : 0,
      redeemed: loyaltySpentMap.get(d) || 0
    };
  });

  const loyaltyChartData = (activeMeta.interval === 'monthly' || isAllTimeMonthly || isAllTimeYearly)
    ? rawLoyaltyData.reduce((acc: any[], curr: any) => {
        const existing = acc.find(item => item.name === curr.name);
        if (existing) {
          existing.given += curr.given;
          existing.redeemed += curr.redeemed;
          if (!existing.fullDate) existing.fullDate = curr.fullDate;
        } else {
          acc.push({ ...curr });
        }
        return acc;
      }, [])
    : rawLoyaltyData;

  const loyaltyEarnedTotal = loyaltyStats?.totals?.loyalty_points_earned || 0;
  const loyaltySpentTotal = loyaltyStats?.totals?.loyalty_points_spent || 0;

  // ── Customer growth — الحساب في محرك analytics_advanced (المرحلة 5.2ب) ──
  // المجاني يقرأ الأرقام الخام من /admin/stats ويسلّمها للمحرك، ويرسم ما يعود.
  // لا تجميع ولا نسب ولا صيغ هنا: محرك المدفوعة يملك ذلك كله.
  const [growthResult, setGrowthResult] = useState<AnalyticsGrowthResult | null>(null);

  useEffect(() => {
    // مقفل، أو المحرك لم يصل بعد: نبدأ من القيم البديلة بدل stale data.
    if (analyticsLocked || !analyticsEngineReady) {
      setGrowthResult(null);
      return;
    }
    let cancelled = false;
    requestCustomerGrowth({
      customers: (loyaltyStats?.customers_new || []) as AnalyticsSeriesPoint[],
      previous: (loyaltyStats?.customers_prev || []) as AnalyticsSeriesPoint[],
      totalsCustomers: loyaltyStats?.totals?.customers || 0,
      previousTotalsCustomers: loyaltyStats?.prev_totals?.customers || 0,
      interval,
      allTimeMonthly: isAllTimeMonthly,
      allTimeYearly: isAllTimeYearly,
      locale: uiDateLocale,
    }).then((result) => {
      if (!cancelled) setGrowthResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [analyticsLocked, analyticsEngineReady, period, customStartDate, customEndDate, interval, isAllTimeMonthly, isAllTimeYearly, uiDateLocale, loyaltyStats]);

  // سلسلة المحرك نفسها (فارغة بلا محرك) — التصدير والطباعة يقرآنها كما هي.
  const customersChartData: AnalyticsGrowthPoint[] = growthResult ? growthResult.series : [];
  const customersGrowthRate = growthResult ? growthResult.growthRate : 0;

  // يبقى في المجاني: قراءة خام يحتاجها صندوق الطباعة (سطر تقرير النمو)،
  // ولا علاقة له بالحساب المنقول.
  const totalCustomersNow = loyaltyStats?.totals?.customers || 0;

  // Top products from API
  const topProducts: ProductRecord[] = (orderStats?.top_products || []).map((p: any) => ({
    id: p.id,
    name: p.name,
    sku: p.sku || '',
    category: p.category || '',
    image: p.image || '',
    salesCount: p.total_qty || 0,
    totalSales: p.total_revenue || 0,
    netProfit: p.net_profit || 0,
    totalCost: p.total_cost || 0,
    hasCostData: !!p.has_cost_data
  }));

  const sortedTopProducts = [...topProducts].sort((a, b) =>
    productsSortMode === 'revenue'
      ? (b.totalSales || 0) - (a.totalSales || 0)
      : (b.salesCount || 0) - (a.salesCount || 0)
  );

  // Top customers from API
  const topCustomers: CustomerRecord[] = (orderStats?.top_customers || [])
    .map((c: any) => ({
      id: c.id,
      name: c.name || t('admin.statistics.not_available'),
      avatar: getInitialsAvatar(c.name),
      email: c.email || null,
      phone: c.phone || null,
      ordersCount: c.orders_count || 0,
      totalSpent: c.total_spent || 0,
      registeredDate: c.registered_date || null
    }))
    .sort((a: CustomerRecord, b: CustomerRecord) => (Number(b.totalSpent || 0) - Number(a.totalSpent || 0)));

  const topCategories: TopCategoryRecord[] = (orderStats?.top_categories || []).map((c: any) => ({
    id: c.id,
    name: c.name,
    unitsSold: c.units_sold || 0,
    ordersCount: c.orders_count || 0,
    revenue: c.revenue || 0
  }));

  const sortedTopCategories = [...topCategories].sort((a, b) =>
    categoriesSortMode === 'units'
      ? (b.unitsSold || 0) - (a.unitsSold || 0)
      : (b.revenue || 0) - (a.revenue || 0)
  );

  const isoDate = (v: unknown) => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  };

  function hourLabelFromAny(v: unknown) {
    const s = String(v ?? '').trim();
    if (!s) return '';
    const m = /T(\d{2}):(\d{2})/.exec(s);
    if (m) return `${m[1]}:${m[2]}`;
    const m2 = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (m2) return `${String(Number(m2[1])).padStart(2, '0')}:${m2[2]}`;
    return '';
  }

  function formatHourRangeLabel(v: unknown) {
    const s = String(v ?? '').trim();
    const m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (!m) return s;
    const h = Number(m[1]);
    const mm = m[2];
    const hh = String(h).padStart(2, '0');
    const nextHh = String((h + 1) % 24).padStart(2, '0');
    return `${hh}:${mm}-${nextHh}:${mm}`;
  }

  const getHourlyCsvLabel = (v: unknown) => {
    const hhmm = hourLabelFromAny(v);
    if (!hhmm) return '';
    return formatHourRangeLabel(hhmm);
  };

  const getSalesCsvDateLabel = (r: any) => {
    const name = String(r?.name ?? '').trim();
    if (/^\d{1,2}:\d{2}$/.test(name)) return formatHourRangeLabel(name);
    return isoDate(r?.date || r?.fullDate || r?.name);
  };

  const getGenericStatsCsvDateLabel = (r: any) => {
    const v = r?.date || r?.fullDate || r?.name;
    if (activeMeta.interval === 'hourly') {
      const out = getHourlyCsvLabel(v);
      return out || String(r?.name ?? '').trim();
    }
    return isoDate(v);
  };

  // ── Phase 4: free shell collects the snapshot, the paid engine generates the file ──

  /** Raw period token for filenames (never translated). */
  const exportPeriodToken = () => (period === 'custom' ? 'custom' : String(period));

  const currencySuffix = () => currencyCode || currencySymbol || '';

  const salesCsvTable = (withCurrency: boolean): ExportTable => ({
    columns: [
      { label: t('insights.date') },
      { label: t('admin.statistics.orders_count') },
      { label: withCurrency ? `${t('admin.statistics.sales')} (${currencySuffix()})` : t('admin.statistics.sales') },
      { label: withCurrency ? `${t('admin.statistics.net_profit')} (${currencySuffix()})` : t('admin.statistics.net_profit') },
    ],
    rows: chartData.map((r: any) => [getSalesCsvDateLabel(r), r.ordersCount || 0, r.sales || 0, r.profit || 0]),
  });

  const topProductsCsvTable = (withCurrency: boolean): ExportTable => ({
    columns: [
      { label: t('admin.statistics.product_id') },
      { label: t('common.product') },
      { label: 'SKU' },
      { label: t('glass.tickets.category') },
      { label: t('admin.statistics.sales') },
      { label: withCurrency ? `${t('admin.statistics.revenue')} (${currencySuffix()})` : t('admin.statistics.revenue') },
    ],
    rows: sortedTopProducts.map((p) => [p.id, p.name, p.sku || '', p.category || '-', p.salesCount, p.totalSales]),
  });

  const topCategoriesCsvTable = (withCurrency: boolean): ExportTable => ({
    columns: [
      { label: t('admin.statistics.category_id') },
      { label: t('admin.statistics.category_name') },
      { label: t('admin.statistics.sold_units') },
      { label: t('admin.statistics.total_orders') },
      { label: withCurrency ? `${t('admin.statistics.revenue')} (${currencySuffix()})` : t('admin.statistics.revenue') },
    ],
    rows: sortedTopCategories.map((c) => [c.id, c.name, c.unitsSold, c.ordersCount, c.revenue]),
  });

  const stockAlertsCsvTable = (withCurrency: boolean): ExportTable => ({
    columns: [
      { label: t('admin.statistics.product_id') },
      { label: t('admin.statistics.product_name') },
      { label: 'SKU' },
      { label: t('glass.tickets.category') },
      { label: withCurrency ? `${t('admin.statistics.current_price')} (${currencySuffix()})` : t('admin.statistics.current_price') },
      { label: t('admin.statistics.current_stock') },
      { label: t('admin.statistics.alert_threshold') },
      { label: t('admin.statistics.stock_status') },
    ],
    rows: stockAlerts.map((alert) => [
      alert.id,
      alert.name,
      alert.sku,
      alert.category,
      alert.price,
      alert.stock,
      alert.threshold || 10,
      alert.stock === 0 ? t('common.out_stock') : t('admin.statistics.low'),
    ]),
  });

  const customersGrowthCsvTable = (): ExportTable => ({
    columns: [{ label: t('insights.date') }, { label: t('admin.statistics.new_customers') }],
    rows: customersChartData.map((r: any) => [getGenericStatsCsvDateLabel(r), r.customers || 0]),
  });

  const topCustomersCsvTable = (withCurrency: boolean): ExportTable => ({
    columns: [
      { label: t('admin.customers.customer_id') },
      { label: t('admin.statistics.customer_name') },
      { label: t('common.email') },
      { label: t('common.phone'), text: true },
      { label: t('admin.statistics.orders_count') },
      { label: withCurrency ? `${t('admin.statistics.total_spent')} (${currencySuffix()})` : t('admin.statistics.total_spent') },
      { label: t('admin.customers.registration_date') },
    ],
    rows: topCustomers.map((c) => [
      c.id,
      c.name,
      c.email || '',
      c.phone || '',
      c.ordersCount,
      c.totalSpent,
      isoDate(c.registeredDate || ''),
    ]),
  });

  const loyaltyCsvTable = (): ExportTable => ({
    columns: [{ label: t('insights.date') }, { label: t('admin.statistics.points_given') }, { label: t('admin.statistics.points_redeemed') }],
    rows: loyaltyChartData.map((r: any) => [getGenericStatsCsvDateLabel(r), r.given || 0, r.redeemed || 0]),
  });

  // Download Sales CSV
  const downloadSalesCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'sales_report', period: exportPeriodToken(), table: salesCsvTable(false) });
  };

  // Download Top Products CSV
  const downloadTopProductsCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'top_products', period: exportPeriodToken(), table: topProductsCsvTable(false) });
  };

  const downloadTopCategoriesCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'top_categories', period: exportPeriodToken(), table: topCategoriesCsvTable(false) });
  };

  // Download Stock Status CSV
  const downloadStockStatusCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'stock_alerts', period: exportPeriodToken(), table: stockAlertsCsvTable(false) });
  };

  // Download Customer Growth CSV
  const downloadCustomersCSV = () => {
    if (analyticsLocked) return;
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'customers_growth', period: exportPeriodToken(), table: customersGrowthCsvTable() });
  };

  const downloadTopCustomersCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'top_customers', period: exportPeriodToken(), table: topCustomersCsvTable(false) });
  };

  // Download Loyalty CSV
  const downloadLoyaltyCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    void requestExport({ kind: 'csv', report: 'loyalty_points', period: exportPeriodToken(), table: loyaltyCsvTable() });
  };

  // Download all reports as one ZIP (the free side only decides WHICH parts are
  // allowed by the current permissions; the engine builds the archive).
  const downloadAllCSV = () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsCSVMenuOpen(false);
    const parts: Array<{ report: string; table: ExportTable }> = [];
    if (canViewRevenue) parts.push({ report: 'sales_report', table: salesCsvTable(true) });
    if (canViewOrdersStats) {
      parts.push({ report: 'top_products', table: topProductsCsvTable(true) });
      parts.push({ report: 'top_categories', table: topCategoriesCsvTable(true) });
      parts.push({ report: 'stock_alerts', table: stockAlertsCsvTable(true) });
    }
    if (canViewCustomers) {
      if (!analyticsLocked) parts.push({ report: 'customers_growth', table: customersGrowthCsvTable() });
      parts.push({ report: 'top_customers', table: topCustomersCsvTable(true) });
    }
    if (loyaltyVisible) parts.push({ report: 'loyalty_points', table: loyaltyCsvTable() });
    void requestExport({ kind: 'zip', report: 'dracodesk_reports', archive: 'dracodesk_reports', period: exportPeriodToken(), parts });
  };

  // ── Print report: the free side describes WHAT to show, the engine renders it ──

  const buildPrintDocument = (): PrintDocument => {
    const reportDate = new Date().toLocaleDateString(uiDateLocale, {
      year: 'numeric', month: 'long', day: 'numeric',
    });
    const periodLabel = periodLabels[period]?.label || period;

    const kpis: PrintKpi[] = [];
    if (canViewRevenue) {
      kpis.push({ label: t('admin.statistics.kpi_total_sales'), value: formatCurrencyValue(orderStats?.total_sales, currencyCode, currencySymbol), trend: orderStats?.sales_growth || 0 });
    }
    if (canViewOrdersStats) {
      kpis.push({ label: t('admin.statistics.kpi_orders_count'), value: String(activeMeta.orders), trend: orderStats?.orders_growth || 0 });
    }
    if (canViewRevenue) {
      kpis.push({ label: t('admin.statistics.kpi_aov'), value: formatCurrencyValue(orderStats?.aov, currencyCode, currencySymbol), trend: orderStats?.aov_growth || 0 });
      kpis.push({ label: t('admin.statistics.kpi_net_profit'), value: formatCurrencyValue(orderStats?.net_profit, currencyCode, currencySymbol), trend: orderStats?.profit_growth || 0 });
    }
    if (canViewCustomers && !analyticsLocked) {
      kpis.push({ label: t('admin.statistics.kpi_customers'), value: String(activeMeta.customers) });
    }

    const sections: PrintSection[] = [];

    if (canViewRevenue) {
      sections.push({
        kind: 'chart',
        title: t('admin.statistics.sales_performance'),
        chart: salesChartRef.current,
        table: {
          columns: [{ label: t('insights.date'), align: 'center' }, { label: t('admin.statistics.orders_count'), align: 'center' }, { label: t('admin.statistics.sales'), align: 'center' }, { label: t('admin.statistics.net_profit'), align: 'center' }],
          rows: chartData.map((d) => [d.name, formatCurrencyValue(d.sales, currencyCode, currencySymbol), d.ordersCount, formatCurrencyValue(d.profit, currencyCode, currencySymbol)]),
          headerColor: '#FF6B35',
        },
      });
    }

    if (loyaltyVisible) {
      sections.push({
        kind: 'chart',
        title: t('admin.statistics.loyalty_points_chart'),
        chart: loyaltyChartRef.current,
        tone: 'violet',
        statBoxes: [
          { label: t('admin.statistics.points_given'), value: (loyaltyEarnedTotal || 0).toLocaleString(), tone: 'violet' },
          { label: t('admin.statistics.points_redeemed'), value: (loyaltySpentTotal || 0).toLocaleString(), tone: 'rose' },
        ],
        table: {
          columns: [{ label: t('insights.date'), align: 'center' }, { label: t('admin.statistics.points_given'), align: 'center' }, { label: t('admin.statistics.points_redeemed'), align: 'center' }],
          rows: loyaltyChartData.map((d: any) => [d.name, (d.given || 0).toLocaleString(), (d.redeemed || 0).toLocaleString()]),
          headerColor: '#D6336C',
        },
      });
    }

    if (canViewOrdersStats) {
      sections.push({
        kind: 'columns',
        tables: [
          {
            title: t('admin.statistics.top_products'),
            columns: [{ label: t('common.product') }, { label: 'SKU', align: 'center' }, { label: t('glass.tickets.category'), align: 'center' }, { label: t('admin.statistics.sales'), align: 'center' }, { label: t('admin.statistics.revenue'), align: 'left' }],
            rows: sortedTopProducts.map((p) => [
              p.name,
              p.sku || '-',
              p.category || '-',
              { value: p.salesCount, style: { color: '#D94E1F', bold: true } },
              { value: formatCurrencyValue(p.totalSales, currencyCode, currencySymbol), style: { color: '#2E9E5B', bold: true } },
            ]),
            headerColor: '#FF6B35',
          },
          {
            title: t('admin.statistics.top_categories'),
            columns: [{ label: t('glass.tickets.category') }, { label: t('admin.statistics.orders_count'), align: 'center' }, { label: categoriesSortMode === 'units' ? t('admin.statistics.sold_units') : t('admin.statistics.revenue'), align: 'left' }],
            rows: sortedTopCategories.slice(0, 5).map((cat) => [
              cat.name,
              cat.ordersCount,
              categoriesSortMode === 'units' ? (cat.unitsSold || 0) : formatCurrencyValue(cat.revenue, currencyCode, currencySymbol),
            ]),
            headerColor: '#FF6B35',
          },
        ],
      });
    }

    if (canViewCustomers) {
      sections.push({
        kind: 'table',
        title: t('admin.statistics.top_customers'),
        table: {
          columns: [
            { label: t('admin.statistics.customer_name') },
            { label: t('common.email'), align: 'center' },
            { label: t('common.phone'), align: 'center' },
            { label: t('admin.statistics.orders_count'), align: 'center' },
            { label: t('admin.statistics.total_spent'), align: 'center' },
            { label: t('admin.customers.registration_date'), align: 'center' },
          ],
          rows: topCustomers.map((c) => [
            c.name,
            c.email || '-',
            c.phone || '-',
            c.ordersCount,
            { value: formatCurrencyValue(c.totalSpent, currencyCode, currencySymbol), style: { color: '#2E9E5B', bold: true } },
            c.registeredDate ? isoDate(c.registeredDate) : '-',
          ]),
          headerColor: '#FF6B35',
          emptyText: t('admin.statistics.no_data'),
        },
      });
    }

    if (canViewCustomers && !analyticsLocked) {
      sections.push({
        kind: 'chart',
        title: t('admin.statistics.customer_growth'),
        tone: 'emerald',
        chart: customersChartRef.current,
        statBoxes: [
          { label: t('admin.statistics.new_customers_in') + ' ' + periodLabel, value: `${totalCustomersNow} ${t('admin.nav.customers')}` },
          { label: t('admin.statistics.growth'), value: `${customersGrowthRate}%`, tone: customersGrowthRate >= 0 ? 'emerald' : 'rose' },
        ],
        table: {
          columns: [{ label: t('insights.date'), align: 'center' }, { label: t('admin.statistics.new_customers'), align: 'center' }],
          rows: customersChartData.map((d: any) => [d.name, d.customers]),
          headerColor: '#2E9E5B',
        },
      });
    }

    if (canViewOrdersStats && stockAlerts.length > 0) {
      sections.push({
        kind: 'highlight',
        title: t('admin.statistics.stock_alerts'),
        subtitle: t('admin.statistics.products_need_restocking'),
        tone: 'rose',
        table: {
          columns: [
            { label: t('admin.statistics.product_id'), align: 'center' },
            { label: t('admin.statistics.product_name') },
            { label: 'SKU', align: 'center' },
            { label: t('glass.tickets.category'), align: 'center' },
            { label: t('admin.statistics.current_price'), align: 'center' },
            { label: t('admin.statistics.current_stock'), align: 'center' },
            { label: t('admin.statistics.alert_threshold'), align: 'center' },
            { label: t('admin.statistics.stock_status'), align: 'center' },
          ],
          rows: stockAlerts.map((item) => [
            item.id,
            item.name,
            item.sku || '-',
            item.category,
            formatCurrencyValue(Number(item.price || 0), currencyCode, currencySymbol),
            { value: Number(item.stock ?? 0), style: { color: Number(item.stock ?? 0) === 0 ? '#D6336C' : '#B98A00', bold: true } },
            Number(item.threshold ?? 10),
            {
              value: Number(item.stock ?? 0) === 0 ? t('common.out_stock') : t('admin.statistics.low'),
              style: Number(item.stock ?? 0) === 0
                ? { pill: true, color: '#ffffff', background: '#D6336C' }
                : { pill: true, color: '#1C1815', background: '#F5B700' },
            },
          ]),
          headerColor: '#dc2626',
        },
      });
    }

    return {
      theme: 'editorial',
      title: t('admin.statistics.reports_analytics'),
      subtitle: `${t('admin.statistics.selected_period')}: ${periodLabel} | ${t('admin.statistics.report_date')}: ${reportDate}`,
      direction: isArabicUi ? 'rtl' : 'ltr',
      lang: getUiLang(),
      locale: uiDateLocale,
      kpis,
      sections,
      footer: `${t('admin.statistics.report_generated_dracodesk')} | ${new Date().toLocaleString(uiDateLocale)}`,
    };
  };

  // Download PDF handler
  const downloadPDF = async () => {
    if (!canDownloadReports || exportReportsLocked || !exportEngineReady) return;
    setIsDownloadOpen(false);
    setIsGeneratingPDF(true);
    try {
      await requestExport({ kind: 'print', report: 'reports_analytics', period: exportPeriodToken(), print: buildPrintDocument() });
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Device chart data.
  const deviceChartData = [
    { name: t('admin.statistics.mobile'), value: activeMeta.devices?.mobile || 0, color: '#6366f1' },
    { name: t('admin.statistics.desktop'), value: activeMeta.devices?.desktop || 0, color: '#94a3b8' }
  ];

  // KPI cards - filtered by granular permissions
  const allKpis = [
    canViewRevenue && { id: 'sales', title: t('admin.statistics.kpi_total_sales'), value: activeMeta.sales, icon: DollarSign, color: "indigo", desc: t('admin.statistics.kpi_total_sales_desc'), warning: false, warningTooltip: '', growth: orderStats?.sales_growth ?? 0, wide: true },
    canViewRevenue && { id: 'profit', title: t('admin.statistics.kpi_net_profit'), value: activeMeta.profit, icon: TrendingUp, color: "amber", desc: t('admin.statistics.kpi_net_profit_desc'), warning: !orderStats?.has_cost_data, warningTooltip: t('admin.statistics.net_profit_accurate_when_product_costs'), growth: orderStats?.profit_growth ?? 0, wide: true },
    canViewOrdersStats && { id: 'orders', title: t('admin.statistics.kpi_orders_count'), value: activeMeta.orders, icon: ShoppingBag, color: "emerald", desc: t('admin.statistics.kpi_orders_count_desc'), warning: false, warningTooltip: '', growth: orderStats?.orders_growth ?? 0, wide: false },
    canViewRevenue && { id: 'aov', title: t('admin.statistics.kpi_aov'), value: activeMeta.aov, icon: Target, color: "blue", desc: t('admin.statistics.kpi_aov_desc'), warning: false, warningTooltip: '', growth: orderStats?.aov_growth ?? 0, wide: false },
    canViewCustomers && { id: 'customers', title: t('admin.statistics.kpi_customers'), value: activeMeta.customers, icon: Users, color: "purple", desc: t('admin.statistics.kpi_customers_desc'), warning: false, warningTooltip: '', growth: 0, wide: false, locked: analyticsLocked },
  ];
  const kpis = allKpis.filter(Boolean) as Array<{ id: string; title: string; value: string; icon: any; color: string; desc: string; warning: boolean; warningTooltip: string; growth: number; wide: boolean; locked?: boolean }>;
  const wideKpis = kpis.filter(k => k.wide);
  const narrowKpis = kpis.filter(k => !k.wide);

  const kpiTone: Record<string, string> = {
    sales: 't1',
    profit: 't2',
    orders: 't3',
    aov: 't4',
    customers: 't5',
  };

  const repPeriods: Array<{ id: FilterPeriod; label: string }> = [
    { id: 'today', label: periodLabels.today.label },
    { id: 'yesterday', label: periodLabels.yesterday.label },
    { id: 'last_7_days', label: periodLabels.last_7_days.label },
    { id: 'this_month', label: periodLabels.this_month.label },
    { id: 'last_month', label: periodLabels.last_month.label },
    { id: 'this_year', label: periodLabels.this_year.label },
    { id: 'all_time', label: periodLabels.all_time.label },
    { id: 'custom', label: periodLabels.custom.label },
  ];

  const salesChartTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const dataPoint = payload[0]?.payload;
    const hasGrowth = dataPoint?.prevSales > 0 || dataPoint?.growth !== 0;
    const displayLabel = (dataPoint?.fullDate || label) as string;
    return (
      <div className="dd-rep-tipbox">
        <div className="ttl">{displayLabel}</div>
        <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.sales')}</span><span style={{ color: '#D94E1F' }}>{formatCurrencyValue(dataPoint?.sales, currencyCode, currencySymbol)}</span></div>
        <div className="dd-rep-tiprow"><span className="k">{t('common.orders')}</span><span>{dataPoint?.ordersCount || 0} {t('common.orders')}</span></div>
        <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.net_profit')}</span><span style={{ color: '#2E9E5B' }}>{formatCurrencyValue(dataPoint?.profit, currencyCode, currencySymbol)}</span></div>
        {compareSales && dataPoint?.prevSales > 0 && (
          <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.compared_to')} {activeMeta.compareLabel}</span><span style={{ color: '#837A70' }}>{formatCurrencyValue(dataPoint?.prevSales, currencyCode, currencySymbol)}</span></div>
        )}
        {hasGrowth && (
          <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.growth')}</span><span style={{ color: dataPoint?.growth >= 0 ? '#2E9E5B' : '#D6336C' }}>{dataPoint?.growth >= 0 ? '+' : ''}{dataPoint?.growth}%</span></div>
        )}
      </div>
    );
  };

  const loyaltyChartTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0]?.payload;
    return (
      <div className="dd-rep-tipbox">
        <div className="ttl">{data?.fullDate || data?.name}</div>
        <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.points_given')}</span><span style={{ color: '#1C1815' }}>{data?.given || 0}</span></div>
        <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.points_redeemed')}</span><span style={{ color: '#D6336C' }}>{data?.redeemed || 0}</span></div>
      </div>
    );
  };

  const customersChartTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const dataPoint = payload[0]?.payload;
    return (
      <div className="dd-rep-tipbox">
        <div className="ttl">{dataPoint?.fullDate || dataPoint?.date}</div>
        <div className="dd-rep-tiprow"><span className="k">{t('admin.nav.customers')}</span><span style={{ color: '#B98A00' }}>{dataPoint?.customers} {t('admin.nav.customers')}</span></div>
        {dataPoint?.growth !== 0 && (
          <div className="dd-rep-tiprow"><span className="k">{t('admin.statistics.growth')}</span><span style={{ color: dataPoint?.growth >= 0 ? '#2E9E5B' : '#D6336C' }}>{dataPoint?.growth >= 0 ? '+' : ''}{dataPoint?.growth}%</span></div>
        )}
      </div>
    );
  };

  const ChartToggle = ({ active, onToggle, label }: any) => (
    <button onClick={onToggle} className={`dd-rep-switch dd-border ${active ? 'is-on' : ''}`}>
      <span className="dd-rep-knob" />
      {label}
    </button>
  );

  const ModalHeader = ({ title, icon: Icon }: any) => (
    <div className="dd-rep-modal-h">
      <div className="dd-flex dd-items-center dd-gap-4 dd-min-w-0">
        <div className="dd-rep-modal-ic"><Icon size={22} /></div>
        <div className="dd-min-w-0">
          <h2 className="dd-rep-modal-title dd-truncate">{title}</h2>
          <p className="dd-rep-mono dd-rep-modal-sub">{t('admin.statistics.detailed_performance_overview')}</p>
        </div>
      </div>
      <button onClick={() => setActiveModal(null)} className="dd-rep-xbtn" aria-label={t('common.close')}><X size={22} /></button>
    </div>
  );

  const salesGrowthValue = orderStats?.sales_growth || 0;

  return (
    <div className="dd-rep-root dd-min-h-screen dd-p-6 lg:dd-p-10 dd-pb-24" dir={uiDir}>

      <header className="dd-rep-header">
        <div>
          <h1 className="dd-rep-h1">{t('admin.statistics.reports')} <span className="dd-rep-serif">{t('admin.statistics.and_analytics')}</span></h1>
          <p className="dd-rep-sub">{t('admin.statistics.overview_for')} <b>{activeMeta.label}</b> — {t('admin.statistics.sales')} • {t('admin.statistics.net_profit')} • {t('admin.statistics.orders_count')} • {t('admin.statistics.average_order_value')} • {t('admin.nav.customers')}</p>
        </div>
        <div className="dd-rep-actions">
          <button
            onClick={() => refreshAllData({ silent: false })}
            disabled={isRefreshing}
            className="dd-rep-btn dd-border"
            title={t('admin.customers.refresh_data')}
          >
            <RefreshCw size={16} className={isRefreshing ? 'dd-rep-spin' : ''} />
            {t('common.refresh')}
          </button>
          {canDownloadReports && !exportReportsLocked && (
            <div className="dd-rep-drop">
              <button
                className="dd-rep-btn is-dark dd-border"
                onClick={() => { setIsDownloadOpen(!isDownloadOpen); setIsCSVMenuOpen(false); }}
                disabled={isGeneratingPDF}
              >
                {isGeneratingPDF ? <RefreshCw size={16} className="dd-rep-spin" /> : <Download size={16} />}
                {isGeneratingPDF ? t('admin.customers.preparing_report') : t('admin.customers.download_report')}
                {!isGeneratingPDF && <ChevronDown size={15} className={`dd-transition-transform dd-duration-300 ${isDownloadOpen ? 'dd-rotate-180' : ''}`} />}
              </button>
              {isDownloadOpen && (
                <>
                  <div className="dd-fixed dd-inset-0 dd-z-40" onClick={() => setIsDownloadOpen(false)}></div>
                  <div className="dd-rep-menu">
                    <div className="dd-rep-menu-inner">
                      <div className="dd-rep-menu-lbl">{t('admin.statistics.export_reports')}</div>
                      <button className="dd-rep-menuitem" onClick={downloadPDF}>
                        <span className="dd-rep-mic"><FileText size={17} /></span>
                        <span><b>{t('admin.customers.pdf_report')}</b><small>{t('admin.statistics.print_formal_view')}</small></span>
                      </button>
                      <button className="dd-rep-menuitem" onClick={() => setIsCSVMenuOpen(!isCSVMenuOpen)}>
                        <span className="dd-rep-mic"><FileSpreadsheet size={17} /></span>
                        <span className="dd-flex-1"><b>{t('admin.customers.csv_reports')}</b><small>{t('admin.statistics.download_csv_reports')}</small></span>
                        <ChevronDown size={15} className={`dd-transition-transform ${isCSVMenuOpen ? 'dd-rotate-180' : ''}`} />
                      </button>
                      {isCSVMenuOpen && (
                        <div>
                          {canViewRevenue && <button className="dd-rep-menuitem" onClick={downloadSalesCSV}><span className="dd-rep-mic"><DollarSign size={15} /></span>{t('admin.statistics.sales_report_csv')}</button>}
                          {canViewOrdersStats && <button className="dd-rep-menuitem" onClick={downloadTopProductsCSV}><span className="dd-rep-mic"><Package size={15} /></span>{t('admin.statistics.top_products_csv')}</button>}
                          {canViewOrdersStats && <button className="dd-rep-menuitem" onClick={downloadTopCategoriesCSV}><span className="dd-rep-mic"><Layers size={15} /></span>{t('admin.statistics.top_categories_csv')}</button>}
                          {canViewOrdersStats && <button className="dd-rep-menuitem" onClick={downloadStockStatusCSV}><span className="dd-rep-mic"><AlertOctagon size={15} /></span>{t('admin.statistics.stock_alerts_csv')}</button>}
                          {canViewCustomers && !analyticsLocked && <button className="dd-rep-menuitem" onClick={downloadCustomersCSV}><span className="dd-rep-mic"><Users size={15} /></span>{t('admin.statistics.customers_csv')}</button>}
                          {canViewCustomers && <button className="dd-rep-menuitem" onClick={downloadTopCustomersCSV}><span className="dd-rep-mic"><Crown size={15} /></span>{t('admin.statistics.top_customers_csv')}</button>}
                          {loyaltyVisible && <button className="dd-rep-menuitem" onClick={downloadLoyaltyCSV}><span className="dd-rep-mic"><Gift size={15} /></span>{t('admin.statistics.loyalty_csv')}</button>}
                          <div className="dd-rep-menusep" />
                          <button className="dd-rep-menuitem dd-rep-allbtn" onClick={downloadAllCSV}><span className="dd-rep-mic"><Download size={15} /></span>{t('admin.statistics.download_all_reports_zip')}</button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
          {canDownloadReports && exportReportsLocked && (
            <ProLockCard
              className="dd-rep-pro-card"
              title={t('admin.customers.download_report', 'Download report')}
              hint={t('admin.statistics.export_pro_hint', 'Export is a Pro feature')}
            />
          )}
        </div>
      </header>

      <div className="dd-rep-filter">
        <div className="dd-rep-pills">
          {repPeriods.map((p) => (
            <button
              key={p.id}
              className={`dd-rep-pill dd-border ${period === p.id ? 'is-on' : ''}`}
              onClick={() => {
                if (p.id === 'custom') {
                  setIsCustomRangeOpen(true);
                } else {
                  onPeriodChange(p.id);
                }
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="dd-rep-dates">
          <span className="dd-rep-mono">{t('admin.statistics.selected_period')}</span>
          <b>
            {period === 'custom' && customStartDate && customEndDate
              ? `${customStartDate} ← ${customEndDate}`
              : activeMeta.label}
          </b>
        </div>
      </div>

      <div className="dd-rep-hero">
        <div className="dd-rep-hero-main">
          <div className="dd-rep-hero-lbl">★ {t('admin.statistics.total_sales')} — {t('admin.statistics.selected_period')}</div>
          <div className="dd-rep-hero-big dd-rep-num">{activeMeta.sales}</div>
          {period !== 'all_time' ? (
            <span className={`dd-rep-hero-pill ${salesGrowthValue >= 0 ? '' : 'is-dn'}`}>
              <TrendingUp size={14} className={salesGrowthValue >= 0 ? '' : 'dd-rotate-180'} />
              <b>{salesGrowthValue >= 0 ? '+' : ''}{salesGrowthValue}%</b>
              &nbsp;{t('admin.statistics.compared_to')} {activeMeta.compareLabel}
            </span>
          ) : (
            <span className="dd-rep-hero-pill">{t('admin.coupons.all_time')}</span>
          )}
        </div>
        <div className="dd-rep-hero-side">
          <div className="dd-rep-hperiod">
            <div className="dd-rep-mono dd-rep-eyebrow">{t('admin.statistics.selected_period')}</div>
            <div className="dd-rep-hperiod-v">{activeMeta.label}</div>
            <div className="dd-rep-hperiod-d">{t('admin.statistics.overview_for')} {activeMeta.label}</div>
          </div>
          <div className="dd-rep-hslot"><span>{t('admin.statistics.orders_profit_aov')}</span><b>{t('admin.statistics.cards_below')} ↓</b></div>
        </div>
      </div>

      <div className="dd-rep-sec">
        <span className="dd-rep-sec-n">01</span>
        <h2 className="dd-rep-sec-title">{t('admin.statistics.key_indicators')}</h2>
        <span className="dd-rep-sec-line"></span>
          <small className="dd-rep-sec-small">{t('admin.statistics.total_sales_profit_orders_aov_customers')}</small>
      </div>

      {loading ? (
        <div className="dd-rep-kpis">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={`skel-${i}`} className={`dd-rep-skel ${i <= 2 ? 'dd-rep-kpi is-wide' : 'dd-rep-kpi is-narrow'}`} style={{ border: '1px solid var(--clr-line)' }}>
              <i></i><i></i><i></i>
            </div>
          ))}
        </div>
      ) : (
        <div className="dd-rep-kpis">
          {kpis.map((kpi) => {
            const isPositive = kpi.growth >= 0;

            // The Customers KPI is read from the same gated aggregate as the
            // Customer growth chart. When analytics_advanced is locked the
            // endpoint returns no `totals`, so rendering "0" would be a false
            // claim. Show an explicit Pro-locked card instead.
            if (kpi.locked) {
              return (
                <div key={kpi.id} className={`dd-rep-kpi is-pro-mini ${kpi.wide ? 'is-wide' : 'is-narrow'}`}>
                  <div className="dd-rep-kpi-top">
                    <h3 className="dd-rep-kpi-title">
                      {kpi.title}
                      <ProBadge />
                    </h3>
                    <div className="dd-rep-kpi-ic"><kpi.icon size={18} /></div>
                  </div>
                  <p className="dd-rep-pro-mini-desc">
                    {t('admin.statistics.kpi_customers_pro', 'Customer counts and growth are part of Pro analytics.')}
                  </p>
                  <a
                    className="dd-rep-pro-mini-cta"
                    href={getProUpgradeUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('common.unlock_with_pro', 'Unlock with Pro')}
                  </a>
                </div>
              );
            }

            return (
              <div key={kpi.id} className={`dd-rep-kpi ${kpi.wide ? 'is-wide' : 'is-narrow'} ${kpiTone[kpi.id] || 't1'}`}>
                <div className="dd-rep-kpi-top">
                  <h3 className="dd-rep-kpi-title">{kpi.title}</h3>
                  <div className="dd-rep-kpi-ic"><kpi.icon size={18} /></div>
                </div>
                <div className="dd-rep-kpi-val dd-rep-num" title={kpi.value}>{kpi.value}</div>
                <div className="dd-rep-kpi-foot">
                  <span className={`dd-rep-growth ${isPositive ? 'is-up' : 'is-dn'}`}>
                    <TrendingUp size={12} className={isPositive ? '' : 'dd-rotate-180'} />
                    {isPositive ? '+' : ''}{kpi.growth}%
                  </span>
                  <div className="dd-rep-info">
                    <button type="button" onMouseEnter={() => setActiveTooltip(kpi.id)} onMouseLeave={() => setActiveTooltip(null)} className={`dd-rep-infobtn ${kpi.warning ? 'is-warn' : ''}`}>
                      {kpi.warning ? <AlertTriangle size={15} /> : <Info size={15} />}
                    </button>
                    {activeTooltip === kpi.id && (
                      <div className="dd-rep-tip">
                        {kpi.warning && kpi.warningTooltip ? kpi.warningTooltip : kpi.desc}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="dd-rep-sec">
        <span className="dd-rep-sec-n">02</span>
        <h2 className="dd-rep-sec-title">{t('admin.statistics.sales_performance')}</h2>
        <span className="dd-rep-sec-line"></span>
        <small className="dd-rep-sec-small">{t('admin.statistics.sales')} • {t('admin.statistics.net_profit')} • {t('admin.statistics.compared_to')} {activeMeta.compareLabel}</small>
      </div>

      <div className="dd-rep-stack">
        {canViewRevenue && (
          <div className="dd-rep-card">
            <div className="dd-rep-card-h">
              <div>
                <div className="dd-rep-mono dd-rep-eyebrow">{t('admin.statistics.sales_performance')}</div>
                <h3 className="dd-rep-card-title"><DollarSign size={18} /> {t('admin.statistics.sales_performance')}</h3>
                <p className="dd-rep-card-sub">{t('admin.statistics.track_sales_orders_profit_period')} {activeMeta.interval === 'hourly' ? t('admin.customers.hour') : activeMeta.interval === 'monthly' ? t('admin.statistics.of_month') : t('admin.customers.day')}</p>
              </div>
              <div className="dd-rep-tools">
                {period !== 'all_time' && <ChartToggle active={compareSales} onToggle={() => { const v = !compareSales; setCompareSales(v); localStorage.setItem('dracodesk_compare_sales', String(v)); }} label={`${t('admin.statistics.compared_to')} ${activeMeta.compareLabel}`} />}
                {(() => {
                  const pos = salesGrowthValue >= 0;
                  return (
                    <span className={`dd-rep-growth ${pos ? 'is-up' : 'is-dn'}`}>
                      <TrendingUp size={13} className={pos ? '' : 'dd-rotate-180'} />
                      {pos ? t('common.increase') : t('common.decrease')} {pos ? '+' : ''}{salesGrowthValue}%
                    </span>
                  );
                })()}
              </div>
            </div>
            <div className="dd-rep-legend">
              <span><i style={{ background: '#FF6B35' }}></i>{t('admin.statistics.sales')}</span>
              <span><i style={{ background: '#2E9E5B' }}></i>{t('admin.statistics.net_profit')}</span>
              {compareSales && period !== 'all_time' && <span><i className="is-dash"></i>{activeMeta.compareLabel}</span>}
            </div>
            <div className="dd-rep-chart">
              <div ref={salesChartRef} style={{ width: '100%', height: 440 }}>
                <ResponsiveContainer width="100%" height="100%">
                  {(activeMeta.interval === 'hourly' || isAllTimeYearly) ? (
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 40 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE5D0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} dy={15} interval={'preserveStartEnd'} minTickGap={20} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} />
                      <Tooltip cursor={{ fill: 'rgba(28,24,21,0.04)' }} content={salesChartTooltip} />
                      <Bar dataKey="sales" fill="#FF6B35" radius={[6, 6, 0, 0]} barSize={22} name={t('admin.statistics.sales')} />
                      {activeMeta.interval === 'hourly' && <Bar dataKey="profit" fill="#2E9E5B" radius={[6, 6, 0, 0]} barSize={22} name={t('admin.statistics.net_profit')} />}
                      {compareSales && period !== 'all_time' && <Bar dataKey="prevSales" fill="#D9CDB0" radius={[6, 6, 0, 0]} barSize={22} name={activeMeta.compareLabel} />}
                    </BarChart>
                  ) : (
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 40 }}>
                      <defs>
                        <linearGradient id="clRepColorSales" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#FF6B35" stopOpacity={0.28} /><stop offset="95%" stopColor="#FF6B35" stopOpacity={0} /></linearGradient>
                        <linearGradient id="clRepColorProfit" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#2E9E5B" stopOpacity={0.16} /><stop offset="95%" stopColor="#2E9E5B" stopOpacity={0} /></linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE5D0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} dy={15} interval={activeMeta.interval === 'monthly' ? 0 : 'preserveStartEnd'} minTickGap={activeMeta.interval === 'monthly' ? 10 : 50} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} />
                      <Tooltip content={salesChartTooltip} />
                      <Area type="monotone" dataKey="sales" stroke="#FF6B35" strokeWidth={4} fill="url(#clRepColorSales)" animationDuration={1000} name={t('admin.statistics.sales')} />
                      <Area type="monotone" dataKey="profit" stroke="#2E9E5B" strokeWidth={2} fill="url(#clRepColorProfit)" animationDuration={1000} name={t('admin.statistics.net_profit')} />
                      {compareSales && period !== 'all_time' && <Area type="monotone" dataKey="prevSales" stroke="#1C1815" strokeOpacity={0.45} strokeWidth={2} fill="transparent" strokeDasharray="5 5" animationDuration={1000} name={activeMeta.compareLabel} />}
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {loyaltyVisible && (
          <div className="dd-rep-card">
            <div className="dd-rep-card-h">
              <div>
                <div className="dd-rep-mono" style={{ color: 'var(--clr-mint)' }}>{t('common.loyalty')}</div>
                <h3 className="dd-rep-card-title"><Gift size={18} /> {t('admin.statistics.loyalty_points_chart')}</h3>
                <p className="dd-rep-card-sub">{t('admin.statistics.points_given')} / {t('admin.statistics.points_redeemed')}</p>
              </div>
              <div className="dd-rep-tools">
                <span className="dd-rep-growth is-up"><TrendingUp size={13} />+{(loyaltyEarnedTotal || 0).toLocaleString()}</span>
                <span className="dd-rep-growth is-dn"><TrendingUp size={13} className="dd-rotate-180" />{-(loyaltySpentTotal || 0)}</span>
              </div>
            </div>
            <div className="dd-rep-legend">
              <span><i style={{ background: '#1C1815' }}></i>{t('admin.statistics.points_given')} — {(loyaltyEarnedTotal || 0).toLocaleString()}</span>
              <span><i style={{ background: '#D6336C' }}></i>{t('admin.statistics.points_redeemed')} — {(loyaltySpentTotal || 0).toLocaleString()}</span>
            </div>
            <div className="dd-rep-chart">
              <div ref={loyaltyChartRef} style={{ width: '100%', height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loyaltyChartData} barGap={8} margin={{ bottom: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE5D0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} dy={10} interval={(isAllTimeYearly || activeMeta.interval === 'hourly' || activeMeta.interval === 'monthly' || isAllTimeMonthly) ? (activeMeta.interval === 'hourly' ? 'preserveStartEnd' : 0) : 'preserveStartEnd'} minTickGap={(isAllTimeYearly || activeMeta.interval === 'hourly') ? 20 : ((activeMeta.interval === 'monthly' || isAllTimeMonthly) ? 10 : 50)} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} />
                    <Tooltip cursor={{ fill: 'rgba(28,24,21,0.04)' }} content={loyaltyChartTooltip} />
                    <Bar dataKey="given" fill="#1C1815" radius={[4, 4, 0, 0]} barSize={(isAllTimeYearly || activeMeta.interval === 'hourly') ? 20 : (activeMeta.interval === 'daily_numbers' ? 8 : 15)} name={t('admin.statistics.points_given')} />
                    <Bar dataKey="redeemed" fill="#D6336C" radius={[4, 4, 0, 0]} barSize={(isAllTimeYearly || activeMeta.interval === 'hourly') ? 20 : (activeMeta.interval === 'daily_numbers' ? 8 : 15)} name={t('admin.statistics.points_redeemed')} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {canViewCustomers && (analyticsLocked ? (
          <ProShowcase
            compact
            className="dd-rep-lockedwrap"
            eyebrow="DRACODESK PRO"
            title={t('admin.statistics.customer_growth_locked_title', 'Customer growth is available in Pro')}
            desc={t('admin.statistics.customer_growth_locked_desc', 'Unlock new-customer trends, growth rate, and comparison data for the selected period.')}
            features={[
              { icon: Users, title: t('admin.statistics.new_customers', 'New customers'), desc: '' },
              { icon: TrendingUp, title: t('admin.statistics.growth', 'Growth rate'), desc: '' },
            ]}
            note={t('common.pro_install_note', 'The full controls appear here automatically once the Pro add-on is installed and licensed.')}
            art="analytics"
          />
        ) : (
            <div className="dd-rep-card">
              <div className="dd-rep-card-h">
                <div>
                  <div className="dd-rep-mono dd-rep-eyebrow">{t('admin.statistics.growth')}</div>
                  <h3 className="dd-rep-card-title"><Users size={18} /> {t('admin.statistics.customer_growth')}</h3>
                  <p className="dd-rep-card-sub">{t('admin.statistics.new_customers_in')} {activeMeta.label}</p>
                </div>
                <div className="dd-rep-tools">
                  {period !== 'all_time' && !analyticsLocked && (
                    <ChartToggle
                      active={compareCustomers}
                      onToggle={() => { const v = !compareCustomers; setCompareCustomers(v); localStorage.setItem('dracodesk_compare_customers', String(v)); }}
                      label={`${t('admin.statistics.compared_to')} ${activeMeta.compareLabel}`}
                    />
                  )}
                  {analyticsLocked ? (
                    <span className="dd-rep-growth">—</span>
                  ) : (
                    <span className={`dd-rep-growth ${customersGrowthRate >= 0 ? 'is-up' : 'is-dn'}`}>
                      <TrendingUp size={13} className={customersGrowthRate >= 0 ? '' : 'dd-rotate-180'} />
                      {customersGrowthRate >= 0 ? t('common.increase') : t('common.decrease')} {customersGrowthRate >= 0 ? '+' : ''}{customersGrowthRate}%
                    </span>
                  )}
                </div>
              </div>
              <div className="dd-rep-legend">
                <span><i style={{ background: '#F5B700' }}></i>{t('admin.statistics.new_customers')}</span>
                {compareCustomers && period !== 'all_time' && <span><i className="is-dash"></i>{activeMeta.compareLabel}</span>}
              </div>
              <div className="dd-rep-chart">
                <div ref={customersChartRef} style={{ width: '100%', height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {(isAllTimeYearly || activeMeta.interval === 'hourly') ? (
                      <BarChart data={customersChartData} margin={{ top: 10, right: 10, left: -20, bottom: 30 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE5D0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} dy={10} interval={'preserveStartEnd'} minTickGap={20} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} />
                        <Tooltip cursor={{ fill: 'rgba(28,24,21,0.04)' }} content={customersChartTooltip} />
                        <Bar dataKey="customers" fill="#F5B700" radius={[4, 4, 0, 0]} barSize={20} name={t('admin.nav.customers')} />
                      </BarChart>
                    ) : (
                      <AreaChart data={customersChartData} margin={{ top: 10, right: 10, left: -20, bottom: 30 }}>
                        <defs>
                          <linearGradient id="clRepColorCustomers" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#F5B700" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#F5B700" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE5D0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} dy={10} interval={activeMeta.interval === 'monthly' || isAllTimeMonthly ? 0 : 'preserveStartEnd'} minTickGap={activeMeta.interval === 'monthly' || isAllTimeMonthly ? 10 : 50} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#837A70', fontSize: 11, fontWeight: 700 }} />
                        <Tooltip content={customersChartTooltip} />
                        <Area type="monotone" dataKey="customers" stroke="#E0A100" strokeWidth={3} fill="url(#clRepColorCustomers)" animationDuration={1000} name={t('admin.nav.customers')} dot={{ r: 3, fill: '#E0A100', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 5, fill: '#E0A100', strokeWidth: 2, stroke: '#fff' }} />
                        {compareCustomers && period !== 'all_time' && (
                          <Area type="monotone" dataKey="prevCustomers" stroke="#1C1815" strokeOpacity={0.45} strokeWidth={2} fill="transparent" strokeDasharray="5 5" animationDuration={1000} name={activeMeta.compareLabel} />
                        )}
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
        ))}
      </div>

      <div className="dd-rep-sec">
        <span className="dd-rep-sec-n">03</span>
        <h2 className="dd-rep-sec-title">{t('admin.statistics.top_performers')}</h2>
        <span className="dd-rep-sec-line"></span>
          <small className="dd-rep-sec-small">{t('admin.statistics.top_products_top_customers')}</small>
      </div>

      <div className="dd-rep-grid2">
        {canViewOrdersStats && (
          <div className="dd-rep-card dd-rep-card--flex">
            <div className="dd-rep-card-h">
              <div>
                <h3 className="dd-rep-card-title"><Award size={18} /> {t('admin.statistics.top_products')}</h3>
                <p className="dd-rep-card-sub">{productsSortMode === 'revenue' ? t('admin.statistics.top_revenue_products_during') : t('admin.statistics.most_ordered_products_during')} <b>{activeMeta.label}</b></p>
              </div>
              <div className="dd-rep-tools">
                <div className="dd-rep-seg">
                  <button className={productsSortMode === 'qty' ? 'is-on' : ''} onClick={() => { setProductsSortMode('qty'); localStorage.setItem('dracodesk_products_sort_mode', 'qty'); }}>{t('admin.statistics.units')}</button>
                  <button className={productsSortMode === 'revenue' ? 'is-on' : ''} onClick={() => { setProductsSortMode('revenue'); localStorage.setItem('dracodesk_products_sort_mode', 'revenue'); }}>{t('admin.statistics.revenue')}</button>
                </div>
                {sortedTopProducts.length > 5 && (
                  <button onClick={() => setActiveModal('products')} className="dd-rep-link dd-border">
                    {t('admin.statistics.view_all')} <span className="dd-rep-count">+{sortedTopProducts.length - 5}</span>
                    <ArrowRight size={13} className="dd-rotate-180" />
                  </button>
                )}
              </div>
            </div>
            <div className="dd-rep-tablewrap">
              <table className="dd-rep-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('common.product')}</th>
                    <th>{t('admin.statistics.sales')}</th>
                    <th>{t('admin.statistics.revenue')}</th>
                    <th>{t('admin.statistics.net_profit')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTopProducts.slice(0, 5).map((prod, idx) => (
                    <tr key={prod.id}>
                      <td><span className="dd-rep-rank">{String(idx + 1).padStart(2, '0')}</span></td>
                      <td>
                        <div className="dd-rep-prod">
                          <div className="dd-rep-thumb">
                            {prod.image ? <img src={prod.image} alt={prod.name} /> : <span>{(prod.name || '?').charAt(0)}</span>}
                          </div>
                          <div className="dd-min-w-0">
                            <div className="dd-rep-prod-name dd-truncate" title={prod.name}>{prod.name}</div>
                            {prod.category && <span className="dd-rep-chip" title={prod.category}>{prod.category}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="dd-rep-num">{prod.salesCount}</td>
                      <td className="dd-rep-num">{formatCurrencyValue(prod.totalSales, currencyCode, currencySymbol)}</td>
                      <td className="dd-rep-num dd-rep-profit">{formatCurrencyValue(prod.netProfit, currencyCode, currencySymbol)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sortedTopProducts.length === 0 && <div className="dd-rep-empty">{t('admin.statistics.no_data')}</div>}
            </div>
          </div>
        )}

        {canViewCustomers && (
          <div className="dd-rep-card dd-rep-card--flex">
            <div className="dd-rep-card-h">
              <div>
                <h3 className="dd-rep-card-title"><Crown size={18} /> {t('admin.statistics.top_customers')}</h3>
                <p className="dd-rep-card-sub">{t('admin.statistics.most_ordering_customers_during')} <b>{activeMeta.label}</b></p>
              </div>
              {topCustomers.length > 5 && (
                <button onClick={() => setActiveModal('customers')} className="dd-rep-link dd-border">
                  {t('admin.statistics.view_all')} <span className="dd-rep-count">+{topCustomers.length - 5}</span>
                  <ArrowRight size={13} className="dd-rotate-180" />
                </button>
              )}
            </div>
            <div className="dd-rep-tablewrap">
              <table className="dd-rep-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('admin.statistics.customer_name')}</th>
                    <th>{t('admin.statistics.orders_count')}</th>
                    <th>{t('admin.statistics.spent')}</th>
                    <th>{t('admin.customers.customer_id')}</th>
                  </tr>
                </thead>
                <tbody>
                  {topCustomers.slice(0, 5).map((cust, idx) => (
                    <tr key={cust.id}>
                      <td><span className="dd-rep-rank">{String(idx + 1).padStart(2, '0')}</span></td>
                      <td>
                        <div className="dd-rep-stock-name dd-truncate" title={cust.name}>{cust.name}</div>
                        {cust.registeredDate && <span className="dd-rep-stock-meta">{t('admin.statistics.joined')} {isoDate(cust.registeredDate)}</span>}
                      </td>
                      <td className="dd-rep-num">{cust.ordersCount}</td>
                      <td className="dd-rep-num">{formatCurrencyValue(cust.totalSpent, currencyCode, currencySymbol)}</td>
                      <td className="dd-rep-num" style={{ color: 'var(--clr-muted)' }}>#{cust.id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {topCustomers.length === 0 && <div className="dd-rep-empty">{t('admin.statistics.no_data')}</div>}
            </div>
          </div>
        )}
      </div>

      <div className="dd-rep-sec">
        <span className="dd-rep-sec-n">04</span>
        <h2 className="dd-rep-sec-title">{t('admin.statistics.categories_stock')}</h2>
        <span className="dd-rep-sec-line"></span>
          <small className="dd-rep-sec-small">{t('admin.statistics.top_categories_stock_alerts')}</small>
      </div>

      <div className="dd-rep-grid2">
        {canViewOrdersStats && (
          <div className="dd-rep-card dd-rep-card--flex">
            <div className="dd-rep-card-h">
              <div>
                <h3 className="dd-rep-card-title"><Layers size={18} /> {t('admin.statistics.top_categories')}</h3>
                <p className="dd-rep-card-sub">{categoriesSortMode === 'units' ? t('admin.statistics.top_categories_units_sold') : t('admin.statistics.top_categories_revenue')}</p>
              </div>
              <div className="dd-rep-tools">
                <div className="dd-rep-seg">
                  <button className={categoriesSortMode === 'revenue' ? 'is-on' : ''} onClick={() => { setCategoriesSortMode('revenue'); localStorage.setItem('dracodesk_categories_sort_mode', 'revenue'); }}>{t('admin.statistics.revenue')}</button>
                  <button className={categoriesSortMode === 'units' ? 'is-on' : ''} onClick={() => { setCategoriesSortMode('units'); localStorage.setItem('dracodesk_categories_sort_mode', 'units'); }}>{t('admin.statistics.units')}</button>
                </div>
                {sortedTopCategories.length > 4 && (
                  <button onClick={() => setActiveModal('categories')} className="dd-rep-link dd-border">
                    {t('admin.statistics.view_all')} <span className="dd-rep-count">+{sortedTopCategories.length - 4}</span>
                    <ArrowRight size={13} className="dd-rotate-180" />
                  </button>
                )}
              </div>
            </div>
            <div className="dd-flex dd-flex-col dd-gap-4 dd-flex-1">
              {sortedTopCategories.length === 0 && <div className="dd-rep-empty">{t('admin.statistics.no_data')}</div>}
              {(() => {
                const totalCategoriesValue = sortedTopCategories.reduce((sum, c) => sum + (categoriesSortMode === 'units' ? (Number(c.unitsSold) || 0) : (Number(c.revenue) || 0)), 0) || 1;
                const palette = ['#FF6B35', '#F5B700', '#2E9E5B', '#1C1815'];
                return sortedTopCategories.slice(0, 4).map((cat, idx) => {
                  const sharePercent = categoriesSortMode === 'units'
                    ? Math.round((Number(cat.unitsSold) || 0) / totalCategoriesValue * 100)
                    : Math.round((Number(cat.revenue) || 0) / totalCategoriesValue * 100);
                  return (
                    <div key={cat.id} className="dd-rep-catrow">
                      <div className="l">
                        <span title={cat.name}>{cat.name}</span>
                        <span className="dd-rep-num">{categoriesSortMode === 'units' ? `${cat.unitsSold} ${t('admin.statistics.units')}` : formatCurrencyValue(cat.revenue, currencyCode, currencySymbol)} • {sharePercent}%</span>
                      </div>
                      <div className="dd-rep-pbar" style={{ minWidth: '100%' }}>
                        <span style={{ width: `${sharePercent}%`, background: palette[idx % palette.length] }}></span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {canViewOrdersStats && (
          analyticsLocked ? (
            <StockAlertsProCard className="dd-rep-stock-pro" />
          ) : (
            <div className="dd-rep-card dd-rep-card--flex">
              <div className="dd-rep-card-h">
                <div>
                  <h3 className="dd-rep-card-title"><AlertTriangle size={18} /> {t('admin.statistics.stock_alerts')}</h3>
                  <p className="dd-rep-card-sub">{t('admin.statistics.low_stock_products_based_smart_manual')}</p>
                </div>
                <div className="dd-rep-tools">
                  <button
                    onClick={() => {
                      const newValue = !smartAlertEnabled;
                      setSmartAlertEnabled(newValue);
                      localStorage.setItem('dracodesk_smart_alert_enabled', String(newValue));
                      fetchStockAlerts();
                    }}
                    className={`dd-rep-switch dd-border ${smartAlertEnabled ? 'is-on' : ''}`}
                  >
                    <span className="dd-rep-knob" />
                    <Zap size={13} /> {t('admin.statistics.smart_alerts')}
                  </button>
                  <div className="dd-rep-info">
                    <button
                      ref={smartAlertInfoRef}
                      type="button"
                      onMouseEnter={() => setShowSmartAlertTooltip(true)}
                      onMouseLeave={() => setShowSmartAlertTooltip(false)}
                      className="dd-rep-infobtn"
                    >
                      <Info size={15} />
                    </button>
                    {showSmartAlertTooltip && (
                      <div className="dd-rep-tip" style={{ width: '320px' }}>
                        {t('admin.statistics.when_enabled_products_stock')} <b>{t('admin.statistics.10_units_less')}</b> {t('admin.statistics.no_manual_threshold_set_when_disabled')}
                      </div>
                    )}
                  </div>
                  {stockAlerts.length > 5 && (
                    <button onClick={() => setActiveModal('stock')} className="dd-rep-link dd-border">
                      {t('admin.statistics.view_all')} <span className="dd-rep-count">+{stockAlerts.length - 5}</span>
                      <ArrowRight size={13} className="dd-rotate-180" />
                    </button>
                  )}
                </div>
              </div>
              <div className="dd-flex-1">
                {stockAlerts.length > 0 ? (
                  <div>
                    {stockAlerts.slice(0, 5).map((item) => (
                      <div key={item.id} className={`dd-rep-stock ${item.stock === 0 ? 'is-out' : 'is-low'}`}>
                        <div className="dd-rep-stock-main">
                          <div className="dd-rep-thumb" style={{ width: 38, height: 38 }}>
                            {item.image ? <img src={item.image} alt={item.name} /> : <span>{(item.name || '?').charAt(0)}</span>}
                          </div>
                          <div className="dd-rep-stock-info dd-min-w-0">
                            <div className="dd-rep-stock-name dd-truncate" title={item.name}>{item.name}</div>
                            <div className="dd-rep-stock-meta dd-truncate" title={item.category}>{item.sku} • {item.category}</div>
                          </div>
                        </div>
                        <div className="dd-rep-stock-actions">
                          <span className={`dd-rep-bdg ${item.stock === 0 ? 'is-out' : 'is-low'}`}>
                            {item.stock === 0 ? t('common.out_stock') : `${t('admin.statistics.low')} • ${item.stock}`}
                          </span>
                          <button onClick={() => setStockQuantityModal({ isOpen: true, product: item })} className="dd-rep-link dd-border">
                            <Plus size={12} /> {t('admin.statistics.add_stock')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="dd-rep-empty">
                    <b style={{ display: 'block', color: 'var(--clr-mint)' }}>{t('admin.statistics.no_stock_alerts')}</b>
                    {t('admin.statistics.all_products_above_threshold')}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>

      <div className="dd-rep-foot">
        <span>{t('admin.statistics.report_date')}: {new Date().toLocaleDateString(uiDateLocale)}</span>
      </div>

      {activeModal === 'products' && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => setActiveModal(null)}></div>
          <div className="dd-rep-modal is-xl">
            <ModalHeader title={t('admin.statistics.products_performance')} icon={Award} />
            <div className="dd-rep-modal-b">
              <div className="dd-rep-mgrid">
                {sortedTopProducts.map((prod, idx) => (
                  <div key={prod.id} className="dd-rep-mcard is-full">
                    <div className="dd-flex dd-items-center dd-gap-4 dd-min-w-0">
                      <div className="dd-rep-thumb" style={{ width: 56, height: 56 }}>
                        {prod.image ? <img src={prod.image} alt={prod.name} /> : <span>{(prod.name || '?').charAt(0)}</span>}
                      </div>
                      <div className="dd-min-w-0 dd-flex-1">
                        <div className="dd-flex dd-justify-between dd-items-start dd-gap-2">
                          {prod.category && <span className="dd-rep-chip" title={prod.category}>{prod.category}</span>}
                          <span className="dd-rep-rank" style={{ fontSize: 15 }}>{String(idx + 1).padStart(2, '0')}</span>
                        </div>
                        <h4 className="dd-rep-prod-name dd-truncate" style={{ fontSize: 15, marginTop: 4 }} title={prod.name}>{prod.name}</h4>
                      </div>
                    </div>
                    <div className="dd-flex dd-justify-between dd-gap-3" style={{ borderTop: '1px dashed var(--clr-line)', paddingTop: 12 }}>
                      <div className="dd-rep-mstat"><span className="dd-rep-mstat-lbl">{t('admin.statistics.sales_count')}</span><span className="dd-rep-mstat-val dd-rep-num">{prod.salesCount}</span></div>
                      <div className="dd-rep-mstat"><span className="dd-rep-mstat-lbl">{t('admin.statistics.revenue')}</span><span className="dd-rep-mstat-val dd-rep-num">{formatCurrencyValue(prod.totalSales, currencyCode, currencySymbol)}</span></div>
                      <div className="dd-rep-mstat"><span className="dd-rep-mstat-lbl">{t('admin.statistics.net_profit')}</span><span className="dd-rep-mstat-val dd-rep-num dd-rep-profit">{formatCurrencyValue(prod.netProfit, currencyCode, currencySymbol)}</span></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'customers' && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => setActiveModal(null)}></div>
          <div className="dd-rep-modal is-lg">
            <ModalHeader title={t('admin.statistics.customers_performance')} icon={Users} />
            <div className="dd-rep-modal-b">
              <div className="dd-flex dd-flex-col dd-gap-3">
                {topCustomers.map((cust, idx) => (
                  <div key={cust.id} className="dd-rep-mcard dd-flex-wrap">
                    <span className="dd-rep-rank" style={{ fontSize: 22, minWidth: 34 }}>{String(idx + 1).padStart(2, '0')}</span>
                    <div className="dd-min-w-0 dd-flex-1">
                      <h4 className="dd-rep-prod-name dd-truncate" style={{ fontSize: 15 }} title={cust.name}>{cust.name}</h4>
                      {cust.registeredDate && <span className="dd-rep-stock-meta">{t('admin.statistics.joined')} {isoDate(cust.registeredDate)}</span>}
                    </div>
                    <div className="dd-flex dd-items-center dd-gap-6 dd-flex-wrap">
                      <div className="dd-rep-mstat"><span className="dd-rep-mstat-lbl">{t('admin.statistics.orders_count')}</span><span className="dd-rep-mstat-val dd-rep-num">{cust.ordersCount}</span></div>
                      <div className="dd-rep-mstat"><span className="dd-rep-mstat-lbl">{t('admin.statistics.spent')}</span><span className="dd-rep-mstat-val dd-rep-num dd-rep-profit">{formatCurrencyValue(cust.totalSpent, currencyCode, currencySymbol)}</span></div>
                      <span className="dd-rep-bdg dd-rep-num">#{cust.id}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'categories' && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => setActiveModal(null)}></div>
          <div className="dd-rep-modal is-md">
            <ModalHeader title={t('admin.statistics.categories_performance')} icon={Layers} />
            <div className="dd-rep-modal-b">
              <div className="dd-flex dd-flex-col dd-gap-4">
                {sortedTopCategories.map((cat) => {
                  const maxVal = categoriesSortMode === 'units'
                    ? Math.max(...sortedTopCategories.map(c => c.unitsSold || 0))
                    : Math.max(...sortedTopCategories.map(c => c.revenue || 0));
                  const totalVal = categoriesSortMode === 'units'
                    ? sortedTopCategories.reduce((a, b) => a + (b.unitsSold || 0), 0)
                    : sortedTopCategories.reduce((a, b) => a + (b.revenue || 0), 0);
                  const currentVal = categoriesSortMode === 'units' ? (cat.unitsSold || 0) : (cat.revenue || 0);
                  const sharePercent = Math.round((currentVal / (totalVal || 1)) * 100);
                  const barPercent = Math.round((currentVal / (maxVal || 1)) * 100);
                  return (
                    <div key={cat.id} className="dd-rep-mcard is-full">
                      <div className="dd-flex dd-justify-between dd-items-end dd-gap-3 dd-flex-wrap">
                        <div className="dd-min-w-0">
                          <h4 className="dd-rep-prod-name dd-truncate" style={{ fontSize: 16 }} title={cat.name}>{cat.name}</h4>
                          <span className="dd-rep-stock-meta">{categoriesSortMode === 'units' ? t('admin.statistics.top_categories_units_sold') : t('admin.statistics.revenue_performance')}</span>
                        </div>
                        <div style={{ textAlign: 'end' }}>
                          <div className="dd-rep-num" style={{ fontSize: 20, fontWeight: 900, color: 'var(--clr-mint)' }}>{categoriesSortMode === 'units' ? `${cat.unitsSold} ${t('admin.statistics.units')}` : formatCurrencyValue(cat.revenue, currencyCode, currencySymbol)}</div>
                          <div className="dd-rep-stock-meta">{categoriesSortMode === 'units' ? `${t('admin.statistics.share_units')}: ${sharePercent}%` : `${t('admin.statistics.share_revenue')}: ${sharePercent}%`}</div>
                        </div>
                      </div>
                      <div className="dd-rep-catbar">
                        <span style={{ width: `${barPercent}%`, background: 'var(--clr-mint)' }}></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'stock' && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => setActiveModal(null)}></div>
          <div className="dd-rep-modal is-lg">
            <ModalHeader title={t('admin.statistics.stock_alerts_details')} icon={Package} />
            <div className="dd-rep-modal-b">
              <div className="dd-rep-mgrid">
                {stockAlerts.map((item) => (
                  <div key={item.id} className="dd-rep-mcard">
                    <div className="dd-rep-thumb" style={{ width: 60, height: 60 }}>
                      {item.image ? <img src={item.image} alt={item.name} /> : <span>{(item.name || '?').charAt(0)}</span>}
                    </div>
                    <div className="dd-min-w-0 dd-flex-1">
                      <h4 className="dd-rep-prod-name dd-truncate" style={{ fontSize: 14 }} title={item.name}>{item.name}</h4>
                      <div className="dd-rep-stock-meta dd-rep-mono dd-truncate" title={item.sku} style={{ marginBottom: 8 }}>{item.sku}</div>
                      <div className="dd-flex dd-items-center dd-justify-between dd-gap-2 dd-flex-wrap">
                        <span className={`dd-rep-bdg ${item.stock === 0 ? 'is-out' : 'is-low'}`}>
                          {item.stock === 0 ? t('common.out_stock') : `${t('admin.statistics.current_stock')}: ${item.stock} ${t('admin.statistics.units')}`}
                        </span>
                        <button onClick={() => setStockQuantityModal({ isOpen: true, product: item })} className="dd-rep-link dd-border">
                          <Plus size={12} /> {t('admin.statistics.add_stock')}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {isCustomRangeOpen && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => setIsCustomRangeOpen(false)}></div>
          <div className="dd-rep-modal is-sm">
            <div className="dd-rep-mhead">
              <div className="dd-rep-mic2"><Calendar size={24} /></div>
              <div>
                <h3>{t('admin.statistics.custom_date_range')}</h3>
                <p>{t('admin.statistics.choose_custom_date_range')}</p>
              </div>
            </div>
            <div className="dd-rep-modal-b">
              <div className="dd-flex dd-flex-col dd-gap-4">
                <div>
                  <label className="dd-rep-label">{t('admin.statistics.from_date')}</label>
                  <input type="date" className="dd-rep-input" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} />
                </div>
                <div>
                  <label className="dd-rep-label">{t('admin.statistics.to_date')}</label>
                  <input type="date" className="dd-rep-input" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} />
                </div>
              </div>
              <div className="dd-rep-mfoot dd-mt-6">
                <button onClick={() => setIsCustomRangeOpen(false)} className="dd-rep-btn dd-border">{t('common.cancel')}</button>
                <button
                  onClick={() => {
                    if (customStartDate && customEndDate) {
                      onPeriodChange('custom');
                      setIsCustomRangeOpen(false);
                    }
                  }}
                  disabled={!customStartDate || !customEndDate}
                  className="dd-rep-btn is-coral dd-border"
                >
                  {t('admin.statistics.apply_range')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {stockQuantityModal.isOpen && stockQuantityModal.product && (
        <div className="dd-rep-overlay">
          <div className="dd-rep-backdrop" onClick={() => !isUpdatingStock && setStockQuantityModal({ isOpen: false, product: null })}></div>
          <div className="dd-rep-modal is-sm">
            <div className="dd-rep-mhead">
              <div className="dd-rep-mic2"><Plus size={24} /></div>
              <div>
                <h3>{t('admin.statistics.update_stock_quantity')}</h3>
                <p>{t('admin.statistics.add_stock_selected_product')}</p>
              </div>
            </div>
            <div className="dd-rep-modal-b">
              <div className="dd-flex dd-items-center dd-gap-4 dd-mb-6">
                <div className="dd-rep-thumb" style={{ width: 56, height: 56 }}>
                  {stockQuantityModal.product.image ? <img src={stockQuantityModal.product.image} alt={stockQuantityModal.product.name} /> : <span>{(stockQuantityModal.product.name || '?').charAt(0)}</span>}
                </div>
                <div className="dd-min-w-0 dd-flex-1">
                  <h4 className="dd-rep-prod-name dd-truncate" title={stockQuantityModal.product.name}>{stockQuantityModal.product.name}</h4>
                  <span className="dd-rep-stock-meta dd-rep-mono dd-truncate">{stockQuantityModal.product.sku}</span>
                </div>
              </div>
              <div className="dd-rep-row2 dd-mb-6">
                <div className="dd-rep-infostat">
                  <div className="l">{t('admin.statistics.current_price')}</div>
                  <div className="v dd-rep-num">{formatCurrencyValue(stockQuantityModal.product.price, currencyCode, currencySymbol)}</div>
                </div>
                <div className="dd-rep-infostat">
                  <div className="l">{t('admin.statistics.current_stock')}</div>
                  <div className="v dd-rep-num">{stockQuantityModal.product.stock} {t('admin.statistics.units')}</div>
                </div>
              </div>
              <div className="dd-mb-6">
                <label className="dd-rep-label">{t('admin.statistics.quantity_add')}</label>
                <input
                  type="number"
                  min="1"
                  className="dd-rep-input"
                  value={quantityToAdd}
                  onChange={(e) => setQuantityToAdd(e.target.value)}
                  placeholder={t('admin.customers.example_45')}
                  disabled={isUpdatingStock}
                />
              </div>
              <div className="dd-rep-mfoot">
                <button
                  onClick={() => {
                    setStockQuantityModal({ isOpen: false, product: null });
                    setQuantityToAdd('');
                  }}
                  disabled={isUpdatingStock}
                  className="dd-rep-btn dd-border"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={async () => {
                    const qty = parseInt(quantityToAdd);
                    if (!qty || qty < 1 || !stockQuantityModal.product) return;

                    const product = stockQuantityModal.product;
                    setIsUpdatingStock(true);
                    try {
                      const cfg = getConfig();
                      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/update-stock', {});

                      const response = await adminFetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          product_id: product.id,
                          quantity: qty
                        })
                      });

                      const { json: result } = await readResponseBody(response);

                      if (result.success) {
                        const newStock = product.stock + qty;
                        if (newStock > product.threshold) {
                          setStockAlerts(prev => prev.filter(item => item.id !== product.id));
                        } else {
                          setStockAlerts(prev => prev.map(item =>
                            item.id === product.id
                              ? { ...item, stock: newStock }
                              : item
                          ));
                        }
                        setStockQuantityModal({ isOpen: false, product: null });
                        setQuantityToAdd('');
                      }
                    } catch (error) {
                      console.error('Error updating stock:', error);
                    } finally {
                      setIsUpdatingStock(false);
                    }
                  }}
                  disabled={!quantityToAdd || parseInt(quantityToAdd) < 1 || isUpdatingStock}
                  className="dd-rep-btn is-coral dd-border"
                >
                  {isUpdatingStock ? (
                    <>
                      <span className="dd-rep-spin dd-inline-flex" style={{ width: 16, height: 16, border: '2px solid #fff', borderTopColor: 'transparent', borderRadius: '50%' }}></span>
                      {t('admin.statistics.updating')}
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      {t('admin.customers.confirm_increase')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
