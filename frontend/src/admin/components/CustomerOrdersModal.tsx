import React, { useState, useEffect, useCallback } from 'react'
import { X, ChevronDown, ShoppingBag, AlertCircle, Box, Calendar, Truck } from 'lucide-react'
import { getUiDir, getUiLang, t } from '../../shared/i18n'
import { formatDate as formatSiteDate } from '../../shared/datetime'
import { CUSTOM_TRACKING_STAGES_ENABLED } from '../../shared/ordersTracking'


function buildRestUrl(base: string, route: string, query?: Record<string, string | number>) {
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
    for (const [k, v] of Object.entries(query)) { u.searchParams.set(k, String(v)) }
  }
  return u.toString()
}

function formatCurrency(amount: number | undefined | null, symbol: string = '') {
  if (amount === undefined || amount === null) return `0 ${symbol}`
  return `${amount.toLocaleString()} ${symbol}`
}

// WooCommerce order status → editorial tone
const STATUS_TONES: Record<string, string> = {
  'on-hold': 'honey',
  'pending': 'honey',
  'processing': 'teal',
  'completed': 'mint',
  'cancelled': 'berry',
  'refunded': 'sand',
  'failed': 'berry',
}

// Tracking stage → editorial tone
const STAGE_TONES: Record<string, string> = {
  'shipped': 'teal',
  'out_for_delivery': 'teal',
  'pending_confirmation': 'honey',
  'processing': 'teal',
  'delivered': 'mint',
  'cancelled': 'berry',
}

interface OrderItem {
  id: number
  product_id: number
  variation_id: number
  name: string
  quantity: number
  subtotal: number
  total: number
  image: string | null
}

interface OrderRow {
  id: number
  order_number: string
  status: string
  status_label: string
  tracking_stage: string
  tracking_stage_label: string
  date_created: string
  total: number
  subtotal: number
  shipping_total: number
  currency_symbol: string
  items: OrderItem[]
  items_count: number
}

interface CustomerOrdersModalProps {
  isOpen: boolean
  onClose: () => void
  customerId: number | null
}

