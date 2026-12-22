import { useEffect, useState } from 'react';
import { useOrders } from '../../hooks/useOrders';
import { t } from '../../../shared/i18n';
import type { CustomerOrder } from '../../types';
import { BoxIcon, PackageIcon, RefreshCwIcon, TruckIcon } from './icons';

interface Props {
  token: string;
  base: string;
}

const TRACKING_STAGES = ['pending_confirmation', 'processing', 'shipped', 'out_for_delivery', 'delivered'];

const STATUS_KEYS: Record<string, string> = {
  pending_confirmation: 'tracking_stage.pending_confirmation',
  processing: 'tracking_stage.processing',
  shipped: 'tracking_stage.shipped',
  out_for_delivery: 'tracking_stage.out_for_delivery',
  delivered: 'tracking_stage.delivered',
  cancelled: 'tracking_stage.cancelled',
};

type StampTone = 'pending' | 'moving' | 'done' | 'bad' | 'dark';

const STATUS_TONES: Record<string, StampTone> = {
  pending_confirmation: 'pending',
  processing: 'pending',
  shipped: 'moving',
  out_for_delivery: 'moving',
  delivered: 'done',
  cancelled: 'bad',
};

function getStatusLabel(stage: string): string {
  const key = STATUS_KEYS[stage];
  if (!key) return stage;
  const fallback = stage.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return t(key, fallback);
}

function fmt(amount: number, currency?: string) {
  const cfg = (window as any).DracoDeskPro || {};
  const code: string | undefined = cfg.currencyCode;
  const symbol: string | undefined = cfg.currencySymbol;
  const cur = currency || symbol || 'JD';
  if (code) {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(amount);
    } catch {}
  }
  return `${cur} ${amount.toFixed(2)}`;
}

function isActiveStage(orderStage: string, target: string) {
  const idx = TRACKING_STAGES.indexOf(orderStage);
  const targetIdx = TRACKING_STAGES.indexOf(target);
  return idx >= 0 && targetIdx >= 0 && idx >= targetIdx;
}

