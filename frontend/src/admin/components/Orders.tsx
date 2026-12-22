
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  LayoutGrid, List, Filter, Search, MoreVertical,
  Printer, XCircle, CheckCircle2, Clock, Truck,
  AlertTriangle, DollarSign, Calendar, User, MapPin,
  Phone, Mail, Package, ChevronDown, ChevronLeft, ChevronRight,
  TrendingUp, TrendingDown, Award, MessageCircle,
  Gift, Eye, ShoppingBag, ArrowRight, X, AlertOctagon,
  CreditCard, FileText, BarChart3, Receipt, Globe, Hash,
  ArrowUpDown, Check, Activity, RefreshCw, Loader2, Box, Tag,
  Target, Users, Download, FileSpreadsheet, Plus, Zap, Info,
  Layers, ArrowLeftRight, Lock as LockIcon
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, BarChart, Bar
} from 'recharts';
import { StatCard } from './StatCard';
import { t, tBySource } from '../../shared/i18n';
import { formatDateTime } from '../../shared/datetime';
import { usePermissions } from '../hooks/usePermissions';
import { cacheGet, cacheSet, REST_CACHE_TTL } from '../../shared/restCache';
import { useLoyaltyStatus } from '../context/LoyaltyStatusContext';
import { useInterfaceSettings } from '../context/InterfaceSettingsContext';
import { useModules } from '../../shared/ModulesContext';
import {
  requestExport,
  useExportEngine,
  type ExportTable,
  type PrintDocument,
  type PrintSection,
} from '../../shared/exportBridge';
import { getProUpgradeUrl, ProBadge } from '../../shared/components/LockedField';
import { ProLockCard } from './ProLockNotice';
import StockAlertsProCard from './StockAlertsProCard';
import LockedProCard from './LockedProCard';
import { CUSTOM_TRACKING_STAGES_ENABLED } from '../../shared/ordersTracking';

// --- Config Helper ---
let runtimeWpNonce = '';
const getConfig = () => {
  const cfg = (window as any).DracoDeskPro || {};
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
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

// --- Helper Functions ---
function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
  const u = new URL(String(base));
  const r = route.replace(/^\/+/, '');
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/';
    u.searchParams.set('rest_route', (v.endsWith('/') ? v : v + '/') + r);
  } else {
    const path = u.pathname.replace(/\/+$/, '');
    // Check if path already contains /wp-json to avoid duplication
    if (!path.includes('/wp-json')) {
      u.pathname = path + '/wp-json/' + r;
    } else {
      u.pathname = path + '/' + r;
    }
  }
  if (query) Object.entries(query).forEach(([k, val]) => u.searchParams.set(k, val));
  return u.toString();
}

// Avatar feature is temporarily disabled across the admin UI.
// These helpers now render initials-only placeholders instead of images.

const ORD_AVATAR_COLORS = ['#D94E1F', '#2E9E5B', '#D6336C', '#F5B700', '#1C1815'];

const getCustomerInitialsAvatar = (name?: string | null, isGuest = false) => {
  const initial = name ? String(name).trim().charAt(0).toUpperCase() : (isGuest ? 'G' : '#');
  const gradient = isGuest
    ? 'dd-bg-gradient-to-br dd-from-slate-400 dd-to-slate-600'
    : 'dd-bg-gradient-to-br dd-from-indigo-500 dd-to-purple-600';
  return { initial, gradient };
};

const formatCurrency = (amount: number | undefined | null, symbol: string = '') => {
  if (amount === undefined || amount === null) return `0 ${symbol}`;
  return `${amount.toLocaleString(getCurrencyIntlLocale())} ${symbol}`;
};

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
      // Invalid currency code � fall through to symbol fallback
    }
  }
  const sym = (fallbackSymbol && String(fallbackSymbol).trim()) || '';
  return `${safeAmount.toLocaleString(getCurrencyIntlLocale())}${sym ? ' ' + sym : ''}`;
}