const CustomerOrdersModal: React.FC<CustomerOrdersModalProps> = ({ isOpen, onClose, customerId }) => {
  const uiDir = getUiDir()
  const isArabic = getUiLang() === 'ar'
  const uiDateLocale = isArabic ? 'ar-SA' : 'en-US'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const fetchOrders = useCallback(async () => {
    if (!customerId || customerId <= 0) return
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const nonce = String(cfg.nonce || '')
    setLoading(true)
    setError(null)
    try {
      const url = buildRestUrl(base, 'dracodesk/v1/admin/orders', { customer_id: customerId, per_page: 5, page: 1 })
      const res = await fetch(url, { headers: { 'X-WP-Nonce': nonce } })
      const j = await res.json()
      if (j && j.success && j.data && Array.isArray(j.data.orders)) {
        setOrders(j.data.orders as OrderRow[])
      } else {
        setOrders([])
        if (!j?.success && j?.error) setError(String(j.error))
      }
    } catch {
      setError(t('admin.orders.failed_fetch_data'))
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [customerId])

  useEffect(() => {
    if (isOpen && customerId) {
      setExpandedId(null)
      fetchOrders()
    } else if (!isOpen) {
      setOrders([])
      setError(null)
      setExpandedId(null)
    }
  }, [isOpen, customerId, fetchOrders])

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const formatDate = (s: string) => {
    return formatSiteDate(s, uiDateLocale, { year: 'numeric', month: 'short', day: 'numeric' }) || s
  }

  const getStageBadge = (order: OrderRow) => {
    const stage = String(order.tracking_stage || '').trim()
    const stageVisible = CUSTOM_TRACKING_STAGES_ENABLED || (stage !== 'shipped' && stage !== 'out_for_delivery')
    if (stage && stageVisible && STAGE_TONES[stage]) {
      // نفضّل ترجمة i18n المحلية (tracking_stage.*) على الـ label الخلفي (الذي قد يكون عربياً)
      const localLabel = t(`tracking_stage.${stage}`, '')
      const label = (localLabel && localLabel !== `tracking_stage.${stage}`)
        ? localLabel
        : stage.replace(/_/g, ' ')
      return { label, tone: STAGE_TONES[stage] }
    }
    const status = String(order.status || '').trim()
    const statusKey = status === 'on-hold' ? 'on_hold' : status
    const statusTranslation = t(`order_status.${statusKey}`, '')
    const label = (statusTranslation && statusTranslation !== `order_status.${statusKey}`)
      ? statusTranslation
      : status
    return { label, tone: STATUS_TONES[status] || 'sand' }
  }

  return (
    <div className="dd-cst-overlay" style={{ direction: uiDir }}>
      <div className="dd-cst-backdrop" onClick={onClose} />

      <div className="dd-cst-modal is-orders">
        <div className="dd-cst-mhead">
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="dd-cst-mono dd-cst-eyebrow2">{t('common.orders')}</span>
            <h2>{t('admin.orders.recent_orders')}</h2>
            <div className="dd-cst-mhead-meta"><span>{t('admin.orders.last_5_customer_orders')}</span></div>
          </div>
          <button onClick={onClose} className="dd-cst-x dd-border" aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="dd-cst-mbody">
          {loading ? (
            <div className="dd-cst-loading"><div className="dd-cst-spinner"></div></div>
          ) : error ? (
            <div className="dd-cst-empty">
              <div className="dd-cst-empty-ic"><AlertCircle size={28} /></div>
              <p>{error}</p>
            </div>
          ) : orders.length === 0 ? (
            <div className="dd-cst-empty">
              <div className="dd-cst-empty-ic"><ShoppingBag size={28} /></div>
              <h3>{t('admin.orders.no_orders_found')}</h3>
              <p>{t('admin.orders.customer_has_no_orders_yet')}</p>
            </div>
          ) : (
            <div className="dd-cst-ordlist">
              {orders.map((order, idx) => {
                const isExpanded = expandedId === order.id
                const badge = getStageBadge(order)
                return (
                  <div key={order.id} className={`dd-cst-ord ${isExpanded ? 'open' : ''}`}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                      className="dd-cst-ord-head"
                    >
                      <span className="dd-cst-ord-idx">{idx + 1}</span>
                      <span className="dd-cst-ord-main">
                        <span className="dd-cst-ord-top">
                          <span className="dd-cst-ord-no">#{order.order_number}</span>
                          <span className={`dd-cst-ost ${badge.tone}`}>{badge.label}</span>
                        </span>
                        <span className="dd-cst-ord-meta">
                          <span><Calendar size={12} /> {formatDate(order.date_created)}</span>
                          <span><Box size={12} /> {order.items_count || order.items.length} {t('admin.orders.products')}</span>
                          <span><Truck size={12} /> {t('common.shipping')}: <b>{formatCurrency(Number(order.shipping_total) || 0, order.currency_symbol)}</b></span>
                        </span>
                      </span>
                      <span className="dd-cst-ord-total">
                        <span className="dd-cst-otl">{t('common.total')}</span>
                        <span className="dd-cst-otv">{formatCurrency(order.total, order.currency_symbol)}</span>
                      </span>
                      <ChevronDown size={18} className="dd-cst-ord-caret" />
                    </button>

                    {isExpanded && (
                      <div className="dd-cst-ord-body">
                        <p className="dd-cst-ord-lbl"><ShoppingBag size={12} /> {t('admin.orders.products_order')}</p>
                        {order.items.length === 0 ? (
                          <p className="dd-cst-ord-none">{t('admin.orders.no_products_found')}</p>
                        ) : (
                          order.items.map((item) => (
                            <div key={item.id} className="dd-cst-item">
                              <span className="dd-cst-item-img">
                                {item.image ? <img src={item.image} alt="" /> : <Box size={16} />}
                              </span>
                              <span className="dd-cst-item-main">
                                <span className="dd-cst-item-name">{item.name}</span>
                                <span className="dd-cst-item-sub">
                                  {t('admin.orders.qty')}: <b>{item.quantity}</b> • {t('admin.orders.unit')}: <b>{formatCurrency(item.quantity > 0 ? item.subtotal / item.quantity : 0, order.currency_symbol)}</b>
                                </span>
                              </span>
                              <span className="dd-cst-item-total">
                                <span className="dd-cst-otl">{t('admin.orders.line_total')}</span>
                                <span className="dd-cst-itv">{formatCurrency(item.total, order.currency_symbol)}</span>
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default CustomerOrdersModal
