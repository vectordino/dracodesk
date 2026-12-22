import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ticket,
  Plus,
  Search,
  Trash2,
  Edit3,
  Copy,
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Clock,
  Hash,
  Percent,
  DollarSign,
  X,
  Save,
  UserX,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  AlertOctagon,
  Check,
  Ban,
  StopCircle,
  HelpCircle,
  Truck,
  Layers,
  CheckCircle,
  Ban as BanIcon,
  Repeat,
  Globe,
  EyeOff
} from 'lucide-react';
import { getUiDir, getUiLang, t } from '../../shared/i18n';
import { usePermissions } from '../hooks/usePermissions';

let runtimeWpNonce = '';
const getConfig = () => {
  const cfg = (window as any).DracoDeskPro || {};
  
  // Ensure an absolute valid REST URL
  let restUrl = String(cfg.restUrl || '');
  
  // If restUrl is empty or relative, fallback to window.location.origin
  if (!restUrl || !restUrl.startsWith('http')) {
    restUrl = window.location.origin;
  }
  
  // Remove trailing slashes
  restUrl = restUrl.replace(/\/+$/, '');
  
  return {
    restUrl: restUrl,
    nonce: String(cfg.nonce || runtimeWpNonce || '')
  };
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

function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
  try {
    // Ensure base is a valid absolute URL
    if (!base || !base.startsWith('http')) {
      console.error('DracoDesk: Invalid base URL:', base);
      base = window.location.origin;
    }
    
    const u = new URL(String(base));
    const r = route.replace(/^\/+/, '');
    
    if (u.searchParams.has('rest_route')) {
      const v = u.searchParams.get('rest_route') || '/';
      u.searchParams.set('rest_route', (v.endsWith('/') ? v : v + '/') + r);
    } else {
      const p = u.pathname.replace(/\/+$/, '');
      if (p.endsWith('/wp-json')) {
        u.pathname = p + '/' + r;
      } else {
        u.pathname = p + '/wp-json/' + r;
      }
    }
    
    if (query) Object.entries(query).forEach(([k, val]) => u.searchParams.set(k, val));
    
    const finalUrl = u.toString();
    return finalUrl;
  } catch (error) {
    console.error('DracoDesk: Error building REST URL:', error);
    // Fallback: build URL manually
    const fallbackUrl = `${window.location.origin}/wp-json/${route}`;
    return fallbackUrl;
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

type CouponStatus = 'active' | 'expired' | 'inactive';
type CouponType = 'percent' | 'fixed';
type UsageMode = 'single' | 'multi';
type TargetAudience = 'all' | 'members' | 'specific' | 'none';

type AssignedCustomer = { id: number; name: string };

// Page size of the customer picker. Kept in one place so the request and the
// page-count math can never drift apart.
const COUPON_CUSTOMER_PAGE_SIZE = 10;

type Coupon = {
  id: number;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  status: CouponStatus;
  uses: number;
  max_uses: number | null;
  min_amount: number;
  usage_mode: UsageMode;
  starts_at: string | null;
  expires_at: string | null;
  assigned_count: number;
  customer_id: number | null;
  requires_login?: number; // -1 = hidden, 0 = public, 1 = members only
};

type CustomerPickRow = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  orders_count: number;
};

const formatDateOnly = (dateStr: string | null) => {
  if (!dateStr) return '';
  // Coupon dates are stored/returned as site wall-clock `YYYY-MM-DD HH:MM:SS`.
  // Using toISOString() here converts through UTC and shifts the date by one
  // day on positive-offset stores — and every re-save shifted it again.
  const m = String(dateStr).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
};

const todayLocalDate = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// ── Currency & number localization helpers ──
// Mirrors the pattern used in Statistics.tsx / Orders.tsx so coupon values render
// consistently with the Reports tab (e.g. "22 050,00 ج.م.‏" in Arabic, "EGP 22,050.00" in English).
function getCurrencyIntlLocale(): string {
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
      return new Intl.NumberFormat(getCurrencyIntlLocale(), { style: 'currency', currency: code }).format(safeAmount);
    } catch {
      // Invalid currency code — fall through to symbol fallback
    }
  }
  const sym = (fallbackSymbol && String(fallbackSymbol).trim()) || '';
  return `${safeAmount.toLocaleString(getCurrencyIntlLocale())}${sym ? ' ' + sym : ''}`;
}

// Suffix used next to a fixed-amount coupon value (e.g. "50 EGP"). Uses the dynamic
// WooCommerce currency symbol when available, otherwise falls back to the translated label.
function couponCurrencySuffix(symbol: string | undefined): string {
  const sym = (symbol && String(symbol).trim()) || '';
  return sym ? ` ${sym}` : '';
}

// Locale-aware number formatting for coupon values (group separators, decimals).
function formatCouponValue(value: number | undefined | null): string {
  const safeValue = (typeof value === 'number' && !Number.isNaN(value)) ? value : 0;
  return safeValue.toLocaleString(getCurrencyIntlLocale());
}