const formatDate = (dateStr: string, locale: string = 'en-US') => {
  if (!dateStr) return '-';
  return formatDateTime(dateStr, locale, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
};

const escapeHtml = (value: unknown) => {
  const s = String(value ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

type UiLang = 'ar' | 'en' | 'de' | 'es' | 'fr' | 'hi' | 'pt' | 'ru';

const getUiLang = (): UiLang => {
  const cfg = (window as any).DracoDeskPro || {};
  const l = String(cfg.lang || cfg.locale || document.documentElement.lang || navigator.language || 'en').toLowerCase();
  if (l.startsWith('ar')) return 'ar';
  if (l.startsWith('de')) return 'de';
  if (l.startsWith('es')) return 'es';
  if (l.startsWith('fr')) return 'fr';
  if (l.startsWith('hi')) return 'hi';
  if (l.startsWith('pt')) return 'pt';
  if (l.startsWith('ru')) return 'ru';
  return 'en';
};

const wpTranslateText = (sourceText: string): string => {
  return tBySource(sourceText);
};

const getStatusLabel = (status: string, _lang: UiLang): string => {
  const normalized = String(status || '').trim().toLowerCase();
  const key = `order_status.${normalized.replace(/-/g, '_')}`;
  const translated = t(key, '');
  if (translated && translated !== key) return translated;
  const map: Record<string, string> = {
    all: 'All',
    'on-hold': 'On hold',
    pending: 'Pending payment',
    processing: 'Processing',
    completed: 'Completed',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
    failed: 'Failed',
  };
  return wpTranslateText(map[normalized] || normalized || status);
};

const getTrackingStageLabel = (stage: string, _lang: UiLang): string => {
  // ������ ������ i18n �������� (tracking_stage.*) ����� �� ���� �������� ����ɡ
  // ����� ����� ������ ��� ��� ������� �� �� ������ ��������.
  const i18nKey = `tracking_stage.${stage}`;
  const translated = t(i18nKey, '');
  if (translated && translated !== i18nKey) {
    return translated;
  }
  // fallback ���� ��������� ������ ����� ��� ���� ����� ���
  const map: Record<string, string> = {
    shipped: 'Shipped',
    out_for_delivery: 'Out for delivery',
  };
  const source = map[stage] || stage;
  return wpTranslateText(source);
};

/**
 * Tracking history rows are stored with the label that was active at write
 * time (often Arabic). Always prefer the current UI translation from the
 * stable stage id, then fall back to a translated WooCommerce status, then to
 * the stored label.
 */
const getTrackingHistoryLabel = (step: { stage?: string; label?: string }, lang: UiLang): string => {
  const stage = String(step.stage || '').trim();
  if (!stage) return String(step.label || '');
  const key = `tracking_stage.${stage}`;
  const local = t(key, '');
  if (local && local !== key) return local;
  const status = getStatusLabel(stage, lang);
  if (status && status !== stage) return status;
  return String(step.label || stage);
};

const ORDER_RECEIVED_NOTES = new Set([
  'Order received',
  'تم استلام الطلب',
  'Commande reçue',
  'Pedido recibido',
  'Bestellung erhalten',
  'Encomenda recebida',
  'Заказ получен',
  'ऑर्डर प्राप्त हुआ',
]);

const AUTO_STATUS_NOTE_PATTERN =
  /تم تحديث الحالة تلقائ|Status automatically updated|Statut mis à jour automatiquement|Estado actualizado automáticamente|Status automatisch|Estado atualizado automaticamente|Статус автоматически|स्थिति स्वचालित/;

/**
 * Translate the human-readable note stored with a tracking-history entry.
 *
 * New entries carry structured `note_meta` and can be translated exactly.
 * Legacy entries only have the localized text that was written at the time,
 * so known automatic notes are rebuilt from the current stage and everything
 * else is treated as a manual note and shown as-is.
 */
const getTrackingHistoryNote = (step: TrackingHistoryItem, lang: UiLang): string => {
  const meta = step.note_meta;
  if (meta?.key === 'order_received') {
    return t('order_note.order_received', 'Order received');
  }
  if (meta?.key === 'status_auto_updated') {
    const oldLabel = getStatusLabel(String(meta.old_status || ''), lang);
    const newLabel = getStatusLabel(String(meta.new_status || ''), lang);
    return t('order_note.status_auto_updated', 'Status automatically updated from {old} to {new}')
      .replace('{old}', oldLabel)
      .replace('{new}', newLabel);
  }

  const raw = String(step.note || '').trim();
  if (!raw) return '';
  if (ORDER_RECEIVED_NOTES.has(raw)) {
    return t('order_note.order_received', 'Order received');
  }
  if (AUTO_STATUS_NOTE_PATTERN.test(raw)) {
    const stageLabel = getTrackingHistoryLabel(step, lang);
    return t('order_note.status_auto_updated_to', 'Status updated automatically to {stage}')
      .replace('{stage}', stageLabel);
  }
  return raw;
};

const getOrderStatusVariant = (status: string): string => {
  const key = String(status || '').trim().toLowerCase();
  switch (key) {
    case 'completed': return 'completed';
    case 'processing': return 'processing';
    case 'pending': return 'pending';
    case 'on-hold': return 'onhold';
    case 'cancelled': return 'cancelled';
    case 'refunded': return 'refunded';
    case 'failed': return 'failed';
    case 'shipped': return 'shipped';
    case 'out_for_delivery': return 'shipped';
    default: return 'onhold';
  }
};

/**
 * The customer rail is a quiet secondary status cue: its colour follows the
 * order status and the two tracking stages (when enabled). Hues stay in the
 * same family as the status badges, a little deeper so a 5px strip reads well.
 */
const ORDER_STATUS_RAIL_COLORS: Record<string, string> = {
  completed: '#2E9E5B',
  processing: '#FF6B35',
  pending: '#D99A00',
  'on-hold': '#A08F79',
  onhold: '#A08F79',
  on_hold: '#A08F79',
  cancelled: '#D6336C',
  refunded: '#7E7468',
  failed: '#1C1815',
  shipped: '#7C3AED',
  out_for_delivery: '#0891B2',
  'out-for-delivery': '#0891B2',
};

const ORDER_STATUS_RAIL_FALLBACK = '#A08F79';

const getOrderRailColor = (status: string, trackingStage?: string): string => {
  const stage = CUSTOM_TRACKING_STAGES_ENABLED ? String(trackingStage || '').trim().toLowerCase() : '';
  if (stage && ORDER_STATUS_RAIL_COLORS[stage]) return ORDER_STATUS_RAIL_COLORS[stage];
  const key = String(status || '').trim().toLowerCase().replace(/^wc-/, '');
  return ORDER_STATUS_RAIL_COLORS[key] || ORDER_STATUS_RAIL_FALLBACK;
};

const getDateOptionLabel = (value: string, _lang: UiLang): string => {
  const map: Record<string, string> = {
    all: 'All time',
    today: 'Today',
    yesterday: 'Yesterday',
    last_7_days: 'Last 7 days',
    last_30_days: 'Last 30 days',
    custom: 'Custom range',
  };
  const source = map[value] || value;
  return wpTranslateText(source);
};

const formatAddressLine = (addr: {
  first_name?: string;
  last_name?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
}) => {
  const name = `${addr.first_name || ''} ${addr.last_name || ''}`.trim();
  const parts = [
    addr.address_1,
    addr.address_2,
    addr.city,
    addr.state,
    addr.postcode,
    addr.country,
  ].filter(Boolean);
  const addrText = parts.join(', ');
  return { name, addrText };
};

const printOrder = (order: Order) => {
  const uiLang = getUiLang();
  const uiDir = uiLang === 'ar' ? 'rtl' : 'ltr';
  const uiDateLocale = getCurrencyIntlLocale();

  const { name: billingName } = formatAddressLine(order.billing);
  const { name: shippingName, addrText: shippingAddress } = formatAddressLine(order.shipping);
  const customerName = (order.dracodesk_customer?.name || billingName || shippingName || t('admin.customers.customer')).trim();
  const customerEmail = order.dracodesk_customer?.email || order.billing.email || '';
  const customerPhone = order.dracodesk_customer?.phone || order.billing.phone || '';

  const stageMeta = CUSTOM_TRACKING_STAGES_ENABLED
    ? TRACKING_STAGES.find(s => s.id === order.tracking_stage)
    : undefined;
  const headerStatusText = stageMeta
    ? String(getTrackingStageLabel(stageMeta.id, uiLang) || order.tracking_stage_label || order.tracking_stage || '').trim()
    : String(getStatusLabel(String(order.status || '').trim(), uiLang) || order.status_label || order.status || '').trim();

  const itemsRows = (order.items || [])
    .map((it, idx) => {
      const lineTotal = formatCurrency(it.total, order.currency_symbol);
      const qty = Number(it.quantity || 0);
      const perUnit = qty > 0 ? (it.total / qty) : it.total;
      const unit = formatCurrency(perUnit, order.currency_symbol);
      return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td>${escapeHtml(it.name)}</td>
          <td class="center">${escapeHtml(qty)}</td>
          <td class="center">${escapeHtml(unit)}</td>
          <td class="center total">${escapeHtml(lineTotal)}</td>
        </tr>
      `;
    })
    .join('');

  const deliveredAt = order.delivered_at ? formatDate(order.delivered_at, uiDateLocale) : '';
  const note = (order.customer_note || '').trim();
  const cancellationReason = (order.cancellation_reason || '').trim();

  const doc = `
    <!doctype html>
    <html lang="${escapeHtml(uiLang)}" dir="${escapeHtml(uiDir)}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${escapeHtml(t('admin.orders.order'))} #${escapeHtml(order.order_number)}</title>
        <style>
          @page { margin: 12mm; }
          html, body { padding: 0; margin: 0; }
          :root {
            --clr-bg: #FBF6EC; --clr-ink: #1C1815; --clr-coral: #FF6B35; --clr-coral-deep: #D94E1F;
            --clr-honey: #F5B700; --clr-mint: #2E9E5B; --clr-berry: #D6336C;
            --clr-muted: #837A70; --clr-sand: #F4EBD6; --clr-line: #E9DFC9;
          }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body {
            font-family: 'Cairo', ui-sans-serif, system-ui, "Segoe UI", Tahoma, Arial, sans-serif;
            color: var(--clr-ink);
            background: var(--clr-bg);
            background-image: radial-gradient(560px 300px at 92% -40px, rgba(255,107,53,0.15), transparent 65%), radial-gradient(520px 300px at 3% 40px, rgba(245,183,0,0.13), transparent 65%);
            font-size: 13px;
            line-height: 1.6;
          }
          .wrap { max-width: 980px; margin: 0 auto; padding: 22px; }
          .header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            padding: 22px 24px;
            border: 1px solid var(--clr-ink);
            border-radius: 16px;
            background: linear-gradient(135deg, #FF6B35 0%, #FF8440 52%, #F5B700 118%);
            color: #fff;
            box-shadow: 3px 3px 0 var(--clr-ink);
          }
          .h1 { font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.02em; }
          .muted { color: #FFF3E2; font-size: 12px; margin-top: 6px; font-weight: 700; }
          .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-size: 12px;
            padding: 8px 14px;
            border-radius: 999px;
            border: 1px solid var(--clr-ink);
            color: var(--clr-ink);
            background: var(--clr-honey);
            font-weight: 800;
            white-space: nowrap;
          }
          .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
            margin-top: 16px;
          }
          .card {
            border: 1px solid var(--clr-ink);
            border-radius: 14px;
            padding: 12px 14px;
            background: #fff;
          }
          .card h3 { margin: 0 0 10px 0; font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--clr-coral-deep); font-weight: 700; }
          .row { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; padding: 6px 0; border-bottom: 1px dashed var(--clr-line); }
          .row:last-child { border-bottom: none; }
          .k { color: var(--clr-muted); font-weight: 800; }
          .v { color: var(--clr-ink); font-weight: 800; text-align: left; }
          .items { margin-top: 16px; border: 1px solid var(--clr-ink); border-radius: 14px; overflow: hidden; background: #fff; }
          .items .title { background: var(--clr-ink); color: var(--clr-bg); padding: 10px 14px; font-weight: 900; font-size: 12px; letter-spacing: 0.06em; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 10px 12px; font-size: 12px; border-bottom: 1px dashed var(--clr-line); }
          th { background: #FBF3E2; color: var(--clr-ink); font-weight: 900; text-transform: uppercase; font-size: 10px; letter-spacing: 0.06em; }
          td.num { width: 44px; color: var(--clr-muted); font-weight: 900; font-family: 'JetBrains Mono', monospace; }
          td.center, th.center { text-align: center; }
          td.total { color: var(--clr-coral-deep); font-weight: 900; font-family: 'Space Grotesk', 'Cairo', sans-serif; }
          .sum {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            padding: 12px 14px;
            border-top: 1px solid var(--clr-ink);
            background: var(--clr-sand);
            font-weight: 900;
          }
          .sum .val { font-size: 18px; color: var(--clr-coral-deep); font-family: 'Space Grotesk', 'Cairo', sans-serif; }
          .note {
            margin-top: 16px;
            border: 1px dashed var(--clr-ink);
            border-radius: 14px;
            padding: 12px 14px;
            background: #FFFDF6;
          }
          .note h3 { margin: 0 0 8px 0; font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--clr-muted); font-weight: 700; }
          .note p { margin: 0; font-size: 12px; color: var(--clr-ink); font-weight: 700; white-space: pre-wrap; }
          @media print {
            .wrap { max-width: none; padding: 0; }
            .header { box-shadow: none; }
            a { color: inherit; text-decoration: none; }
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="header">
            <div>
              <h1 class="h1">${escapeHtml(t('admin.orders.order'))} #${escapeHtml(order.order_number)}</h1>
              <div class="muted">${escapeHtml(t('admin.variable.order_date'))}: ${escapeHtml(formatDate(order.date_created, uiDateLocale))}${deliveredAt ? ` · ${escapeHtml(t('admin.orders.delivered_at'))}: ${escapeHtml(deliveredAt)}` : ''}</div>
            </div>
            <div class="badge">${escapeHtml(headerStatusText || '-')}</div>
          </div>

          <div class="grid">
            <div class="card">
              <h3>${escapeHtml(t('admin.messages.customer_data'))}</h3>
              <div class="row"><div class="k">${escapeHtml(t('common.name'))}</div><div class="v">${escapeHtml(customerName)}</div></div>
              <div class="row"><div class="k">${escapeHtml(t('common.email'))}</div><div class="v">${escapeHtml(customerEmail || '-')}</div></div>
              <div class="row"><div class="k">${escapeHtml(t('common.phone'))}</div><div class="v">${escapeHtml(customerPhone || '-')}</div></div>
            </div>

            <div class="card">
              <h3>${escapeHtml(t('admin.orders.order_data'))}</h3>
              <div class="row"><div class="k">${escapeHtml(t('admin.orders.payment_method'))}</div><div class="v">${escapeHtml(order.payment_method || '-')}</div></div>
              <div class="row"><div class="k">${escapeHtml(t('admin.orders.items_count'))}</div><div class="v">${escapeHtml(order.items_count)}</div></div>
              <div class="row"><div class="k">${escapeHtml(t('admin.orders.shipping_address'))}</div><div class="v">${escapeHtml(shippingAddress || '-')}</div></div>
            </div>
          </div>

          <div class="items">
            <div class="title">${escapeHtml(t('admin.orders.products'))}</div>
            <table>
              <thead>
                <tr>
                  <th class="center">#</th>
                  <th>${escapeHtml(t('common.product'))}</th>
                  <th class="center">${escapeHtml(t('admin.orders.qty'))}</th>
                  <th class="center">${escapeHtml(t('admin.orders.unit_price'))}</th>
                  <th class="center">${escapeHtml(t('common.total'))}</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRows || `<tr><td colspan="5" class="center">${escapeHtml(t('admin.orders.no_products_found'))}</td></tr>`}
              </tbody>
            </table>
            <div class="sum"><div>${escapeHtml(t('admin.orders.grand_total'))}</div><div class="val">${escapeHtml(formatCurrency(order.total, order.currency_symbol))}</div></div>
          </div>

          ${(note || cancellationReason) ? `
            <div class="note">
              <h3>${escapeHtml(t('admin.orders.notes'))}</h3>
              ${note ? `<p>${escapeHtml(t('admin.orders.customer_note'))}: ${escapeHtml(note)}</p>` : ''}
              ${cancellationReason ? `<p style="margin-top:10px; color:#D6336C;">${escapeHtml(t('admin.orders.cancellation_reason'))}: ${escapeHtml(cancellationReason)}</p>` : ''}
            </div>
          ` : ''}
        </div>
      </body>
    </html>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const w = iframe.contentWindow;
  const d = iframe.contentDocument || w?.document;
  if (!w || !d) {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    return;
  }

  d.open();
  d.write(doc);
  d.close();

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  w.onafterprint = cleanup;
  setTimeout(() => {
    try {
      w.focus();
      w.print();
    } finally {
      setTimeout(cleanup, 3000);
    }
  }, 80);
};

// --- Types based on API Structure ---
interface NoteItem {
  id: number;
  author_id: number;
  author_name: string;
  note: string;
  created_at: string;
}

interface OrderItem {
  id: number;
  product_id: number;
  variation_id: number;
  name: string;
  quantity: number;
  subtotal: number;
  total: number;
  image: string | null;
  options?: string[]; // Assuming API might return variation attributes here
}

interface TrackingHistoryItem {
  stage: string;
  label: string;
  timestamp: string;
  note: string;
  note_meta?: { key?: string; old_status?: string; new_status?: string };
  updated_by: number;
  user_name?: string; // Optional helper for display
}

interface Order {
  id: number;
  order_number: string;
  status: string;
  status_label: string;
  
  tracking_stage: string;
  tracking_stage_label: string;
  tracking_stage_color: string;
  tracking_history: TrackingHistoryItem[];
  
  date_created: string;
  date_modified: string;
  delivered_at: string | null;
  
  total: number;
  subtotal: number;
  shipping_total: number;
  discount_total: number;
  tax_total: number;
  currency: string;
  currency_symbol: string;
  payment_method: string;

  customer_user_id?: number;
  dracodesk_customer_linked?: boolean;
  dracodesk_customer_link_source?: string;
  
  billing: {
    first_name: string;
    last_name: string;
    company?: string;
    email: string;
    phone: string;
    address_1: string;
    address_2: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
  };
  
  shipping: {
    first_name: string;
    last_name: string;
    company?: string;
    email?: string;
    phone?: string;
    address_1: string;
    address_2: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
  };
  
  items: OrderItem[];
  items_count: number;
  
  customer_note: string;
  cancellation_reason: string | null;
  
  is_new: boolean;
  
  dracodesk_customer: {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    avatar?: string; // Helper for display
  } | null;
}

interface TopCustomer {
  id: number;
  name: string;
  email: string;
  phone: string;
  orders_count: number;
  total_spent: number;
  avatar?: string;
  registered_year?: number | null;
  registered_date?: string | null;
}

interface TopProduct {
  id: number;
  name: string;
  sku?: string;
  category?: string;
  total_qty: number;
  total_revenue: number;
  total_cost?: number;
  net_profit?: number;
  image: string | null;
}

interface TopCategory {
  id: number;
  name: string;
  units_sold: number;
  orders_count: number;
  revenue: number;
}

interface DailySalesData {
  name: string;
  current: number;
  previous: number;
}

interface OrdersStats {
  total_orders: number;
  today_orders: number;
  period_orders: number;
  total_sales: number;
  net_profit: number;
  aov: number;
  has_cost_data: boolean;
  sales_growth: number;
  orders_growth: number;
  profit_growth: number;
  aov_growth: number;
  currency_symbol: string;
  currency_code?: string;
  status_counts: Record<string, { label: string; count: number }>;
  stage_counts: Record<string, { label: string; color: string; count: number }>;
  daily_sales: DailySalesData[];
  top_products: TopProduct[];
  top_customers: TopCustomer[];
  top_categories: TopCategory[];
  completion_ratio: number;
  group_by_year?: boolean;
  group_by_month?: boolean;
  chart_interval?: string;
  store_age_months?: number;
}

interface OrdersResponse {
  orders: Order[];
  total: number;
  pages: number;
  page: number;
}

// --- Filters & Options ---
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'on-hold', label: 'On hold', color: 'dd-bg-orange-100 dd-text-orange-700 dd-border-orange-200' },
  { id: 'pending', label: 'Pending payment', color: 'dd-bg-yellow-100 dd-text-yellow-700 dd-border-yellow-200' },
  { id: 'processing', label: 'Processing', color: 'dd-bg-blue-100 dd-text-blue-700 dd-border-blue-200' },
  { id: 'completed', label: 'Completed', color: 'dd-bg-emerald-100 dd-text-emerald-700 dd-border-emerald-200' },
  { id: 'cancelled', label: 'Cancelled', color: 'dd-bg-red-100 dd-text-red-700 dd-border-red-200' },
  { id: 'refunded', label: 'Refunded', color: 'dd-bg-gray-100 dd-text-gray-700 dd-border-gray-200' },
  { id: 'failed', label: 'Failed', color: 'dd-bg-rose-100 dd-text-rose-700 dd-border-rose-200' },
];

// Extra tracking stages (do not change WooCommerce core status)
const TRACKING_STAGES = [
  { id: 'shipped', label: 'Shipped', color: 'dd-bg-purple-100 dd-text-purple-700 dd-border-purple-200' },
  { id: 'out_for_delivery', label: 'Out for Delivery', color: 'dd-bg-cyan-100 dd-text-cyan-700 dd-border-cyan-200' },
];

const DATE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom range' },
];

interface OrdersPageProps {
  onOpenCustomerChat?: (customer: { id: number; name: string; email: string | null; phone: string | null }) => void;
  onOpenCustomerProfile?: (customerId: number) => void;
  initialOpenOrderId?: number | null;
  onInitialOpenOrderConsumed?: () => void;
  onUnreadOrdersChange?: (n: number) => void;
}

export const OrderManagementPage: React.FC<OrdersPageProps> = ({ onOpenCustomerChat, onOpenCustomerProfile, initialOpenOrderId, onInitialOpenOrderConsumed, onUnreadOrdersChange }) => {
  const { canOrder, canCustomer } = usePermissions()
  const { loyaltyEnabled } = useLoyaltyStatus()
  const loyaltyVisible = loyaltyEnabled !== false
  const uiLang: UiLang = getUiLang();
  const uiDir = uiLang === 'ar' ? 'rtl' : 'ltr';
  const uiDateLocale = getCurrencyIntlLocale();

  // UI State
  const canViewOrderStats = canOrder('view_stats');
  const canDownloadOrderReports = canOrder('download_reports');
  const { isLocked } = useModules();
  const { data: ifaceSettings } = useInterfaceSettings();
  const analyticsLocked = isLocked('analytics_advanced');
  const exportReportsLocked = isLocked('export_reports');
  const customerNotesLocked = isLocked('customer_notes');
  const phoneLocked = isLocked('phone_auth');
  const chatEnabled = !isLocked('chat') && ifaceSettings?.support_mode === 'live_chat';
  // The module flag drives the visible lock; the engine handshake only guards the
  // click, so the menu never flashes a Pro badge while the engine is still booting.
  const exportEngineReady = useExportEngine();
  const [activeTab, setActiveTab] = useState<'stats' | 'list'>(canViewOrderStats ? 'stats' : 'list');
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  
  // Data State
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<OrdersStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [statsUnavailableCode, setStatsUnavailableCode] = useState<string | null>(null);
  const [statsLoadError, setStatsLoadError] = useState<string | null>(null);

  // Date Filtering State
  const [dateFilter, setDateFilter] = useState('all');
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const [customDateRange, setCustomDateRange] = useState({ start: '', end: '' });
  const [isCustomDateModalOpen, setIsCustomDateModalOpen] = useState(false);
  const [tempCustomDate, setTempCustomDate] = useState({ start: '', end: '' });

  // Sorting State
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  
  const [showTopCustomersModal, setShowTopCustomersModal] = useState(false);
  const [showTopProductsModal, setShowTopProductsModal] = useState(false);
  
  // Stats View States
  type FilterPeriod = 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'last_month' | 'this_year' | 'all_time' | 'custom';
  const [statsPeriod, setStatsPeriod] = useState<FilterPeriod>('this_month');
  const [isStatsAdvancedOpen, setIsStatsAdvancedOpen] = useState(false);
  const [isStatsDownloadOpen, setIsStatsDownloadOpen] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isStatsCSVMenuOpen, setIsStatsCSVMenuOpen] = useState(false);
  const salesChartRef = useRef<HTMLDivElement>(null);
  const [isStatsCustomDateModalOpen, setIsStatsCustomDateModalOpen] = useState(false);
  const [statsCustomDateRange, setStatsCustomDateRange] = useState({ start: '', end: '' });
  const [isStatsRefreshing, setIsStatsRefreshing] = useState(false);
  const [showPreviousPeriod, setShowPreviousPeriod] = useState(() => {
    const saved = localStorage.getItem('dracodesk_orders_compare_previous_period');
    return saved === null ? true : saved === 'true';
  });
  const [showStatsProductModal, setShowStatsProductModal] = useState(false);
  const [showStatsCustomerModal, setShowStatsCustomerModal] = useState(false);
  const [showStatsCategoriesModal, setShowStatsCategoriesModal] = useState(false);
  const [statsProductsSortMode, setStatsProductsSortMode] = useState<'qty' | 'revenue'>(() => {
    const saved = localStorage.getItem('dracodesk_products_sort_mode');
    return saved === 'revenue' ? 'revenue' : 'qty';
  });
  const [statsCategoriesSortMode, setStatsCategoriesSortMode] = useState<'revenue' | 'units'>(() => {
    const saved = localStorage.getItem('dracodesk_categories_sort_mode');
    return saved === 'units' ? 'units' : 'revenue';
  });
  const [stockAlerts, setStockAlerts] = useState<Array<{id: number; name: string; sku: string; category: string; stock: number; image: string; price: number; threshold: number}>>([]);
  const [showStockAlertsModal, setShowStockAlertsModal] = useState(false);
  const [stockQuantityModal, setStockQuantityModal] = useState<{isOpen: boolean; product: any | null}>({isOpen: false, product: null});
  const [quantityToAdd, setQuantityToAdd] = useState('');
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);
  const [smartAlertEnabled, setSmartAlertEnabled] = useState(() => {
    const saved = localStorage.getItem('dracodesk_smart_alert_enabled');
    return saved === 'true';
  });
  const [showSmartAlertTooltip, setShowSmartAlertTooltip] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);

  // Customer profile quick-view modal (opens over order details, no tab switch)
  const [customerProfileId, setCustomerProfileId] = useState<number | null>(null);
  const [customerProfileData, setCustomerProfileData] = useState<any | null>(null);
  const [customerProfileLoading, setCustomerProfileLoading] = useState(false);
  const [customerProfileError, setCustomerProfileError] = useState<string | null>(null);
  const [cpNotes, setCpNotes] = useState<NoteItem[]>([]);
  const [cpNotesLoading, setCpNotesLoading] = useState(false);
  const [cpNewNote, setCpNewNote] = useState('');
  const [cpAddingNote, setCpAddingNote] = useState(false);
  const [cpDeletingNoteId, setCpDeletingNoteId] = useState<number | null>(null);
  
  // Scroll shadows state for status dropdown
  const [scrollShadows, setScrollShadows] = useState({ top: false, bottom: false });
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  
  // Handle scroll shadows
  const handleDropdownScroll = useCallback(() => {
    const el = statusDropdownRef.current;
    if (!el) return;
    
    const hasScrollTop = el.scrollTop > 0;
    const hasScrollBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    
    setScrollShadows({ top: hasScrollTop, bottom: hasScrollBottom });
  }, []);
  
  // Check scroll shadows when dropdown opens
  useEffect(() => {
    if (isStatusDropdownOpen) {
      // Small delay to ensure DOM is ready
      setTimeout(() => handleDropdownScroll(), 50);
    } else {
      setScrollShadows({ top: false, bottom: false });
    }
  }, [isStatusDropdownOpen, handleDropdownScroll]);

  // --- API Calls ---

  // Debounce the search box: without this the list fired a REST request per keystroke.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  // Helper to build request query params
  const buildOrderParams = useCallback(() => {
    const params: Record<string, string> = {
      page: String(currentPage),
      per_page: '20',
      order: sortOrder === 'desc' ? 'DESC' : 'ASC',
    };

    if (selectedFilter !== 'all') {
      params.status = selectedFilter;
    }

    if (debouncedSearch.trim()) {
      params.search = debouncedSearch.trim();
    }

    // Date Logic
    const today = new Date();
    if (dateFilter === 'today') {
      params.after = today.toISOString().split('T')[0];
    } else if (dateFilter === 'yesterday') {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      params.after = yesterday.toISOString().split('T')[0];
      params.before = today.toISOString().split('T')[0];
    } else if (dateFilter === 'last_7_days') {
      const lastWeek = new Date(today);
      lastWeek.setDate(lastWeek.getDate() - 7);
      params.after = lastWeek.toISOString().split('T')[0];
    } else if (dateFilter === 'last_30_days') {
      const lastMonth = new Date(today);
      lastMonth.setDate(lastMonth.getDate() - 30);
      params.after = lastMonth.toISOString().split('T')[0];
    } else if (dateFilter === 'custom' && customDateRange.start && customDateRange.end) {
      params.after = customDateRange.start;
      params.before = customDateRange.end;
    }

    return params;
  }, [currentPage, selectedFilter, debouncedSearch, sortOrder, dateFilter, customDateRange]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = buildOrderParams();
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders', params);
      const res = await adminFetch(url);

      const { json, text } = await readResponseBody(res);
      if (!res.ok) {
        const msg = String(
          (json && (json.message || json.error || json?.data?.message || json?.code)) ||
          (text ? text.slice(0, 200) : '') ||
          t('admin.orders.failed_fetch_data')
        ).trim() || t('admin.orders.failed_fetch_data');
        throw new Error(msg);
      }
      
      if (json.success && json.data) {
        setOrders(json.data.orders || []);
        setTotalPages(json.data.pages || 1);
      } else {
        setOrders([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.orders.unexpected_error_occurred'));
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  }, [buildOrderParams]);

  useEffect(() => {
    if (!initialOpenOrderId || initialOpenOrderId <= 0) return;

    let cancelled = false;
    const run = async () => {
      try {
        const cfg = getConfig();
        const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/orders/${initialOpenOrderId}`);
        const res = await adminFetch(url);
        const { json } = await readResponseBody(res);
        if (!cancelled && res.ok && json && json.success && json.data) {
          setActiveTab('list');
          setSelectedOrder(json.data as Order);
        }
      } catch {
      } finally {
        if (!cancelled) {
          onInitialOpenOrderConsumed && onInitialOpenOrderConsumed();
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [initialOpenOrderId, onInitialOpenOrderConsumed]);

  // Silent refresh for orders (without showing loading state)
  const silentRefreshOrders = useCallback(async () => {
    try {
      const params = buildOrderParams();
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders', params);
      const res = await adminFetch(url);
      
      if (!res.ok) return;

      const { json } = await readResponseBody(res);
      
      if (json.success && json.data) {
        setOrders(json.data.orders || []);
        setTotalPages(json.data.pages || 1);
      }
    } catch (err) {
      // Ignore silent refresh errors
      console.error('Silent refresh error:', err);
    }
  }, [buildOrderParams]);

  const fetchStats = useCallback(async (
    period?: string,
    customStart?: string,
    customEnd?: string,
    extraParams?: Record<string, string>,
    force?: boolean
  ) => {
    if (!canOrder('view_stats')) return;
    try {
      const cfg = getConfig();
      const currentPeriod = period || statsPeriod;
      
      // Build query params
      const params: Record<string, string> = { period: currentPeriod };

      // Add custom date-range values
      if (currentPeriod === 'custom') {
        const startDate = customStart || statsCustomDateRange.start;
        const endDate = customEnd || statsCustomDateRange.end;
        if (startDate && endDate) {
          params.start_date = startDate;
          params.end_date = endDate;
        }
      }

      // Request more items to enable "View More" functionality (show 5, fetch 20)
      params.top_limit = '20';
      params.categories_limit = '20';

      if (extraParams) {
        Object.assign(params, extraParams);
      }
      if (force) {
        params.refresh = '1';
      }
      
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders/stats', params);
      // Revisiting the tab paints the last payload instantly, then refreshes.
      const cached = force ? undefined : cacheGet<any>(url, REST_CACHE_TTL);
      if (cached) {
        setStats(cached);
        setStatsUnavailableCode(null);
        setStatsLoadError(null);
      }
      const res = await adminFetch(url);
      const { json, text } = await readResponseBody(res);
      const responseCode = String(
        (json && (json.error || json.code || json?.data?.code)) || ''
      ).trim();
      
      if (!res.ok || !json || json.success !== true || !json.data) {
        if (responseCode === 'woocommerce_not_active') {
          setStats(null);
          setStatsUnavailableCode('woocommerce_not_active');
          setStatsLoadError(null);
          return;
        }

        const msg = String(
          (json && (json.message || json.error || json?.data?.message || json?.code)) ||
          (text ? text.slice(0, 200) : '') ||
          'failed_to_fetch_stats'
        ).trim();

        setStatsLoadError(msg || 'failed_to_fetch_stats');
        setStatsUnavailableCode(null);
        return;
      }

      setStats(json.data);
      cacheSet(url, json.data);
      setStatsUnavailableCode(null);
      setStatsLoadError(null);
    } catch (err) {
      setStatsUnavailableCode(null);
      setStatsLoadError(err instanceof Error ? err.message : 'failed_to_fetch_stats');
      console.error('Error fetching stats:', err);
    }
  }, [statsPeriod, statsCustomDateRange, canOrder]);

  // Fetch stock alerts
  const fetchStockAlerts = useCallback(async () => {
    if (!canOrder('view')) return;
    try {
      const cfg = getConfig();
    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/stock-alerts', {
      per_page: '20',
      smart_alert: smartAlertEnabled ? '1' : '0'
    });
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      
      if (json && json.success && json.data) {
        setStockAlerts(json.data.map((item: any) => ({
          id: item.id,
          name: item.name,
          sku: item.sku,
          category: item.category || t('admin.orders.uncategorized'),
          stock: item.stock,
          image: item.image,
          price: item.price || 0,
          threshold: item.threshold ?? 10
        })));
      }
    } catch (err) {
      console.error('Error fetching stock alerts:', err);
    }
  }, [smartAlertEnabled, canOrder]);

  const ordersRefreshLockRef = useRef(false);
  const statsRefreshLockRef = useRef(false);

  const refreshOrdersList = useCallback(async (opts?: { silent?: boolean }) => {
    if (ordersRefreshLockRef.current) return;
    if (opts?.silent) {
      if (updatingStatus || isStatusDropdownOpen || selectedOrder || isMoreFiltersOpen || isDateDropdownOpen || isCustomDateModalOpen) return;
    }
    ordersRefreshLockRef.current = true;
    try {
      if (opts?.silent) {
        await silentRefreshOrders();
      } else {
        await fetchOrders();
      }
    } finally {
      ordersRefreshLockRef.current = false;
    }
  }, [fetchOrders, silentRefreshOrders, updatingStatus, isStatusDropdownOpen, selectedOrder, isMoreFiltersOpen, isDateDropdownOpen, isCustomDateModalOpen]);

  const refreshStatsData = useCallback(async (opts?: { silent?: boolean }) => {
    // Early exit if no permission to view stats
    if (!canViewOrderStats) return;
    if (statsRefreshLockRef.current) return;
    if (opts?.silent) {
      if (isGeneratingPDF || isStatsDownloadOpen || isStatsAdvancedOpen || isStatsCustomDateModalOpen || showTopCustomersModal || showTopProductsModal || showStockAlertsModal || stockQuantityModal.isOpen) return;
    }
    statsRefreshLockRef.current = true;
    if (!opts?.silent) {
      setIsStatsRefreshing(true);
    }
    try {
      await Promise.all([
        fetchStats(undefined, undefined, undefined, undefined, !opts?.silent),
        fetchStockAlerts(),
      ]);
    } finally {
      statsRefreshLockRef.current = false;
      if (!opts?.silent) {
        setIsStatsRefreshing(false);
      }
    }
  }, [fetchStats, fetchStockAlerts, isGeneratingPDF, isStatsDownloadOpen, isStatsAdvancedOpen, isStatsCustomDateModalOpen, showTopCustomersModal, showTopProductsModal, showStockAlertsModal, stockQuantityModal.isOpen]);

  // --- Effects ---
  useEffect(() => {
    if (activeTab !== 'list') return;
    fetchOrders();
  }, [activeTab, fetchOrders]);

  useEffect(() => {
    if (activeTab !== 'stats') return;
    if (!canViewOrderStats) return;
    refreshStatsData({ silent: true });
  }, [activeTab, refreshStatsData, canViewOrderStats]);

  // Refetch stats when period changes
  useEffect(() => {
    if (activeTab !== 'stats') return;
    if (!canViewOrderStats) return;
    fetchStats(statsPeriod);
  }, [statsPeriod, canViewOrderStats]);

  useEffect(() => {
    if (activeTab !== 'stats') return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!canViewOrderStats) return;
      refreshStatsData({ silent: true });
    }, 600000);
    return () => { window.clearInterval(id); };
  }, [activeTab, refreshStatsData, canViewOrderStats]);

  useEffect(() => {
    if (activeTab !== 'list') return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      refreshOrdersList({ silent: true });
    }, 60000);
    return () => { window.clearInterval(id); };
  }, [activeTab, refreshOrdersList]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (activeTab === 'stats') {
        if (!canViewOrderStats) return;
        refreshStatsData({ silent: true });
      } else {
        refreshOrdersList({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [activeTab, refreshStatsData, refreshOrdersList, canViewOrderStats]);

  // --- Helper Getters ---
  const getCustomerName = (order: Order) => {
    if (order.dracodesk_customer?.name) return order.dracodesk_customer.name;
    const name = `${order.billing.first_name} ${order.billing.last_name}`.trim();
    return name || t('admin.customers.customer');
  };

  const getCustomerEmail = (order: Order) => order.dracodesk_customer?.email || order.billing.email;
  const getCustomerPhone = (order: Order) => order.dracodesk_customer?.phone || order.billing.phone;
  const isGuestCustomer = (order: Order) => !order.dracodesk_customer || !order.dracodesk_customer.id;

  const getCustomerAvatar = (order: Order) => {
    return getCustomerInitialsAvatar(
      getCustomerName(order),
      isGuestCustomer(order)
    );
  };

  const getOrderStatusBadges = (order: Order) => {
    const stageMeta = CUSTOM_TRACKING_STAGES_ENABLED
      ? TRACKING_STAGES.find(s => s.id === order.tracking_stage)
      : undefined;
    if (stageMeta) {
      const stageLabel = (getTrackingStageLabel(stageMeta.id, uiLang) || order.tracking_stage_label || order.tracking_stage || '').trim();
      return (
        <span className={`dd-ord-st ${getOrderStatusVariant(stageMeta.id)}`}>
          {stageLabel || '-'}
        </span>
      );
    }

    const statusKey = String(order.status || '').trim();
    const statusLabel = (getStatusLabel(statusKey, uiLang) || order.status_label || statusKey).trim();
    const isProcessing = statusKey.toLowerCase() === 'processing';
    return (
      <span className={`dd-ord-st ${getOrderStatusVariant(order.status)}`}>
        {isProcessing && <span className="pulse"></span>}
        {statusLabel}
      </span>
    );
  };

// ...
  const openOrderDetails = async (order: Order) => {
    setSelectedOrder(order);
    setIsStatusDropdownOpen(false);
    
    // Mark order as seen when it is new
    if (order.is_new) {
      try {
        const cfg = getConfig();
        const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/orders/${order.id}/mark-seen`);
        const res = await adminFetch(url, { method: 'POST' });
        const { json } = await readResponseBody(res);
        
        if (json.success) {
          // Update order in list to remove new marker
          setOrders(prev => prev.map(o => o.id === order.id ? { ...o, is_new: false } : o));
          // Update selected order
          setSelectedOrder(prev => prev ? { ...prev, is_new: false } : null);
          // Refresh the nav badge immediately from the server (authoritative count)
          if (onUnreadOrdersChange) {
            try {
              const cfg = getConfig();
              const cntUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders/new-count');
              const cntRes = await adminFetch(cntUrl);
              const { json: cntJson } = await readResponseBody(cntRes);
              if (cntJson && cntJson.success && cntJson.data && typeof cntJson.data.count === 'number') {
                onUnreadOrdersChange(cntJson.data.count);
              }
            } catch (e) {
              console.error('Error refreshing new orders count:', e);
            }
          }
        }
      } catch (err) {
        console.error('Error marking order as seen:', err);
      }
    }
  };

  // --- Customer profile quick-view (overlay over order details) ---
  const openCustomerProfile = async (customerId: number) => {
    setCustomerProfileId(customerId);
    setCustomerProfileData(null);
    setCustomerProfileError(null);
    setCustomerProfileLoading(true);
    setCpNotes([]);
    setCpNewNote('');

    const cfg = getConfig();
    try {
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/customers/${customerId}`);
      const res = await adminFetch(url);
      const { json } = await readResponseBody(res);
      if (res.ok && json && json.success && json.data) {
        setCustomerProfileData(json.data);
      } else {
        setCustomerProfileError(String((json && (json.message || json.error)) || t('admin.orders.failed_load_customer')));
      }
    } catch (err) {
      setCustomerProfileError(err instanceof Error ? err.message : t('admin.customers.network_error'));
    } finally {
      setCustomerProfileLoading(false);
    }

    // Fetch notes (same endpoint as Customers.tsx — shared storage)
    // No request while the feature is locked (ق6-5: no call, no data, no claim).
    if (customerNotesLocked) { setCpNotes([]); setCpNotesLoading(false); return; }
    setCpNotesLoading(true);
    try {
      const notesUrl = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/customers/${customerId}/notes`);
      const notesRes = await adminFetch(notesUrl);
      const { json: notesJson } = await readResponseBody(notesRes);
      if (notesJson && notesJson.success && Array.isArray(notesJson.data)) {
        setCpNotes(notesJson.data as NoteItem[]);
      }
    } catch {
      // notes are non-critical; silently ignore
    } finally {
      setCpNotesLoading(false);
    }
  };

  const closeCustomerProfile = () => {
    setCustomerProfileId(null);
    setCustomerProfileData(null);
    setCustomerProfileError(null);
    setCpNotes([]);
    setCpNewNote('');
  };

  const addCustomerNote = async () => {
    if (!customerProfileId || customerNotesLocked) return;
    const text = cpNewNote.trim();
    if (text === '') return;
    setCpAddingNote(true);
    const cfg = getConfig();
    try {
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/customers/${customerProfileId}/notes`);
      const res = await adminFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: text }),
      });
      const { json } = await readResponseBody(res);
      if (json && json.success && json.data) {
        setCpNotes((prev) => [json.data as NoteItem, ...prev]);
        setCpNewNote('');
      }
    } catch {
      // non-critical; keep text so the user can retry
    } finally {
      setCpAddingNote(false);
    }
  };

  const deleteCustomerNote = async (nid: number) => {
    if (!customerProfileId || customerNotesLocked) return;
    setCpDeletingNoteId(nid);
    const cfg = getConfig();
    try {
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/customers/${customerProfileId}/notes/${nid}`);
      const res = await adminFetch(url, { method: 'DELETE' });
      const { json } = await readResponseBody(res);
      if (json && json.success) {
        setCpNotes((prev) => prev.filter((n) => n.id !== nid));
      }
    } catch {
      // non-critical; leave note in place
    } finally {
      setCpDeletingNoteId(null);
    }
  };

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    setUpdatingStatus(true);
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/orders/${orderId}/status`);
      const res = await adminFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const { json } = await readResponseBody(res);
      
      if (json.success && json.data) {
        // Update selected order
        setSelectedOrder(json.data);
        // Update order in list
        setOrders(prev => prev.map(o => o.id === orderId ? json.data : o));
        // Refresh statistics
        fetchStats();
      }
    } catch (err) {
      console.error('Error updating order status:', err);
    } finally {
      setUpdatingStatus(false);
      setIsStatusDropdownOpen(false);
    }
  };

  // Update tracking stage only (without changing WooCommerce status)
  const updateTrackingStage = async (orderId: number, newStage: string, note?: string) => {
    setUpdatingStatus(true);
    try {
      const cfg = getConfig();
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/orders/${orderId}/tracking`);
      const res = await adminFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: newStage, note })
      });
      const { json } = await readResponseBody(res);
      
      if (json.success && json.data) {
        // Update selected order
        setSelectedOrder(json.data);
        // Update order in list
        setOrders(prev => prev.map(o => o.id === orderId ? json.data : o));
      }
    } catch (err) {
      console.error('Error updating tracking stage:', err);
    } finally {
      setUpdatingStatus(false);
      setIsStatusDropdownOpen(false);
    }
  };

  const toggleSortOrder = () => {
    setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
  };

  const handleDateSelect = (value: string) => {
    if (value === 'custom') {
      setIsDateDropdownOpen(false);
      const todayStr = new Date().toISOString().split('T')[0];
      setTempCustomDate(customDateRange.start ? customDateRange : { start: todayStr, end: todayStr });
      setIsCustomDateModalOpen(true);
    } else {
      setDateFilter(value);
      setIsDateDropdownOpen(false);
      setCurrentPage(1); // Reset page on filter change
    }
  };

  const applyCustomDate = () => {
    setCustomDateRange(tempCustomDate);
    setDateFilter('custom');
    setIsCustomDateModalOpen(false);
    setCurrentPage(1);
  };

  const getActiveDateLabel = () => {
    if (dateFilter === 'custom' && customDateRange.start) {
        return `${customDateRange.start} : ${customDateRange.end}`;
    }
    return getDateOptionLabel(dateFilter, uiLang) || t('admin.variable.order_date');
  };

  // Helper for info rows
  const InfoField = ({ label, value, icon: Icon, fullWidth = false }: any) => (
    <div className={`fld ${fullWidth ? 'is-full' : ''}`}>
      <span className="k">{Icon && <Icon size={10} />} {label}</span>
      <div className="v">{value || '-'}</div>
    </div>
  );

  // --- Render Functions ---

  const renderOrderDetailsModal = () => {
    if (!selectedOrder) return null;

    const customerName = getCustomerName(selectedOrder);
    const customerEmail = getCustomerEmail(selectedOrder);
    const customerPhone = getCustomerPhone(selectedOrder);
    const avatar = getCustomerAvatar(selectedOrder);
    const avColor = ORD_AVATAR_COLORS[Number(selectedOrder.id) % ORD_AVATAR_COLORS.length];

    const selectedStageMeta = CUSTOM_TRACKING_STAGES_ENABLED
      ? TRACKING_STAGES.find(s => s.id === selectedOrder.tracking_stage)
      : undefined;
    const hasExtraTrackingStageSelected = !!selectedStageMeta;

    const isRegisteredCustomer = !!selectedOrder.dracodesk_customer_linked || !!selectedOrder.dracodesk_customer;
    const linkSource = String(selectedOrder.dracodesk_customer_link_source || '').trim();
    const linkSourceLabel = (() => {
      if (!isRegisteredCustomer) return '';
      if (linkSource === 'wp_user_id') return t('admin.orders.linked_account');
      if (linkSource === 'wp_user_email') return t('admin.orders.matched_account_email');
      if (linkSource === 'order_meta') return t('admin.orders.previously_linked');
      if (linkSource === 'billing_email') return t('admin.orders.matched_order_email');
      if (linkSource === 'billing_phone') return t('admin.orders.matched_order_phone');
      return t('admin.orders.registered_customer');
    })();

    const profileName = isRegisteredCustomer
      ? String(selectedOrder.dracodesk_customer?.name || '').trim() || t('admin.statistics.not_available')
      : customerName;
    const profileEmail = isRegisteredCustomer
      ? String(selectedOrder.dracodesk_customer?.email || '').trim()
      : String(selectedOrder.billing.email || '').trim();
    const profilePhone = isRegisteredCustomer
      ? String(selectedOrder.dracodesk_customer?.phone || '').trim()
      : String(selectedOrder.billing.phone || '').trim();

    const s = selectedOrder.shipping;
    const b = selectedOrder.billing;
    const isShippingEmpty = !(s.first_name || s.last_name || s.address_1 || s.city || s.country);
    const shippingForDisplay = isShippingEmpty ? b : s;
    const shippingFallbackLabel = isShippingEmpty ? t('admin.orders.same_billing_address') : '';

    return (
      <div className="dd-ord-modal">
        <div className="dd-ord-modal-ov" onClick={() => setSelectedOrder(null)}></div>
        <div className="dd-ord-mcard">
          <div className="dd-ord-mhead">
            <div>
              <div className="dd-ord-big">#{selectedOrder.order_number}</div>
              <div className="dd-ord-meta">
                {getOrderStatusBadges(selectedOrder)}
                <span><Clock size={13} /> {t('admin.orders.ordered_at')}: {formatDate(selectedOrder.date_created, uiDateLocale)}</span>
              </div>
            </div>
            <div className="dd-ord-hactions">
              {canOrder('update_status') && (
                <div className="dd-ord-anchor">
                  <button
                    type="button"
                    className="dd-ord-mbtn dd-border"
                    onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                    disabled={updatingStatus}
                  >
                    {updatingStatus ? <Loader2 size={16} className="dd-ord-spin" /> : <RefreshCw size={16} />}
                    {t('admin.orders.change_status')}
                    <ChevronDown size={15} className={`dd-transition-transform ${isStatusDropdownOpen ? 'dd-rotate-180' : ''}`} />
                  </button>
                  {isStatusDropdownOpen && (
                    <>
                      <div className="dd-ord-scrim" onClick={() => setIsStatusDropdownOpen(false)}></div>
                      <div className="dd-ord-menu">
                        <div className="dd-ord-menuh">{t('orders.timeline')}</div>
                        <div ref={statusDropdownRef} onScroll={handleDropdownScroll} style={{ maxHeight: 320, overflowY: 'auto' }}>
                          {FILTERS.filter(f => f.id !== 'all').map((filter) => {
                            const isSelected = !hasExtraTrackingStageSelected && selectedOrder.status === filter.id;
                            return (
                              <button
                                type="button"
                                key={filter.id}
                                className={`dd-ord-menuitem ${isSelected ? 'is-on' : ''}`}
                                onClick={() => updateOrderStatus(selectedOrder.id, filter.id)}
                                disabled={isSelected}
                              >
                                {getStatusLabel(filter.id, uiLang)}
                                {isSelected && <Check size={14} style={{ marginInlineStart: 'auto' }} />}
                              </button>
                            );
                          })}
                          {CUSTOM_TRACKING_STAGES_ENABLED && (
                            <>
                              <div className="dd-ord-menuh">{t('admin.orders.tracking_stages')}</div>
                              {TRACKING_STAGES.map((stage) => {
                                const isSelected = hasExtraTrackingStageSelected && selectedOrder.tracking_stage === stage.id;
                                return (
                                  <button
                                    type="button"
                                    key={stage.id}
                                    className={`dd-ord-menuitem ${isSelected ? 'is-on' : ''}`}
                                    onClick={() => updateTrackingStage(selectedOrder.id, stage.id)}
                                    disabled={isSelected}
                                  >
                                    {getTrackingStageLabel(stage.id, uiLang)}
                                    {isSelected && <Check size={14} style={{ marginInlineStart: 'auto' }} />}
                                  </button>
                                );
                              })}
                            </>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
              <button
                type="button"
                className="dd-ord-mbtn dd-border"
                onClick={() => { if (selectedOrder) { setIsStatusDropdownOpen(false); printOrder(selectedOrder); } }}
              >
                <Printer size={16} /> {t('admin.orders.print')}
              </button>
              <button type="button" className="dd-ord-mclose" onClick={() => setSelectedOrder(null)}><X size={18} /></button>
            </div>
          </div>

          <div className="dd-ord-mbody">
            <div className="dd-ord-mcols">
              <div className="dd-ord-mcol">
                <div className="dd-ord-box">
                  <div className="dd-ord-box-h">
                    <Box size={16} /> {t('admin.orders.products')}
                    <span className="cnt">{selectedOrder.items_count}</span>
                  </div>
                  <div className="dd-ord-box-b">
                    {selectedOrder.items.map(item => (
                      <div key={item.id} className="dd-ord-item">
                        <span className="ithumb">
                          {item.image ? <img src={item.image} alt={item.name} /> : <Box size={22} />}
                        </span>
                        <div className="imain">
                          <b>{item.name}</b>
                          <div className="irow">
                            <span>{t('admin.orders.qty')}: {item.quantity}</span>
                            <span className="amt">{formatCurrency(item.total, selectedOrder.currency_symbol)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="dd-ord-box">
                  <div className="dd-ord-box-h">
                    <MapPin size={16} /> {t('customer.orders.shipping_details')}
                    {shippingFallbackLabel && <span className="cnt">{shippingFallbackLabel}</span>}
                  </div>
                  <div className="dd-ord-box-b">
                    <div className="dd-ord-info">
                      <InfoField label={t('common.name')} value={`${shippingForDisplay.first_name} ${shippingForDisplay.last_name}`} icon={User} />
                      {shippingForDisplay.company && <InfoField label={t('admin.orders.company')} value={shippingForDisplay.company} icon={Tag} />}
                      <InfoField label={t('common.phone')} value={shippingForDisplay.phone || '-'} icon={Phone} />
                      <InfoField label={t('common.email')} value={shippingForDisplay.email || '-'} icon={Mail} />
                      <InfoField label={t('orders.city')} value={shippingForDisplay.city} />
                      {shippingForDisplay.state && <InfoField label={t('admin.orders.state')} value={shippingForDisplay.state} />}
                      <InfoField label={t('admin.orders.postcode')} value={shippingForDisplay.postcode} />
                      <InfoField label={t('admin.orders.address_1')} value={shippingForDisplay.address_1} fullWidth={true} />
                      {shippingForDisplay.address_2 && <InfoField label={t('admin.orders.address_2')} value={shippingForDisplay.address_2} fullWidth={true} />}
                      <InfoField label={t('orders.country')} value={shippingForDisplay.country} icon={Globe} />
                    </div>
                  </div>
                </div>

                <div className="dd-ord-box">
                  <div className="dd-ord-box-h"><Receipt size={16} /> {t('admin.orders.billing_details')}</div>
                  <div className="dd-ord-box-b">
                    <div className="dd-ord-info">
                      <InfoField label={t('common.name')} value={`${selectedOrder.billing.first_name} ${selectedOrder.billing.last_name}`} icon={User} />
                      {selectedOrder.billing.company && <InfoField label={t('admin.orders.company')} value={selectedOrder.billing.company} icon={Tag} />}
                      <InfoField label={t('orders.city')} value={selectedOrder.billing.city} />
                      {selectedOrder.billing.state && <InfoField label={t('admin.orders.state')} value={selectedOrder.billing.state} />}
                      <InfoField label={t('admin.orders.postcode')} value={selectedOrder.billing.postcode} />
                      <InfoField label={t('admin.orders.address_1')} value={selectedOrder.billing.address_1} fullWidth={true} />
                      {selectedOrder.billing.address_2 && <InfoField label={t('admin.orders.address_2')} value={selectedOrder.billing.address_2} fullWidth={true} />}
                      <InfoField label={t('orders.country')} value={selectedOrder.billing.country} icon={Globe} />
                      <InfoField label={t('common.phone')} value={selectedOrder.billing.phone} icon={Phone} />
                      <InfoField label={t('common.email')} value={selectedOrder.billing.email} icon={Mail} />
                      <InfoField label={t('admin.orders.payment_method')} value={selectedOrder.payment_method} icon={CreditCard} />
                    </div>
                  </div>
                </div>

                <div className="dd-ord-box">
                  <div className="dd-ord-box-h"><DollarSign size={16} /> {t('admin.orders.payment_summary')}</div>
                  <div className="dd-ord-box-b">
                    <div className="dd-ord-sum">
                      <span className="k">{t('common.subtotal')}</span>
                      <span className="v">{formatCurrency(selectedOrder.subtotal ?? 0, selectedOrder.currency_symbol)}</span>
                    </div>
                    {(selectedOrder.discount_total ?? 0) > 0 && (
                      <div className="dd-ord-sum">
                        <span className="k">{t('common.discount')}</span>
                        <span className="v neg">- {formatCurrency(selectedOrder.discount_total ?? 0, selectedOrder.currency_symbol)}</span>
                      </div>
                    )}
                    <div className="dd-ord-sum">
                      <span className="k">{t('common.shipping')}</span>
                      <span className="v">{formatCurrency(selectedOrder.shipping_total ?? 0, selectedOrder.currency_symbol)}</span>
                    </div>
                    {(selectedOrder.tax_total ?? 0) > 0 && (
                      <div className="dd-ord-sum">
                        <span className="k">{t('common.tax')}</span>
                        <span className="v">{formatCurrency(selectedOrder.tax_total ?? 0, selectedOrder.currency_symbol)}</span>
                      </div>
                    )}
                    <div className="dd-ord-sum total">
                      <span className="k">{t('admin.orders.grand_total')}</span>
                      <span className="v">{formatCurrency(selectedOrder.total, selectedOrder.currency_symbol)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="dd-ord-mcol">
                <div className="dd-ord-box">
                  <div className="dd-ord-box-h"><User size={16} /> {t('admin.orders.customer_details')}</div>
                  <div className="dd-ord-box-b">
                    <div className="dd-ord-cust">
                      <span className="dd-ord-avatar" style={{ background: avColor }}>{avatar.initial}</span>
                      <div className="info">
                        <b>{profileName}</b>
                        <span>{isRegisteredCustomer ? `${t('admin.orders.registered_customer')}${linkSourceLabel ? ` · ${linkSourceLabel}` : ''}` : t('admin.orders.guest_customer')}</span>
                      </div>
                    </div>
                    <div className="dd-ord-contact">
                      <div className="ln">
                        <span className="cic"><Phone size={15} /></span>
                        <div>
                          <div className="dd-ord-mono">{t('common.phone')}</div>
                          <div dir={profilePhone ? 'ltr' : undefined} style={{ color: 'var(--clr-ink)', fontWeight: 800 }}>{profilePhone ? profilePhone : isRegisteredCustomer ? t('admin.customers.no_phone_number', 'No phone number on file') : '-'}</div>
                        </div>
                      </div>
                      <div className="ln">
                        <span className="cic"><Mail size={15} /></span>
                        <div>
                          <div className="dd-ord-mono">{t('common.email')}</div>
                          <div style={{ color: 'var(--clr-ink)', fontWeight: 800 }}>{profileEmail ? profileEmail : isRegisteredCustomer ? t('admin.statistics.not_available') : '-'}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {isRegisteredCustomer && selectedOrder.dracodesk_customer?.id && (
                    <div style={{ padding: '12px 16px', borderTop: '1px dashed var(--clr-line)' }}>
                      <div className="dd-ord-cmbtns">
                        {chatEnabled && canCustomer('send_message') && (
                          <button
                            type="button"
                            className="dd-ord-cmbtn chat dd-border"
                            onClick={() => {
                              setSelectedOrder(null);
                              window.dispatchEvent(new CustomEvent('dracodesk-open-chat', {
                                detail: { customerId: selectedOrder.dracodesk_customer?.id }
                              }));
                            }}
                          >
                            <MessageCircle size={15} /> {t('admin.orders.chat')}
                          </button>
                        )}
                        {canCustomer('view') && (
                          <button
                            type="button"
                            className="dd-ord-cmbtn prof dd-border"
                            onClick={() => {
                              const cid = selectedOrder.dracodesk_customer?.id;
                              if (cid) {
                                openCustomerProfile(cid);
                              }
                            }}
                          >
                            <User size={15} /> {t('common.customer_profile')}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedOrder.customer_note && (
                  <div className="dd-ord-note">
                    <AlertTriangle size={18} />
                    <div>
                      <b>{t('admin.orders.customer_notes')}</b>
                      <p>{selectedOrder.customer_note}</p>
                    </div>
                  </div>
                )}

                <div className="dd-ord-box">
                  <div className="dd-ord-box-h"><Activity size={16} /> {t('admin.orders.tracking_history')}</div>
                  <div className="dd-ord-box-b">
                    {selectedOrder.tracking_history && selectedOrder.tracking_history.length > 0 ? (
                      <div className="dd-ord-timeline">
                        {selectedOrder.tracking_history.map((step, index) => (
                          <div key={index} className="dd-ord-tl">
                            <b>{getTrackingHistoryLabel(step, uiLang)}</b>
                            {(() => {
                              const noteText = getTrackingHistoryNote(step, uiLang);
                              return noteText ? (
                                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--clr-sub)', marginTop: 2 }}>{noteText}</div>
                              ) : null;
                            })()}
                            <div className="tm">
                              {formatDate(step.timestamp, uiDateLocale)}
                              {step.updated_by > 0 ? ` · ${t('admin.orders.user')}: ${step.updated_by}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--clr-muted)' }}>{t('admin.orders.no_tracking_history_order')}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="dd-ord-mfoot">
            <span className="dd-ord-mono">#{selectedOrder.order_number} · {formatDate(selectedOrder.date_created, uiDateLocale)}</span>
            <div className="dd-ord-cmbtns">
              <button type="button" className="dd-ord-cmbtn prof dd-border" onClick={() => setSelectedOrder(null)}>{t('common.close')}</button>
            </div>
          </div>
        </div>
      </div>
    );
  };
  const renderCustomDateModal = () => {
    if (!isCustomDateModalOpen) return null;

    const startVal = tempCustomDate.start;
    const endVal = tempCustomDate.end;
    const hasRange = !!startVal && !!endVal;
    const isValidRange = hasRange && startVal <= endVal;

    return (
      <div className="dd-ord-modal" style={{ direction: uiDir }}>
        <div className="dd-ord-modal-ov" onClick={() => setIsCustomDateModalOpen(false)}></div>
        <div className="dd-ord-mcard is-narrow">
          <div className="dd-ord-mhead">
            <div>
              <div className="dd-ord-big">{t('admin.orders.select_date_range')}</div>
              <div className="dd-ord-meta">{t('admin.orders.choose_custom_period_filter_orders')}</div>
            </div>
            <button type="button" className="dd-ord-mclose" onClick={() => setIsCustomDateModalOpen(false)} aria-label={t('common.close')}>
              <X size={18} />
            </button>
          </div>

          <div className="dd-ord-mbody">
            <div className="dd-ord-mcols" style={{ gridTemplateColumns: '1fr' }}>
              <div className="dd-ord-mcol">
                <div className="dd-ord-field">
                  <label><Calendar size={12} /> {t('admin.statistics.from_date')}</label>
                  <input
                    type="date"
                    value={startVal}
                    onChange={(e) => setTempCustomDate({ ...tempCustomDate, start: e.target.value })}
                    className="dd-ord-input"
                  />
                </div>
                <div className="dd-ord-field">
                  <label><Calendar size={12} /> {t('admin.statistics.to_date')}</label>
                  <input
                    type="date"
                    value={endVal}
                    min={startVal || undefined}
                    onChange={(e) => setTempCustomDate({ ...tempCustomDate, end: e.target.value })}
                    className="dd-ord-input"
                  />
                </div>
                {hasRange && !isValidRange && (
                  <div className="dd-ord-warn">
                    <AlertTriangle size={14} />
                    {t('admin.orders.end_date_must_after_start_date')}
                  </div>
                )}
                {isValidRange && (
                  <div className="dd-ord-range">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><Calendar size={16} /> {t('admin.orders.selected_range')}</span>
                    <span className="dd-ord-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>{startVal} <ArrowRight size={14} className="arr" /> {endVal}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="dd-ord-mfoot">
            <span className="dd-ord-mono">{t('admin.customers.custom_range')}</span>
            <div className="dd-ord-cmbtns">
              <button type="button" className="dd-ord-cmbtn prof dd-border" onClick={() => setIsCustomDateModalOpen(false)}>{t('common.cancel')}</button>
              <button
                type="button"
                className="dd-ord-cmbtn chat dd-border"
                onClick={applyCustomDate}
                disabled={!isValidRange}
                style={{ opacity: isValidRange ? 1 : .4, cursor: isValidRange ? 'pointer' : 'not-allowed' }}
              >
                <Check size={15} /> {t('admin.orders.apply_filter')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderCustomerProfileModal = () => {
    if (customerProfileId === null) return null;
    const d = customerProfileData;
    const avatar = getCustomerInitialsAvatar(d?.name, false);
    const avColor = ORD_AVATAR_COLORS[Number(d?.id || 0) % ORD_AVATAR_COLORS.length];
    const isBanned = !!d?.banned;
    const currencySymbol = String(((window as any).DracoDeskPro || {}).currencySymbol || '');

    return (
      <div className="dd-ord-modal" style={{ direction: uiDir, zIndex: 100010 }}>
        <div className="dd-ord-modal-ov" onClick={closeCustomerProfile}></div>
        <div className="dd-ord-pfcard">
          <div className="dd-ord-pfhead" style={{ position: 'relative' }}>
            <span className="pfic" style={{ background: avColor }}>{customerProfileLoading ? <User size={20} /> : avatar.initial}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              {customerProfileLoading ? (
                <>
                  <div className="dd-ord-skel-line" style={{ height: 20, width: 176, marginBottom: 8 }} />
                  <div className="dd-ord-skel-line" style={{ height: 11, width: 96 }} />
                </>
              ) : (
                <>
                  <h3 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d?.name || t('admin.customers.customer')}</h3>
                  <div className="pfbadges">
                    <span className="pfb">#{d?.id}</span>
                    {isBanned && <span className="pfb" style={{ background: 'var(--clr-berry)', color: '#fff' }}><AlertOctagon size={10} /> {t('admin.customers.banned')}</span>}
                    {d?.status && !isBanned && <span className="pfb" style={{ background: 'var(--clr-mint)', color: '#fff' }}><CheckCircle2 size={10} /> {t('common.active')}</span>}
                  </div>
                </>
              )}
            </div>
            <button type="button" className="dd-ord-mclose" onClick={closeCustomerProfile} aria-label={t('common.close')}>
              <X size={18} />
            </button>
          </div>

          <div className="dd-ord-pfbody">
            {customerProfileError ? (
              <div className="dd-ord-warn" style={{ display: 'flex', width: '100%', borderRadius: 12, padding: '12px 14px' }}>
                <AlertTriangle size={16} className="dd-shrink-0" />
                {customerProfileError}
              </div>
            ) : customerProfileLoading ? (
              <div className="dd-ord-pfload">
                <Loader2 size={18} className="dd-ord-spin" />
                <span>{t('common.loading', 'Loading...')}</span>
              </div>
            ) : d ? (
              <>
                <div className="dd-ord-pfcards">
                  <div className="cell">
                    <div className="k"><Mail size={12} /> {t('common.email')}</div>
                    <div className="v" style={{ wordBreak: 'break-all' }}>{d.email || '-'}</div>
                  </div>
                  {(!phoneLocked || d.phone) && (
                    <div className="cell">
                      <div className="k"><Phone size={12} /> {t('common.phone')}</div>
                      <div className="v">{d.phone || t('admin.customers.no_phone_number', 'No phone number on file')}</div>
                    </div>
                  )}
                  <div className="cell">
                    <div className="k"><Calendar size={12} /> {t('admin.messages.registered_at')}</div>
                    <div className="v">{d.registered_at ? formatDate(d.registered_at, uiDateLocale) : '-'}</div>
                  </div>
                  <div className="cell">
                    <div className="k"><ShoppingBag size={12} /> {t('common.orders')}</div>
                    <div className="v big">{d.orders_count || 0}</div>
                  </div>
                  <div className="cell">
                    <div className="k"><DollarSign size={12} /> {t('admin.statistics.total_spent')}</div>
                    <div className="v big">{formatCurrency(d.orders_total, currencySymbol)}</div>
                  </div>
                  {loyaltyVisible && (
                    <div className="cell">
                      <div className="k"><Gift size={12} /> {t('admin.loyalty.points')}</div>
                      <div className="v big">{d.loyalty_balance || 0}</div>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 16 }}>
                  {customerNotesLocked ? (
                    <LockedProCard
                      icon={FileText}
                      art="notes"
                      title={t('admin.customers.notes_locked_title', 'Customer notes are available in DracoDesk Pro')}
                      desc={t('admin.customers.notes_locked_desc', 'Keep private notes about each customer, visible only to your team.')}
                    />
                  ) : (
                    <div className="dd-ord-box">
                      <div className="dd-ord-box-h">
                        <FileText size={16} /> {t('admin.orders.notes')}
                        {cpNotes.length > 0 && <span className="cnt">{cpNotes.length}</span>}
                      </div>
                      <div className="dd-ord-box-b" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '34vh', overflowY: 'auto' }}>
                        {cpNotesLoading ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {[0, 1, 2].map(i => <div key={i} style={{ height: 56, background: '#FFFDF6', borderRadius: 12, border: '1px dashed var(--clr-line)' }}></div>)}
                          </div>
                        ) : cpNotes.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--clr-muted)' }}>
                            <div style={{ width: 48, height: 48, borderRadius: '50%', border: '1px dashed var(--clr-edge-soft)', background: 'var(--clr-sand)', display: 'grid', placeItems: 'center', margin: '0 auto 12px', color: 'var(--clr-ink)' }}>
                              <FileText size={20} />
                            </div>
                            <p style={{ fontWeight: 800, fontSize: 13 }}>{t('admin.orders.no_notes_yet')}</p>
                            <p style={{ fontSize: 12, fontWeight: 700 }}>{t('admin.orders.add_note')}</p>
                          </div>
                        ) : (
                          cpNotes.map((n) => (
                            <div key={n.id} style={{ position: 'relative', background: '#FFFDF6', border: '1px solid var(--clr-line)', borderRadius: 12, padding: '11px 12px 11px 14px', borderInlineStartWidth: 4, borderInlineStartColor: 'var(--clr-coral)' }}>
                              <p style={{ fontSize: 12.5, fontWeight: 700, wordBreak: 'break-word', whiteSpace: 'pre-wrap', color: 'var(--clr-ink)' }}>{n.note}</p>
                              <div className="dd-ord-mono" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 10, color: 'var(--clr-muted)' }}>
                                <User size={9} />
                                <span>{n.author_name || t('admin.tickets.admin_tag')}</span>
                                <span>•</span>
                                <span>{formatDate(n.created_at, uiDateLocale)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteCustomerNote(n.id)}
                                disabled={cpDeletingNoteId === n.id}
                                title={t('common.remove')}
                                aria-label={t('common.remove')}
                                style={{ position: 'absolute', top: 8, insetInlineEnd: 8, width: 24, height: 24, borderRadius: 8, display: 'grid', placeItems: 'center', border: 0, background: 'transparent', color: 'var(--clr-muted)', cursor: 'pointer' }}
                              >
                                {cpDeletingNoteId === n.id ? <Loader2 size={12} className="dd-ord-spin" /> : <X size={12} />}
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                      <div style={{ padding: '12px 16px', borderTop: '1.5px dashed var(--clr-line)', background: '#FFFDF6', display: 'flex', alignItems: 'center', gap: 9 }}>
                        <input
                          type="text"
                          value={cpNewNote}
                          onChange={(e) => setCpNewNote(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter' && !cpAddingNote && cpNewNote.trim()) addCustomerNote(); }}
                          placeholder={t('admin.orders.add_note')}
                          className="dd-ord-input"
                          style={{ flex: 1 }}
                        />
                        <button
                          type="button"
                          className="dd-ord-cmbtn chat dd-border"
                          onClick={addCustomerNote}
                          disabled={cpAddingNote || !cpNewNote.trim()}
                          style={{ opacity: (cpAddingNote || !cpNewNote.trim()) ? .4 : 1, cursor: (cpAddingNote || !cpNewNote.trim()) ? 'not-allowed' : 'pointer' }}
                        >
                          {cpAddingNote ? <Loader2 size={12} className="dd-ord-spin" /> : <Plus size={12} />}
                          {t('common.add')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const renderTopCustomersModal = () => {
    if (!showTopCustomersModal || !stats?.top_customers) return null;
    return (
      <div className="dd-fixed dd-inset-0 dd-z-[99999] dd-flex dd-items-center dd-justify-center dd-p-4">
        <div className="dd-absolute dd-inset-0 dd-bg-gray-900/60 dd-backdrop-blur-sm" onClick={() => setShowTopCustomersModal(false)}></div>
        <div className="dd-bg-white dd-w-full dd-max-w-4xl dd-rounded-3xl dd-shadow-2xl dd-relative dd-z-10 dd-overflow-hidden dd-flex dd-flex-col dd-max-h-[90vh] dd-animate-in dd-zoom-in-95 dd-duration-300">
          <div className="dd-p-6 dd-border-b dd-border-gray-100 dd-flex dd-justify-between dd-items-center dd-bg-gray-50">
            <h3 className="dd-text-xl dd-font-bold dd-text-gray-900 dd-flex dd-items-center dd-gap-2"><User className="dd-text-indigo-600" /> {t('admin.orders.top_ordering_customers')}</h3>
            <button onClick={() => setShowTopCustomersModal(false)} className="dd-w-8 dd-h-8 dd-rounded-full hover:dd-bg-gray-200 dd-flex dd-items-center dd-justify-center dd-text-gray-500"><X size={20}/></button>
          </div>
          <div className="dd-flex-1 dd-overflow-y-auto dd-p-6">
             <table className="dd-w-full dd-text-right">
               <thead className="dd-bg-gray-50 dd-text-gray-500 dd-text-xs dd-font-bold dd-uppercase">
                 <tr>
                   <th className="dd-px-4 dd-py-3 dd-rounded-r-lg">{t('admin.customers.customer')}</th>
                   <th className="dd-px-4 dd-py-3 dd-text-center">{t('common.orders')}</th>
                   <th className="dd-px-4 dd-py-3">{t('admin.statistics.total_spent')}</th>
                    <th className="dd-px-4 dd-py-3 dd-rounded-l-lg">{t('admin.customers.customer_id')}</th>
                 </tr>
               </thead>
               <tbody className="dd-divide-y dd-divide-gray-50">
                 {stats.top_customers.map((cust) => (
                   <tr key={cust.id} className="hover:dd-bg-gray-50 dd-transition-colors">
                     <td className="dd-px-4 dd-py-4">
                        <div className="dd-flex dd-items-center dd-gap-3">
                          <div className="dd-flex dd-items-center dd-justify-center dd-w-10 dd-h-10 dd-rounded-full dd-bg-gradient-to-br dd-from-indigo-500 dd-to-purple-600 dd-text-white dd-font-black dd-text-sm dd-border dd-border-white dd-shadow-sm">
                            {cust.name ? String(cust.name).charAt(0).toUpperCase() : '#'}
                          </div>
                          <div>
                             <span className="dd-font-bold dd-text-gray-900 dd-text-sm dd-block">{cust.name}</span>
                             <span className="dd-text-xs dd-text-gray-400">{cust.email}</span>
                          </div>
                        </div>
                     </td>
                     <td className="dd-px-4 dd-py-4 dd-text-center">
                       <span className="dd-bg-indigo-50 dd-text-indigo-700 dd-font-bold dd-px-2 dd-py-1 dd-rounded dd-text-xs">{cust.orders_count}</span>
                     </td>
                     <td className="dd-px-4 dd-py-4 dd-font-bold dd-text-emerald-600 dd-text-sm">{formatCurrency(cust.total_spent, stats.currency_symbol)}</td>
                    <td className="dd-px-4 dd-py-4">
                      <span className="dd-inline-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-1.5 dd-rounded-lg dd-bg-slate-100 dd-text-slate-600 dd-border dd-border-slate-200 dd-text-xs dd-font-bold">
                        {t('admin.customers.customer_id')}: <Hash size={12} className="dd-text-slate-400" />{cust.id}
                      </span>
                    </td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
        </div>
      </div>
    );
  };

  const renderTopProductsModal = () => {
    if (!showTopProductsModal || !stats?.top_products) return null;
    return (
      <div className="dd-fixed dd-inset-0 dd-z-[99999] dd-flex dd-items-center dd-justify-center dd-p-4">
        <div className="dd-absolute dd-inset-0 dd-bg-gray-900/60 dd-backdrop-blur-sm" onClick={() => setShowTopProductsModal(false)}></div>
        <div className="dd-bg-white dd-w-full dd-max-w-3xl dd-rounded-3xl dd-shadow-2xl dd-relative dd-z-10 dd-overflow-hidden dd-flex dd-flex-col dd-max-h-[90vh] dd-animate-in dd-zoom-in-95 dd-duration-300">
          <div className="dd-p-6 dd-border-b dd-border-gray-100 dd-flex dd-justify-between dd-items-center dd-bg-gray-50">
            <h3 className="dd-text-xl dd-font-bold dd-text-gray-900 dd-flex dd-items-center dd-gap-2"><Award className="dd-text-amber-500" /> {t('admin.orders.top_selling_products')}</h3>
            <button onClick={() => setShowTopProductsModal(false)} className="dd-w-8 dd-h-8 dd-rounded-full hover:dd-bg-gray-200 dd-flex dd-items-center dd-justify-center dd-text-gray-500"><X size={20}/></button>
          </div>
          <div className="dd-flex-1 dd-overflow-y-auto dd-p-6 dd-space-y-4">
             {stats.top_products.map((prod, i) => (
               <div key={i} className="dd-flex dd-items-center dd-gap-4 dd-p-4 dd-border dd-border-gray-100 dd-rounded-xl hover:dd-bg-gray-50 dd-transition-colors">
                 <div className="dd-relative dd-w-16 dd-h-16 dd-rounded-xl dd-overflow-hidden dd-bg-gray-100 dd-border dd-border-gray-200 dd-shrink-0">
                   {prod.image ? (
                     <img src={prod.image} className="dd-w-full dd-h-full dd-object-cover" alt="" />
                   ) : (
                     <div className="dd-flex items-center justify-center dd-w-full dd-h-full"><Box /></div>
                   )}
                   <div className="dd-absolute dd-top-0 dd-left-0 dd-bg-amber-500 dd-text-white dd-text-[10px] dd-px-1.5 dd-py-0.5 dd-rounded-br-lg dd-font-bold">#{i+1}</div>
                 </div>
                 <div className="dd-flex-1">
                   <div className="dd-flex dd-justify-between dd-items-start dd-mb-1">
                      <h4 className="dd-font-bold dd-text-gray-800 dd-text-sm">{prod.name}</h4>
                   </div>
                   <div className="dd-w-full dd-bg-gray-100 dd-rounded-full dd-h-2 dd-overflow-hidden dd-mb-2">
                     {/* Normalized width logic could be improved based on max value */}
                     <div className="dd-bg-indigo-600 dd-h-full dd-rounded-full" style={{ width: `50%` }}></div>
                   </div>
                   <div className="dd-flex dd-justify-between dd-text-xs dd-text-gray-500 dd-font-medium">
                       <span>{prod.total_qty} {t('admin.statistics.sales')}</span>
                       <span className="dd-text-emerald-600 dd-font-bold">{t('common.total')}: {formatCurrency(prod.total_revenue, stats.currency_symbol)}</span>
                   </div>
                 </div>
               </div>
             ))}
          </div>
        </div>
      </div>
    );
  };

  // --- Stats View Metadata ---
  // Build label for custom range
  const getCustomLabel = () => {
    if (statsCustomDateRange.start && statsCustomDateRange.end) {
      const startDate = new Date(statsCustomDateRange.start);
      const endDate = new Date(statsCustomDateRange.end);
      const formatShortDate = (d: Date) => d.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'short' });
      return `${formatShortDate(startDate)} - ${formatShortDate(endDate)}`;
    }
    return t('admin.customers.custom_range');
  };

  const PERIOD_LABELS: Record<FilterPeriod, { label: string; compareLabel: string }> = {
    today: { label: t('common.today'), compareLabel: t('common.yesterday') },
    yesterday: { label: t('common.yesterday'), compareLabel: t('admin.statistics.two_days_ago') },
    last_7_days: { label: t('admin.statistics.last_7_days'), compareLabel: t('admin.statistics.previous_week') },
    this_month: { label: t('common.this_month'), compareLabel: t('admin.statistics.last_month') },
    last_month: { label: t('admin.statistics.last_month'), compareLabel: t('admin.statistics.previous_month') },
    this_year: { label: t('common.this_year'), compareLabel: t('admin.statistics.last_year') },
    all_time: { label: t('admin.coupons.all_time'), compareLabel: '' },
    custom: { label: getCustomLabel(), compareLabel: t('admin.statistics.previous_period') },
  };

  const renderStatsView = () => {
    if (!stats) {
      if (statsUnavailableCode === 'woocommerce_not_active') {
        return (
          <div className="dd-ord-centerbox">
            <div className="ic" style={{ background: 'var(--clr-honey-soft)', color: '#8A6D00' }}>
              <AlertTriangle size={30} />
            </div>
            <h3>{t('admin.orders.analytics_unavailable')}</h3>
            <p>{t('admin.orders.sorry_analytics_tab_depends_store_data')}</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
              <button onClick={() => refreshStatsData({ silent: false })} className="dd-ord-btn dd-border is-dark">
                <RefreshCw size={16} />
                {t('common.refresh')}
              </button>
            </div>
          </div>
        );
      }

      if (statsLoadError) {
        return (
          <div className="dd-ord-centerbox">
            <div className="ic" style={{ background: 'var(--clr-berry-soft)', color: 'var(--clr-berry)' }}>
              <AlertOctagon size={30} />
            </div>
            <h3>{t('admin.orders.analytics_unavailable')}</h3>
            <p>{t('admin.orders.unable_load_analytics_data_right_now')}</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
              <button onClick={() => refreshStatsData({ silent: false })} className="dd-ord-btn dd-border is-dark">
                <RefreshCw size={16} />
                {t('common.refresh')}
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="dd-ord-load">
          <Loader2 className="dd-ord-spin" size={34} />
        </div>
      );
    }

    const periodLabels = PERIOD_LABELS[statsPeriod];
    // ������� ���������� �������: ����� ��� group_by_year/group_by_month �������� �� ������.
    const isYearlyGrouping = (stats?.group_by_year === true);
    const isMonthlyGrouping = (stats?.group_by_month === true);
    const isAllTimeYearly = (statsPeriod === 'all_time' && isYearlyGrouping);
    const isCustomSingleDay = statsPeriod === 'custom' && !!statsCustomDateRange.start && !!statsCustomDateRange.end && statsCustomDateRange.start === statsCustomDateRange.end;
    // BarChart ������� �������ʺ AreaChart ������ �������.
    const chartType = (statsPeriod === 'today' || statsPeriod === 'yesterday' || isCustomSingleDay || isYearlyGrouping) ? 'bar' : 'area';
    const trendDisplayLabel = !periodLabels.compareLabel ? t('admin.orders.since_beginning') : `${t('admin.statistics.compared_to')} ${periodLabels.compareLabel}`;

    // ������ ������ �����: ����� ����� ��� ������ (name) ��� ��� �������.
    // - daily: "7 �����" ��� ����� ������ "7" (������ date ������ ��� ����).
    // - monthly/yearly/hourly: ����� name ��� �� �� ������ (���� ������� �������).
    const chartData = (stats?.daily_sales || []).map((d: any) => {
      const isDailyMode = !isYearlyGrouping && !isMonthlyGrouping
        && statsPeriod !== 'today' && statsPeriod !== 'yesterday' && !isCustomSingleDay;
      let displayName = String(d?.name ?? '');
      if (isDailyMode && d?.date) {
        const dt = new Date(d.date);
        if (dt && !Number.isNaN(dt.getTime())) {
          displayName = dt.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long' });
        }
      }
      return { ...d, name: displayName };
    });

    // Use real data from API
    const topProducts = (stats.top_products || [])
      .map(p => ({
        id: p.id,
        name: p.name,
        sku: p.sku || '',
        category: p.category || '',
        sales: p.total_qty,
        revenue: p.total_revenue,
        netProfit: p.net_profit || 0,
        totalCost: p.total_cost || 0,
        img: p.image || ''
      }))
      .sort((a: any, b: any) => (
        statsProductsSortMode === 'revenue'
          ? (Number(b.revenue || 0) - Number(a.revenue || 0))
          : (Number(b.sales || 0) - Number(a.sales || 0))
      ));

    const topCustomers = (stats.top_customers || [])
      .map(c => ({
        id: c.id,
        name: c.name,
        avatar: undefined,
        email: c.email || '',
        phone: c.phone || '',
        orders: c.orders_count,
        total: c.total_spent,
        registeredDate: c.registered_date || null,
        registeredYear: c.registered_year || null
      }))
      .sort((a: any, b: any) => (Number(b.total || 0) - Number(a.total || 0)));

    const topCategories = (stats.top_categories || [])
      .map((c: any) => ({
        id: c.id,
        name: c.name,
        unitsSold: c.units_sold || 0,
        ordersCount: c.orders_count || 0,
        revenue: c.revenue || 0
      }))
      .sort((a: any, b: any) => (
        statsCategoriesSortMode === 'units'
          ? (Number(b.unitsSold || 0) - Number(a.unitsSold || 0))
          : (Number(b.revenue || 0) - Number(a.revenue || 0))
      ));

    const exportLabels = {
      menu: {
        csv_reports: t('admin.statistics.download_csv_reports'),
        csv_help: t('admin.orders.choose_section_export_separate_file'),
        all_reports_zip: t('admin.statistics.download_all_reports_zip'),
        stock: t('admin.orders.stock_report_low_stock_alerts'),
        top_products: t('admin.orders.top_products_report'),
        top_customers: t('admin.orders.top_customers_report'),
        curve: t('admin.orders.orders_curve_time_performance')
      },
      csv: {
        stock_headers: [t('admin.statistics.product_id'), t('admin.statistics.product_name'), t('admin.orders.sku'), t('glass.tickets.category'), `${t('admin.templateEditor.productPrice')} (${stats?.currency_code || stats?.currency_symbol || ''})`, t('admin.statistics.current_stock'), t('admin.statistics.alert_threshold'), t('insights.status')],
        top_products_headers: [t('admin.statistics.product_id'), t('common.product'), t('admin.orders.sku'), t('glass.tickets.category'), t('admin.statistics.sales'), `${t('admin.statistics.revenue')} (${stats?.currency_code || stats?.currency_symbol || ''})`],
        top_customers_headers: [t('admin.customers.customer_id'), t('admin.statistics.customer_name'), t('common.email'), t('common.phone'), t('admin.statistics.orders_count'), `${t('admin.statistics.total_spent')} (${stats?.currency_code || stats?.currency_symbol || ''})`, t('admin.messages.registered_at')],
        curve_headers: [t('insights.date'), t('admin.statistics.orders_count'), `${t('admin.statistics.sales')} (${stats?.currency_code || stats?.currency_symbol || ''})`, `${t('admin.statistics.net_profit')} (${stats?.currency_code || stats?.currency_symbol || ''})`]
      },
      pdf: {
        title: t('admin.orders.orders_statistics_report'),
        kpi_total_sales: t('admin.statistics.total_sales'),
        kpi_orders: t('admin.statistics.orders_count'),
        kpi_aov: t('admin.statistics.average_order_value'),
        kpi_profit: t('admin.statistics.net_profit'),
        chart_section: t('admin.orders.growth_analysis_sales_curve'),
        table_period: t('admin.customers.period'),
        table_sales: t('admin.statistics.sales'),
        table_orders: t('common.orders'),
        table_profit: t('admin.orders.profit'),
        top_products: t('admin.statistics.top_products'),
        top_customers: t('admin.statistics.top_customers'),
        stock_alerts: t('admin.statistics.stock_alerts'),
        stock_alerts_help: t('admin.orders.products_need_restocking'),
        product: t('common.product'),
        customer: t('admin.customers.customer'),
        contact: t('admin.orders.contact'),
        category: t('glass.tickets.category'),
        qty: t('admin.statistics.sales'),
        revenue: t('admin.statistics.revenue'),
        total_spent: t('admin.statistics.total_spent'),
        customer_since: t('admin.messages.registered_at'),
        remaining: t('admin.orders.remaining_qty'),
        status: t('insights.status'),
        empty: t('admin.statistics.no_data'),
        footer: t('admin.statistics.report_generated_dracodesk')
      }
    } as const;

    const isoDate = (v: unknown) => {
      const s = String(v ?? '').trim();
      if (!s) return '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) return '';
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };
    const formatHourRangeLabel = (v: unknown) => {
      const s = String(v ?? '').trim();
      const m = /^(\d{1,2}):(\d{2})$/.exec(s);
      if (!m) return s;
      const h = Number(m[1]);
      const mm = m[2];
      const hh = String(h).padStart(2, '0');
      const nextHh = String((h + 1) % 24).padStart(2, '0');
      return `${hh}:${mm}-${nextHh}:${mm}`;
    };
    const getCurveCsvDateLabel = (d: any) => {
      const name = String(d?.name ?? '').trim();
      if (/^\d{1,2}:\d{2}$/.test(name)) return formatHourRangeLabel(name);
      return isoDate(d?.date || d?.name);
    };
    // ── Phase 4: free shell collects the snapshot, the paid engine generates the file ──

    /** Raw period token for filenames (never translated). */
    const exportPeriodToken = () => String(statsPeriod || '');

    const stockAlertsCsvTable = (): ExportTable => ({
      columns: [
        { label: String(exportLabels.csv.stock_headers[0] ?? 'ID') },
        { label: String(exportLabels.csv.stock_headers[1] ?? t('common.product')) },
        { label: String(exportLabels.csv.stock_headers[2] ?? 'SKU') },
        { label: String(exportLabels.csv.stock_headers[3] ?? t('glass.tickets.category')) },
        { label: String(exportLabels.csv.stock_headers[4] ?? t('admin.templateEditor.productPrice')) },
        { label: String(exportLabels.csv.stock_headers[5] ?? t('admin.statistics.current_stock')) },
        { label: String(exportLabels.csv.stock_headers[6] ?? t('admin.statistics.alert_threshold')) },
        { label: String(exportLabels.csv.stock_headers[7] ?? t('insights.status')) },
      ],
      rows: (stockAlerts || []).map((a: any) => ([
        a.id,
        a.name,
        a.sku,
        a.category,
        a.price,
        a.stock,
        a.threshold ?? 10,
        Number(a.stock ?? 0) === 0 ? t('admin.orders.out') : t('admin.statistics.low'),
      ])),
    });

    const topProductsCsvTable = (): ExportTable => ({
      columns: exportLabels.csv.top_products_headers.map((h: string) => ({ label: String(h) })),
      rows: topProducts.map((p: any) => ([p.id, p.name, p.sku || '', p.category, p.sales, p.revenue])),
    });

    const topCustomersCsvTable = (): ExportTable => ({
      columns: exportLabels.csv.top_customers_headers.map((h: string, i: number) => ({ label: String(h), text: i === 3 })),
      rows: topCustomers.map((c: any) => ([
        c.id,
        c.name,
        c.email || '',
        c.phone || '',
        c.orders,
        c.total,
        isoDate(c.registeredDate || '') || (c.registeredYear ? String(c.registeredYear) : ''),
      ])),
    });

    const curveCsvTable = (): ExportTable => ({
      columns: exportLabels.csv.curve_headers.map((h: string) => ({ label: String(h) })),
      rows: (stats.daily_sales || []).map((d: any) => ([
        getCurveCsvDateLabel(d),
        d.orders_count ?? '',
        d.current,
        d.profit ?? '',
      ])),
    });

    const downloadStockAlertsCSV = () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsStatsCSVMenuOpen(false);
      void requestExport({ kind: 'csv', report: 'stock_alerts_report', period: exportPeriodToken(), table: stockAlertsCsvTable() });
    };

    const downloadAllReportsZip = () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsStatsCSVMenuOpen(false);
      void requestExport({
        kind: 'zip',
        report: 'dracodesk_orders_reports',
        archive: 'dracodesk_orders_reports',
        period: exportPeriodToken(),
        parts: [
          { report: 'stock_alerts_report', table: stockAlertsCsvTable() },
          { report: 'top_products_report', table: topProductsCsvTable() },
          { report: 'top_customers_report', table: topCustomersCsvTable() },
          { report: 'sales_report', table: curveCsvTable() },
        ],
      });
    };

    const downloadTopProductsCSV = () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsStatsCSVMenuOpen(false);
      void requestExport({ kind: 'csv', report: 'top_products_report', period: exportPeriodToken(), table: topProductsCsvTable() });
    };

    const downloadTopCustomersCSV = () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsStatsCSVMenuOpen(false);
      void requestExport({ kind: 'csv', report: 'top_customers_report', period: exportPeriodToken(), table: topCustomersCsvTable() });
    };

    const downloadOrdersCurveCSV = () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsStatsCSVMenuOpen(false);
      void requestExport({ kind: 'csv', report: 'sales_report', period: exportPeriodToken(), table: curveCsvTable() });
    };

    // ── Print report: the free side describes WHAT to show, the engine renders it ──

    const buildOrdersPrintDocument = (
      data: { topProducts: any[]; topCustomers: any[]; topCategories: any[] },
      reportDate: string,
    ): PrintDocument => {
      const t3 = (v: unknown) => formatCurrencyIntl(Number(v || 0), stats.currency_code, stats.currency_symbol);
      const muted = { color: '#837A70' };
      const indigo = { color: '#D94E1F', bold: true };
      const emerald = { color: '#2E9E5B', bold: true };

      const sections: PrintSection[] = [];

      sections.push({
        kind: 'chart',
        title: exportLabels.pdf.chart_section,
        chart: salesChartRef.current,
        table: {
          columns: [
            { label: exportLabels.pdf.table_period, align: 'center' },
            { label: exportLabels.pdf.table_sales, align: 'center' },
            { label: exportLabels.pdf.table_orders, align: 'center' },
            { label: exportLabels.pdf.table_profit, align: 'center' },
          ],
          rows: (stats.daily_sales || []).map((d: any) => [
            d.name,
            t3(d.current || 0),
            d.orders_count || 0,
            t3(d.profit || 0),
          ]),
        },
      });

      sections.push({
        kind: 'table',
        title: exportLabels.pdf.top_products,
        table: {
          columns: [
            { label: '#', align: 'center', ordinal: true },
            { label: exportLabels.pdf.product },
            { label: 'SKU', align: 'center' },
            { label: exportLabels.pdf.category, align: 'center' },
            { label: exportLabels.pdf.qty, align: 'center' },
            { label: exportLabels.pdf.revenue, align: 'center' },
          ],
          rows: data.topProducts.map((p: any) => ([
            p.name,
            { value: p.sku || '-', style: muted },
            { value: p.category || '-', style: muted },
            { value: p.sales, style: indigo },
            { value: t3(p.revenue), style: emerald },
          ])),
          emptyText: exportLabels.pdf.empty,
        },
      });

      sections.push({
        kind: 'table',
        title: exportLabels.pdf.top_customers,
        table: {
          columns: [
            { label: '#', align: 'center', ordinal: true },
            { label: exportLabels.pdf.customer },
            { label: exportLabels.pdf.contact, align: 'center' },
            { label: exportLabels.pdf.table_orders, align: 'center' },
            { label: exportLabels.pdf.total_spent, align: 'center' },
            { label: exportLabels.pdf.customer_since, align: 'center' },
          ],
          rows: data.topCustomers.map((c: any) => ([
            c.name,
            { value: c.email || '-', style: { ...muted, sub: c.phone || '-' } },
            { value: c.orders, style: indigo },
            { value: t3(c.total), style: emerald },
            { value: c.registeredDate ? isoDate(c.registeredDate) : (c.registeredYear ? String(c.registeredYear) : '-'), style: muted },
          ])),
          emptyText: exportLabels.pdf.empty,
        },
      });

      sections.push({
        kind: 'table',
        title: t('admin.statistics.top_categories'),
        table: {
          columns: [
            { label: '#', align: 'center', ordinal: true },
            { label: exportLabels.pdf.category },
            { label: exportLabels.pdf.table_orders, align: 'center' },
            { label: statsCategoriesSortMode === 'units' ? t('admin.statistics.sold_units') : exportLabels.pdf.revenue, align: 'center' },
          ],
          rows: data.topCategories.map((cat: any) => ([
            cat.name,
            { value: cat.ordersCount, style: indigo },
            { value: statsCategoriesSortMode === 'units' ? Number(cat.unitsSold || 0) : t3(cat.revenue), style: emerald },
          ])),
          zebra: '#FBEEE0',
          emptyText: exportLabels.pdf.empty,
        },
      });

      if ((stockAlerts || []).length > 0) {
        sections.push({
          kind: 'highlight',
          title: exportLabels.pdf.stock_alerts,
          subtitle: exportLabels.pdf.stock_alerts_help,
          tone: 'rose',
          table: {
            columns: [
              { label: 'ID', align: 'center' },
              { label: exportLabels.pdf.product },
              { label: 'SKU', align: 'center' },
              { label: exportLabels.pdf.category, align: 'center' },
              { label: t('admin.templateEditor.productPrice'), align: 'center' },
              { label: t('admin.statistics.current_stock'), align: 'center' },
              { label: t('admin.statistics.alert_threshold'), align: 'center' },
              { label: exportLabels.pdf.status, align: 'center' },
            ],
            rows: (stockAlerts || []).map((item: any) => ([
              item.id,
              item.name,
              item.sku || '-',
              item.category,
              t3(item.price || 0),
              { value: Number(item.stock ?? 0), style: { color: Number(item.stock ?? 0) === 0 ? '#D6336C' : '#B98A00', bold: true } },
              Number(item.threshold ?? 10),
              {
                value: Number(item.stock ?? 0) === 0 ? t('admin.orders.out') : t('admin.statistics.low'),
                style: { pill: true, color: Number(item.stock ?? 0) === 0 ? '#ffffff' : '#1C1815', background: Number(item.stock ?? 0) === 0 ? '#D6336C' : '#F5B700' },
              },
            ])),
            headerColor: '#1C1815',
          },
        });
      }

      return {
        theme: 'editorial',
        title: String(exportLabels.pdf.title),
        subtitle: `${periodLabels.label} — ${reportDate}`,
        direction: uiLang === 'ar' ? 'rtl' : 'ltr',
        lang: uiLang,
        locale: uiDateLocale,
        kpis: [
          { label: String(exportLabels.pdf.kpi_total_sales), value: formatCurrencyIntl(stats.total_sales, stats.currency_code, stats.currency_symbol), trend: stats.sales_growth || 0, tone: 'indigo' },
          { label: String(exportLabels.pdf.kpi_orders), value: String(stats.period_orders), trend: stats.orders_growth || 0, tone: 'emerald' },
          { label: String(exportLabels.pdf.kpi_aov), value: formatCurrencyIntl(stats.aov, stats.currency_code, stats.currency_symbol), trend: stats.aov_growth || 0, tone: 'blue' },
          { label: String(exportLabels.pdf.kpi_profit), value: formatCurrencyIntl(stats.net_profit, stats.currency_code, stats.currency_symbol), trend: stats.profit_growth || 0, tone: 'amber' },
        ],
        sections,
        footer: `${exportLabels.pdf.footer} — ${reportDate}`,
      };
    };

    // Download report as PDF
    const downloadPDF = async () => {
      if (!canDownloadOrderReports || exportReportsLocked || !exportEngineReady) return;
      setIsStatsDownloadOpen(false);
      setIsGeneratingPDF(true);

      const reportDate = new Date().toLocaleDateString(uiDateLocale, {
        year: 'numeric', month: 'long', day: 'numeric',
      });

      // The full lists stay a free-side concern (it owns the data fetch); only the
      // rendering moves to the paid engine.
      let pdfTopProducts: any[] = [];
      let pdfTopCustomers: any[] = [];
      let pdfTopCategories: any[] = [];
      try {
        const cfg = getConfig();
        const params: Record<string, string> = { period: String(statsPeriod), top_limit: '0', categories_limit: '0' };
        if (statsPeriod === 'custom') {
          if (statsCustomDateRange.start && statsCustomDateRange.end) {
            params.start_date = statsCustomDateRange.start;
            params.end_date = statsCustomDateRange.end;
          }
        }
        const fullUrl = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/orders/stats', params);
        const fullRes = await adminFetch(fullUrl);
        const { json: fullJson } = await readResponseBody(fullRes);
        const pdfStats = (fullJson && fullJson.success && fullJson.data) ? fullJson.data : stats;

        pdfTopProducts = (pdfStats.top_products || [])
          .map((p: any) => ({
            id: p.id,
            name: p.name,
            sku: p.sku || '',
            category: p.category || '',
            sales: p.total_qty,
            revenue: p.total_revenue
          }))
          .sort((a: any, b: any) => (
            statsProductsSortMode === 'revenue'
              ? (Number(b.revenue || 0) - Number(a.revenue || 0))
              : (Number(b.sales || 0) - Number(a.sales || 0))
          ));

        pdfTopCustomers = (pdfStats.top_customers || [])
          .map((c: any) => ({
            id: c.id,
            name: c.name,
            email: c.email || '',
            phone: c.phone || '',
            orders: c.orders_count,
            total: c.total_spent,
            registeredDate: c.registered_date || null,
            registeredYear: c.registered_year || null
          }))
          .sort((a: any, b: any) => (Number(b.total || 0) - Number(a.total || 0)));

        pdfTopCategories = (pdfStats.top_categories || [])
          .map((c: any) => ({
            id: c.id,
            name: c.name,
            unitsSold: c.units_sold || 0,
            ordersCount: c.orders_count || 0,
            revenue: c.revenue || 0
          }))
          .sort((a: any, b: any) => (
            statsCategoriesSortMode === 'units'
              ? (Number(b.unitsSold || 0) - Number(a.unitsSold || 0))
              : (Number(b.revenue || 0) - Number(a.revenue || 0))
          ));
      } catch (e) {
        pdfTopProducts = topProducts;
        pdfTopCustomers = topCustomers;
        pdfTopCategories = topCategories;
      }

      try {
        await requestExport({
          kind: 'print',
          report: 'orders_stats',
          period: exportPeriodToken(),
          print: buildOrdersPrintDocument(
            { topProducts: pdfTopProducts, topCustomers: pdfTopCustomers, topCategories: pdfTopCategories },
            reportDate,
          ),
        });
      } finally {
        setIsGeneratingPDF(false);
      }
    };

    const CustomTooltip = ({ active, payload, label }: any) => {
      if (!active || !payload || !payload.length) return null;
      const dataPoint = payload[0]?.payload;
      const currentSales = dataPoint?.current || 0;
      const previousSales = dataPoint?.previous || 0;
      const profit = dataPoint?.profit || 0;
      const ordersCount = dataPoint?.orders_count || 0;
      const currencySymbol = stats?.currency_symbol || '';
      const currencyCode = stats?.currency_code || '';
      let growth = 0;
      if (previousSales > 0) {
        growth = Math.round(((currentSales - previousSales) / previousSales) * 100);
      } else if (currentSales > 0) {
        growth = 100;
      }
      let displayLabel: string = String(label ?? '');
      const rawDate = dataPoint?.date;
      if (rawDate) {
        const d = new Date(rawDate);
        if (d && !Number.isNaN(d.getTime())) {
          if (isYearlyGrouping) {
            displayLabel = d.getFullYear().toString();
          } else if (isMonthlyGrouping) {
            displayLabel = d.toLocaleDateString(uiDateLocale, { month: 'long', year: 'numeric' });
          } else if (statsPeriod === 'today' || statsPeriod === 'yesterday' || isCustomSingleDay) {
            displayLabel = String(label ?? '');
          } else {
            displayLabel = d.toLocaleDateString(uiDateLocale, { day: 'numeric', month: 'long', year: 'numeric' });
          }
        }
      }
      return (
        <div style={{ background: '#fff', border: '1px solid var(--clr-edge-soft)', boxShadow: '3px 3px 0 var(--clr-shadow-ink), 0 18px 40px -24px rgba(90, 50, 20, .35)', borderRadius: 14, padding: 16, minWidth: 232, fontFamily: "'Cairo', sans-serif" }}>
          <p style={{ fontWeight: 900, color: 'var(--clr-ink)', borderBottom: '1px dashed var(--clr-line)', paddingBottom: 9, marginBottom: 11 }}>{displayLabel}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <span className="dd-ord-mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--clr-coral-deep)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{t('admin.statistics.sales')}</span>
              <span style={{ fontSize: 13.5, fontWeight: 800 }}>{formatCurrencyIntl(currentSales, currencyCode, currencySymbol)}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <span className="dd-ord-mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--clr-ink)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{t('common.orders')}</span>
              <span style={{ fontSize: 13.5, fontWeight: 800 }}>{ordersCount} {t('common.orders')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <span className="dd-ord-mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--clr-mint)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{t('admin.statistics.net_profit')}</span>
              <span style={{ fontSize: 13.5, fontWeight: 800 }}>{formatCurrencyIntl(profit, currencyCode, currencySymbol)}</span>
            </div>
            {showPreviousPeriod && previousSales > 0 && periodLabels.compareLabel && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, borderTop: '1px dashed var(--clr-line)', paddingTop: 9 }}>
                <span className="dd-ord-mono" style={{ fontSize: 10, fontWeight: 700, color: 'var(--clr-muted)', textTransform: 'uppercase', letterSpacing: '.08em' }}>{t('admin.statistics.compared_to')} {periodLabels.compareLabel}:</span>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--clr-muted)' }}>{formatCurrencyIntl(previousSales, currencyCode, currencySymbol)}</span>
              </div>
            )}
            {(previousSales > 0 || growth !== 0) && periodLabels.compareLabel && (
              <div style={{ borderTop: '1px dashed var(--clr-line)', paddingTop: 9 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                  <span className="dd-ord-mono" style={{ fontSize: 10, fontWeight: 700, color: '#8A6D00', textTransform: 'uppercase', letterSpacing: '.08em' }}>{t('admin.statistics.growth')}</span>
                  <span style={{ fontSize: 13.5, fontWeight: 800, color: growth >= 0 ? 'var(--clr-mint)' : 'var(--clr-berry)' }}>
                    {growth >= 0 ? '+' : ''}{growth}%
                  </span>
                </div>
                <p style={{ fontSize: 9.5, color: 'var(--clr-muted)', fontWeight: 700, marginTop: 4 }}>{t('admin.statistics.compared_to')} {periodLabels.compareLabel}</p>
              </div>
            )}
          </div>
        </div>
      );
    };

    const FullScreenModal = ({ title, onClose, icon: Icon, data, type }: any) => {
      const handleOpenChat = (customerId: number, customerName: string) => {
        onClose();
        if (onOpenCustomerChat) {
          onOpenCustomerChat({ id: customerId, name: customerName, email: null, phone: null });
        }
      };

      const handleOpenProfile = (customerId: number) => {
        onClose();
        if (onOpenCustomerProfile) {
          onOpenCustomerProfile(customerId);
        }
      };

      const totalCategoriesValue = (type === 'categories' && Array.isArray(data))
        ? (data.reduce((sum: number, c: any) => sum + (statsCategoriesSortMode === 'units' ? (Number(c.unitsSold) || 0) : (Number(c.revenue) || 0)), 0) || 1)
        : 1;

      return (
        <div className="dd-ord-modal">
          <div className="dd-ord-modal-ov" onClick={onClose}></div>
          <div className="dd-ord-mcard">
            <div className="dd-ord-mhead">
              <div>
                <div className="dd-ord-big">{title}</div>
                <div className="dd-ord-meta"><Icon size={14} /> {t('admin.statistics.detailed_performance_overview')}</div>
              </div>
              <button type="button" className="dd-ord-mclose" onClick={onClose}><X size={20} /></button>
            </div>
            <div className="dd-ord-mbody">
              {type === 'categories' ? (
                <div>
                  {data.map((cat: any) => {
                    const sharePercent = statsCategoriesSortMode === 'units'
                      ? Math.round(((Number(cat.unitsSold) || 0) / totalCategoriesValue) * 100)
                      : Math.round(((Number(cat.revenue) || 0) / totalCategoriesValue) * 100);
                    return (
                      <div key={cat.id} className="dd-ord-catrow">
                        <div className="dd-ord-cattop">
                          <span title={cat.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name}</span>
                          <span style={{ color: 'var(--clr-coral-deep)', whiteSpace: 'nowrap' }}>
                            {statsCategoriesSortMode === 'units' ? `${cat.unitsSold} ${t('admin.statistics.units')}` : formatCurrencyIntl(cat.revenue, stats?.currency_code, stats?.currency_symbol)}
                          </span>
                        </div>
                        <div className="dd-ord-bar">
                          <span style={{ width: `${sharePercent}%`, background: 'var(--clr-coral)' }}></span>
                        </div>
                        <div className="dd-ord-catbot">
                          <span>{statsCategoriesSortMode === 'units' ? `${t('admin.statistics.share_units')}: ${sharePercent}%` : `${t('admin.statistics.share_revenue')}: ${sharePercent}%`}</span>
                          <span>{statsCategoriesSortMode === 'units' ? formatCurrencyIntl(cat.revenue, stats?.currency_code, stats?.currency_symbol) : `${cat.unitsSold} ${t('admin.statistics.sold_units')}`}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="dd-ord-list">
                  {data.map((item: any, i: number) => {
                    const isCustomer = type === 'customers';
                    return (
                      <div key={item.id} className="dd-ord-prow">
                        <span className="dd-ord-rank">{i + 1}</span>
                        {!isCustomer && (
                          <span className="dd-ord-thumb">
                            {item.image ? <img src={item.image} alt="" /> : (item.name ? String(item.name).charAt(0).toUpperCase() : '#')}
                          </span>
                        )}
                        <div className="dd-ord-pmain">
                          <h4 title={item.name}>{item.name}</h4>
                          <div className="dd-ord-pmeta">
                            {type === 'products' ? (
                              <>
                                {item.category && <span>{item.category}</span>}
                                <span className="dd-ord-chip">{item.sales} {t('admin.statistics.units')}</span>
                                <span>{t('admin.statistics.net_profit')}: {formatCurrencyIntl(item.netProfit || 0, stats?.currency_code, stats?.currency_symbol)}</span>
                              </>
                            ) : (
                              <span>{item.orders} {t('common.orders')}</span>
                            )}
                          </div>
                        </div>
                        <div className="dd-ord-pval">
                          <b>{formatCurrencyIntl(item.revenue || item.total, stats?.currency_code, stats?.currency_symbol)}</b>
                          {isCustomer && (
                            <div style={{ display: 'flex', gap: 6, marginTop: 6, justifyContent: 'flex-end' }}>
                              {chatEnabled && (
                                <button type="button" className="dd-ord-eye dd-border" onClick={() => handleOpenChat(item.id, item.name)} title={t('admin.orders.chat')}><MessageCircle size={14} /></button>
                              )}
                              <button type="button" className="dd-ord-eye dd-border" onClick={() => handleOpenProfile(item.id)} title={t('common.profile')}><User size={14} /></button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    };

    return (
      <div className="dd-ord-page">

        {/* Period / download bar */}
        <div className="dd-ord-filter">
          <div className="dd-ord-pills">
            {(['today', 'yesterday', 'last_7_days', 'this_month', 'last_month', 'this_year', 'all_time'] as FilterPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setStatsPeriod(p); setIsStatsAdvancedOpen(false); }}
                className={`dd-ord-pill dd-border ${statsPeriod === p ? 'is-on' : ''}`}
              >
                {PERIOD_LABELS[p].label}
              </button>
            ))}
            <span className="dd-ord-vline"></span>
            <div className="dd-ord-anchor">
              <button
                type="button"
                onClick={() => { setIsStatsAdvancedOpen(!isStatsAdvancedOpen); setIsStatsDownloadOpen(false); }}
                className={`dd-ord-pill dd-border ${(statsPeriod === 'custom' || !['today', 'yesterday', 'last_7_days', 'this_month', 'last_month', 'this_year', 'all_time'].includes(statsPeriod)) ? 'is-on dd-ord-coralpill' : ''}`}
              >
                <Filter size={14} /> {t('admin.orders.advanced_filters')}
                <ChevronDown size={14} />
              </button>
              {isStatsAdvancedOpen && (
                <>
                  <div className="dd-ord-scrim" onClick={() => setIsStatsAdvancedOpen(false)}></div>
                  <div className="dd-ord-menu">
                    <div className="dd-ord-menuh">{t('admin.orders.choose_period')}</div>
                    <button type="button" className={`dd-ord-menuitem ${statsPeriod === 'custom' ? 'is-on' : ''}`} onClick={() => { setIsStatsAdvancedOpen(false); setIsStatsCustomDateModalOpen(true); }}>
                      <span className="dd-ord-mi-ic"><Calendar size={14} /></span>
                      {statsPeriod === 'custom' ? getCustomLabel() : t('admin.customers.custom_range')}
                      {statsPeriod === 'custom' && <CheckCircle2 size={14} style={{ marginInlineStart: 'auto' }} />}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="dd-ord-dates">
            {canDownloadOrderReports && !exportReportsLocked && (
              <div className="dd-ord-anchor">
                <button
                  type="button"
                  onClick={() => { setIsStatsDownloadOpen(!isStatsDownloadOpen); setIsStatsAdvancedOpen(false); }}
                  className="dd-ord-btn dd-border is-dark"
                >
                  {isGeneratingPDF ? <RefreshCw size={18} className="dd-ord-spin" /> : <Download size={18} />}
                  {isGeneratingPDF ? t('admin.customers.preparing_report') : t('admin.customers.download_report')}
                  <ChevronDown size={14} className={`dd-transition-transform ${isStatsDownloadOpen ? 'dd-rotate-180' : ''}`} />
                </button>
                {isStatsDownloadOpen && (
                  <>
                    <div className="dd-ord-scrim" onClick={() => setIsStatsDownloadOpen(false)}></div>
                    <div className="dd-ord-menu is-end" style={{ minWidth: 280 }}>
                      <div className="dd-ord-menuh">{t('admin.orders.choose_file_format')}</div>
                      <button type="button" className="dd-ord-menuitem" onClick={downloadPDF} disabled={isGeneratingPDF}>
                        <span className="dd-ord-mi-ic" style={{ background: 'var(--clr-berry-soft)', color: 'var(--clr-berry)' }}>{isGeneratingPDF ? <RefreshCw size={15} className="dd-ord-spin" /> : <FileText size={15} />}</span>
                        {isGeneratingPDF ? t('admin.customers.preparing_report') : t('admin.customers.download_pdf_report')}
                      </button>
                      <button type="button" className="dd-ord-menuitem" onClick={() => setIsStatsCSVMenuOpen(!isStatsCSVMenuOpen)}>
                        <span className="dd-ord-mi-ic" style={{ background: 'var(--clr-mint-soft)' }}><FileSpreadsheet size={15} /></span>
                        {exportLabels.menu.csv_reports}
                        <ChevronDown size={14} className={`dd-transition-transform ${isStatsCSVMenuOpen ? 'dd-rotate-180' : ''}`} style={{ marginInlineStart: 'auto' }} />
                      </button>
                      {isStatsCSVMenuOpen && (
                        <div style={{ margin: '2px 8px 6px', borderTop: '1px dashed var(--clr-line)', paddingTop: 4 }}>
                          <button type="button" className="dd-ord-menuitem" onClick={downloadAllReportsZip}>
                            <span className="dd-ord-mi-ic"><Download size={15} /></span>
                            {exportLabels.menu.all_reports_zip}
                          </button>
                          <button type="button" className="dd-ord-menuitem" onClick={downloadStockAlertsCSV}>
                            <span className="dd-ord-mi-ic" style={{ background: 'var(--clr-berry-soft)', color: 'var(--clr-berry)' }}><AlertTriangle size={15} /></span>
                            {exportLabels.menu.stock}
                          </button>
                          <button type="button" className="dd-ord-menuitem" onClick={downloadTopProductsCSV}>
                            <span className="dd-ord-mi-ic" style={{ background: 'var(--clr-honey-soft)', color: '#8A6D00' }}><Award size={15} /></span>
                            {exportLabels.menu.top_products}
                          </button>
                          <button type="button" className="dd-ord-menuitem" onClick={downloadTopCustomersCSV}>
                            <span className="dd-ord-mi-ic"><Users size={15} /></span>
                            {exportLabels.menu.top_customers}
                          </button>
                          <button type="button" className="dd-ord-menuitem" onClick={downloadOrdersCurveCSV}>
                            <span className="dd-ord-mi-ic" style={{ background: 'var(--clr-mint-soft)' }}><BarChart3 size={15} /></span>
                            {exportLabels.menu.curve}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            {canDownloadOrderReports && exportReportsLocked && (
              <ProLockCard
                title={t('admin.customers.download_report', 'Download report')}
                hint={t('admin.statistics.export_pro_hint', 'Export is a Pro feature')}
              />
            )}
          </div>
        </div>

        {/* Hero */}
        <div className="dd-ord-hero">
          <div className="dd-ord-hero-main">
            <span className="dd-ord-hero-lbl">{t('admin.statistics.total_sales')}</span>
            <div className="dd-ord-hero-big dd-ord-num">{formatCurrencyIntl(stats.total_sales, stats.currency_code, stats.currency_symbol)}</div>
            <span className={`dd-ord-hero-pill ${(stats.sales_growth ?? 0) >= 0 ? '' : 'is-dn'}`}>
              {(stats.sales_growth ?? 0) >= 0 ? <TrendingUp size={14} /> : <TrendingUp size={14} className="dd-rotate-180" />}
              {t('admin.statistics.compared_to')} {periodLabels.compareLabel || t('admin.orders.the_start')} — <b>{(stats.sales_growth ?? 0) >= 0 ? '+' : ''}{stats.sales_growth ?? 0}%</b>
            </span>
          </div>
          <div className="dd-ord-hero-side">
            <div className="dd-ord-hperiod">
              <div className="dd-ord-mono">{t('admin.statistics.selected_period')}</div>
              <div className="dd-ord-hperiod-v">{periodLabels.label}</div>
              <div className="dd-ord-hperiod-d">{t('admin.statistics.net_profit')}: {formatCurrencyIntl(stats.net_profit, stats.currency_code, stats.currency_symbol)}</div>
            </div>
            <div className="dd-ord-hslot">
              <span>{t('admin.statistics.orders_count')}: <b>{stats.period_orders}</b></span>
              <span>{t('admin.orders.average_order')}: <b>{formatCurrencyIntl(stats.aov, stats.currency_code, stats.currency_symbol)}</b></span>
            </div>
          </div>
        </div>

        {/* KPIs */}
        <div className="dd-ord-sec">
          <span className="dd-ord-sec-n">01</span>
          <h2 className="dd-ord-sec-title">{t('admin.orders.key_metrics')}</h2>
          <span className="dd-ord-sec-line"></span>
        </div>
        <div className="dd-ord-kpis">
          {[
            { id: 'sales', t: t('admin.statistics.total_sales'), v: formatCurrencyIntl(stats.total_sales, stats.currency_code, stats.currency_symbol), ic: DollarSign, grow: stats.sales_growth ?? 0, tip: t('admin.orders.sum_order_values_status_completed_processing'), warn: false, cls: 't1', ic_color: 'var(--clr-coral)', ic_bg: 'var(--clr-coral-soft)' },
            { id: 'profit', t: t('admin.statistics.net_profit'), v: formatCurrencyIntl(stats.net_profit, stats.currency_code, stats.currency_symbol), ic: TrendingUp, grow: stats.profit_growth ?? 0, tip: t('admin.statistics.net_profit_accurate_when_product_costs'), warn: !stats.has_cost_data, cls: 't2', ic_color: '#8A6D00', ic_bg: 'var(--clr-honey-soft)' },
            { id: 'orders', t: t('admin.statistics.orders_count'), v: stats.period_orders.toString(), ic: ShoppingBag, grow: stats.orders_growth ?? 0, tip: t('admin.orders.total_successful_orders_were_processed_completed'), warn: false, cls: 't3', ic_color: 'var(--clr-mint-ink)', ic_bg: 'var(--clr-mint-soft)' },
            { id: 'aov', t: t('admin.orders.average_order'), v: formatCurrencyIntl(stats.aov, stats.currency_code, stats.currency_symbol), ic: Target, grow: stats.aov_growth ?? 0, tip: t('admin.orders.approximate_amount_spent_per_order_calculated'), warn: false, cls: 't4', ic_color: 'var(--clr-ink)', ic_bg: 'var(--clr-sand)' },
          ].map((k) => {
            const pos = k.grow >= 0;
            return (
              <div key={k.id} className={`dd-ord-kpi is-wide ${k.cls}`}>
                <div className="dd-ord-kpi-top">
                  <span className="dd-ord-kpi-title">{k.t}</span>
                  <div style={{ position: 'relative' }}>
                    <button
                      type="button"
                      className="dd-ord-infobtn"
                      style={k.warn ? { color: '#8A6D00' } : undefined}
                      onMouseEnter={() => setActiveTooltip(k.id)}
                      onMouseLeave={() => setActiveTooltip(null)}
                    >
                      {k.warn ? <AlertTriangle size={16} /> : <Info size={16} />}
                    </button>
                    {activeTooltip === k.id && <div className="dd-ord-tip">{k.tip}</div>}
                  </div>
                </div>
                <div className="dd-ord-kpi-val dd-ord-num">{k.v}</div>
                <div className="dd-ord-kpi-foot">
                  <span className={`dd-ord-growth ${pos ? 'up' : 'dn'}`}>
                    {pos ? <TrendingUp size={13} /> : <TrendingUp size={13} className="dd-rotate-180" />}
                    {pos ? '+' : ''}{k.grow}%
                  </span>
                  <span className="dd-ord-kpi-ic" style={{ background: k.ic_bg, color: k.ic_color }}><k.ic size={19} /></span>
                </div>
                {k.warn && (
                  <div style={{ marginTop: 10 }}>
                    <span className="dd-ord-warn"><AlertTriangle size={11} /> {t('admin.orders.cost_data_incomplete')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Chart */}
        <div className="dd-ord-sec">
          <span className="dd-ord-sec-n">02</span>
          <h2 className="dd-ord-sec-title">{t('admin.statistics.sales_performance')}</h2>
          <span className="dd-ord-sec-line"></span>
        </div>
        <div className="dd-ord-card">
          <div className="dd-ord-card-h">
            <div>
              <h3><Activity size={18} /> {t('admin.statistics.sales_performance')}</h3>
              <p>{t('admin.statistics.track_sales_orders_profit_period')} {isYearlyGrouping ? t('admin.orders.of_year') : (isMonthlyGrouping ? t('admin.statistics.of_month') : (statsPeriod === 'today' || statsPeriod === 'yesterday' || isCustomSingleDay ? t('admin.customers.hour') : t('admin.customers.day')))}</p>
            </div>
            <div className="dd-ord-tools">
              {periodLabels.compareLabel && (
                <button
                  type="button"
                  className={`dd-ord-switch ${showPreviousPeriod ? 'on' : ''}`}
                  onClick={() => {
                    const v = !showPreviousPeriod;
                    setShowPreviousPeriod(v);
                    localStorage.setItem('dracodesk_orders_compare_previous_period', String(v));
                  }}
                  title={showPreviousPeriod ? t('admin.orders.hide_previous_period') : t('admin.orders.show_previous_period')}
                >
                  <span className="knob"></span>
                  {t('admin.statistics.compared_to')} {periodLabels.compareLabel}
                </button>
              )}
            </div>
          </div>
          <div className="dd-ord-legend">
            <span><i style={{ background: 'var(--clr-coral)' }}></i>{t('admin.statistics.sales')}</span>
            <span><i style={{ background: 'var(--clr-mint)' }}></i>{t('admin.statistics.net_profit')}</span>
            {periodLabels.compareLabel && showPreviousPeriod && (
              <span><i style={{ background: '#B9AE9A' }}></i>{periodLabels.compareLabel}</span>
            )}
            <span style={{ marginInlineStart: 'auto' }}>
              {(() => {
                const growthValue = stats?.sales_growth || 0;
                const p = growthValue >= 0;
                return (
                  <span className={`dd-ord-growth ${p ? 'up' : 'dn'}`}>
                    {p ? <TrendingUp size={12} /> : <TrendingUp size={12} className="dd-rotate-180" />}
                    {p ? t('common.increase') : t('common.decrease')} {p ? '+' : ''}{growthValue}%
                  </span>
                );
              })()}
            </span>
          </div>
          <div ref={salesChartRef} className="dd-ord-chart notranslate" translate="no" style={{ height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE7D6" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#837A70', fontSize: 11, fontWeight: 800}} dy={15} interval={'preserveStartEnd'} minTickGap={20} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#837A70', fontSize: 11, fontWeight: 800}} dx={-15} />
                  <Tooltip content={<CustomTooltip />} cursor={{fill: '#FBF3E3'}} />
                  <Bar dataKey="current" fill="#FF6B35" radius={[6, 6, 0, 0]} barSize={22} name={t('admin.statistics.sales')} />
                  <Bar dataKey="profit" fill="#2E9E5B" radius={[6, 6, 0, 0]} barSize={22} name={t('admin.statistics.net_profit')} />
                  {showPreviousPeriod && periodLabels.compareLabel && (
                    <Bar dataKey="previous" fill="#E7DCC2" radius={[6, 6, 0, 0]} barSize={22} name={periodLabels.compareLabel} />
                  )}
                </BarChart>
              ) : (
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 40 }}>
                  <defs>
                    <linearGradient id="dd-colorCur" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF6B35" stopOpacity={0.28}/>
                      <stop offset="95%" stopColor="#FF6B35" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="dd-colorProfit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2E9E5B" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#2E9E5B" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE7D6" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#837A70', fontSize: 11, fontWeight: 800}} dy={15} interval={isMonthlyGrouping || isYearlyGrouping ? 0 : 'preserveStartEnd'} minTickGap={isMonthlyGrouping || isYearlyGrouping ? 10 : 50} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#837A70', fontSize: 11, fontWeight: 800}} dx={-15} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="current" stroke="#FF6B35" strokeWidth={4} fill="url(#dd-colorCur)" animationDuration={1000} name={t('admin.statistics.sales')} />
                  <Area type="monotone" dataKey="profit" stroke="#2E9E5B" strokeWidth={2} fill="url(#dd-colorProfit)" animationDuration={1000} name={t('admin.statistics.net_profit')} />
                  {showPreviousPeriod && periodLabels.compareLabel && (
                    <Area type="monotone" dataKey="previous" stroke="#B9AE9A" strokeWidth={2} fill="transparent" strokeDasharray="5 5" animationDuration={1000} name={periodLabels.compareLabel} />
                  )}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top products & customers */}
        <div className="dd-ord-sec">
          <span className="dd-ord-sec-n">03</span>
          <h2 className="dd-ord-sec-title">{t('admin.orders.top_products_customers')}</h2>
          <span className="dd-ord-sec-line"></span>
        </div>
        <div className="dd-ord-grid2">
          
          {/* Section: Top Products */}
          <div className="dd-ord-card">
            <div className="dd-ord-card-h">
              <div>
                <h3><Award size={18} /> {t('admin.orders.most_ordered_products')}</h3>
                <p>{statsProductsSortMode === 'revenue' ? t('admin.statistics.top_revenue_products_during') : t('admin.statistics.most_ordered_products_during')} {periodLabels.label}</p>
              </div>
              <div className="dd-ord-tools">
                <div className="dd-ord-seg">
                  <button
                    type="button"
                    onClick={() => { setStatsProductsSortMode('qty'); localStorage.setItem('dracodesk_products_sort_mode', 'qty'); }}
                    className={statsProductsSortMode === 'qty' ? 'on' : ''}
                  >
                    <Package size={12} /> {t('admin.statistics.units')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatsProductsSortMode('revenue'); localStorage.setItem('dracodesk_products_sort_mode', 'revenue'); }}
                    className={statsProductsSortMode === 'revenue' ? 'on' : ''}
                  >
                    <DollarSign size={12} /> {t('admin.statistics.revenue')}
                  </button>
                </div>
                {topProducts.length > 5 && (
                  <button type="button" className="dd-ord-link" onClick={() => setShowStatsProductModal(true)}>
                    {t('admin.orders.view_more')} <span className="dd-ord-chip">+{topProducts.length - 5}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="dd-ord-list">
              {topProducts.slice(0, 5).map((prod, idx) => (
                <div key={prod.id} className="dd-ord-prow">
                  <span className="dd-ord-rank">{idx + 1}</span>
                  <span className="dd-ord-thumb" style={{ background: 'var(--clr-sand)', color: 'var(--clr-ink)' }}>
                    {prod.img ? <img src={prod.img} alt="" /> : <Package size={18} />}
                  </span>
                  <div className="dd-ord-pmain">
                    <h4 title={prod.name}>{prod.name}</h4>
                    <div className="dd-ord-pmeta">
                      <span className="dd-ord-chip">{prod.category}</span>
                      <span>{prod.sales} {t('admin.statistics.units')}</span>
                    </div>
                  </div>
                  <div className="dd-ord-pval">
                    <b>{formatCurrencyIntl(prod.revenue, stats?.currency_code, stats?.currency_symbol)}</b>
                    <span>{formatCurrencyIntl(prod.netProfit, stats?.currency_code, stats?.currency_symbol)}</span>
                  </div>
                </div>
              ))}
              {topProducts.length === 0 && (
                <div className="dd-ord-empty" style={{ padding: '28px 10px' }}>
                  <p className="dd-ord-mono">{t('admin.statistics.no_data')}</p>
                </div>
              )}
            </div>
          </div>

          {/* Section: Top Customers */}
          <div className="dd-ord-card">
            <div className="dd-ord-card-h">
              <div>
                <h3><Users size={18} /> {t('admin.statistics.top_customers')}</h3>
                <p>{t('admin.orders.most_active_customers_during')} {periodLabels.label}</p>
              </div>
              {topCustomers.length > 5 && (
                <button type="button" className="dd-ord-link" onClick={() => setShowStatsCustomerModal(true)}>
                  {t('admin.orders.view_more')} <span className="dd-ord-chip">+{topCustomers.length - 5}</span>
                </button>
              )}
            </div>
            <div className="dd-ord-list">
              {topCustomers.slice(0, 5).map((cust, idx) => (
                <div key={cust.id} className="dd-ord-prow">
                  <span className="dd-ord-rank">{idx + 1}</span>
                  <div className="dd-ord-pmain">
                    <h4 title={cust.name}>{cust.name}</h4>
                    <div className="dd-ord-pmeta">
                      <span className="dd-ord-chip" style={{ background: 'var(--clr-coral-soft)' }}>{cust.orders} {t('common.orders')}</span>
                      <span>{t('common.total')}: {formatCurrencyIntl(cust.total, stats?.currency_code, stats?.currency_symbol)}</span>
                      {(cust.registeredDate || cust.registeredYear) && (
                        <span>{t('admin.messages.registered_at')} {cust.registeredDate ? isoDate(cust.registeredDate) : String(cust.registeredYear)}</span>
                      )}
                    </div>
                  </div>
                  <div className="dd-ord-pval">
                    <b className="dd-ord-mono" style={{ fontSize: 10.5 }}>{t('admin.customers.customer_id')}: {cust.id}</b>
                  </div>
                </div>
              ))}
              {topCustomers.length === 0 && (
                <div className="dd-ord-empty" style={{ padding: '28px 10px' }}>
                  <p className="dd-ord-mono">{t('admin.statistics.no_data')}</p>
                </div>
              )}
            </div>
          </div>


        </div>

        {/* Top categories & stock */}
        <div className="dd-ord-sec">
          <span className="dd-ord-sec-n">04</span>
          <h2 className="dd-ord-sec-title">{t('admin.orders.categories_stock')}</h2>
          <span className="dd-ord-sec-line"></span>
        </div>
        <div className="dd-ord-grid2">
          
          {/* Section: Top Categories */}
          <div className="dd-ord-card">
            <div className="dd-ord-card-h">
              <div>
                <h3><Layers size={18} /> {t('admin.statistics.top_categories')}</h3>
                <p>{statsCategoriesSortMode === 'units' ? t('admin.statistics.top_categories_units_sold') : t('admin.statistics.top_categories_revenue')}</p>
              </div>
              <div className="dd-ord-tools">
                <div className="dd-ord-seg">
                  <button
                    type="button"
                    onClick={() => { setStatsCategoriesSortMode('revenue'); localStorage.setItem('dracodesk_categories_sort_mode', 'revenue'); }}
                    className={statsCategoriesSortMode === 'revenue' ? 'on' : ''}
                  >
                    <DollarSign size={12} /> {t('admin.statistics.revenue')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setStatsCategoriesSortMode('units'); localStorage.setItem('dracodesk_categories_sort_mode', 'units'); }}
                    className={statsCategoriesSortMode === 'units' ? 'on' : ''}
                  >
                    <Package size={12} /> {t('admin.statistics.units')}
                  </button>
                </div>
                {topCategories.length > 4 && (
                  <button type="button" className="dd-ord-link" onClick={() => setShowStatsCategoriesModal(true)}>
                    {t('admin.orders.view_more')} <span className="dd-ord-chip">+{topCategories.length - 4}</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              {(() => {
                const totalCategoriesValue = topCategories.reduce((sum, c) => sum + (statsCategoriesSortMode === 'units' ? (Number(c.unitsSold) || 0) : (Number(c.revenue) || 0)), 0) || 1;
                return topCategories.slice(0, 4).map((cat) => {
                  const sharePercent = statsCategoriesSortMode === 'units'
                    ? Math.round(((Number(cat.unitsSold) || 0) / totalCategoriesValue) * 100)
                    : Math.round(((Number(cat.revenue) || 0) / totalCategoriesValue) * 100);
                  return (
                    <div key={cat.id} className="dd-ord-catrow">
                      <div className="dd-ord-cattop">
                        <h4 title={cat.name} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cat.name}</h4>
                        <span>{statsCategoriesSortMode === 'units' ? `${cat.unitsSold} ${t('admin.statistics.units')}` : formatCurrencyIntl(cat.revenue, stats?.currency_code, stats?.currency_symbol)}</span>
                      </div>
                      <div className="dd-ord-bar">
                        <span style={{ width: `${sharePercent}%`, background: 'var(--clr-mint)' }}></span>
                      </div>
                      <div className="dd-ord-catbot">
                        <span>{statsCategoriesSortMode === 'units' ? formatCurrencyIntl(cat.revenue, stats?.currency_code, stats?.currency_symbol) : `${cat.unitsSold} ${t('admin.statistics.units')}`}</span>
                        <span>{sharePercent}%</span>
                      </div>
                    </div>
                  );
                });
              })()}
              {topCategories.length === 0 && (
                <div className="dd-ord-empty" style={{ padding: '28px 10px' }}>
                  <p className="dd-ord-mono">{t('admin.orders.no_categories_data_available')}</p>
                </div>
              )}
            </div>
          </div>

          {/* Stock Alerts Section */}
          {analyticsLocked ? (
            <StockAlertsProCard className="dd-ord-stock-pro" />
          ) : (
          <div className="dd-ord-card">
            <div className="dd-ord-card-h">
              <div>
                <h3><AlertTriangle size={18} /> {t('admin.statistics.stock_alerts')}</h3>
                <p>{t('admin.statistics.products_need_restocking')}</p>
              </div>
              <div className="dd-ord-tools">
                <button
                  type="button"
                  className={`dd-ord-switch ${smartAlertEnabled ? 'on' : ''}`}
                  onClick={() => {
                    const newValue = !smartAlertEnabled;
                    setSmartAlertEnabled(newValue);
                    localStorage.setItem('dracodesk_smart_alert_enabled', String(newValue));
                    fetchStockAlerts();
                  }}
                >
                  <span className="knob"></span>
                  <Zap size={12} /> {t('admin.orders.smart_alert')}
                </button>
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="dd-ord-infobtn"
                    onMouseEnter={() => setShowSmartAlertTooltip(true)}
                    onMouseLeave={() => setShowSmartAlertTooltip(false)}
                  >
                    <Info size={16} />
                  </button>
                  {showSmartAlertTooltip && (
                    <div className="dd-ord-tip" style={{ width: 300 }}>
                      {t('admin.orders.when_enabled_we_alert_when_any')} <b style={{ color: 'var(--clr-honey)' }}>{t('admin.statistics.10_units_less')}</b> {t('admin.statistics.no_manual_threshold_set_when_disabled')}
                    </div>
                  )}
                </div>
                {stockAlerts.length > 0 && (
                  <span className="dd-ord-chip" style={{ background: 'var(--clr-berry-soft)' }}>{stockAlerts.length} {t('admin.orders.products')}</span>
                )}
                {stockAlerts.length > 5 && (
                  <button type="button" className="dd-ord-link" onClick={() => setShowStockAlertsModal(true)}>
                    {t('admin.orders.view_more')} <span className="dd-ord-chip">+{stockAlerts.length - 5}</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              {stockAlerts.length > 0 ? (
                <div>
                  {stockAlerts.slice(0, 5).map((item) => (
                    <div key={item.id} className={`dd-ord-stock ${item.stock === 0 ? 'out' : 'low'}`}>
                      <span className="sthumb">
                        {item.image ? <img src={item.image} alt={item.name} /> : <Package size={18} />}
                      </span>
                      <div className="sinfo">
                        <b title={item.name}>{item.name}</b>
                        <span>{item.category}</span>
                      </div>
                      <span className={`dd-ord-bdg ${item.stock === 0 ? 'b-out' : 'b-low'}`}>
                        {item.stock === 0 ? t('admin.orders.out') : `${item.stock}`}
                      </span>
                      <button type="button" className="dd-ord-addbtn" onClick={() => setStockQuantityModal({isOpen: true, product: item})}>
                        <Plus size={12} /> {t('admin.orders.increase_stock')}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dd-ord-healthy">
                  <CheckCircle2 size={24} />
                  <div>
                    <b style={{ fontSize: 14 }}>{t('admin.orders.stock_healthy')}</b>
                    <div style={{ fontWeight: 700, marginTop: 2 }}>{t('admin.orders.no_products_need_restocking')}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
          )}
        </div>

        {/* Modals for View More */}
        {showStatsProductModal && (
          <FullScreenModal 
            title={`${t('admin.orders.top_selling_products_list')} (${periodLabels.label})`} 
            onClose={() => setShowStatsProductModal(false)} 
            icon={Award} 
            color="amber"
            data={topProducts}
            type="products"
          />
        )}
        {showStatsCustomerModal && (
          <FullScreenModal 
            title={`${t('admin.statistics.top_customers')} (${periodLabels.label})`} 
            onClose={() => setShowStatsCustomerModal(false)} 
            icon={Users} 
            color="indigo"
            data={topCustomers}
            type="customers"
          />
        )}

        {/* Top Categories Modal */}
        {showStatsCategoriesModal && (
          <FullScreenModal
            title={`${t('admin.statistics.top_categories')} (${periodLabels.label})`}
            onClose={() => setShowStatsCategoriesModal(false)}
            icon={Layers}
            color="emerald"
            data={topCategories}
            type="categories"
          />
        )}

        {/* Stock Alerts Modal */}
        {showStockAlertsModal && (
          <div className="dd-ord-modal">
            <div className="dd-ord-modal-ov" onClick={() => setShowStockAlertsModal(false)}></div>
            <div className="dd-ord-mcard" style={{ maxWidth: 900 }}>
              <div className="dd-ord-mhead">
                <div>
                  <div className="dd-ord-big">{t('admin.statistics.stock_alerts')}</div>
                  <div className="dd-ord-meta"><AlertTriangle size={14} /> {stockAlerts.length} {t('admin.statistics.products_need_restocking')}</div>
                </div>
                <div className="dd-ord-hactions">
                  <button type="button" className="dd-ord-mclose" onClick={() => setShowStockAlertsModal(false)}><X size={20} /></button>
                </div>
              </div>
              <div className="dd-ord-mbody">
                {stockAlerts.map((item) => (
                  <div key={item.id} className={`dd-ord-stock ${item.stock === 0 ? 'out' : 'low'}`}>
                    <span className="sthumb">{item.image ? <img src={item.image} alt={item.name} /> : <Package size={18} />}</span>
                    <div className="sinfo">
                      <b title={item.name}>{item.name}</b>
                      <span>{item.sku || item.category}</span>
                    </div>
                    <span className={`dd-ord-bdg ${item.stock === 0 ? 'b-out' : 'b-low'}`}>
                      {item.stock === 0 ? t('common.out_stock') : `${item.stock} ${t('admin.customers.remaining')}`}
                    </span>
                    <button
                      type="button"
                      className="dd-ord-addbtn"
                      onClick={() => { setShowStockAlertsModal(false); setStockQuantityModal({isOpen: true, product: item}); }}
                    >
                      <Plus size={12} /> {t('admin.orders.increase_stock')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Custom Date Range Modal */}
        {isStatsCustomDateModalOpen && (
          <div className="dd-ord-modal">
            <div className="dd-ord-modal-ov" onClick={() => setIsStatsCustomDateModalOpen(false)}></div>
            <div className="dd-ord-mcard is-narrow">
              <div className="dd-ord-mhead">
                <div>
                  <div className="dd-ord-big" style={{ fontSize: 20 }}>{t('admin.statistics.choose_custom_date_range')}</div>
                  <div className="dd-ord-meta"><Calendar size={14} /> {t('admin.statistics.selected_period')}</div>
                </div>
                <button type="button" className="dd-ord-mclose" onClick={() => setIsStatsCustomDateModalOpen(false)}><X size={20} /></button>
              </div>
              <div className="dd-ord-mbody" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="dd-ord-field">
                  <label>{t('admin.coupons.start_date')}</label>
                  <input
                    type="date"
                    className="dd-ord-input"
                    value={statsCustomDateRange.start}
                    onChange={(e) => setStatsCustomDateRange(prev => ({ ...prev, start: e.target.value }))}
                  />
                </div>
                <div className="dd-ord-field">
                  <label>{t('admin.customers.end_date')}</label>
                  <input
                    type="date"
                    className="dd-ord-input"
                    value={statsCustomDateRange.end}
                    onChange={(e) => setStatsCustomDateRange(prev => ({ ...prev, end: e.target.value }))}
                  />
                </div>

                {statsCustomDateRange.start && statsCustomDateRange.end && (
                  <div className="dd-ord-range" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                    <span>
                      {t('admin.statistics.selected_period')}: {(() => {
                        const start = new Date(statsCustomDateRange.start);
                        const end = new Date(statsCustomDateRange.end);
                        const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
                        return `${diffDays} ${t('admin.loyalty.days')}`;
                      })()}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--clr-muted)' }}>
                      {t('admin.orders.will_compared_immediately_previous_period')}
                    </span>
                  </div>
                )}
              </div>
              <div className="dd-ord-mfoot" style={{ justifyContent: 'flex-end' }}>
                <div className="dd-ord-cmbtns">
                  <button type="button" className="dd-ord-cmbtn prof" onClick={() => setIsStatsCustomDateModalOpen(false)}>
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    className="dd-ord-cmbtn is-coral"
                    style={{ background: 'var(--clr-coral)', borderColor: 'var(--clr-coral)', color: '#fff' }}
                    disabled={!statsCustomDateRange.start || !statsCustomDateRange.end}
                    onClick={() => {
                      if (statsCustomDateRange.start && statsCustomDateRange.end) {
                        setStatsPeriod('custom');
                        fetchStats('custom', statsCustomDateRange.start, statsCustomDateRange.end);
                        setIsStatsCustomDateModalOpen(false);
                      }
                    }}
                  >
                    {t('admin.statistics.apply_range')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    );
  };

  const renderOrdersListView = () => (
    <div className="dd-ord-page">

      {/* Toolbar */}
      <div className="dd-ord-toolbar">
        <div className="dd-ord-toolrow">
          <div className="dd-ord-search">
            <span className="sic"><Search size={17} /></span>
            <input
              type="text"
              placeholder={t('admin.orders.search_order_number_customer_name_phone')}
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
            />
          </div>
          <div className="dd-ord-tools">
            <button type="button" className="dd-ord-tbtn dd-border" onClick={toggleSortOrder} title={sortOrder === 'desc' ? t('admin.orders.sort_newest_first') : t('admin.orders.sort_oldest_first')}>
              <ArrowUpDown size={16} /> {sortOrder === 'desc' ? t('admin.orders.newest') : t('admin.customers.oldest')}
            </button>
            <div className="dd-ord-anchor">
              <button type="button" className="dd-ord-tbtn dd-border" onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}>
                <Calendar size={16} /> {getActiveDateLabel()}
                <ChevronDown size={14} className={`dd-transition-transform ${isDateDropdownOpen ? 'dd-rotate-180' : ''}`} />
              </button>
              {isDateDropdownOpen && (
                <>
                  <div className="dd-ord-scrim" onClick={() => setIsDateDropdownOpen(false)}></div>
                  <div className="dd-ord-menu">
                    {DATE_OPTIONS.map((option) => (
                      <button type="button" key={option.value} onClick={() => handleDateSelect(option.value)} className={`dd-ord-menuitem ${dateFilter === option.value ? 'is-on' : ''}`}>
                        {getDateOptionLabel(option.value, uiLang)}
                        {dateFilter === option.value && <Check size={14} style={{ marginInlineStart: 'auto' }} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <button type="button" className="dd-ord-tbtn dd-border is-primary" onClick={() => refreshOrdersList({ silent: false })}>
              <RefreshCw size={16} className={loading ? 'dd-animate-spin' : ''} /> {t('common.refresh')}
            </button>
          </div>
        </div>
        <div className="dd-ord-sfil">
          {FILTERS.slice(0, 4).map(filter => (
            <button type="button" key={filter.id} onClick={() => { setSelectedFilter(filter.id); setCurrentPage(1); }} className={`dd-ord-pill dd-border ${selectedFilter === filter.id ? 'is-on' : ''}`}>
              {getStatusLabel(filter.id, uiLang)}
            </button>
          ))}
          <div className="dd-ord-anchor">
            <button type="button" className={`dd-ord-pill dd-border ${FILTERS.slice(4).some(f => f.id === selectedFilter) ? 'is-on' : ''}`} onClick={() => setIsMoreFiltersOpen(!isMoreFiltersOpen)}>
              {(() => {
                const selected = FILTERS.slice(4).find(f => f.id === selectedFilter);
                return selected ? getStatusLabel(selected.id, uiLang) : t('admin.coupons.more');
              })()}
              <ChevronDown size={14} className={`dd-transition-transform ${isMoreFiltersOpen ? 'dd-rotate-180' : ''}`} />
            </button>
            {isMoreFiltersOpen && (
              <>
                <div className="dd-ord-scrim" onClick={() => setIsMoreFiltersOpen(false)}></div>
                <div className="dd-ord-menu is-end">
                  <div className="dd-ord-menuh">{t('admin.orders.order_statuses')}</div>
                  {FILTERS.slice(4).map(filter => (
                    <button
                      type="button"
                      key={filter.id}
                      onClick={() => { setSelectedFilter(filter.id); setCurrentPage(1); setIsMoreFiltersOpen(false); }}
                      className={`dd-ord-menuitem ${selectedFilter === filter.id ? 'is-on' : ''}`}
                    >
                      {getStatusLabel(filter.id, uiLang)}
                      {selectedFilter === filter.id && <Check size={14} style={{ marginInlineStart: 'auto' }} />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="dd-ord-tblwrap">
        <div className="dd-ord-scroll">
          {loading ? (
            <div className="dd-ord-load"><Loader2 className="dd-ord-spin" size={30} /></div>
          ) : orders.length === 0 ? (
            <div className="dd-ord-empty">
              <div className="dd-ord-empty-ic"><Search size={26} /></div>
              <h3 className="dd-font-black">{t('admin.orders.no_orders_found')}</h3>
              <p>{t('admin.orders.no_orders_match_current_search')}</p>
            </div>
          ) : (
            <table className="dd-ord-tbl">
              <thead>
                <tr>
                  <th>{t('admin.orders.order_2')}</th>
                  <th>{t('admin.customers.customer')}</th>
                  <th>{t('admin.orders.products')}</th>
                  <th>{t('common.total')}</th>
                  <th>{t('insights.status')}</th>
                  <th>{t('insights.date')}</th>
                  <th style={{ textAlign: 'center' }}></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const customerName = getCustomerName(order);
                  const products = order.items.slice(0, 2);
                  const extra = order.items.length - 2;
                  const railColor = getOrderRailColor(order.status, order.tracking_stage);
                  return (
                    <tr key={order.id} onClick={() => openOrderDetails(order)} className={order.is_new ? 'is-new' : ''}>
                      <td>
                        <span className="dd-ord-ordno">
                          {order.is_new && <span className="dd-ord-newdot"></span>}
                          #{order.order_number}
                        </span>
                      </td>
                      <td>
                        <div className="dd-ord-person">
                          <span className="dd-ord-rail" style={{ background: railColor }}></span>
                          <div className="dd-ord-person-txt">
                            <div className="dd-ord-person-name">{customerName}</div>
                            <div className={`dd-ord-person-sub ${order.dracodesk_customer ? 'reg' : 'guest'}`}>
                              {order.dracodesk_customer ? t('admin.orders.registered_customer') : t('admin.orders.guest_customer')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="dd-ord-thumbs">
                          {products.map((item, i) => (
                            <i key={i} style={{ background: item.image ? undefined : ORD_AVATAR_COLORS[(order.id + i) % ORD_AVATAR_COLORS.length] }}>
                              {item.image ? <img src={item.image} alt="" /> : getCustomerInitialsAvatar(item.name || '').initial}
                            </i>
                          ))}
                          {extra > 0 && <i className="more">+{extra}</i>}
                        </div>
                      </td>
                      <td><span className="dd-ord-price">{formatCurrency(order.total, order.currency_symbol)}</span></td>
                      <td>{getOrderStatusBadges(order)}</td>
                      <td><span className="dd-ord-date">{formatDate(order.date_created)}</span></td>
                      <td style={{ textAlign: 'center' }}>
                        <button type="button" className="dd-ord-eye dd-border" onClick={(e) => { e.stopPropagation(); openOrderDetails(order); }}>
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {totalPages > 1 && (
          <div className="dd-ord-pager">
            <button type="button" onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))} disabled={currentPage === 1}>
              <ChevronRight size={16} />
            </button>
            <span>{t('admin.customers.page')} {currentPage} {t('admin.support_logs.of')} {totalPages}</span>
            <button type="button" onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))} disabled={currentPage === totalPages}>
              <ChevronLeft size={16} />
            </button>
          </div>
        )}
      </div>

    </div>
  );

  return (
    <div className="dd-ord-root dd-min-h-screen dd-p-6 lg:dd-p-10 dd-pb-24" dir={uiDir}>

      {/* Header */}
      <div className="dd-ord-header">
        <div>
          <div className="dd-ord-mono dd-ord-eyebrow">● DracoDesk</div>
          <h1 className="dd-ord-h1">{t('admin.orders.orders_management')}</h1>
          <p className="dd-ord-sub">{t('admin.orders.complete_control_over_order_lifecycle')}</p>
        </div>

        {/* Sub-tabs switcher - Show stats tab only if has permission */}
        <div className="dd-ord-actions">
          <div className="dd-ord-subtabs" role="tablist">
            {canViewOrderStats && (
              <button
                type="button"
                onClick={() => setActiveTab('stats')}
                className={`dd-ord-subtab dd-border ${activeTab === 'stats' ? 'on' : ''}`}
              >
                <TrendingUp size={18} />
                {t('admin.orders.analytics')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`dd-ord-subtab dd-border ${activeTab === 'list' ? `on${canViewOrderStats ? ' coral' : ''}` : ''}`}
            >
              <List size={18} />
              {t('admin.orders.orders_list')}
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="dd-relative">
        {activeTab === 'list' ? renderOrdersListView() : renderStatsView()}
      </div>

      {/* Stock Quantity Modal */}
      {stockQuantityModal.isOpen && stockQuantityModal.product && (
        <div className="dd-ord-modal" style={{ fontFamily: 'Cairo, sans-serif' }}>
          <div className="dd-ord-modal-ov" onClick={() => !isUpdatingStock && setStockQuantityModal({isOpen: false, product: null})}></div>
          <div className="dd-ord-mcard is-narrow">
            <div className="dd-ord-mhead">
              <div>
                <div className="dd-ord-big">{t('admin.orders.increase_quantity')}</div>
                <div className="dd-ord-meta">{t('admin.orders.update_product_stock')}</div>
              </div>
              <button
                type="button"
                className="dd-ord-mclose"
                onClick={() => !isUpdatingStock && setStockQuantityModal({isOpen: false, product: null})}
                aria-label={t('common.close')}
              >
                <X size={18} />
              </button>
            </div>
            <div className="dd-ord-mbody">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
                <div style={{ width: 64, height: 64, borderRadius: 12, border: '1px solid var(--clr-edge-soft)', overflow: 'hidden', flexShrink: 0, background: 'var(--clr-sand)', display: 'grid', placeItems: 'center' }}>
                  {stockQuantityModal.product.image
                    ? <img src={stockQuantityModal.product.image} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt={stockQuantityModal.product.name} />
                    : <Box size={22} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 style={{ fontWeight: 900, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stockQuantityModal.product.name}</h4>
                  <p className="dd-ord-mono" style={{ fontSize: 11, color: 'var(--clr-muted)', fontWeight: 700 }}>{stockQuantityModal.product.sku}</p>
                </div>
              </div>
              <div className="dd-ord-pfcards" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
                <div className="cell">
                  <div className="k">{t('admin.statistics.current_price')}</div>
                  <div className="v big">{formatCurrencyIntl(stockQuantityModal.product.price, stats?.currency_code, stats?.currency_symbol)}</div>
                </div>
                <div className="cell">
                  <div className="k">{t('admin.statistics.current_stock')}</div>
                  <div className="v big">{stockQuantityModal.product.stock} {t('admin.orders.pcs')}</div>
                </div>
              </div>
              <div className="dd-ord-field">
                <label>{t('admin.statistics.quantity_add')}</label>
                <input
                  type="number"
                  min="1"
                  value={quantityToAdd}
                  onChange={(e) => setQuantityToAdd(e.target.value)}
                  placeholder={t('admin.orders.enter_quantity')}
                  className="dd-ord-input"
                  disabled={isUpdatingStock}
                />
              </div>
            </div>
            <div className="dd-ord-mfoot">
              <span className="dd-ord-mono">{t('admin.orders.update_product_stock')}</span>
              <div className="dd-ord-cmbtns">
                <button
                  type="button"
                  className="dd-ord-cmbtn prof dd-border"
                  onClick={() => {
                    setStockQuantityModal({isOpen: false, product: null});
                    setQuantityToAdd('');
                  }}
                  disabled={isUpdatingStock}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  className="dd-ord-cmbtn chat dd-border"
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
                              ? {...item, stock: newStock}
                              : item
                          ));
                        }
                        setStockQuantityModal({isOpen: false, product: null});
                        setQuantityToAdd('');
                      }
                    } catch (error) {
                      console.error('Error updating stock:', error);
                    } finally {
                      setIsUpdatingStock(false);
                    }
                  }}
                  disabled={!quantityToAdd || parseInt(quantityToAdd) < 1 || isUpdatingStock}
                  style={{ opacity: (!quantityToAdd || parseInt(quantityToAdd) < 1 || isUpdatingStock) ? .5 : 1, cursor: (!quantityToAdd || parseInt(quantityToAdd) < 1 || isUpdatingStock) ? 'not-allowed' : 'pointer' }}
                >
                  {isUpdatingStock ? (
                    <>
                      <Loader2 size={14} className="dd-ord-spin" />
                      {t('admin.statistics.updating')}
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      {t('common.save')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {renderOrderDetailsModal()}

      {renderCustomDateModal()}

      {renderCustomerProfileModal()}

    </div>
  );
};

export default OrderManagementPage;