export default function OrdersTab({ token, base }: Props) {
  const { orders, loading, error, refresh } = useOrders(base, token);
  const [filter, setFilter] = useState<'all' | 'completed' | 'cancelled'>('all');

  const list = orders.filter((o) => {
    if (filter === 'completed') return o.tracking_stage === 'delivered';
    if (filter === 'cancelled') return o.tracking_stage === 'cancelled';
    return true;
  });

  const [selectedId, setSelectedId] = useState<number | null>(null);

  // keep a valid selection as list/filters change
  useEffect(() => {
    if (list.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !list.some((o) => o.id === selectedId)) {
      setSelectedId(list[0].id);
    }
  }, [list.length, orders, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = list.find((o) => o.id === selectedId) || null;

  if (loading && orders.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.orders', 'Orders')}>
        <div className="dd-lm-void">
          <BoxIcon />
          <p>{t('common.loading', 'Loading...')}</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.orders', 'Orders')}>
        <div className="dd-lm-void">
          <p>{error}</p>
          <button type="button" className="dd-lm-btn dd-lm-btn--sm" onClick={refresh}>
            <RefreshCwIcon width={14} height={14} /> {t('common.retry', 'Retry')}
          </button>
        </div>
      </section>
    );
  }

  if (orders.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.orders', 'Orders')}>
        <section aria-labelledby="dd-lm-orders-title">
          <div className="dd-lm-rule-title">
            <h2 id="dd-lm-orders-title" className="dd-lm-h1">{t('common.my_orders', 'Your orders')}</h2>
          </div>
          <div className="dd-lm-void" style={{ marginTop: 18 }}>
            <BoxIcon />
            <strong>{t('common.no_orders_yet', 'No orders yet')}</strong>
            <p>{t('common.orders_will_appear_here', 'When you place an order, its full history will appear here.')}</p>
          </div>
        </section>
      </section>
    );
  }

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-orders-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('orders.eyebrow', 'Account - Orders')}</span>
          <h2 id="dd-lm-orders-title" className="dd-lm-h1" style={{ marginTop: 6 }}>
            {t('common.my_orders', 'Your orders')}
          </h2>
          <p className="dd-lm-sub" style={{ marginTop: 4 }}>
            {t('orders.subtitleLedger', 'Select an order on the left. Full details unfold on the right.')}
          </p>
        </div>
        <div className="dd-lm-filters" role="tablist" aria-label={t('orders.filterLabel', 'Filter orders')}>
          {(['all', 'completed', 'cancelled'] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={`dd-lm-filter ${filter === f ? 'dd-lm-filter--on' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all'
                ? t('common.all', 'All')
                : f === 'completed'
                  ? t('common.completed', 'Completed')
                  : t('common.cancelled', 'Cancelled')}
            </button>
          ))}
        </div>
      </header>

      {list.length === 0 ? (
        <div className="dd-lm-void">
          <p>{t('orders.noMatch', 'No orders match this filter')}</p>
        </div>
      ) : (
        <div className="dd-lm-split">
          {/* master - order ledger */}
          <div className="dd-lm-ledger" role="list" aria-label={t('customer.orders.ledger', 'Orders ledger')}>
            <div className="dd-lm-ledger-head">
              <span className="dd-lm-kicker">{t('orders.ledgerNo', 'No. / Date')}</span>
              <span className="dd-lm-kicker">{t('orders.ledgerStatus', 'Status / Total')}</span>
            </div>
            <div className="dd-lm-ledger-scroll">
              {list.map((o) => {
                const tone = STATUS_TONES[o.tracking_stage] || 'pending';
                const on = o.id === selectedId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="listitem"
                    className={`dd-lm-ledrow ${on ? 'dd-lm-ledrow--on' : ''}`}
                    onClick={() => setSelectedId(o.id)}
                    aria-current={on ? 'true' : undefined}
                  >
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                      <span className="dd-lm-ledrow-num">
                        {o.order_number}
                      </span>
                      <span className="dd-lm-ledrow-date">{o.date_created}{o.items_count ? ` - ${o.items_count} ${t('orders.items', 'items')}` : ''}</span>
                    </span>
                    <span className="dd-lm-ledrow-side">
                      <span className="dd-lm-ledrow-total">{fmt(o.total, o.currency_symbol)}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className={`dd-lm-dot dd-lm-dot--${tone}`} aria-hidden="true" />
                        <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-2)' }}>{getStatusLabel(o.tracking_stage)}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* detail - consignment sheet */}
          {selected && (
            <article className="dd-lm-sheet" aria-label={t('orders.details', 'Order details')}>
              <OrderSheet order={selected} />
            </article>
          )}
        </div>
      )}
    </section>
  );
}

function OrderSheet({ order }: { order: CustomerOrder }) {
  const tone = STATUS_TONES[order.tracking_stage] || 'pending';
  const currency = order.currency_symbol;
  const itemsTotal = order.items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
  const showExtraRows =
    (order.discount_total || 0) !== 0 || (order.shipping_total || 0) !== 0 || (order.tax_total || 0) !== 0;

  return (
    <div className="dd-lm-sheet-inner">
      <header className="dd-lm-sheet-top">
        <div>
          <span className="dd-lm-kicker">{t('orders.ref', 'Order reference')}</span>
          <div className="dd-lm-sheet-num">{order.order_number}</div>
          <div className="dd-lm-sheet-date">{order.date_created}</div>
        </div>
        <span className={`dd-lm-stamp dd-lm-stamp--${tone}`}>{getStatusLabel(order.tracking_stage)}</span>
      </header>

      {order.tracking_stage !== 'cancelled' ? (
        <section aria-label={t('orders.tracking', 'Tracking')}>
          <ol className="dd-lm-steps" role="list">
            {TRACKING_STAGES.map((stage, i) => {
              const done = isActiveStage(order.tracking_stage, stage);
              const current = order.tracking_stage === stage;
              const label = getStatusLabel(stage);
              return (
                <li
                  key={stage}
                  className={`dd-lm-step ${done ? 'dd-lm-step--done' : ''} ${current ? 'dd-lm-step--current' : ''}`}
                  aria-current={current ? 'step' : undefined}
                >
                  <span className="dd-lm-step-dot" aria-hidden="true">{i + 1}</span>
                  <span className="dd-lm-step-label">{label}</span>
                </li>
              );
            })}
          </ol>
        </section>
      ) : (
        <div className="dd-lm-void" style={{ padding: '20px 18px' }}>
          <p><strong>{t('orders.orderCancelled', 'Order has been cancelled')}</strong></p>
        </div>
      )}

      <section className="dd-lm-skutable" aria-label={t('common.products', 'Products')}>
        <div className="dd-lm-skutable-cap">
          <span className="dd-lm-kicker">{t('common.products', 'Products')}</span>
          <span className="dd-lm-count">{order.items_count || order.items.length}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>{t('common.product', 'Item')}</th>
              <th>{t('common.quantity', 'Qty')}</th>
              <th>{t('orders.colAmount', 'Amount')}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it) => (
              <tr key={it.id}>
                <td>
                  <span className="dd-lm-sku-item">
                    <span className="dd-lm-sku-thumb" aria-hidden="true">
                      {it.image ? <img src={it.image} alt="" /> : <PackageIcon />}
                    </span>
                    <span className="dd-lm-sku-name">{it.name}</span>
                  </span>
                </td>
                <td className="dd-lm-sku-qty">x {it.quantity}</td>
                <td className="dd-lm-sku-amount">{fmt(it.total, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="dd-lm-totals" aria-label={t('common.total', 'Total')}>
        {showExtraRows && (
          <div className="dd-lm-totals-row">
            <span>{t('common.products', 'Items')}</span>
            <span className="dd-lm-leader-dot" aria-hidden="true" />
            <strong>{fmt(itemsTotal, currency)}</strong>
          </div>
        )}
        {(order.discount_total || 0) !== 0 && (
          <div className="dd-lm-totals-row dd-lm-totals-row--credit">
            <span>{t('common.discount', 'Discount')}</span>
            <span className="dd-lm-leader-dot" aria-hidden="true" />
            <strong>- {fmt(Math.abs(order.discount_total), currency)}</strong>
          </div>
        )}
        {(order.shipping_total || 0) !== 0 && (
          <div className="dd-lm-totals-row">
            <span>{t('common.shipping', 'Shipping')}</span>
            <span className="dd-lm-leader-dot" aria-hidden="true" />
            <strong>{fmt(order.shipping_total, currency)}</strong>
          </div>
        )}
        {(order.tax_total || 0) !== 0 && (
          <div className="dd-lm-totals-row">
            <span>{t('common.tax', 'Tax')}</span>
            <span className="dd-lm-leader-dot" aria-hidden="true" />
            <strong>{fmt(order.tax_total, currency)}</strong>
          </div>
        )}
        <div className="dd-lm-totals-row dd-lm-totals-row--final">
          <span>{t('common.total', 'Total')}</span>
          <span className="dd-lm-leader-dot" aria-hidden="true" />
          <strong>{fmt(order.total, currency)}</strong>
        </div>
      </section>

      {order.shipping && order.tracking_stage !== 'cancelled' && (
        <section className="dd-lm-factsheet" aria-label={t('orders.shippingTo', 'Shipping to')}>
          <span className="dd-lm-kicker" style={{ marginBottom: 2 }}>
            <TruckIcon width={12} height={12} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            {t('orders.shippingTo', 'Shipping to')}
          </span>
          <div className="dd-lm-factsheet-row">
            <span className="dd-lm-factsheet-label">{t('common.name', 'Name')}</span>
            <span className="dd-lm-factsheet-value"><strong>{order.shipping.first_name} {order.shipping.last_name}</strong></span>
          </div>
          <div className="dd-lm-factsheet-row">
            <span className="dd-lm-factsheet-label">{t('orders.address', 'Address')}</span>
            <span className="dd-lm-factsheet-value">
              {order.shipping.address_1}
              {order.shipping.address_2 ? `, ${order.shipping.address_2}` : ''}
            </span>
          </div>
          <div className="dd-lm-factsheet-row">
            <span className="dd-lm-factsheet-label">{t('orders.city', 'City')}</span>
            <span className="dd-lm-factsheet-value">
              {[order.shipping.city, order.shipping.state, order.shipping.postcode].filter(Boolean).join(', ')}
            </span>
          </div>
          {order.shipping.country && (
            <div className="dd-lm-factsheet-row">
              <span className="dd-lm-factsheet-label">{t('orders.country', 'Country')}</span>
              <span className="dd-lm-factsheet-value">{order.shipping.country}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