export default function Coupons() {
  const { canCoupon } = usePermissions()
  const uiDir = getUiDir();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [searchTerm, setSearchTerm] = useState('');
  const [status, setStatus] = useState<CouponStatus | 'all'>('all');
  const [targetAudienceFilter, setTargetAudienceFilter] = useState<'all' | 'everyone' | 'members' | 'specific' | 'hidden'>('all');
  // تذكّر طريقة العرض عبر تحديثات الصفحة (نفس نمط مفاتيح dracodesk_* في بقية التبويبات)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('dracodesk_coupons_view_mode') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCustomerSelectorOpen, setIsCustomerSelectorOpen] = useState(false);
  const [isCategorySelectorOpen, setIsCategorySelectorOpen] = useState(false);
  const [categorySelectionMode, setCategorySelectionMode] = useState<'allowed' | 'excluded'>('allowed');
  const [categories, setCategories] = useState<any[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  const [formCode, setFormCode] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formType, setFormType] = useState<'percentage' | 'fixed'>('percentage');
  const [formValue, setFormValue] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<CouponStatus>('active');
  const [formStartDate, setFormStartDate] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formUsageMode, setFormUsageMode] = useState<UsageMode>('multi');
  const [formUsageLimit, setFormUsageLimit] = useState<number>(0);
  const [formMinOrderValue, setFormMinOrderValue] = useState<number>(0);
  const [formTargetAudience, setFormTargetAudience] = useState<TargetAudience>('all');
  const [formSelectedCustomers, setFormSelectedCustomers] = useState<AssignedCustomer[]>([]);
  const specificCustomersRef = useRef<HTMLDivElement>(null);
  const [formFreeShipping, setFormFreeShipping] = useState(false);
  const [formCategoriesRestricted, setFormCategoriesRestricted] = useState(false);
  const [formAllowedCategories, setFormAllowedCategories] = useState<any[]>([]);
  const [formExcludedCategories, setFormExcludedCategories] = useState<any[]>([]);
  const [modalNotice, setModalNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [custSearch, setCustSearch] = useState('');
  const [custPage, setCustPage] = useState(1);
  const [custTotal, setCustTotal] = useState(0);
  const [custItems, setCustItems] = useState<CustomerPickRow[]>([]);
  const [custLoading, setCustLoading] = useState(false);
  const custRequestRef = useRef<AbortController | null>(null);
  const custTableRef = useRef<HTMLDivElement | null>(null);

  // Abort any in-flight picker request when the component unmounts.
  useEffect(() => () => {
    custRequestRef.current?.abort();
  }, []);

  // 7.4: رسالة على مستوى الصف نفسه لا بانر أعلى الصفحة — المستخدم ضغط زراً أمام
  // عينه، فالنتيجة يجب أن تظهر أمام عينه. انتظار لكل صف يمنع الضغط المزدوج.
  const [rowError, setRowError] = useState<Record<number, string>>({});
  const [pendingStatus, setPendingStatus] = useState<Record<number, boolean>>({});

  const pages = useMemo(() => Math.max(1, Math.ceil(total / perPage)), [total, perPage]);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = getConfig();
      const params: Record<string, string> = { page: String(page), per_page: String(perPage) };
      if (searchTerm.trim()) params.q = searchTerm.trim();
      if (status !== 'all') params.status = status;
      if (targetAudienceFilter !== 'all') params.target_audience = targetAudienceFilter;
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/coupons', params);
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) {
        throw new Error(String(json?.error || 'request_failed'));
      }
      const data = json.data || {};
      setCoupons(Array.isArray(data.items) ? (data.items as Coupon[]) : []);
      setTotal(Number(data.total || 0));
      setActiveCountFromAPI(Number(data.active_count || 0));
    } catch {
      setError(t('common.failed_load_coupons'));
      setCoupons([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, perPage, searchTerm, status, targetAudienceFilter]);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  // Map server error codes to translated, user-facing messages. The modal has
  // client-side validation, but duplicate codes and date/server failures still
  // arrive from the API and must never surface as raw keys like `insert_failed`.
  const couponErrorText = useCallback((code?: string, fallback = 'admin.coupons.save_failed') => {
    switch (String(code || '')) {
      case 'invalid_value': return t('admin.coupons.enter_valid_discount_value_enable_free')
      case 'invalid_type': return t('admin.coupons.invalid_discount_type')
      case 'invalid_starts_at': return t('admin.coupons.invalid_start_date')
      case 'invalid_expires_at': return t('admin.coupons.invalid_expiry_date')
      case 'insert_failed': return t('admin.coupons.coupon_code_already_exists_could_not')
      case 'code_generate_failed': return t('admin.coupons.could_not_generate_coupon_code')
      case 'invalid_usage_mode': return t('admin.coupons.invalid_usage_mode')
      case 'invalid_status': return t('admin.coupons.invalid_coupon_status')
      case 'not_found': return t('admin.coupons.coupon_not_found')
      case 'delete_failed': return t('admin.coupons.failed_delete_coupon')
      case 'request_failed': return t('admin.coupons.request_failed')
      default: return t(fallback)
    }
  }, [])

  const setRowErrorFor = useCallback((couponId: number, message: string) => {
    setRowError((prev) => ({ ...prev, [couponId]: message }));
    // field of view: لو الصف خارج نطاق الرؤية فلا تصل إليه الرسالة إطلاقاً.
    if (typeof document !== 'undefined') {
      const el = document.getElementById(`dd-coupon-row-${couponId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, []);

  const clearRowErrorFor = useCallback((couponId: number) => {
    setRowError((prev) => {
      if (!(couponId in prev)) return prev;
      const next = { ...prev };
      delete next[couponId];
      return next;
    });
  }, []);

  const updateStatus = useCallback(async (couponId: number, next: CouponStatus) => {
    setNotice(null);
    if (pendingStatus[couponId]) return;
    setPendingStatus((prev) => ({ ...prev, [couponId]: true }));
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/coupons/${couponId}/status`);
      const res = await adminFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next })
      });
      const { json } = await readResponseBody(res);

      if (!res.ok || !json || !json.success) {
        const code = String(json?.error || 'request_failed');
        // الرسالة تظهر عند الكوبون نفسه، لا في بانر أعلى الصفحة.
        if (code === 'expired_cannot_reactivate') {
          setRowErrorFor(couponId, t('admin.coupons.expired_coupon_cannot_activated'));
        } else {
          setRowErrorFor(couponId, t('admin.coupons.failed_update_coupon_status'));
        }
        return;
      }

      const updated = json.data as Coupon;
      const previousStatus = coupons.find((c) => c.id === couponId)?.status;
      setCoupons((prev) => prev.map((c) => (c.id === couponId ? updated : c)));
      if (previousStatus !== updated.status) {
        const wasActive = previousStatus === 'active';
        const isActive = updated.status === 'active';
        if (wasActive !== isActive) {
          setActiveCountFromAPI((prev) => Math.max(0, prev + (isActive ? 1 : -1)));
        }
      }
      clearRowErrorFor(couponId);
    } catch {
      setRowErrorFor(couponId, t('admin.coupons.failed_update_coupon_status'));
    } finally {
      setPendingStatus((prev) => {
        const nextState = { ...prev };
        delete nextState[couponId];
        return nextState;
      });
    }
  }, [coupons, pendingStatus, clearRowErrorFor, setRowErrorFor]);

  const deleteCoupon = useCallback(async (couponId: number) => {
    setNotice(null);
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/coupons/${couponId}`);
      const res = await adminFetch(url, { method: 'DELETE' });
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) {
        throw new Error(String(json?.error || 'delete_failed'));
      }
      // Keep the basic counter correct without a page reload.
      const deletedWasActive = coupons.find((c) => c.id === couponId)?.status === 'active';
      setCoupons((prev) => prev.filter((c) => c.id !== couponId));
      if (deletedWasActive) {
        setActiveCountFromAPI((prev) => Math.max(0, prev - 1));
      }
      clearRowErrorFor(couponId);
      setNotice({ type: 'success', message: t('admin.coupons.coupon_deleted') });
    } catch (e: any) {
      setNotice({ type: 'error', message: couponErrorText(e?.message, 'admin.coupons.failed_delete_coupon') });
    }
  }, [coupons, clearRowErrorFor, couponErrorText]);

  const generateCode = useCallback(() => {
    const code = Math.random().toString(36).substring(2, 10).toUpperCase();
    setFormCode(code);
  }, []);

  const resetForm = useCallback(() => {
    setFormCode('');
    setFormDescription('');
    setFormType('percentage');
    setFormValue(0);
    setFormStatus('active');
    setFormStartDate(todayLocalDate());
    setFormExpiryDate('');
    setFormUsageMode('multi');
    setFormUsageLimit(0);
    setFormMinOrderValue(0);
    setFormTargetAudience('all');
    setFormSelectedCustomers([]);
    setFormFreeShipping(false);
    setFormCategoriesRestricted(false);
    setFormAllowedCategories([]);
    setFormExcludedCategories([]);
    setModalNotice(null);
  }, []);

  const fetchCouponCustomers = useCallback(async (couponId: number) => {
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/coupons/${couponId}/customers`);
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) return [] as AssignedCustomer[];
      const items = Array.isArray(json?.data?.items) ? (json.data.items as AssignedCustomer[]) : [];
      return items;
    } catch {
      return [] as AssignedCustomer[];
    }
  }, []);

  const openCreateModal = useCallback(() => {
    setEditingCoupon(null);
    resetForm();
    setIsModalOpen(true);
  }, [resetForm]);

  const openEditModal = useCallback(async (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setFormCode(coupon.code);
    setFormDescription(coupon.description || '');
    setFormType(coupon.type === 'percent' ? 'percentage' : 'fixed');
    setFormValue(Number(coupon.value || 0));
    setFormStatus(coupon.status);
    setFormUsageMode(coupon.usage_mode || 'multi');
    setFormUsageLimit(coupon.max_uses ? Number(coupon.max_uses) : 0);
    setFormMinOrderValue(Number(coupon.min_amount || 0));
    setFormStartDate(formatDateOnly(coupon.starts_at) || todayLocalDate());
    setFormExpiryDate(formatDateOnly(coupon.expires_at) || '');

    // Load and apply free-shipping setting
    setFormFreeShipping((coupon as any).free_shipping === 1);

    // Load and apply category restrictions setting
    const categoriesRestricted = (coupon as any).categories_restricted === 1;
    setFormCategoriesRestricted(categoriesRestricted);

    // Load allowed and excluded categories
    if (categoriesRestricted) {
      const allowedIds = Array.isArray((coupon as any).allowed_categories) ? (coupon as any).allowed_categories : [];
      const excludedIds = Array.isArray((coupon as any).excluded_categories) ? (coupon as any).excluded_categories : [];

      // Fetch category records from API
      if (allowedIds.length > 0 || excludedIds.length > 0) {
        try {
          const cfg = getConfig();
          const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/categories', {});
          const res = await adminFetch(url);
          const { json } = await readResponseBody(res);
          
          if (res.ok && json && json.success && Array.isArray(json.data)) {
            const allCategories = json.data;
            
            // Filter allowed categories
            const allowedCategories = allCategories.filter((cat: any) => allowedIds.includes(cat.id));
            setFormAllowedCategories(allowedCategories);
            
            // Filter excluded categories
            const excludedCategories = allCategories.filter((cat: any) => excludedIds.includes(cat.id));
            setFormExcludedCategories(excludedCategories);
          }
        } catch (err) {
          console.error('Failed to fetch categories:', err);
        }
      } else {
        setFormAllowedCategories([]);
        setFormExcludedCategories([]);
      }
    } else {
      setFormAllowedCategories([]);
      setFormExcludedCategories([]);
    }

    // Determine target audience based on requires_login value
    if (coupon.requires_login === -1) {
      setFormTargetAudience('none');
      setFormSelectedCustomers([]);
    } else if (coupon.requires_login === 1) {
      setFormTargetAudience('members');
      setFormSelectedCustomers([]);
    } else if ((coupon.assigned_count || 0) > 0) {
      setFormTargetAudience('specific');
      const assigned = await fetchCouponCustomers(coupon.id);
      setFormSelectedCustomers(assigned);
    } else {
      setFormTargetAudience('all');
      setFormSelectedCustomers([]);
    }

    setModalNotice(null);
    setIsModalOpen(true);
  }, [fetchCouponCustomers]);

  const fetchCustomers = useCallback(async () => {
    if (!isCustomerSelectorOpen) return;
    // Fast page clicks used to race: a slow page 1 response could land after
    // page 2 and overwrite it, which looked like "next page does nothing".
    if (custRequestRef.current) custRequestRef.current.abort();
    const controller = new AbortController();
    custRequestRef.current = controller;
    setCustLoading(true);
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/customers', {
        q: custSearch.trim(),
        page: String(custPage),
        per_page: String(COUPON_CUSTOMER_PAGE_SIZE),
        sort: 'newest',
        period: 'all'
      });
      const res = await adminFetch(url, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) {
        throw new Error(String(json?.error || 'request_failed'));
      }
      setCustItems(Array.isArray(json?.data?.items) ? (json.data.items as CustomerPickRow[]) : []);
      setCustTotal(Number(json?.data?.total || 0));
    } catch (err: any) {
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      setCustItems([]);
      setCustTotal(0);
    } finally {
      if (!controller.signal.aborted) setCustLoading(false);
    }
  }, [custPage, custSearch, isCustomerSelectorOpen]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // A new page should start at the top of the table, not at whatever scroll
  // position the previous page was left at.
  useEffect(() => {
    custTableRef.current?.scrollTo({ top: 0 });
  }, [custPage]);

  useEffect(() => {
    if (formTargetAudience === 'specific' && specificCustomersRef.current) {
      setTimeout(() => {
        specificCustomersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    }
  }, [formTargetAudience]);

  const toggleCustomerSelection = useCallback((cust: CustomerPickRow) => {
    setFormSelectedCustomers((prev) => {
      const exists = prev.some((c) => c.id === cust.id);
      if (exists) return prev.filter((c) => c.id !== cust.id);
      return [...prev, { id: cust.id, name: cust.name || `#${cust.id}` }];
    });
  }, []);

  const removeSelectedCustomer = useCallback((id: number) => {
    setFormSelectedCustomers((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const fetchCategories = useCallback(async () => {
    setCategoriesLoading(true);
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/categories');
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) {
        setCategories([]);
        return;
      }
      setCategories(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setCategories([]);
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const toggleCategory = useCallback((category: any, mode: 'allowed' | 'excluded') => {
    if (mode === 'allowed') {
      setFormAllowedCategories(prev => {
        const exists = prev.find(c => c.id === category.id);
        if (exists) return prev.filter(c => c.id !== category.id);
        return [...prev, category];
      });
      // Remove from excluded list if already present
      setFormExcludedCategories(prev => prev.filter(c => c.id !== category.id));
    } else {
      setFormExcludedCategories(prev => {
        const exists = prev.find(c => c.id === category.id);
        if (exists) return prev.filter(c => c.id !== category.id);
        return [...prev, category];
      });
      // Remove from allowed list if already present
      setFormAllowedCategories(prev => prev.filter(c => c.id !== category.id));
    }
  }, []);

  const submitSave = useCallback(async () => {
    if (saving) return;
    setModalNotice(null);
    if (!formCode.trim()) {
      setModalNotice({ type: 'error', message: t('admin.coupons.please_enter_coupon_code') });
      return;
    }
    // Reject negative discount value early (covers free-shipping-enabled case too).
    if (typeof formValue === 'number' && formValue < 0) {
      setModalNotice({ type: 'error', message: t('admin.coupons.discount_value_cannot_negative') });
      return;
    }
    // Discount value is required unless free shipping is enabled
    if (!formFreeShipping && (!formValue || formValue <= 0)) {
      setModalNotice({ type: 'error', message: t('admin.coupons.enter_valid_discount_value_enable_free') });
      return;
    }
    if (formType === 'percentage' && formValue > 100) {
      setModalNotice({ type: 'error', message: t('admin.coupons.percentage_cannot_exceed_100') });
      return;
    }
    if (formTargetAudience === 'specific' && formSelectedCustomers.length === 0) {
      setModalNotice({ type: 'error', message: t('admin.coupons.please_select_least_one_customer') });
      return;
    }

    const payload: any = {
      description: formDescription || '',
      type: formType === 'percentage' ? 'percent' : 'fixed',
      value: formFreeShipping && (!formValue || formValue <= 0) ? 0 : Number(formValue),
      status: formStatus,
      usage_mode: formUsageMode,
      min_amount: Number(formMinOrderValue || 0),
      max_uses: formUsageLimit && formUsageLimit > 0 ? Number(formUsageLimit) : 0,
      starts_at: formStartDate ? `${formStartDate} 00:00:00` : '',
      expires_at: formExpiryDate ? `${formExpiryDate} 23:59:59` : '',
      free_shipping: formFreeShipping ? 1 : 0,
      categories_restricted: formCategoriesRestricted ? 1 : 0,
      allowed_categories: formCategoriesRestricted ? formAllowedCategories.map(c => c.id) : [],
      excluded_categories: formCategoriesRestricted ? formExcludedCategories.map(c => c.id) : []
    };

    if (!editingCoupon) {
      payload.code = formCode.trim();
    }

    if (formTargetAudience === 'members') {
      payload.requires_login = true;
      payload.customer_ids = [];
    } else if (formTargetAudience === 'specific') {
      payload.requires_login = false;
      payload.customer_ids = formSelectedCustomers.map((c) => c.id);
    } else if (formTargetAudience === 'none') {
      payload.requires_login = -1; // Hidden from customer dashboard
      payload.customer_ids = [];
    } else {
      payload.requires_login = false;
      payload.customer_ids = [];
    }

    try {
      setSaving(true);
      const cfg = getConfig();
      const url = editingCoupon
        ? buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/coupons/${editingCoupon.id}`)
        : buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/coupons');

      const res = await adminFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const { json } = await readResponseBody(res);
      if (!res.ok || !json || !json.success) {
        const apiErr = String(json?.error || 'request_failed');
        throw new Error(couponErrorText(apiErr));
      }

      setNotice({ type: 'success', message: editingCoupon ? t('admin.coupons.changes_saved') : t('admin.coupons.coupon_created_successfully') });
      setIsModalOpen(false);
      setEditingCoupon(null);
      setModalNotice(null);
      setPage(1);
      fetchCoupons();
    } catch (e: any) {
      setModalNotice({ type: 'error', message: e?.message ? String(e.message) : t('admin.coupons.save_failed') });
    } finally {
      setSaving(false);
    }
  }, [editingCoupon, fetchCoupons, formCode, formDescription, formExpiryDate, formFreeShipping, formMinOrderValue, formSelectedCustomers, formStartDate, formStatus, formTargetAudience, formType, formUsageLimit, formUsageMode, formValue, couponErrorText, saving]);

  const [totalDiscountsFromAPI, setTotalDiscountsFromAPI] = useState(0);
  const [couponUsageFromAPI, setCouponUsageFromAPI] = useState(0);
  const [activeCountFromAPI, setActiveCountFromAPI] = useState(0);
  const [currencyCode, setCurrencyCode] = useState<string | undefined>(undefined);
  const [currencySymbol, setCurrencySymbol] = useState<string | undefined>(undefined);
  const [periodFilter, setPeriodFilter] = useState<'today' | 'this_week' | 'this_month' | 'this_year' | 'all'>('this_month');
  // القوائم المنسدلة (المزيد/الحالة/الجمهور) — قائمة واحدة مفتوحة في كل لحظة، إغلاق بنقر خارجي.
  const [menuOpen, setMenuOpen] = useState<null | 'period' | 'status' | 'audience'>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function'
        && target.closest(`[data-drop="${menuOpen}"]`)) return;
      setMenuOpen(null);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen]);

  // Load the three basic coupon counters from the API. They are free for every
  // install; the advanced analytics payload stays gated server-side.
  const fetchStatsWithPeriod = useCallback(async (period: string) => {
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/stats', { period });
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (res.ok && json && json.success && json.data) {
        const discounts = Number(json.data.total_discounts || 0);
        const usage = Number(json.data.coupon_usage_count || 0);
        setTotalDiscountsFromAPI(discounts);
        setCouponUsageFromAPI(usage);
        setCurrencyCode(json.data.currency_code as string | undefined);
        setCurrencySymbol(json.data.currency_symbol as string | undefined);
      }
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  }, []);

  useEffect(() => {
    fetchStatsWithPeriod(periodFilter);
  }, [periodFilter, fetchStatsWithPeriod]);

  const stats = useMemo(() => ({
    totalDiscounts: totalDiscountsFromAPI,
    activeCount: activeCountFromAPI,
    totalUsage: couponUsageFromAPI,
  }), [activeCountFromAPI, totalDiscountsFromAPI, couponUsageFromAPI]);

  const getStatusBadge = useCallback((s: CouponStatus) => {
    const classes: Record<CouponStatus, string> = {
      active: 'is-active',
      expired: 'is-expired',
      inactive: 'is-inactive'
    };
    const labels: Record<CouponStatus, string> = {
      active: t('common.active'),
      expired: t('common.expired'),
      inactive: t('common.inactive')
    };
    const Icon = s === 'active' ? CheckCircle2 : s === 'inactive' ? StopCircle : XCircle;
    return (
      <span
        className={`dd-cpn-st dd-border ${classes[s]}`}
      >
        <Icon size={13} />
        {labels[s]}
        {s === 'active' && <span className="dd-cpn-st-dot" />}
      </span>
    );
  }, []);

  const filteredCoupons = useMemo(() => {
    // Audience & status filtering now handled server-side (target_audience param).
    // Only keep a lightweight client-side search mirror for instant UX feedback.
    return coupons.filter((c) => {
      if (searchTerm && !c.code.toLowerCase().includes(searchTerm.toLowerCase())) return false;
      if (status !== 'all' && c.status !== status) return false;
      return true;
    });
  }, [coupons, searchTerm, status]);

  const custPages = useMemo(() => {
    const total = Number(custTotal);
    if (!Number.isFinite(total) || total <= 0) return 1;
    return Math.max(1, Math.ceil(total / COUPON_CUSTOMER_PAGE_SIZE));
  }, [custTotal]);

  // خيارات قوائم الفلترة المخصصة (نمط قائمة «المزيد»)
  const statusOptions = useMemo(() => ([
    { value: 'all', label: t('admin.coupons.all_statuses') },
    { value: 'active', label: t('common.active') },
    { value: 'inactive', label: t('common.inactive') },
    { value: 'expired', label: t('common.expired') },
  ]), []);

  const audienceOptions = useMemo(() => ([
    { value: 'all', label: t('admin.coupons.all_audiences'), icon: Users },
    { value: 'everyone', label: t('admin.coupons.everyone'), icon: Globe },
    { value: 'members', label: t('admin.coupons.members_only'), icon: Users },
    { value: 'specific', label: t('admin.coupons.specific_customers'), icon: UserPlus },
    { value: 'hidden', label: t('common.hidden'), icon: EyeOff },
  ]), []);

  return (
    <div className="dd-cpn-root dd-min-h-screen dd-p-6 lg:dd-p-10 dd-pb-24" dir={uiDir}>
      <header className="dd-cpn-header">
        <div>
          <h1 className="dd-cpn-h1">{t('admin.coupons.coupon_management')}</h1>
          <p className="dd-cpn-sub">{t('admin.coupons.create_discount_coupons_target_audiences_track')}</p>
        </div>
        <div className="dd-cpn-actions">
          <div className="dd-cpn-seg" role="tablist">
            <button
              type="button"
              onClick={() => {
                setViewMode('grid');
                try { localStorage.setItem('dracodesk_coupons_view_mode', 'grid'); } catch {}
              }}
              className={`dd-cpn-segbtn dd-border ${viewMode === 'grid' ? 'on' : ''}`}
              title={t('admin.coupons.grid_view')}
            >
              <LayoutGrid size={15} />
              <span>{t('admin.coupons.grid_view')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                try { localStorage.setItem('dracodesk_coupons_view_mode', 'list'); } catch {}
              }}
              className={`dd-cpn-segbtn dd-border ${viewMode === 'list' ? 'on' : ''}`}
              title={t('admin.coupons.list_view')}
            >
              <List size={15} />
              <span>{t('admin.coupons.list_view')}</span>
            </button>
          </div>
          {canCoupon('create') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="dd-cpn-btn is-coral dd-border"
            >
              <Plus size={17} />
              {t('admin.coupons.create_coupon')}
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div className={`dd-cpn-toastnote ${notice.type === 'success' ? 'is-success' : 'is-error'}`}>
          <span className="dd-cpn-toast-ic">
            {notice.type === 'success' ? <CheckCircle2 size={14} /> : <AlertOctagon size={14} />}
          </span>
          <span style={{ flex: 1 }}>{notice.message}</span>
          <button type="button" onClick={() => setNotice(null)} className="dd-cpn-toast-x">
            <X size={15} />
          </button>
        </div>
      )}

      {(() => {
        const wcActive = ((window as any).DracoDeskPro || {}).wooCommerceActive;
        return (wcActive === 0 || wcActive === false) ? (
          <div className="dd-cpn-alert is-honey is-wooc">
            <span className="dd-cpn-alert-ic"><AlertOctagon size={17} /></span>
            <div className="dd-cpn-alert-tx">
              <b>{t('admin.coupons.woocommerce_deactivated')}</b>
              <p>{t('admin.coupons.coupons_saved_managed_but_they_will')}</p>
            </div>
          </div>
        ) : null;
      })()}

      {/* Time period filter */}
      <div className="dd-cpn-period">
        <span className="dd-cpn-period-lbl"><Calendar size={14} /> {t('admin.customers.period')}</span>
        <div className="dd-cpn-pchips">
          <button
            type="button"
            onClick={() => setPeriodFilter('today')}
            className={`dd-cpn-pchip dd-border ${periodFilter === 'today' ? 'on' : ''}`}
          >
            {t('common.today')}
          </button>
          <button
            type="button"
            onClick={() => setPeriodFilter('this_week')}
            className={`dd-cpn-pchip dd-border ${periodFilter === 'this_week' ? 'on' : ''}`}
          >
            {t('admin.coupons.this_week')}
          </button>
          <button
            type="button"
            onClick={() => setPeriodFilter('this_month')}
            className={`dd-cpn-pchip dd-border ${periodFilter === 'this_month' ? 'on' : ''}`}
          >
            {t('common.this_month')}
          </button>

          {/* Advanced menu trigger */}
          <div className="dd-cpn-drop" data-drop="period">
            <button
              type="button"
              onClick={() => setMenuOpen(menuOpen === 'period' ? null : 'period')}
              className={`dd-cpn-pchip dd-border ${menuOpen === 'period' ? 'open' : ''}`}
            >
              <span>{t('admin.coupons.more')}</span>
              <ChevronRight size={13} className="dd-cpn-caret" />
            </button>

            {/* Dropdown menu */}
            {menuOpen === 'period' && (
              <div className="dd-cpn-menu" role="menu">
                <button
                  type="button"
                  onClick={() => { setPeriodFilter('this_year'); setMenuOpen(null); }}
                  className={`dd-cpn-menuitem ${periodFilter === 'this_year' ? 'on' : ''}`}
                >
                  {t('common.this_year')}
                </button>
                <button
                  type="button"
                  onClick={() => { setPeriodFilter('all'); setMenuOpen(null); }}
                  className={`dd-cpn-menuitem ${periodFilter === 'all' ? 'on' : ''}`}
                >
                  {t('admin.coupons.all_time')}
                </button>
              </div>
            )}
          </div>
        </div>
        <span className="dd-cpn-period-spacer"></span>
        <span className="dd-cpn-mono">{periodFilter === 'today' ? t('common.today') : periodFilter === 'this_week' ? t('admin.coupons.this_week') : periodFilter === 'this_month' ? t('common.this_month') : periodFilter === 'this_year' ? t('common.this_year') : t('admin.coupons.all_time')}</span>
      </div>

      <div className="dd-cpn-insights">
        <div className="dd-cpn-ins is-d">
          <span className="dd-cpn-ins-ic"><DollarSign size={17} /></span>
          <div>
            <p className="dd-cpn-mono" style={{ marginBottom: 4 }}>{t('admin.coupons.total_discounts')}</p>
            <div className="dd-cpn-ins-v dd-cpn-num">{formatCurrencyIntl(stats.totalDiscounts, currencyCode, currencySymbol)}</div>
          </div>
        </div>
        <div className="dd-cpn-ins is-a">
          <span className="dd-cpn-ins-ic"><Ticket size={17} /></span>
          <div>
            <p className="dd-cpn-mono" style={{ marginBottom: 4 }}>{t('admin.coupons.active_coupons')}</p>
            <div className="dd-cpn-ins-v dd-cpn-num">{stats.activeCount}</div>
          </div>
        </div>
        <div className="dd-cpn-ins is-u">
          <span className="dd-cpn-ins-ic"><TrendingUp size={17} /></span>
          <div>
            <p className="dd-cpn-mono" style={{ marginBottom: 4 }}>{t('admin.coupons.usage_count')}</p>
            <div className="dd-cpn-ins-v dd-cpn-num">{stats.totalUsage}</div>
          </div>
        </div>
      </div>

      <div className="dd-cpn-panel">
        <div className="dd-cpn-panel-head">
          <span className="dd-cpn-panel-ttl">
            <Ticket size={17} />
            {t('admin.coupons.coupons_ledger')}
            <span className="dd-cpn-panel-cnt">{total}</span>
          </span>
          <span className="dd-cpn-mono">DracoDesk · {t('admin.coupons.coupon_management')}</span>
        </div>

        <div className="dd-cpn-filters">
          <div className="dd-cpn-search">
            <input
              type="text"
              placeholder={t('admin.coupons.search_coupons')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="dd-cpn-search-in"
            />
            <Search size={16} className="dd-cpn-search-ic" />
          </div>
          <div className="dd-cpn-fgroup">
            {/* Status filter — قائمة مخصصة بنمط قائمة «المزيد» */}
            <div className="dd-cpn-drop" data-drop="status">
              <button
                type="button"
                onClick={() => setMenuOpen(menuOpen === 'status' ? null : 'status')}
                className={`dd-cpn-fdrop dd-border ${menuOpen === 'status' ? 'open' : ''}`}
              >
                <i className={`dd-cpn-mdot ${status === 'active' ? 'is-mint' : status === 'inactive' ? 'is-coral' : status === 'expired' ? 'is-muted' : 'is-neutral'}`} />
                <span>{statusOptions.find(o => o.value === status)?.label || t('admin.coupons.all_statuses')}</span>
                <ChevronRight size={13} className="dd-cpn-caret" />
              </button>
              {menuOpen === 'status' && (
                <div className="dd-cpn-menu" role="menu">
                  {statusOptions.map(o => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => { setStatus(o.value as CouponStatus | 'all'); setPage(1); setMenuOpen(null); }}
                      className={`dd-cpn-menuitem ${status === o.value ? 'on' : ''}`}
                    >
                      <i className={`dd-cpn-mdot ${o.value === 'active' ? 'is-mint' : o.value === 'inactive' ? 'is-coral' : o.value === 'expired' ? 'is-muted' : 'is-neutral'}`} />
                      {o.label}
                      {status === o.value && <Check size={13} style={{ marginInlineStart: 'auto' }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Audience filter — قائمة مخصصة بنمط قائمة «المزيد» */}
            <div className="dd-cpn-drop" data-drop="audience">
              <button
                type="button"
                onClick={() => setMenuOpen(menuOpen === 'audience' ? null : 'audience')}
                className={`dd-cpn-fdrop dd-border ${menuOpen === 'audience' ? 'open' : ''}`}
              >
                {(() => {
                  const AudIcon = audienceOptions.find(o => o.value === targetAudienceFilter)?.icon || Users;
                  return <AudIcon size={14} />;
                })()}
                <span>{audienceOptions.find(o => o.value === targetAudienceFilter)?.label || t('admin.coupons.all_audiences')}</span>
                <ChevronRight size={13} className="dd-cpn-caret" />
              </button>
              {menuOpen === 'audience' && (
                <div className="dd-cpn-menu" role="menu">
                  {audienceOptions.map(o => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => { setTargetAudienceFilter(o.value as any); setPage(1); setMenuOpen(null); }}
                      className={`dd-cpn-menuitem ${targetAudienceFilter === o.value ? 'on' : ''}`}
                    >
                      <o.icon size={14} />
                      {o.label}
                      {targetAudienceFilter === o.value && <Check size={13} style={{ marginInlineStart: 'auto' }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchCoupons()}
            className="dd-cpn-btn is-sm dd-border"
          >
            {t('common.refresh')}
          </button>
        </div>

      {loading ? (
        <div className="dd-cpn-state">
          <span className="dd-cpn-loadring"></span>
          <p>{t('common.loading')}</p>
        </div>
      ) : error ? (
        <div style={{ padding: '16px 18px' }}>
          <div className="dd-cpn-alert is-danger" style={{ marginBottom: 0 }}>
            <span className="dd-cpn-alert-ic"><AlertOctagon size={16} /></span>
            <span className="dd-cpn-alert-tx">{error}</span>
            <button type="button" onClick={() => fetchCoupons()} className="dd-cpn-btn is-sm dd-border" style={{ flexShrink: 0 }}>
              {t('common.refresh')}
            </button>
          </div>
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="dd-cpn-empty">
          <span className="dd-cpn-empty-ic"><Ticket size={26} /></span>
          <h3>{t('admin.coupons.no_matching_coupons')}</h3>
          <p>{t('admin.coupons.create_discount_coupons_target_audiences_track')}</p>
          <span className="dd-cpn-mono">DracoDesk · {t('admin.coupons.coupons_discounts')}</span>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="dd-cpn-grid">
          {filteredCoupons.map((coupon) => {
            const headClass = coupon.status === 'active' ? 'is-active' : coupon.status === 'inactive' ? 'is-inactive' : 'is-expired';
            const usagePct = coupon.max_uses && coupon.max_uses > 0
              ? Math.min(100, Math.round((coupon.uses / coupon.max_uses) * 100))
              : 0;
            const usageHot = usagePct >= 80;
            const hasCatsRestriction =
              (coupon as any).categories_restricted === 1 &&
              (((coupon as any).allowed_categories?.length > 0) || ((coupon as any).excluded_categories?.length > 0));
            return (
              <div
                key={coupon.id}
                id={`dd-coupon-row-${coupon.id}`}
                className={`dd-cpn-tk ${headClass}`}
              >
                <div className="dd-cpn-tk-head">
                  <div className="dd-cpn-tk-headrow">
                    <span className="dd-cpn-tk-nid">CPN · Nº {String(coupon.id).padStart(3, '0')}</span>
                    {canCoupon('edit') && (
                      <button
                        type="button"
                        onClick={() => openEditModal(coupon)}
                        className="dd-cpn-tk-edit dd-border"
                        title={t('admin.coupons.edit_coupon')}
                      >
                        <Edit3 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="dd-cpn-tk-val">
                    {(coupon as any).free_shipping === 1 && coupon.value === 0 ? (
                      <span className="fs dd-cpn-serif">{t('admin.coupons.free_shipping')}</span>
                    ) : (
                      <>
                        <span className="big dd-cpn-num">{formatCouponValue(coupon.value)}</span>
                        <span className="sfx">{coupon.type === 'percent' ? '%' : couponCurrencySuffix(currencySymbol)}</span>
                        {(coupon as any).free_shipping === 1 && (
                          <span className="fs dd-cpn-serif">{t('admin.coupons.free_shipping')}</span>
                        )}
                      </>
                    )}
                  </div>
                  <div className="dd-cpn-tk-band">
                    <span>DracoDesk</span>
                    <span>{t('admin.coupons.discount_ticket')}</span>
                  </div>
                </div>

                <div className="dd-cpn-perf"></div>

                <div className="dd-cpn-tk-body">
                  <div className="dd-cpn-tk-code">
                    <span className="dd-cpn-tk-code-cd">{coupon.code}</span>
                    <Copy
                      size={14}
                      className="dd-cpn-tk-copy"
                      onClick={() => navigator.clipboard.writeText(coupon.code)}
                    />
                  </div>
                  <p className="dd-cpn-tk-desc">{coupon.description || ''}</p>

                  <div className="dd-cpn-tk-meta">
                    <div className="dd-cpn-tm">
                      <span className="dd-cpn-tm-l"><Calendar size={11} /> {t('admin.coupons.expiry')}</span>
                      <span className="dd-cpn-tm-v dd-cpn-num">{formatDateOnly(coupon.expires_at) || t('admin.coupons.open')}</span>
                    </div>
                    <div className="dd-cpn-tm">
                      <span className="dd-cpn-tm-l"><Users size={11} /> {t('admin.coupons.audience')}</span>
                      <span className="dd-cpn-tm-v">
                        {coupon.requires_login === -1 ? t('common.hidden') : coupon.requires_login === 1 ? t('admin.coupons.members') : coupon.assigned_count > 0 ? t('admin.coupons.specific') : t('admin.coupons.everyone')}
                      </span>
                    </div>
                  </div>

                  {hasCatsRestriction && (
                    <span className="dd-cpn-tk-cats">
                      <Layers size={11} />
                      {t('admin.coupons.category_restrictions_applied')}
                    </span>
                  )}

                  {coupon.max_uses && coupon.max_uses > 0 && (
                    <div className="dd-cpn-usage">
                      <div className="dd-cpn-usage-l">
                        <span>{t('admin.coupons.usage_rate')}</span>
                        <b>{coupon.uses}/{coupon.max_uses}</b>
                      </div>
                      <div className="dd-cpn-usage-b">
                        <div
                          className={`dd-cpn-usage-f ${usageHot ? 'hot' : ''}`}
                          style={{ width: `${usagePct}%` }}
                        ></div>
                      </div>
                    </div>
                  )}

                  {rowError[coupon.id] && (
                    <div
                      role="alert"
                      className="dd-cpn-rowerr"
                    >
                      <AlertOctagon size={15} />
                      <span>{rowError[coupon.id]}</span>
                    </div>
                  )}

                  <div className="dd-cpn-tk-foot">
                    {getStatusBadge(coupon.status)}
                    <div className="dd-cpn-tk-acts">
                      {coupon.status !== 'expired' && canCoupon('edit') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            updateStatus(coupon.id, coupon.status === 'active' ? 'inactive' : 'active');
                          }}
                          disabled={!!pendingStatus[coupon.id]}
                          className={`dd-cpn-tif dd-border ${coupon.status === 'active' ? 'is-stop' : 'is-play'}`}
                          title={coupon.status === 'active' ? t('admin.coupons.deactivate_coupon') : t('admin.coupons.activate_coupon')}
                        >
                          {coupon.status === 'active' ? <Ban size={15} /> : <Check size={15} />}
                        </button>
                      )}
                      {canCoupon('delete') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            if (window.confirm(t('admin.coupons.you_sure_you_want_delete_coupon'))) deleteCoupon(coupon.id);
                          }}
                          className="dd-cpn-tif is-del dd-border"
                          title={t('admin.coupons.delete_permanently')}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="dd-cpn-list">
          <div className="dd-cpn-tblwrap">
            <table className="dd-cpn-tbl">
              <thead>
                <tr>
                  <th>{t('admin.coupons.code')}</th>
                  <th>{t('common.discount')}</th>
                  <th>{t('admin.coupons.audience')}</th>
                  <th className="dd-cpn-tac">{t('insights.status')}</th>
                  <th>{t('admin.coupons.usage')}</th>
                  <th>{t('admin.coupons.expiry_date')}</th>
                  <th className="dd-cpn-tend">{t('admin.coupons.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoupons.map((coupon) => (
                  <Fragment key={coupon.id}>
                  <tr id={`dd-coupon-row-${coupon.id}`}>
                    <td>
                      <span className="dd-cpn-codechip">
                        {coupon.code}
                        <Copy
                          size={12}
                          onClick={() => navigator.clipboard.writeText(coupon.code)}
                        />
                      </span>
                    </td>
                    <td>
                      <span className="dd-cpn-dval dd-cpn-num">
                        {(coupon as any).free_shipping === 1 && coupon.value === 0 ? (
                          <span className="fs dd-cpn-serif">{t('admin.coupons.free_shipping')}</span>
                        ) : (
                          <>
                            <span>{formatCouponValue(coupon.value)}</span>
                            <span className="sfx">{coupon.type === 'percent' ? '%' : couponCurrencySuffix(currencySymbol)}</span>
                            {(coupon as any).free_shipping === 1 && (
                              <span className="fs dd-cpn-serif">{t('admin.coupons.free_shipping')}</span>
                            )}
                          </>
                        )}
                      </span>
                    </td>
                    <td>
                      <span className="dd-cpn-audchip">
                        <Users size={12} />
                        {coupon.requires_login === -1 ? t('common.hidden') : coupon.requires_login === 1 ? t('admin.coupons.members') : coupon.assigned_count > 0 ? t('admin.coupons.specific') : t('admin.coupons.everyone')}
                      </span>
                    </td>
                    <td className="dd-cpn-tac">{getStatusBadge(coupon.status)}</td>
                    <td>
                      <span className="dd-cpn-miniuse">
                        {coupon.max_uses && coupon.max_uses > 0 ? (
                          <>
                            <span className="mb">
                              <span
                                className={`mf ${coupon.max_uses && (coupon.uses / coupon.max_uses) >= 0.8 ? 'hot' : ''}`}
                                style={{ width: `${Math.min(100, Math.round((coupon.uses / coupon.max_uses) * 100))}%` }}
                              ></span>
                            </span>
                            <span className="dd-cpn-mtxt">{coupon.uses} <i>/</i> {coupon.max_uses}</span>
                          </>
                        ) : (
                          <span className="dd-cpn-mtxt">{coupon.uses} <i>/</i> ∞</span>
                        )}
                      </span>
                    </td>
                    <td>
                      <span className={`dd-cpn-datecell ${coupon.status === 'expired' ? 'old' : ''}`}>
                        {formatDateOnly(coupon.expires_at) || t('admin.coupons.not_set')}
                      </span>
                    </td>
                    <td>
                      <div className="dd-cpn-racts">
                        {coupon.status !== 'expired' && canCoupon('edit') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateStatus(coupon.id, coupon.status === 'active' ? 'inactive' : 'active');
                            }}
                            disabled={!!pendingStatus[coupon.id]}
                            className={`dd-cpn-rab dd-border ${coupon.status === 'active' ? 'is-stop' : 'is-play'}`}
                            title={coupon.status === 'active' ? t('admin.coupons.deactivate') : t('admin.coupons.activate')}
                          >
                            {coupon.status === 'active' ? <Ban size={14} /> : <Check size={14} />}
                          </button>
                        )}
                        {canCoupon('edit') && (
                          <button
                            type="button"
                            onClick={() => openEditModal(coupon)}
                            className="dd-cpn-rab dd-border"
                            title={t('admin.coupons.edit_coupon')}
                          >
                            <Edit3 size={14} />
                          </button>
                        )}
                        {canCoupon('delete') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(t('admin.coupons.you_sure_you_want_delete_coupon'))) deleteCoupon(coupon.id);
                            }}
                            className="dd-cpn-rab is-del dd-border"
                            title={t('admin.coupons.delete_permanently')}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {rowError[coupon.id] && (
                    <tr className="dd-cpn-rowerr-row">
                      <td colSpan={7}>
                        <div
                          role="alert"
                          className="dd-cpn-rowerr-inline"
                        >
                          <AlertOctagon size={15} />
                          <span>{rowError[coupon.id]}</span>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      <div className="dd-cpn-pager">
        <span className="dd-cpn-pager-pg">
          {t('admin.customers.page')} <b>{page}</b> {t('admin.support_logs.of')} <b>{pages}</b>
        </span>
        <span className="dd-cpn-pager-btns">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {t('common.previous')}
          </button>
          <span className="dd-cpn-cur dd-cpn-num">{page} / {pages}</span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
          >
            {t('common.next')}
          </button>
        </span>
      </div>

      {isModalOpen && (
        <div className="dd-cpn-overlay">
          <div className="dd-cpn-backdrop" onClick={() => setIsModalOpen(false)}></div>
          <div className="dd-cpn-modal is-lg">
            <div className="dd-cpn-mhead">
              <div style={{ flex: 1, minWidth: 0 }}>
                <span className="dd-cpn-mono dd-cpn-eyebrow2">{editingCoupon ? t('admin.coupons.edit_coupon') : t('admin.coupons.new_coupon')}</span>
                <h2>{editingCoupon ? <>{t('common.edit')} <span className="dd-cpn-serif">{t('admin.coupons.coupon')}</span></> : <>{t('admin.coupons.create')} <span className="dd-cpn-serif">{t('admin.coupons.coupon')}</span></>}</h2>
                <div className="dd-cpn-mhead-meta">
                  <span>DracoDesk · {t('admin.coupons.coupon_management')}</span>
                  <span>•</span>
                  <span>{editingCoupon ? `${t('admin.coupons.code')}: ${editingCoupon.code}` : t('admin.coupons.primary_coupon_info')}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="dd-cpn-mclose"
                aria-label={t('common.cancel')}
              >
                <X size={16} />
              </button>
            </div>

            {modalNotice && (
              <div className={`dd-cpn-mnotice ${modalNotice.type === 'success' ? 'is-success' : 'is-error'}`}>
                <div className="dd-cpn-mnotice-c">
                  {modalNotice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertOctagon size={16} />}
                  <span>{modalNotice.message}</span>
                </div>
                <button type="button" onClick={() => setModalNotice(null)} className="dd-cpn-mnotice-x">
                  <X size={14} />
                </button>
              </div>
            )}

            <div className="dd-cpn-mbody">
              {/* 01 — Primary coupon info */}
              <div className="dd-cpn-sec">
                <span className="dd-cpn-sec-n">01</span>
                <h3 className="dd-cpn-sec-title"><Hash size={14} /> {t('admin.coupons.primary_coupon_info')}</h3>
                <span className="dd-cpn-sec-line"></span>
              </div>

              <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                <span className="dd-cpn-flb"><CheckCircle2 size={13} /> {t('admin.coupons.coupon_status')}</span>
                <div className="dd-cpn-seg3">
                  <button
                    type="button"
                    onClick={() => setFormStatus('active')}
                    className={`dd-cpn-tg dd-border ${formStatus === 'active' ? 'on mint' : ''}`}
                  >
                    <CheckCircle2 size={14} /> {t('common.active')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormStatus('inactive')}
                    className={`dd-cpn-tg dd-border ${formStatus === 'inactive' ? 'on coral' : ''}`}
                  >
                    <StopCircle size={14} /> {t('common.inactive')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormStatus('expired')}
                    className={`dd-cpn-tg dd-border ${formStatus === 'expired' ? 'on sand' : ''}`}
                  >
                    <XCircle size={14} /> {t('common.expired')}
                  </button>
                </div>
              </label>

              <div className="dd-cpn-fgrid2">
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><Hash size={13} /> {t('common.coupon_code')}</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      value={formCode}
                      disabled={!!editingCoupon}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      className="dd-cpn-inp dd-cpn-inp-mono"
                      style={{ flex: 1, minWidth: 0 }}
                      placeholder="SUMMER2024"
                    />
                    {!editingCoupon && (
                      <button
                        type="button"
                        onClick={generateCode}
                        className="dd-cpn-btn is-sm is-dark dd-border"
                        style={{ flexShrink: 0 }}
                      >
                        {t('admin.coupons.generate')}
                      </button>
                    )}
                  </div>
                </label>
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><Edit3 size={13} /> {t('admin.coupons.description')}</span>
                  <input
                    type="text"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="dd-cpn-inp"
                    placeholder={t('admin.coupons.summer_season_discount')}
                  />
                </label>
              </div>

              <div className="dd-cpn-fgrid2">
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><Percent size={13} /> {t('admin.coupons.discount_type')}</span>
                  <div className="dd-cpn-seg2">
                    <button
                      type="button"
                      onClick={() => setFormType('percentage')}
                      className={`dd-cpn-tg dd-border ${formType === 'percentage' ? 'on coral' : ''}`}
                    >
                      {t('admin.coupons.percentage')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormType('fixed')}
                      className={`dd-cpn-tg dd-border ${formType === 'fixed' ? 'on mint' : ''}`}
                    >
                      {t('admin.coupons.fixed_amount')}
                    </button>
                  </div>
                </label>
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><DollarSign size={13} /> {t('common.discount_value')}</span>
                  <div className="dd-cpn-inpwrap">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={formValue || ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                        setFormValue(val);
                      }}
                      className={`dd-cpn-inp dd-cpn-num ${formType === 'percentage' && (formValue || 0) > 100 ? 'dd-cpn-inp-err' : ''}`}
                    />
                    <span className="dd-cpn-inp-icon">{formType === 'percentage' ? <Percent size={15} /> : <DollarSign size={15} />}</span>
                  </div>
                  {formType === 'percentage' && (formValue || 0) > 100 && (
                      <div className="dd-cpn-note" role="alert">
                      <AlertOctagon size={13} /> {t('admin.coupons.percentage_cannot_exceed_100')}
                    </div>
                  )}
                </label>
              </div>

              {/* 02 — Free shipping */}
              <div className="dd-cpn-sec">
                <span className="dd-cpn-sec-n">02</span>
                <h3 className="dd-cpn-sec-title"><Truck size={14} /> {t('admin.coupons.free_shipping')}</h3>
                <span className="dd-cpn-sec-line"></span>
              </div>
              <div className="dd-cpn-optcard">
                <span className="dd-cpn-opt-ic" style={{ background: 'var(--clr-mint-soft)', color: 'var(--clr-mint)' }}>
                  <Truck size={16} />
                </span>
                <div className="dd-cpn-opt-t">
                  <b>{t('admin.coupons.enable_free_shipping')}</b>
                  <small>{t('admin.coupons.enabling_option_sets_shipping_cost_0')}</small>
                </div>
                <button
                  type="button"
                  onClick={() => setFormFreeShipping(!formFreeShipping)}
                  className={`dd-cpn-sw dd-border ${formFreeShipping ? 'on' : ''}`}
                  role="switch"
                  aria-checked={formFreeShipping}
                >
                  <i />
                </button>
              </div>

              {/* 03 — Category restrictions */}
              <div className="dd-cpn-sec" style={{ marginTop: 22 }}>
                  <span className="dd-cpn-sec-n">03</span>
                  <h3 className="dd-cpn-sec-title"><Layers size={14} /> {t('admin.coupons.category_restrictions')}</h3>
                  <span className="dd-cpn-sec-line"></span>
                </div>
                <div className="dd-cpn-optcard">
                  <span className="dd-cpn-opt-ic" style={{ background: 'var(--clr-honey-soft)', color: 'var(--clr-honey-ink)' }}>
                    <Layers size={16} />
                  </span>
                  <div className="dd-cpn-opt-t">
                    <b>{t('admin.coupons.category_restrictions')}</b>
                    <small>{t('admin.coupons.choose_categories_included_excluded_coupon')}</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormCategoriesRestricted(!formCategoriesRestricted)}
                    className={`dd-cpn-sw honeysw dd-border ${formCategoriesRestricted ? 'on' : ''}`}
                    role="switch"
                    aria-checked={formCategoriesRestricted}
                  >
                    <i />
                  </button>
                </div>

                {formCategoriesRestricted && (
                  <div className="dd-cpn-grid2" style={{ marginTop: 12 }}>
                    {/* Allowed categories */}
                    <div>
                      <div className="dd-cpn-addrow">
                        <span className="dd-cpn-flb" style={{ margin: 0 }}>
                          <CheckCircle className="dd-cpn-ic-mint" size={13} /> {t('admin.coupons.allowed_categories')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCategorySelectionMode('allowed');
                            setCategorySearch('');
                            setIsCategorySelectorOpen(true);
                            fetchCategories();
                          }}
                          className="dd-cpn-addmini"
                        >
                          <Plus size={12} /> {t('admin.coupons.add_categories')}
                        </button>
                      </div>
                      <div className="dd-cpn-chipzone">
                        {formAllowedCategories.length === 0 ? (
                          <p className="dd-cpn-chipzone-empty">{t('admin.coupons.no_allowed_categories_selected_yet')}</p>
                        ) : (
                          formAllowedCategories.map(cat => (
                            <span key={cat.id} className="dd-cpn-chip mint">
                              {cat.name}
                              <button
                                type="button"
                                onClick={() => setFormAllowedCategories(prev => prev.filter(c => c.id !== cat.id))}
                                style={{ background: 'transparent', border: 0, padding: 0, color: 'inherit', cursor: 'pointer', display: 'inline-flex' }}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Excluded categories */}
                    <div>
                      <div className="dd-cpn-addrow">
                        <span className="dd-cpn-flb" style={{ margin: 0 }}>
                          <BanIcon className="dd-cpn-ic-berry" size={13} /> {t('admin.coupons.excluded_categories')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCategorySelectionMode('excluded');
                            setCategorySearch('');
                            setIsCategorySelectorOpen(true);
                            fetchCategories();
                          }}
                          className="dd-cpn-addmini"
                        >
                          <Plus size={12} /> {t('admin.coupons.add_categories')}
                        </button>
                      </div>
                      <div className="dd-cpn-chipzone">
                        {formExcludedCategories.length === 0 ? (
                          <p className="dd-cpn-chipzone-empty">{t('admin.coupons.no_excluded_categories_selected_yet')}</p>
                        ) : (
                          formExcludedCategories.map(cat => (
                            <span key={cat.id} className="dd-cpn-chip berry">
                              {cat.name}
                              <button
                                type="button"
                                onClick={() => setFormExcludedCategories(prev => prev.filter(c => c.id !== cat.id))}
                                style={{ background: 'transparent', border: 0, padding: 0, color: 'inherit', cursor: 'pointer', display: 'inline-flex' }}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {/* 04 — Limits and validity */}
              <div className="dd-cpn-sec">
                <span className="dd-cpn-sec-n">04</span>
                <h3 className="dd-cpn-sec-title"><Clock size={14} /> {t('admin.coupons.limits_validity')}</h3>
                <span className="dd-cpn-sec-line"></span>
              </div>
              <div className="dd-cpn-fgrid2">
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><CheckCircle2 size={13} /> {t('admin.coupons.start_date')}</span>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="dd-cpn-inp"
                  />
                </label>
                <label className="dd-cpn-field" style={{ marginTop: 0 }}>
                  <span className="dd-cpn-flb"><XCircle size={13} /> {t('admin.coupons.expiry_date')}</span>
                  <input
                    type="date"
                    value={formExpiryDate}
                    onChange={(e) => setFormExpiryDate(e.target.value)}
                    className="dd-cpn-inp"
                  />
                </label>
              </div>
              <label className="dd-cpn-field">
                <span className="dd-cpn-flb">
                  <Repeat size={13} /> {t('admin.coupons.usage_mode')}
                </span>
                <div className="dd-cpn-seg2">
                  <button
                    type="button"
                    onClick={() => setFormUsageMode('single')}
                    className={`dd-cpn-tg dd-border ${formUsageMode === 'single' ? 'on' : ''}`}
                  >
                    <span className="dd-cpn-helpwrap">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {t('admin.coupons.single_use')}
                        <HelpCircle size={13} />
                      </span>
                      <span className="dd-cpn-helptip">{t('admin.coupons.customer_can_use_coupon_only_once')}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormUsageMode('multi')}
                    className={`dd-cpn-tg dd-border ${formUsageMode === 'multi' ? 'on' : ''}`}
                  >
                    <span className="dd-cpn-helpwrap">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {t('admin.coupons.multi_use')}
                        <HelpCircle size={13} />
                      </span>
                      <span className="dd-cpn-helptip">{t('admin.coupons.customer_can_use_coupon_more_than')}</span>
                    </span>
                  </button>
                </div>
              </label>
              {/* All coupon fields are free; max_uses and min_amount stay free. */}
              <label className="dd-cpn-field">
                <span className="dd-cpn-flb"><TrendingUp size={13} /> {t('admin.coupons.maximum_usage')}</span>
                <input
                  type="number"
                  step="1"
                  min="0"
                  placeholder={t('admin.coupons.0_unlimited')}
                  value={formUsageLimit || ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0;
                    setFormUsageLimit(val);
                  }}
                  className="dd-cpn-inp"
                />
              </label>
              <label className="dd-cpn-field">
                <span className="dd-cpn-flb"><DollarSign size={13} /> {t('admin.coupons.minimum_order_value')}</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formMinOrderValue || ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
                    setFormMinOrderValue(val);
                  }}
                  className="dd-cpn-inp"
                  placeholder={`0 ${(currencySymbol && currencySymbol.trim()) ? currencySymbol.trim() : String(((window as any).DracoDeskPro || {}).currencySymbol || '')}`}
                />
              </label>

              {/* 05 — Target audience */}
                <div className="dd-cpn-sec" style={{ marginTop: 22 }}>
                  <span className="dd-cpn-sec-n">05</span>
                  <h3 className="dd-cpn-sec-title"><Users size={14} /> {t('admin.coupons.target_audience')}</h3>
                  <span className="dd-cpn-sec-line"></span>
                </div>
                <div className="dd-cpn-aud">
                  {[
                    { id: 'members', label: t('admin.coupons.all_registered_customers'), icon: Users, desc: t('admin.coupons.coupon_exclusive_site_members_login_required') },
                    { id: 'all', label: t('admin.coupons.all_customers'), icon: Users, desc: t('admin.coupons.coupon_can_used_anyone_member_guest') },
                    { id: 'none', label: t('common.hidden'), icon: UserX, desc: t('admin.coupons.will_not_appear_customer_dashboard_manual') },
                    { id: 'specific', label: t('admin.coupons.specific_customers'), icon: UserPlus, desc: t('admin.coupons.select_customers_name_id') }
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`dd-cpn-auditem ${formTargetAudience === opt.id ? 'on' : ''}`}
                    >
                      <input type="radio" name="target" className="dd-hidden" checked={formTargetAudience === opt.id} onChange={() => setFormTargetAudience(opt.id as any)} />
                      <span className="dd-cpn-aud-ic">
                        <opt.icon size={18} />
                      </span>
                      <span className="dd-cpn-aud-t">
                        <b>{opt.label}</b>
                        <small>{opt.desc}</small>
                      </span>
                      <span className="dd-cpn-aud-dot"></span>
                    </label>
                  ))}

                  {formTargetAudience === 'specific' && (
                    <div ref={specificCustomersRef} className="dd-cpn-custbox">
                      <div className="dd-cpn-addrow">
                        <span className="dd-cpn-flb" style={{ margin: 0 }}>{t('admin.coupons.selected_customers_list')}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCustPage(1);
                            setCustSearch('');
                            setIsCustomerSelectorOpen(true);
                          }}
                          className="dd-cpn-addmini"
                        >
                          <Plus size={12} /> {t('admin.coupons.add_customers')}
                        </button>
                      </div>
                      <div className="dd-cpn-chipzone">
                        {formSelectedCustomers.length === 0 ? (
                          <p className="dd-cpn-chipzone-empty">{t('admin.coupons.no_customers_selected_yet')}</p>
                        ) : (
                          formSelectedCustomers.map((c) => (
                            <span key={c.id} className="dd-cpn-chip honey">
                              {c.name}
                              <span className="dd-cpn-chip-cid">ID: #{c.id}</span>
                              <button
                                type="button"
                                onClick={() => removeSelectedCustomer(c.id)}
                                style={{ background: 'transparent', border: 0, padding: 0, color: 'inherit', cursor: 'pointer', display: 'inline-flex' }}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
            </div>

            <div className="dd-cpn-mfoot">
              <div className="dd-cpn-mfoot-acts">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="dd-cpn-btn dd-border"
                  disabled={saving}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={submitSave}
                  className="dd-cpn-btn is-dark dd-border"
                  disabled={saving}
                  aria-busy={saving}
                >
                  {saving ? (
                    <>
                      <span className="dd-cpn-spin-sm" />
                      {t('common.saving', 'Saving...')}
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      {editingCoupon ? t('common.save_changes') : t('admin.coupons.create_coupon')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isCustomerSelectorOpen && (
        <div className="dd-cpn-overlay is-high">
          <div className="dd-cpn-backdrop" onClick={() => setIsCustomerSelectorOpen(false)}></div>
          <div className="dd-cpn-modal is-md">
            <div className="dd-cpn-mhead">
              <div style={{ flex: 1, minWidth: 0 }}>
                <span className="dd-cpn-mono dd-cpn-eyebrow2">{t('admin.coupons.audience')} · {t('admin.coupons.customer_management')}</span>
                <h2>{t('admin.coupons.select_customers')}</h2>
                <div className="dd-cpn-mhead-meta">
                  <span>{t('admin.vitrineIcons.selected')} <b style={{ color: 'var(--clr-coral)' }}>{formSelectedCustomers.length}</b> {t('admin.coupons.customer_s')}</span>
                </div>
              </div>
              <button type="button" onClick={() => setIsCustomerSelectorOpen(false)} className="dd-cpn-mclose" aria-label={t('common.cancel')}>
                <X size={16} />
              </button>
            </div>

            <div className="dd-cpn-mbody">
              <div className="dd-cpn-psearch">
                <Search size={16} />
                <input
                  type="text"
                  placeholder={t('admin.coupons.search_customer_name_id_phone_email')}
                  value={custSearch}
                  onChange={(e) => {
                    setCustSearch(e.target.value);
                    setCustPage(1);
                  }}
                  style={{ paddingInlineStart: '2.6rem' }}
                />
              </div>

              <div className="dd-cpn-ptblzone" ref={custTableRef}>
                <div className="dd-cpn-ptblwrap">
                  <table className="dd-cpn-tbl">
                    <thead>
                      <tr>
                        <th>{t('admin.coupons.id')}</th>
                        <th>{t('admin.customers.customer')}</th>
                        <th style={{ textAlign: 'center' }}>{t('common.orders')}</th>
                        <th style={{ textAlign: 'left' }}>{t('admin.coupons.select')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {custItems.map((cust) => {
                        const isSelected = formSelectedCustomers.some((c) => c.id === cust.id);
                        return (
                          <tr
                            key={cust.id}
                            className={`dd-cpn-pickrow ${isSelected ? 'on mint' : ''}`}
                            onClick={() => toggleCustomerSelection(cust)}
                          >
                            <td className="dd-cpn-id">#{cust.id}</td>
                            <td>
                              <b>{cust.name}</b>
                              <small>{cust.email || ''}</small>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className="dd-cpn-cntbadge">{Number(cust.orders_count || 0)} {t('admin.coupons.order_s')}</span>
                            </td>
                            <td style={{ textAlign: 'left' }}>
                              <span className={`dd-cpn-pickbox ${isSelected ? 'on mint' : ''}`}>
                                <Check size={16} strokeWidth={4} />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!custLoading && custItems.length === 0 && (
                  <div className="dd-cpn-emptystate" style={{ padding: '48px 20px' }}>
                    <UserX size={36} strokeWidth={1.5} />
                    <h4>{t('admin.coupons.no_matching_results')}</h4>
                    <p>{t('admin.coupons.try_different_search')}</p>
                  </div>
                )}
                {custLoading && (
                  <div className="dd-cpn-loadingrow"><span className="dd-cpn-spin-sm" /> {t('common.loading')}</div>
                )}
              </div>
            </div>

            <div className="dd-cpn-mfoot">
              <span className="dd-cpn-pickcount">{t('admin.coupons.showing')} {custItems.length} {t('admin.support_logs.of')} <b>{custTotal}</b></span>
              <div className="dd-cpn-spacer"></div>
              <div className="dd-cpn-pgmini">
                <button
                  type="button"
                  disabled={custLoading || custPage <= 1}
                  onClick={() => setCustPage((p) => Math.max(1, Math.min(custPages, p - 1)))}
                  className="dd-cpn-btn is-icon dd-border"
                  aria-label={t('common.previous')}
                >
                  <ChevronRight size={16} />
                </button>
                <span className="dd-cpn-pgcur">{custPage} / {custPages}</span>
                <button
                  type="button"
                  disabled={custLoading || custPage >= custPages}
                  onClick={() => setCustPage((p) => Math.min(custPages, Math.max(1, p) + 1))}
                  className="dd-cpn-btn is-icon dd-border"
                  aria-label={t('common.next')}
                >
                  <ChevronLeft size={16} />
                </button>
              </div>
              <button type="button" onClick={() => setIsCustomerSelectorOpen(false)} className="dd-cpn-btn is-dark dd-border">
                {t('admin.coupons.confirm_selection')}
              </button>
            </div>
          </div>
        </div>
      )}

      {isCategorySelectorOpen && (
        <div className="dd-cpn-overlay is-high">
          <div className="dd-cpn-backdrop" onClick={() => setIsCategorySelectorOpen(false)}></div>
          <div className="dd-cpn-modal is-md">
            <div className="dd-cpn-mhead">
              <div style={{ flex: 1, minWidth: 0 }}>
                <span className="dd-cpn-mono dd-cpn-eyebrow2">{t('admin.coupons.restrictions')}</span>
                <h2>{t('admin.coupons.select_categories')}</h2>
                <div className="dd-cpn-mhead-meta">
                  <span>
                    {categorySelectionMode === 'allowed' ? (
                      <><CheckCircle2 size={12} style={{ color: 'var(--clr-mint)', verticalAlign: '-2px' }} /> {t('admin.coupons.allowed_categories')} · {formAllowedCategories.length}</>
                    ) : (
                      <><BanIcon size={12} style={{ color: 'var(--clr-berry)', verticalAlign: '-2px' }} /> {t('admin.coupons.excluded_categories')} · {formExcludedCategories.length}</>
                    )}
                  </span>
                </div>
              </div>
              <button type="button" onClick={() => setIsCategorySelectorOpen(false)} className="dd-cpn-mclose" aria-label={t('common.cancel')}>
                <X size={16} />
              </button>
            </div>

            <div className="dd-cpn-mbody">
              <div className="dd-cpn-psearch">
                <Search size={16} />
                <input
                  type="text"
                  placeholder={t('admin.coupons.search_category')}
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  style={{ paddingInlineStart: '2.6rem' }}
                />
              </div>

              <div className="dd-cpn-ptblzone">
                {categoriesLoading ? (
                  <div className="dd-cpn-loadingrow"><span className="dd-cpn-spin-sm" /> {t('common.loading')}</div>
                ) : (
                  <div className="dd-cpn-catlist">
                    {categories
                      .filter(cat => {
                        const searchLower = categorySearch.toLowerCase();
                        return cat.name.toLowerCase().includes(searchLower);
                      })
                      .filter(cat => {
                        // Mutual filtering: hide categories already selected in the opposite list
                        if (categorySelectionMode === 'allowed') {
                          return !formExcludedCategories.find(c => c.id === cat.id);
                        } else {
                          return !formAllowedCategories.find(c => c.id === cat.id);
                        }
                      })
                      .map(cat => {
                        const isSelected = categorySelectionMode === 'allowed'
                          ? formAllowedCategories.find(c => c.id === cat.id)
                          : formExcludedCategories.find(c => c.id === cat.id);

                        return (
                          <button
                            type="button"
                            key={cat.id}
                            onClick={() => toggleCategory(cat, categorySelectionMode)}
                            className={`dd-cpn-pickrow ${isSelected ? (categorySelectionMode === 'allowed' ? 'on mint' : 'on berry') : ''}`}
                          >
                            <span className={`dd-cpn-pick-ic ${isSelected ? (categorySelectionMode === 'allowed' ? 'mint' : 'berry') : ''}`}>
                              <Layers size={18} />
                            </span>
                            <span className="dd-cpn-pick-t">
                              <b>{cat.name}</b>
                              {cat.count !== undefined && <small>{cat.count} {t('admin.coupons.product_s')}</small>}
                            </span>
                            <span className={`dd-cpn-pickbox ${isSelected ? (categorySelectionMode === 'allowed' ? 'on mint' : 'on berry') : ''}`}>
                              <Check size={14} strokeWidth={4} />
                            </span>
                          </button>
                        );
                      })}
                    {categories.filter(cat => cat.name.toLowerCase().includes(categorySearch.toLowerCase())).length === 0 && (
                      <div className="dd-cpn-emptystate" style={{ padding: '48px 20px' }}>
                        <Layers size={36} strokeWidth={1.5} />
                        <h4>{t('admin.coupons.no_matching_categories')}</h4>
                        <p>{t('admin.coupons.try_different_search')}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="dd-cpn-mfoot">
              <span className="dd-cpn-pickcount">{t('admin.vitrineIcons.selected')} {categorySelectionMode === 'allowed' ? formAllowedCategories.length : formExcludedCategories.length} {t('admin.coupons.category_ies')}</span>
              <div className="dd-cpn-spacer"></div>
              <button type="button" onClick={() => setIsCategorySelectorOpen(false)} className="dd-cpn-btn is-dark dd-border">
                {t('admin.coupons.confirm_selection')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

