import React from 'react';
import { useState } from 'react';
import { t } from '../../../../shared/i18n';
import { useLoyalty } from '../../../hooks';
import { getLoyaltyTransactionTitle } from '../../../lib/utils';
import { fmtLocaleDate, formatCurrencyIntl, splitLoyaltyCoupons } from '../../../lib/utils';
import { Modal } from '../components/Modal';
import { ArrowRightLeft, TrendingUp, TrendingDown, History, Sparkles, RefreshCw, Copy, CheckCircle2, Coins, ArrowUpRight, ArrowDownLeft, Check } from 'lucide-react';

export default function RewardsTab({ token, base }: { token: string; base: string }) {
  const { balance, lifetimeEarned, redeemPointsPerCurrency, redeemMinPoints, transactions, coupons, loading, error, refresh, redeem } = useLoyalty(base, token);
  const { activeCoupons, expiredCoupons } = splitLoyaltyCoupons(coupons);
  const [isConvertModalOpen, setIsConvertModalOpen] = useState(false);
  const [convertAmount, setConvertAmount] = useState('');
  const [convertError, setConvertError] = useState<string | null>(null);
  const [convertSuccess, setConvertSuccess] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const cfg = (window as any).DracoDeskPro || {};
  const currencyCode: string | undefined = cfg.currencyCode;
  const currencySymbol: string | undefined = cfg.currencySymbol;

  const pointValue = redeemPointsPerCurrency > 0 ? 1 / redeemPointsPerCurrency : 0;

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(String(code || ''));
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleConvertChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    if (isNaN(val)) {
      setConvertAmount('');
    } else if (val <= balance) {
      setConvertAmount(val.toString());
    } else {
      setConvertAmount(balance.toString());
    }
  };

  const handleConfirmConvert = async () => {
    const points = parseInt(convertAmount) || 0;
    setConvertError(null);
    if (points <= 0) {
      setConvertError(t('rewards.error.enterPoints', 'Enter a valid points number'));
      return;
    }
    if (points < redeemMinPoints) {
      setConvertError(`${t('rewards.error.minPoints', 'Minimum conversion is')} ${redeemMinPoints} ${t('common.point', 'points')}`);
      return;
    }
    if (points > balance) {
      setConvertError(t('rewards.error.overBalance', 'You cannot convert more points than your balance'));
      return;
    }
    setConverting(true);
    const res = await redeem(points);
    setConverting(false);
    if (res.ok && res.coupon) {
      setConvertSuccess(res.coupon.code);
      setConvertAmount('');
    } else if (res.error) {
      setConvertError(formatRedeemError(res.error, redeemMinPoints));
    }
  };

  const handleCloseModal = () => {
    setIsConvertModalOpen(false);
    setTimeout(() => {
      setConvertError(null);
      setConvertSuccess(null);
      setConvertAmount('');
    }, 300);
  };

  return (
    <div className="dd-space-y-6 dd-h-full dd-overflow-y-auto dd-pb-8">
      {/* Header */}
      <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0">
        <div>
          <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
            {t('rewards.title', 'Loyalty Rewards')}
          </h1>
          <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-1">
            {t('rewards.subtitle', 'Earn points on your purchases and redeem them for store credit.')}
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

      {error && (
        <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-2xl dd-p-4 dd-text-rose-700 dd-font-bold dd-text-sm">
          {error}
        </div>
      )}

      {/* Rewards Hero Balance Card */}
      <div className="dd-bg-slate-900 dd-rounded-2xl dd-p-6 sm:dd-p-8 dd-text-white dd-shadow-lg dd-relative dd-overflow-hidden dd-border dd-border-slate-800">
        <div className="dd-relative dd-z-10 dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center sm:dd-justify-between dd-gap-6">
          <div>
            <div className="dd-flex dd-items-center dd-gap-2 dd-mb-2">
              <span className="dd-w-7 dd-h-7 dd-rounded-lg dd-bg-amber-400/10 dd-border dd-border-amber-400/20 dd-flex dd-items-center dd-justify-center dd-text-amber-400">
                <Sparkles className="dd-w-4 dd-h-4" />
              </span>
              <p className="dd-text-slate-300 dd-font-bold dd-text-xs dd-uppercase dd-tracking-wider">
                {t('rewards.availablePoints', 'Available Points')}
              </p>
            </div>

            <div className="dd-text-4xl sm:dd-text-5xl dd-font-black dd-tracking-tight tabular-nums dd-mb-2">
              {balance.toLocaleString()}
            </div>

            <div className="dd-flex dd-items-center dd-gap-3 dd-text-xs dd-text-slate-300 dd-font-medium">
              <span>
                {t('rewards.value', 'Value')}:{' '}
                <strong className="dd-text-white dd-font-bold tabular-nums">
                  {formatCurrencyIntl(balance * pointValue, currencyCode, currencySymbol)}
                </strong>
              </span>
              {lifetimeEarned > 0 && (
                <>
                  <span className="dd-text-slate-600">·</span>
                  <span className="dd-text-slate-400">
                    {t('rewards.lifetimeEarned', 'Total earned')}: <strong className="dd-text-slate-300 tabular-nums">{lifetimeEarned.toLocaleString()}</strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setIsConvertModalOpen(true); setConvertError(null); setConvertSuccess(null); setConvertAmount(''); }}
            className="dd-w-full sm:dd-w-auto dd-bg-white hover:dd-bg-slate-100 dd-text-slate-900 dd-px-6 dd-py-3.5 dd-rounded-xl dd-font-bold dd-text-sm dd-flex dd-items-center dd-justify-center dd-gap-2 dd-transition-all dd-shadow-sm active:dd-scale-95"
          >
            <ArrowRightLeft className="dd-w-4 dd-h-4" />
            <span>{t('rewards.convertBtn', 'Convert to Credit')}</span>
          </button>
        </div>
      </div>

      {/* Loyalty Coupons */}
      {coupons.length > 0 && (
        <div className="dd-space-y-4">
          <div className="dd-flex dd-items-center dd-gap-2">
            <Sparkles className="dd-w-4 dd-h-4 dd-text-amber-500" />
            <h3 className="dd-text-xs dd-font-bold dd-text-slate-500 dd-uppercase dd-tracking-wider">
              {t('rewards.loyaltyCoupons', 'Redeemed Store Credit Coupons')}
            </h3>
          </div>

          {activeCoupons.length > 0 && (
            <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 lg:dd-grid-cols-3 dd-gap-4">
              {activeCoupons.map((c) => {
                const isCopied = copiedCode === c.code;
                return (
                  <div key={c.id} className="dd-bg-white dd-rounded-2xl dd-p-5 dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-flex dd-flex-col dd-justify-between dd-gap-3">
                    <div>
                      <div className="dd-flex dd-items-center dd-justify-between dd-mb-1">
                        <span className="dd-text-[11px] dd-font-bold dd-text-slate-400 dd-uppercase dd-tracking-wider">
                          {t('common.discount_value', 'Discount Value')}
                        </span>
                        <span className="dd-px-2 dd-py-0.5 dd-rounded-md dd-text-[10px] dd-font-bold dd-bg-emerald-50 dd-text-emerald-700 dd-border dd-border-emerald-200/80">
                          {t('common.active', 'Active')}
                        </span>
                      </div>
                      <p className="dd-text-2xl dd-font-black dd-text-slate-900 tabular-nums">
                        {formatCurrencyIntl(Number(c.value || 0), currencyCode, currencySymbol)}
                      </p>
                      <p className="dd-text-[11px] dd-text-slate-400 dd-mt-1 dd-font-medium">
                        {t('common.expires_on', 'Expires')}: {c.expires_at ? fmtLocaleDate(c.expires_at) : '-'}
                      </p>
                    </div>

                    <div className="dd-flex dd-items-center dd-gap-2 dd-pt-2 dd-border-t dd-border-dashed dd-border-slate-200">
                      <div className="dd-flex-1 dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-lg dd-px-3 dd-py-2 dd-font-mono dd-font-black dd-text-slate-900 dd-text-xs dd-truncate">
                        {c.code}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(c.code)}
                        className={`dd-px-3 dd-py-2 dd-rounded-lg dd-text-xs dd-font-bold dd-flex dd-items-center dd-gap-1.5 dd-transition-colors active:dd-scale-95 ${
                          isCopied
                            ? 'dd-bg-emerald-600 dd-text-white'
                            : 'dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white'
                        }`}
                        title={t('common.copy_code', 'Copy Code')}
                      >
                        {isCopied ? <Check className="dd-w-3.5 dd-h-3.5" /> : <Copy className="dd-w-3.5 dd-h-3.5" />}
                        <span>{isCopied ? t('common.copied', 'Copied') : t('common.copy_code', 'Copy')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {expiredCoupons.length > 0 && (
            <div className="dd-pt-2">
              <h4 className="dd-text-xs dd-font-bold dd-text-slate-400 dd-uppercase dd-tracking-wider dd-mb-3 dd-flex dd-items-center dd-gap-2">
                <span>{t('common.expired', 'Expired')}</span>
                <span className="dd-bg-slate-100 dd-text-slate-500 dd-border dd-border-slate-200 dd-px-1.5 dd-py-0.2 dd-rounded dd-text-[10px]">
                  {expiredCoupons.length}
                </span>
              </h4>
              <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 lg:dd-grid-cols-3 dd-gap-4">
                {expiredCoupons.map((c) => (
                  <div key={c.id} className="dd-bg-white dd-rounded-2xl dd-p-4 dd-border dd-border-slate-200/70 dd-opacity-60 dd-flex dd-flex-col dd-justify-between dd-gap-2">
                    <div className="dd-flex dd-items-center dd-justify-between">
                      <p className="dd-text-lg dd-font-black dd-text-slate-700 tabular-nums">
                        {formatCurrencyIntl(Number(c.value || 0), currencyCode, currencySymbol)}
                      </p>
                      <span className="dd-text-[10px] dd-font-bold dd-text-slate-400 dd-uppercase">
                        {t('common.expired', 'Expired')}
                      </span>
                    </div>
                    <div className="dd-font-mono dd-text-xs dd-text-slate-500 dd-bg-slate-50 dd-p-2 dd-rounded-lg dd-border dd-border-slate-200 dd-truncate">
                      {c.code}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transaction History */}
      <div className="dd-space-y-3">
        <div className="dd-flex dd-items-center dd-gap-2">
          <History className="dd-w-4 dd-h-4 dd-text-slate-500" />
          <h3 className="dd-text-xs dd-font-bold dd-text-slate-500 dd-uppercase dd-tracking-wider">
            {t('rewards.history', 'Points History')}
          </h3>
        </div>

        <div className="dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-overflow-hidden">
          {loading && transactions.length === 0 ? (
            <div className="dd-flex dd-items-center dd-justify-center dd-py-12">
              <RefreshCw className="dd-animate-spin dd-text-slate-400" size={28} />
            </div>
          ) : transactions.length === 0 ? (
            <div className="dd-text-center dd-py-12 dd-text-slate-400 dd-font-medium dd-text-xs">
              {t('common.no_transactions_yet', 'No transactions yet')}
            </div>
          ) : (
            <div className="dd-divide-y dd-divide-slate-100">
              {transactions.map((tx) => {
                const isEarned = tx.type === 'earned';
                return (
                  <div key={tx.id} className="dd-p-4 sm:dd-p-4.5 dd-flex dd-items-center dd-justify-between dd-gap-4 hover:dd-bg-slate-50/60 dd-transition-colors">
                    <div className="dd-flex dd-items-center dd-gap-3.5">
                      <div className={`dd-w-9 dd-h-9 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-shrink-0 dd-border ${
                        isEarned
                          ? 'dd-bg-emerald-50 dd-text-emerald-700 dd-border-emerald-200/70'
                          : 'dd-bg-amber-50 dd-text-amber-700 dd-border-amber-200/70'
                      }`}>
                        {isEarned ? <ArrowUpRight className="dd-w-4 dd-h-4" /> : <ArrowDownLeft className="dd-w-4 dd-h-4" />}
                      </div>
                      <div>
                        <p className="dd-font-bold dd-text-xs sm:dd-text-sm dd-text-slate-900 dd-truncate dd-max-w-[240px] sm:dd-max-w-md">
                          {getLoyaltyTransactionTitle(tx)}
                        </p>
                        <p className="dd-text-[11px] dd-font-medium dd-text-slate-400 dd-mt-0.5">
                          {fmtLocaleDate(tx.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className={`dd-text-sm sm:dd-text-base dd-font-black tabular-nums ${
                      isEarned ? 'dd-text-emerald-700' : 'dd-text-slate-700'
                    }`}>
                      {isEarned ? '+' : '-'}{Math.abs(Number(tx.points || 0))}
                      <span className="dd-text-[11px] dd-text-slate-400 dd-ml-1 dd-font-medium">
                        {t('common.point', 'pts')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Convert Points Modal */}
      <Modal
        isOpen={isConvertModalOpen}
        onClose={handleCloseModal}
        title={t('common.convert_points', 'Convert Points')}
      >
        {convertSuccess ? (
          <div className="dd-py-6 dd-flex dd-flex-col dd-items-center dd-justify-center dd-text-center">
            <div className="dd-w-14 dd-h-14 dd-bg-emerald-50 dd-border dd-border-emerald-200 dd-text-emerald-600 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mb-4 dd-shadow-sm">
              <Sparkles className="dd-w-7 dd-h-7" />
            </div>
            <h3 className="dd-text-lg dd-font-black dd-text-slate-900 dd-mb-1.5">
              {t('common.conversion_successful', 'Converted successfully!')}
            </h3>
            <p className="dd-text-xs dd-text-slate-500 dd-mb-4">{t('common.coupon_code', 'Your coupon code is ready')}</p>
            <div className="dd-bg-slate-50 dd-border dd-border-dashed dd-border-slate-300 dd-rounded-xl dd-p-3.5 dd-font-mono dd-font-black dd-text-lg dd-text-slate-900 dd-mb-6 dd-w-full">
              {convertSuccess}
            </div>
            <button
              type="button"
              onClick={handleCloseModal}
              className="dd-w-full dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-font-bold dd-py-3 dd-rounded-xl dd-text-xs dd-transition-colors dd-shadow-sm active:dd-scale-[0.98]"
            >
              {t('common.close', 'Close')}
            </button>
          </div>
        ) : (
          <div className="dd-space-y-4">
            {convertError && (
              <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3 dd-text-rose-700 dd-font-bold dd-text-xs">
                {convertError}
              </div>
            )}
            <p className="dd-text-xs dd-text-slate-600 dd-font-medium dd-leading-relaxed">
              {t('rewards.convertDesc', 'Enter the amount of points you want to convert to store credit.')}
            </p>

            <div>
              <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5 dd-uppercase dd-tracking-wider">
                {t('common.points_convert', 'Points to convert')}
              </label>
              <div className="dd-relative">
                <input
                  type="number"
                  value={convertAmount}
                  onChange={handleConvertChange}
                  className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-4 dd-py-2.5 dd-text-lg dd-font-black dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-transition-colors tabular-nums"
                  placeholder="0"
                />
                <button
                  type="button"
                  onClick={() => setConvertAmount(balance.toString())}
                  className="dd-absolute dd-right-2.5 rtl:dd-right-auto rtl:dd-left-2.5 dd-top-1/2 -dd-translate-y-1/2 dd-text-xs dd-font-bold dd-text-slate-700 dd-bg-slate-200/80 hover:dd-bg-slate-300 dd-px-2.5 dd-py-1 dd-rounded-lg dd-transition-colors"
                >
                  {t('common.all', 'Max')}
                </button>
              </div>
              <p className="dd-text-[11px] dd-text-slate-400 dd-font-medium dd-mt-1.5">
                {t('rewards.minPoints', 'Minimum')}: {redeemMinPoints} {t('common.point', 'points')}
              </p>
            </div>

            <div className="dd-bg-slate-900 dd-rounded-xl dd-p-4 dd-flex dd-items-center dd-justify-between">
              <span className="dd-text-slate-300 dd-font-semibold dd-text-xs">{t('rewards.creditValue', 'Store Credit')}</span>
              <span className="dd-text-xl dd-font-black dd-text-white tabular-nums">
                {formatCurrencyIntl((parseInt(convertAmount) || 0) * pointValue, currencyCode, currencySymbol)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleConfirmConvert}
              disabled={converting || !convertAmount || parseInt(convertAmount) === 0}
              className="dd-w-full dd-bg-slate-900 hover:dd-bg-slate-800 disabled:dd-bg-slate-100 disabled:dd-text-slate-400 disabled:dd-cursor-not-allowed dd-text-white dd-font-bold dd-py-3 dd-rounded-xl dd-text-xs dd-transition-all dd-flex dd-items-center dd-justify-center dd-gap-2 dd-shadow-sm active:dd-scale-[0.98]"
            >
              {converting ? <RefreshCw size={14} className="dd-animate-spin" /> : null}
              <span>{converting ? t('rewards.converting', 'Converting...') : t('common.confirm_conversion', 'Confirm Conversion')}</span>
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function formatRedeemError(code: string, minPoints: number): string {
  const c = String(code || '').trim();
  if (!c) return t('rewards.error.redeemGeneric', 'An error occurred while converting points');
  if (c === 'below_min_points') return `${t('rewards.error.minPoints', 'Minimum conversion is')} ${minPoints} ${t('common.point', 'points')}`;
  if (c === 'redeem_disabled') return t('rewards.error.redeemDisabled', 'Point conversion is currently disabled');
  if (c === 'insufficient_balance') return t('rewards.error.insufficientBalance', 'Your points balance is insufficient');
  if (c === 'invalid_points') return t('rewards.error.invalidPoints', 'Invalid points value');
  if (c === 'unauthorized' || c === 'invalid_customer') return t('rewards.error.loginRequired', 'Please sign in first');
  return `${t('rewards.error.prefix', 'Error')}: ${c}`;
}
