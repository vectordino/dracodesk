import { useState } from 'react';
import { t } from '../../../../shared/i18n';
import { useOrders } from '../../../hooks';
import { fmtOrderDate } from '../../../lib/utils';
import type { CustomerOrder } from '../../../types';
import { Modal } from '../components/Modal';
import { Package, MapPin, CheckCircle2, Clock, Truck, XCircle, RefreshCw, User, Phone, Building2, ChevronRight, ArrowRight, Receipt, Calendar } from 'lucide-react';

export default function OrdersTab({ token, base }: { token: string; base: string }) {
  const { orders, loading, error, refresh } = useOrders(base, token);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);

  const getStatusColor = (stage: string) => {
    switch (stage) {
      case 'pending_confirmation': return 'dd-bg-amber-50 dd-text-amber-800 dd-border-amber-200/80';
      case 'processing': return 'dd-bg-blue-50 dd-text-blue-800 dd-border-blue-200/80';
      case 'shipped': return 'dd-bg-indigo-50 dd-text-indigo-800 dd-border-indigo-200/80';
      case 'out_for_delivery': return 'dd-bg-sky-50 dd-text-sky-800 dd-border-sky-200/80';
      case 'delivered': return 'dd-bg-emerald-50 dd-text-emerald-800 dd-border-emerald-200/80';
      case 'cancelled': return 'dd-bg-rose-50 dd-text-rose-800 dd-border-rose-200/80';
      default: return 'dd-bg-slate-50 dd-text-slate-700 dd-border-slate-200';
    }
  };

  const getStatusDot = (stage: string) => {
    switch (stage) {
      case 'pending_confirmation': return 'dd-bg-amber-500';
      case 'processing': return 'dd-bg-blue-500';
      case 'shipped': return 'dd-bg-indigo-500';
      case 'out_for_delivery': return 'dd-bg-sky-500';
      case 'delivered': return 'dd-bg-emerald-500';
      case 'cancelled': return 'dd-bg-rose-500';
      default: return 'dd-bg-slate-400';
    }
  };

  const isCancelled = (stage: string) => stage === 'cancelled';
  const isActiveStage = (stage: string, target: string) => {
    const order = ['pending_confirmation', 'processing', 'shipped', 'out_for_delivery', 'delivered'];
    const idx = order.indexOf(stage);
    const targetIdx = order.indexOf(target);
    return idx >= 0 && targetIdx >= 0 && idx >= targetIdx;
  };

  const TRACKING_STAGE_KEY: Record<string, string> = {
    pending_confirmation: 'tracking_stage.pending_confirmation',
    processing: 'tracking_stage.processing',
    shipped: 'tracking_stage.shipped',
    out_for_delivery: 'tracking_stage.out_for_delivery',
    delivered: 'tracking_stage.delivered',
    cancelled: 'tracking_stage.cancelled',
  };
  const getStageLabel = (stage: string): string => {
    const key = TRACKING_STAGE_KEY[stage];
    return key ? t(key, stage) : stage;
  };

  return (
    <div className="dd-space-y-6 dd-h-full dd-overflow-y-auto dd-pb-8">
      {/* Tab Top Bar */}
      <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0">
        <div>
          <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
            {t('common.my_orders', 'My Orders')}
          </h1>
          <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-1">
            {t('orders.subtitle', 'Track your shipments and view past order invoices.')}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="dd-flex dd-items-center dd-gap-2 dd-px-3.5 dd-py-2 dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-text-xs dd-font-bold dd-text-slate-700 hover:dd-bg-slate-50 hover:dd-border-slate-300 dd-transition-colors disabled:dd-opacity-50 dd-shadow-sm active:dd-scale-95"
        >
          <RefreshCw size={13} className={loading ? 'dd-animate-spin' : ''} />
          <span>{t('common.refresh', 'Refresh')}</span>
        </button>
      </div>

      {loading ? (
        <div className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-py-24 dd-gap-3">
          <RefreshCw className="dd-animate-spin dd-text-slate-400" size={32} />
          <p className="dd-text-xs dd-font-medium dd-text-slate-500">{t('orders.loading', 'Loading your orders...')}</p>
        </div>
      ) : error ? (
        <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-2xl dd-p-6 dd-text-center">
          <p className="dd-text-rose-700 dd-font-bold dd-text-sm dd-mb-3">{t('common.could_not_load_orders', 'Unable to load orders.')}</p>
          <button
            type="button"
            onClick={refresh}
            className="dd-px-5 dd-py-2 dd-bg-rose-600 hover:dd-bg-rose-700 dd-text-white dd-rounded-xl dd-font-bold dd-text-xs dd-transition-colors dd-shadow-sm"
          >
            {t('common.retry', 'Retry')}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="dd-bg-white dd-rounded-2xl dd-p-12 dd-text-center dd-border dd-border-slate-200/90 dd-shadow-sm">
          <div className="dd-w-16 dd-h-16 dd-bg-slate-50 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mx-auto dd-mb-4 dd-text-slate-300 dd-border dd-border-slate-100">
            <Package className="dd-w-8 dd-h-8" />
          </div>
          <h3 className="dd-text-base dd-font-bold dd-text-slate-900 dd-mb-1">{t('common.no_orders_yet', 'No orders yet')}</h3>
          <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{t('common.orders_will_appear_here', 'Your orders will appear here once placed.')}</p>
        </div>
      ) : (
        <div className="dd-grid dd-gap-3.5">
          {orders.map((order) => (
            <div
              key={order.id}
              className="dd-bg-white dd-rounded-2xl dd-p-4 sm:dd-p-5 dd-border dd-border-slate-200/80 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:dd-border-slate-300 hover:dd-shadow-[0_4px_16px_rgba(15,23,42,0.05)] dd-transition-all dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center dd-justify-between dd-gap-4"
            >
              <div className="dd-flex dd-items-center dd-gap-4">
                <div className="dd-w-12 dd-h-12 dd-bg-slate-100/80 dd-text-slate-700 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-shrink-0 dd-border dd-border-slate-200/60">
                  <Package className="dd-w-6 dd-h-6" />
                </div>
                <div>
                  <div className="dd-flex dd-items-center dd-gap-2.5">
                    <h3 className="dd-text-base dd-font-black dd-text-slate-900 dd-font-mono tabular-nums">
                      #{order.order_number}
                    </h3>
                    <span className={`dd-inline-flex dd-items-center dd-gap-1.5 dd-px-2.5 dd-py-0.5 dd-rounded-lg dd-text-[11px] dd-font-bold dd-border ${getStatusColor(order.tracking_stage)}`}>
                      <span className={`dd-w-1.5 dd-h-1.5 dd-rounded-full ${getStatusDot(order.tracking_stage)}`} />
                      {getStageLabel(order.tracking_stage)}
                    </span>
                  </div>
                  <div className="dd-text-xs dd-text-slate-500 dd-mt-1 dd-flex dd-items-center dd-gap-2 dd-flex-wrap">
                    <span className="dd-font-medium dd-flex dd-items-center dd-gap-1">
                      <Calendar className="dd-w-3 dd-h-3 dd-text-slate-400" />
                      {fmtOrderDate(order.date_created)}
                    </span>
                    <span className="dd-text-slate-300">·</span>
                    <span className="dd-font-bold dd-text-slate-900 tabular-nums">
                      {order.total.toFixed(2)} {order.currency_symbol}
                    </span>
                    {order.items_count > 0 && (
                      <>
                        <span className="dd-text-slate-300">·</span>
                        <span className="dd-font-medium dd-text-slate-500">
                          {order.items_count} {t('orders.itemsShort', 'items')}
                        </span>
                      </>
                    )}
                  </div>
                  {order.items && order.items.length > 0 && (
                    <div className="dd-flex dd-items-center dd-gap-1.5 dd-mt-2.5">
                      {order.items.slice(0, 4).map((it, idx) => (
                        <div key={idx} className="dd-w-7 dd-h-7 dd-rounded-lg dd-bg-slate-100 dd-border dd-border-slate-200/80 dd-overflow-hidden dd-shrink-0" title={it.name}>
                          {it.image ? (
                            <img src={it.image} alt={it.name} className="dd-w-full dd-h-full dd-object-cover" />
                          ) : (
                            <div className="dd-w-full dd-h-full dd-flex dd-items-center dd-justify-center dd-text-slate-400">
                              <Package size={12} />
                            </div>
                          )}
                        </div>
                      ))}
                      {order.items.length > 4 && (
                        <div className="dd-w-7 dd-h-7 dd-rounded-lg dd-bg-slate-100 dd-border dd-border-slate-200/80 dd-flex dd-items-center dd-justify-center dd-text-[10px] dd-font-bold dd-text-slate-500 dd-shrink-0">
                          +{order.items.length - 4}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="dd-flex dd-items-center dd-justify-end dd-gap-3 dd-pt-2 sm:dd-pt-0 dd-border-t sm:dd-border-t-0 dd-border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(order)}
                  className="dd-flex dd-items-center dd-gap-1.5 dd-text-xs dd-font-bold dd-text-slate-700 hover:dd-text-slate-900 dd-bg-slate-100/80 hover:dd-bg-slate-200/80 dd-px-4 dd-py-2.5 dd-rounded-xl dd-transition-colors active:dd-scale-95"
                >
                  <span>{t('orders.viewDetails', 'View Details')}</span>
                  <ChevronRight className="dd-w-3.5 dd-h-3.5 rtl:dd-rotate-180" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Order Details Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={t('orders.modalTitle', 'Order Details')}
      >
        {selectedOrder && (
          <div className="dd-space-y-6">
            {/* Modal Order Quick Summary Banner */}
            <div className="dd-bg-slate-50/80 dd-border dd-border-slate-200/80 dd-rounded-2xl dd-p-4 dd-flex dd-items-center dd-justify-between dd-flex-wrap dd-gap-3">
              <div>
                <p className="dd-text-[11px] dd-font-bold dd-text-slate-400 dd-uppercase dd-tracking-wider">
                  {t('orders.orderNumber', 'Order Number')}
                </p>
                <p className="dd-text-lg dd-font-black dd-text-slate-900 dd-font-mono tabular-nums">
                  #{selectedOrder.order_number}
                </p>
              </div>
              <div className="dd-flex dd-flex-col dd-items-end">
                <span className={`dd-inline-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-1 dd-rounded-xl dd-text-xs dd-font-bold dd-border ${getStatusColor(selectedOrder.tracking_stage)}`}>
                  <span className={`dd-w-2 dd-h-2 dd-rounded-full ${getStatusDot(selectedOrder.tracking_stage)}`} />
                  {getStageLabel(selectedOrder.tracking_stage)}
                </span>
                <span className="dd-text-[11px] dd-text-slate-500 dd-mt-1 dd-font-medium">
                  {fmtOrderDate(selectedOrder.date_created)}
                </span>
              </div>
            </div>

            {/* Order Timeline */}
            <div>
              <h4 className="dd-text-xs dd-font-bold dd-text-slate-500 dd-uppercase dd-tracking-wider dd-mb-4">
                {t('orders.timeline', 'Tracking Status')}
              </h4>
              <div className="dd-space-y-4 dd-pl-2 rtl:dd-pl-0 rtl:dd-pr-2">
                {isCancelled(selectedOrder.tracking_stage) ? (
                  <>
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className="dd-absolute dd-left-2 rtl:dd-left-auto rtl:dd-right-2 dd-top-6 dd-bottom-[-16px] dd-w-[2px] dd-bg-slate-200"></div>
                      <div className="dd-w-4 dd-h-4 dd-rounded-full dd-bg-emerald-500 dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0">
                        <CheckCircle2 className="dd-w-3 dd-h-3" />
                      </div>
                      <div className="-dd-mt-1">
                        <p className="dd-text-sm dd-font-bold dd-text-slate-900">{t('timeline.placed', 'Order Placed')}</p>
                        <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{fmtOrderDate(selectedOrder.date_created)}</p>
                      </div>
                    </div>
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className="dd-w-4 dd-h-4 dd-rounded-full dd-bg-rose-500 dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0">
                        <XCircle className="dd-w-3 dd-h-3" />
                      </div>
                      <div className="-dd-mt-1">
                        <p className="dd-text-sm dd-font-bold dd-text-rose-600">{t('common.cancelled', 'Cancelled')}</p>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Step 1: Placed */}
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className={`dd-absolute dd-left-2 rtl:dd-left-auto rtl:dd-right-2 dd-top-6 dd-bottom-[-16px] dd-w-[2px] ${isActiveStage(selectedOrder.tracking_stage, 'processing') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'}`}></div>
                      <div className="dd-w-4 dd-h-4 dd-rounded-full dd-bg-emerald-500 dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0">
                        <CheckCircle2 className="dd-w-3 dd-h-3" />
                      </div>
                      <div className="-dd-mt-1">
                        <p className="dd-text-sm dd-font-bold dd-text-slate-900">{t('timeline.placed', 'Order Placed')}</p>
                        <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{fmtOrderDate(selectedOrder.date_created)}</p>
                      </div>
                    </div>

                    {/* Step 2: Processing */}
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className={`dd-absolute dd-left-2 rtl:dd-left-auto rtl:dd-right-2 dd-top-6 dd-bottom-[-16px] dd-w-[2px] ${isActiveStage(selectedOrder.tracking_stage, 'shipped') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'}`}></div>
                      <div className={`dd-w-4 dd-h-4 dd-rounded-full dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0 ${
                        isActiveStage(selectedOrder.tracking_stage, 'processing') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'
                      }`}>
                        {isActiveStage(selectedOrder.tracking_stage, 'shipped') ? <CheckCircle2 className="dd-w-3 dd-h-3" /> : <Clock className="dd-w-3 dd-h-3" />}
                      </div>
                      <div className="-dd-mt-1">
                        <p className={`dd-text-sm dd-font-bold ${isActiveStage(selectedOrder.tracking_stage, 'processing') ? 'dd-text-slate-900' : 'dd-text-slate-400'}`}>
                          {t('common.processing', 'Processing')}
                        </p>
                      </div>
                    </div>

                    {/* Step 3: Shipped */}
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className={`dd-absolute dd-left-2 rtl:dd-left-auto rtl:dd-right-2 dd-top-6 dd-bottom-[-16px] dd-w-[2px] ${isActiveStage(selectedOrder.tracking_stage, 'out_for_delivery') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'}`}></div>
                      <div className={`dd-w-4 dd-h-4 dd-rounded-full dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0 ${
                        isActiveStage(selectedOrder.tracking_stage, 'shipped') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'
                      }`}>
                        {isActiveStage(selectedOrder.tracking_stage, 'out_for_delivery') ? <CheckCircle2 className="dd-w-3 dd-h-3" /> : <Truck className="dd-w-3 dd-h-3" />}
                      </div>
                      <div className="-dd-mt-1">
                        <p className={`dd-text-sm dd-font-bold ${isActiveStage(selectedOrder.tracking_stage, 'shipped') ? 'dd-text-slate-900' : 'dd-text-slate-400'}`}>
                          {t('common.shipped', 'Shipped')}
                        </p>
                      </div>
                    </div>

                    {/* Step 4: Out for Delivery */}
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className={`dd-absolute dd-left-2 rtl:dd-left-auto rtl:dd-right-2 dd-top-6 dd-bottom-[-16px] dd-w-[2px] ${selectedOrder.tracking_stage === 'delivered' ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'}`}></div>
                      <div className={`dd-w-4 dd-h-4 dd-rounded-full dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0 ${
                        isActiveStage(selectedOrder.tracking_stage, 'out_for_delivery') ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'
                      }`}>
                        {selectedOrder.tracking_stage === 'delivered' ? <CheckCircle2 className="dd-w-3 dd-h-3" /> : <MapPin className="dd-w-3 dd-h-3" />}
                      </div>
                      <div className="-dd-mt-1">
                        <p className={`dd-text-sm dd-font-bold ${isActiveStage(selectedOrder.tracking_stage, 'out_for_delivery') ? 'dd-text-slate-900' : 'dd-text-slate-400'}`}>
                          {t('common.out_delivery', 'Out for Delivery')}
                        </p>
                      </div>
                    </div>

                    {/* Step 5: Delivered */}
                    <div className="dd-flex dd-items-start dd-gap-3 dd-relative">
                      <div className={`dd-w-4 dd-h-4 dd-rounded-full dd-text-white dd-flex dd-items-center dd-justify-center dd-z-10 dd-shrink-0 ${
                        selectedOrder.tracking_stage === 'delivered' ? 'dd-bg-emerald-500' : 'dd-bg-slate-200'
                      }`}>
                        <CheckCircle2 className="dd-w-3 dd-h-3" />
                      </div>
                      <div className="-dd-mt-1">
                        <p className={`dd-text-sm dd-font-bold ${selectedOrder.tracking_stage === 'delivered' ? 'dd-text-slate-900' : 'dd-text-slate-400'}`}>
                          {t('common.delivered', 'Delivered')}
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Items Ordered */}
            <div>
              <h4 className="dd-text-xs dd-font-bold dd-text-slate-500 dd-uppercase dd-tracking-wider dd-mb-3">
                {t('orders.items', 'Items Ordered')}
              </h4>
              <div className="dd-divide-y dd-divide-slate-100 dd-bg-slate-50/50 dd-rounded-2xl dd-border dd-border-slate-200/80 dd-p-3 dd-space-y-1">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="dd-flex dd-justify-between dd-items-center dd-py-2.5 dd-px-2 first:dd-pt-1 last:dd-pb-1">
                    <div className="dd-flex dd-items-center dd-gap-3">
                      <div className="dd-w-11 dd-h-11 dd-rounded-xl dd-bg-white dd-overflow-hidden dd-shrink-0 dd-border dd-border-slate-200/80 dd-shadow-sm">
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="dd-w-full dd-h-full dd-object-cover" />
                        ) : (
                          <div className="dd-w-full dd-h-full dd-flex dd-items-center dd-justify-center dd-text-slate-300">
                            <Package className="dd-w-5 dd-h-5" />
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="dd-font-bold dd-text-sm dd-text-slate-900">{item.name}</p>
                        <p className="dd-text-xs dd-text-slate-500 dd-font-medium">
                          {t('common.quantity', 'Qty')}: <span className="dd-font-bold tabular-nums">{item.quantity}</span>
                        </p>
                      </div>
                    </div>
                    <p className="dd-font-black dd-text-slate-900 dd-text-sm tabular-nums">
                      {item.total.toFixed(2)} {selectedOrder.currency_symbol}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {selectedOrder.customer_note && (
              <div className="dd-bg-slate-50 dd-rounded-2xl dd-p-4 dd-border dd-border-slate-200/80">
                <h4 className="dd-text-xs dd-font-bold dd-text-slate-700 dd-flex dd-items-center dd-gap-2 dd-mb-1.5">
                  <MapPin className="dd-w-3.5 dd-h-3.5 dd-text-slate-400" />
                  <span>{t('orders.note', 'Order Note')}</span>
                </h4>
                <p className="dd-text-xs dd-text-slate-600 dd-font-medium dd-leading-relaxed">
                  {selectedOrder.customer_note}
                </p>
              </div>
            )}

            {/* Shipping Details */}
            {selectedOrder.shipping && (
              <div className="dd-bg-slate-50/70 dd-rounded-2xl dd-p-5 dd-border dd-border-slate-200/80">
                <h4 className="dd-text-xs dd-font-bold dd-text-slate-500 dd-uppercase dd-tracking-wider dd-mb-3.5 dd-flex dd-items-center dd-gap-2">
                  <Truck className="dd-w-4 dd-h-4 dd-text-slate-400" />
                  <span>{t('customer.orders.shipping_details', 'Shipping Details')}</span>
                </h4>
                <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 dd-gap-4">
                  <div className="dd-flex dd-items-start dd-gap-3">
                    <div className="dd-w-8 dd-h-8 dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-text-slate-500 dd-shrink-0 dd-shadow-sm">
                      <User className="dd-w-4 dd-h-4" />
                    </div>
                    <div className="dd-min-w-0">
                      <p className="dd-text-[10px] dd-font-bold dd-text-slate-400 dd-uppercase dd-tracking-wider">{t('customer.orders.shipping_recipient', 'Recipient')}</p>
                      <p className="dd-text-sm dd-font-bold dd-text-slate-900 dd-truncate">
                        {[selectedOrder.shipping.first_name, selectedOrder.shipping.last_name].filter(Boolean).join(' ') || '-'}
                      </p>
                      {selectedOrder.shipping.phone && (
                        <p className="dd-text-xs dd-text-slate-500 dd-mt-0.5 dd-flex dd-items-center dd-gap-1 dd-truncate" dir="ltr">
                          <Phone className="dd-w-3 dd-h-3 dd-shrink-0" />
                          <span className="dd-truncate">{selectedOrder.shipping.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="dd-flex dd-items-start dd-gap-3">
                    <div className="dd-w-8 dd-h-8 dd-bg-white dd-border dd-border-slate-200 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-text-slate-500 dd-shrink-0 dd-shadow-sm">
                      <MapPin className="dd-w-4 dd-h-4" />
                    </div>
                    <div className="dd-min-w-0">
                      <p className="dd-text-[10px] dd-font-bold dd-text-slate-400 dd-uppercase dd-tracking-wider">{t('customer.orders.shipping_full_address', 'Full Address')}</p>
                      <p className="dd-text-sm dd-font-medium dd-text-slate-700 dd-leading-snug">
                        {[selectedOrder.shipping.address_1, selectedOrder.shipping.address_2].filter(Boolean).join(' · ') || '-'}
                      </p>
                      <p className="dd-text-xs dd-text-slate-500 dd-mt-0.5">
                        {[selectedOrder.shipping.city, selectedOrder.shipping.state, selectedOrder.shipping.postcode, selectedOrder.shipping.country].filter(Boolean).join(' · ') || '-'}
                      </p>
                    </div>
                  </div>

                  {selectedOrder.shipping.company && (
                    <div className="dd-flex dd-items-center dd-gap-2.5 sm:dd-col-span-2 dd-mt-1 dd-pt-3 dd-border-t dd-border-slate-200/80">
                      <Building2 className="dd-w-3.5 dd-h-3.5 dd-text-slate-400 dd-shrink-0" />
                      <p className="dd-text-xs dd-text-slate-500 dd-truncate">{selectedOrder.shipping.company}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Order Invoice Breakdown */}
            <div className="dd-bg-slate-50 dd-rounded-2xl dd-p-4 sm:dd-p-5 dd-border dd-border-slate-200/80 dd-space-y-2.5">
              <div className="dd-flex dd-justify-between dd-items-center dd-text-xs">
                <span className="dd-text-slate-500 dd-font-medium">{t('common.subtotal', 'Subtotal')}</span>
                <span className="dd-font-bold dd-text-slate-900 tabular-nums">{(Number(selectedOrder.subtotal) || 0).toFixed(2)} {selectedOrder.currency_symbol}</span>
              </div>

              {(Number(selectedOrder.discount_total) || 0) > 0 && (
                <div className="dd-flex dd-justify-between dd-items-center dd-text-xs">
                  <span className="dd-text-slate-500 dd-font-medium">{t('common.discount', 'Discount')}</span>
                  <span className="dd-font-bold dd-text-emerald-700 tabular-nums">- {(Number(selectedOrder.discount_total) || 0).toFixed(2)} {selectedOrder.currency_symbol}</span>
                </div>
              )}

              <div className="dd-flex dd-justify-between dd-items-center dd-text-xs">
                <span className="dd-text-slate-500 dd-font-medium">{t('common.shipping', 'Shipping')}</span>
                <span className="dd-font-bold dd-text-slate-900 tabular-nums">
                  {(Number(selectedOrder.shipping_total) || 0) > 0
                    ? `${(Number(selectedOrder.shipping_total) || 0).toFixed(2)} ${selectedOrder.currency_symbol}`
                    : t('common.free', 'Free')}
                </span>
              </div>

              {(Number(selectedOrder.tax_total) || 0) > 0 && (
                <div className="dd-flex dd-justify-between dd-items-center dd-text-xs">
                  <span className="dd-text-slate-500 dd-font-medium">{t('common.tax', 'Tax')}</span>
                  <span className="dd-font-bold dd-text-slate-900 tabular-nums">{(Number(selectedOrder.tax_total) || 0).toFixed(2)} {selectedOrder.currency_symbol}</span>
                </div>
              )}

              <div className="dd-flex dd-justify-between dd-items-center dd-pt-3 dd-border-t dd-border-slate-200">
                <span className="dd-font-bold dd-text-sm dd-text-slate-700">{t('orders.totalAmount', 'Total Amount')}</span>
                <span className="dd-text-xl dd-font-black dd-text-slate-900 tabular-nums">
                  {selectedOrder.total.toFixed(2)} {selectedOrder.currency_symbol}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
