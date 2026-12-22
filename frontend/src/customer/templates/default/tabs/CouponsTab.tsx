import { t } from '../../../../shared/i18n';
import { formatDate } from '../../../../shared/datetime';
import { useCoupons } from '../../../hooks';
import { getCouponDescription, isLoyaltyCoupon, formatCurrencyIntl } from '../../../lib/utils';
import type { Coupon } from '../../../types';
import { Ticket, Copy, CheckCircle2, RefreshCw, Sparkles, Clock, Check } from 'lucide-react';
import { useState } from 'react';

export default function CouponsTab({ token, base }: { token: string; base: string }) {
  const { coupons, loading, error, refresh, copyCode } = useCoupons(base, token);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const cfg = (window as any).DracoDeskPro || {};
  const currencyCode: string | undefined = cfg.currencyCode;
  const currencySymbol: string | undefined = cfg.currencySymbol;

  const handleCopy = async (code: string, id: number) => {
    const ok = await copyCode(code);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const formatDiscount = (coupon: Coupon) => {
    if (coupon.type === 'percent') {
      return `${coupon.value}% ${t('common.off', 'OFF')}`;
    }
    return `${formatCurrencyIntl(Number(coupon.value || 0), currencyCode, currencySymbol)} ${t('common.off', 'OFF')}`;
  };

  return (
    <div className="dd-space-y-6 dd-h-full dd-overflow-y-auto dd-pb-8">
      {/* Header */}
      <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0">
        <div>
          <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
            {t('coupons.title', 'My Coupons')}
          </h1>
          <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-1">
            {t('coupons.subtitle', 'Exclusive discounts and store credits ready to use at checkout.')}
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
          <p className="dd-text-xs dd-font-medium dd-text-slate-500">{t('coupons.loading', 'Loading your coupons...')}</p>
        </div>
      ) : error ? (
        <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-2xl dd-p-6 dd-text-center">
          <p className="dd-text-rose-700 dd-font-bold dd-text-sm dd-mb-3">{t('common.failed_load_coupons', 'Failed to load coupons')}</p>
          <button
            type="button"
            onClick={refresh}
            className="dd-px-5 dd-py-2 dd-bg-rose-600 hover:dd-bg-rose-700 dd-text-white dd-rounded-xl dd-font-bold dd-text-xs dd-transition-colors dd-shadow-sm"
          >
            {t('common.retry', 'Retry')}
          </button>
        </div>
      ) : coupons.length === 0 ? (
        <div className="dd-bg-white dd-rounded-2xl dd-p-12 dd-text-center dd-border dd-border-slate-200/90 dd-shadow-sm">
          <div className="dd-w-16 dd-h-16 dd-bg-slate-50 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mx-auto dd-mb-4 dd-text-slate-300 dd-border dd-border-slate-100">
            <Ticket className="dd-w-8 dd-h-8" />
          </div>
          <h3 className="dd-text-base dd-font-bold dd-text-slate-900 dd-mb-1">{t('coupons.empty', 'No coupons available')}</h3>
          <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{t('common.coupons_will_appear_here', 'Available coupons and store discounts will appear here.')}</p>
        </div>
      ) : (
        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 lg:dd-grid-cols-3 dd-gap-4 sm:dd-gap-5">
          {coupons.map((coupon) => {
            const expired = coupon.status === 'expired' || !coupon.can_use;
            const isCopied = copiedId === coupon.id;

            return (
              <div
                key={coupon.id}
                className={`dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-overflow-hidden dd-flex dd-flex-col dd-relative dd-transition-all hover:dd-border-slate-300 hover:dd-shadow-[0_4px_16px_rgba(15,23,42,0.06)] ${
                  expired ? 'dd-opacity-65' : ''
                }`}
              >
                {/* Decorative Side Notches */}
                <div className="dd-absolute -dd-left-2.5 dd-bottom-[60px] dd-w-5 dd-h-5 dd-bg-slate-50 dd-rounded-full dd-border-r dd-border-slate-200/90 dd-z-10" />
                <div className="dd-absolute -dd-right-2.5 dd-bottom-[60px] dd-w-5 dd-h-5 dd-bg-slate-50 dd-rounded-full dd-border-l dd-border-slate-200/90 dd-z-10" />

                <div className="dd-p-5 sm:dd-p-6 dd-flex-1 dd-flex dd-flex-col">
                  <div className="dd-flex dd-justify-between dd-items-start dd-gap-2 dd-mb-3">
                    <div className="dd-w-10 dd-h-10 dd-rounded-xl dd-bg-slate-100 dd-text-slate-700 dd-flex dd-items-center dd-justify-center dd-border dd-border-slate-200/60">
                      <Ticket className="dd-w-5 dd-h-5" />
                    </div>
                    <div className="dd-flex dd-items-center dd-gap-1.5">
                      {isLoyaltyCoupon(coupon) && (
                        <span className="dd-inline-flex dd-items-center dd-gap-1 dd-bg-amber-50 dd-text-amber-800 dd-border dd-border-amber-200/70 dd-text-[10px] dd-font-bold dd-px-2 dd-py-0.5 dd-rounded-md">
                          <Sparkles className="dd-w-3 dd-h-3 dd-text-amber-600" />
                          <span>{t('coupons.source.loyalty', 'Points')}</span>
                        </span>
                      )}
                      <StatusBadge status={coupon.status} canUse={coupon.can_use} />
                    </div>
                  </div>

                  <h3 className="dd-text-2xl sm:dd-text-3xl dd-font-black dd-text-slate-900 dd-tracking-tight tabular-nums dd-mb-1">
                    {formatDiscount(coupon)}
                  </h3>
                  <p className="dd-text-xs dd-font-medium dd-text-slate-600 dd-line-clamp-2 dd-mb-3 dd-leading-relaxed">
                    {getCouponDescription(coupon)}
                  </p>

                  <div className="dd-mt-auto dd-pt-2 dd-text-[11px] dd-text-slate-400 dd-flex dd-items-center dd-gap-1.5 dd-font-medium">
                    <Clock className="dd-w-3 dd-h-3" />
                    {coupon.expires_at ? (
                      <span>
                        {t('coupons.validUntil', 'Valid until')}{' '}
                        <strong className="dd-text-slate-700">
                          {formatDate(coupon.expires_at)}
                        </strong>
                      </span>
                    ) : (
                      <span>{t('coupons.noExpiry', 'No expiry date')}</span>
                    )}
                  </div>
                </div>

                {/* Bottom Code & Copy Bar with subtle dashed line */}
                <div className="dd-px-5 dd-py-3.5 dd-bg-slate-50/80 dd-border-t dd-border-dashed dd-border-slate-200 dd-flex dd-items-center dd-justify-between dd-gap-3">
                  <div className="dd-font-mono dd-font-black dd-text-sm sm:dd-text-base dd-text-slate-900 dd-tracking-wider dd-bg-white dd-px-3 dd-py-1.5 dd-rounded-lg dd-border dd-border-slate-200 dd-truncate">
                    {coupon.code}
                  </div>
                  <button
                    type="button"
                    disabled={expired}
                    onClick={() => handleCopy(coupon.code, coupon.id)}
                    className={`dd-px-3 dd-py-2 dd-rounded-xl dd-text-xs dd-font-bold dd-flex dd-items-center dd-gap-1.5 dd-transition-all active:dd-scale-95 disabled:dd-opacity-40 disabled:dd-cursor-not-allowed ${
                      isCopied
                        ? 'dd-bg-emerald-600 dd-text-white dd-shadow-sm'
                        : 'dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-shadow-sm'
                    }`}
                    title={t('common.copy_code', 'Copy Code')}
                  >
                    {isCopied ? (
                      <>
                        <Check className="dd-w-3.5 dd-h-3.5" />
                        <span>{t('common.copied', 'Copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="dd-w-3.5 dd-h-3.5" />
                        <span>{t('common.copy_code', 'Copy')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status, canUse }: { status: string; canUse: boolean }) {
  let color = '';
  let label = status;
  if (status === 'active' && canUse) {
    color = 'dd-bg-emerald-50 dd-text-emerald-800 dd-border-emerald-200/80';
    label = t('common.active', 'Active');
  } else if (status === 'expired') {
    color = 'dd-bg-rose-50 dd-text-rose-700 dd-border-rose-200/80';
    label = t('common.expired', 'Expired');
  } else {
    color = 'dd-bg-slate-100 dd-text-slate-600 dd-border-slate-200';
    label = t('common.used', 'Used');
  }

  return (
    <span className={`dd-px-2 dd-py-0.5 dd-text-[10px] dd-font-bold dd-rounded-md dd-uppercase dd-tracking-wider dd-border ${color}`}>
      {label}
    </span>
  );
}
