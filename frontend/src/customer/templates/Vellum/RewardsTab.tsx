import { useState, type FormEvent } from 'react';
import { useLoyalty } from '../../hooks/useLoyalty';
import { splitLoyaltyCoupons } from '../../lib/utils';
import { t } from '../../../shared/i18n';
import { formatDate } from '../../../shared/datetime';
import type { LoyaltyTxn } from '../../types';
import ModalShell from './ModalShell';
import { MoneyIcon, CheckIcon } from './icons';

interface Props {
  token: string;
  base: string;
}

function fmt(amount: number, currency: string = '') {
  const cfg = (window as any).DracoDeskPro || {};
  const code: string | undefined = cfg.currencyCode;
  const symbol: string | undefined = cfg.currencySymbol;
  const cur = currency || symbol || '';
  if (code) {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(amount);
    } catch {}
  }
  return cur ? `${cur} ${amount.toFixed(2)}` : amount.toFixed(2);
}

function fmtDate(dateStr: string) {
  return formatDate(dateStr, undefined, { month: 'short', day: 'numeric', year: '2-digit' }) || dateStr;
}

function getTxTitle(tx: LoyaltyTxn): string {
  const note = String(tx.note || '').trim();
  if (tx.coupon_code) return `Coupon: ${tx.coupon_code}`;
  if (note === 'redeem_loyalty_coupon') return t('rewards.redeemedForCoupon', 'Redeemed for coupon');
  if (note) return note;
  return tx.type === 'earned' ? t('porcelain.rewards.earned', 'Earned') : t('admin.statistics.spent', 'Spent');
}

export default function RewardsTab({ token, base }: Props) {
  const {
    balance,
    lifetimeEarned,
    redeemPointsPerCurrency,
    redeemMinPoints,
    currencySymbol,
    transactions,
    coupons,
    loading,
    error,
    refresh,
    redeem,
  } = useLoyalty(base, token);
  const { activeCoupons, expiredCoupons } = splitLoyaltyCoupons(coupons);

  const [modalOpen, setModalOpen] = useState(false);

  const pointValue = 1 / redeemPointsPerCurrency;
  const creditValue = balance * pointValue;
  const currency = currencySymbol || 'JD';

  if (loading && balance === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.rewards', 'Rewards')}>
        <div className="dd-lm-void">
          <p>{t('common.loading', 'Loading...')}</p>
        </div>
      </section>
    );
  }

  if (error && balance === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.rewards', 'Rewards')}>
        <div className="dd-lm-void">
          <p>{error}</p>
          <button type="button" className="dd-lm-btn dd-lm-btn--sm" onClick={refresh}>
            {t('common.retry', 'Retry')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-rewards-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('common.loyalty', 'Loyalty')}</span>
          <h2 id="dd-lm-rewards-title" className="dd-lm-h1" style={{ marginTop: 6 }}>{t('rewards.title', 'Rewards')}</h2>
          <p className="dd-lm-sub" style={{ marginTop: 4 }}>{t('rewards.subtitle', 'Earn points on every order, redeem as instant credit.')}</p>
        </div>
      </header>

      {/* balance statement */}
      <div className="dd-lm-rd-panel">
        <div className="dd-lm-rd-topbar" aria-hidden="true" />
        <div className="dd-lm-rd-body">
          <div className="dd-lm-rd-balance">
            <div>
              <span className="dd-lm-kicker">{t('rewards.availablePoints', 'Available Points')}</span>
              <div className="dd-lm-rd-amount" style={{ marginTop: 8 }}>
                {balance.toLocaleString()}<span>{t('common.point', 'pts')}</span>
              </div>
            </div>
            <div className="dd-lm-rd-facts">
              <div className="dd-lm-rd-fact">
                <span className="dd-lm-kicker">{t('common.cash_value', 'Cash value')}</span>
                <strong>{fmt(creditValue, currency)}</strong>
              </div>
              <div className="dd-lm-rd-fact">
                <span className="dd-lm-kicker">{t('rewards.ratePer100', 'Per 100 pts')}</span>
                <strong>{fmt(100 * pointValue, currency)}</strong>
              </div>
              {lifetimeEarned > 0 && (
                <div className="dd-lm-rd-fact">
                  <span className="dd-lm-kicker">{t('rewards.lifetime', 'Lifetime')}</span>
                  <strong>{lifetimeEarned.toLocaleString()} {t('common.point', 'pts')}</strong>
                </div>
              )}
            </div>
          </div>
          <div>
            <button type="button" className="dd-lm-btn dd-lm-btn--accent" onClick={() => setModalOpen(true)}>
              <MoneyIcon width={16} height={16} />
              {t('rewards.convertBtn', 'Convert to credit')}
            </button>
          </div>
        </div>
      </div>

      {coupons.length > 0 && (
        <section aria-labelledby="dd-lm-rd-coupons">
          <div className="dd-lm-rule-title">
            <h3 id="dd-lm-rd-coupons" className="dd-lm-h2">{t('rewards.loyaltyCoupons', 'Loyalty Coupons')}</h3>
            <span className="dd-lm-count">{activeCoupons.length}</span>
          </div>

          {activeCoupons.length > 0 && (
            <div className="dd-lm-slipgrid" style={{ marginTop: 12 }}>
              {activeCoupons.map((c) => (
                <div key={c.id} className="dd-lm-slip">
                  <span className="dd-lm-slip-value">{fmt(c.value, currency)}</span>
                  <code className="dd-lm-slip-code">{c.code}</code>
                  {c.expires_at && <span className="dd-lm-slip-exp">{t('common.expires_on', 'Expires')} {fmtDate(c.expires_at)}</span>}
                </div>
              ))}
            </div>
          )}

          {expiredCoupons.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <div className="dd-lm-sechead" style={{ marginBottom: 10 }}>
                <span className="dd-lm-kicker">{t('common.expired', 'Expired')}</span>
                <span className="dd-lm-count">{expiredCoupons.length}</span>
              </div>
              <div className="dd-lm-slipgrid">
                {expiredCoupons.map((c) => (
                  <div key={c.id} className="dd-lm-slip" style={{ opacity: 0.55 }}>
                    <span className="dd-lm-slip-value" style={{ color: 'var(--lm-ink-2)' }}>{fmt(c.value, currency)}</span>
                    <code className="dd-lm-slip-code">{c.code}</code>
                    <span className="dd-lm-slip-exp">{t('common.expired', 'Expired')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* transaction ledger */}
      <section aria-labelledby="dd-lm-rd-history">
        <div className="dd-lm-rule-title">
          <h3 id="dd-lm-rd-history" className="dd-lm-h2">{t('rewards.history', 'Transaction History')}</h3>
          <span className="dd-lm-count">{transactions.length} {t('rewards.entries', 'entries')}</span>
        </div>
        {transactions.length === 0 ? (
          <div className="dd-lm-void" style={{ marginTop: 12, padding: 28 }}>
            <p>{t('common.no_transactions_yet', 'No transactions yet')}</p>
          </div>
        ) : (
          <div className="dd-lm-rd-panel" style={{ marginTop: 12 }}>
            <div className="dd-lm-txledger" style={{ padding: '6px 18px' }}>
              {transactions.map((tx) => {
                const plus = tx.points > 0;
                return (
                  <div key={tx.id} className="dd-lm-txrow">
                    <span className="dd-lm-txdate">{fmtDate(tx.created_at)}</span>
                    <div className="dd-lm-txwhat">
                      <strong>{getTxTitle(tx)}</strong>
                      <span className={`dd-lm-txkind ${tx.type === 'earned' ? 'dd-lm-txkind--earned' : ''}`}>
                        {tx.type === 'earned' ? t('porcelain.rewards.earned', 'Earned') : t('admin.statistics.spent', 'Spent')}
                      </span>
                    </div>
                    <span className={`dd-lm-txpts ${plus ? 'dd-lm-txpts--plus' : tx.points < 0 ? 'dd-lm-txpts--minus' : ''}`}>
                      {plus ? '+' : ''}{tx.points.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <TransferModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        balance={balance}
        minPoints={redeemMinPoints}
        rate={redeemPointsPerCurrency}
        currency={currency}
        onRedeem={redeem}
      />
    </section>
  );
}

interface TransferModalProps {
  open: boolean;
  onClose: () => void;
  balance: number;
  minPoints: number;
  rate: number;
  currency: string;
  onRedeem: (points: number) => Promise<{ ok: boolean; error?: string; coupon?: any }>;
}

function TransferModal({ open, onClose, balance, minPoints, rate, currency, onRedeem }: TransferModalProps) {
  const [points, setPoints] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const num = Number(points) || 0;
  const pointValue = 1 / rate;
  const cash = num * pointValue;
  const overLimit = num > balance;
  const tooLow = num > 0 && num < minPoints;

  function reset() {
    setPoints('');
    setError(null);
    setSuccess(null);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!num) { setError(t('rewards.error.enterPoints', 'Enter a valid points number')); return; }
    if (overLimit) { setError(t('rewards.error.overBalance', 'You cannot convert more points than your balance')); return; }
    if (tooLow) { setError(`${t('rewards.error.minPoints', 'Minimum conversion is')} ${minPoints}`); return; }
    setError(null);
    setBusy(true);
    const res = await onRedeem(num);
    setBusy(false);
    if (res.ok && res.coupon) {
      setSuccess(res.coupon.code);
    } else {
      setError(t('rewards.error.redeemGeneric', 'An error occurred while converting points'));
    }
  }

  function handleClose() {
    if (busy) return;
    reset();
    onClose();
  }

  return (
    <ModalShell open={open} onClose={handleClose} eyebrow={t('common.convert_points', 'Convert Points')} title={t('rewards.convertBtn', 'Convert to credit')} tone="accent" size="sm">
      {success ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '18px 0 12px', textAlign: 'center' }}>
          <CheckIcon width={30} height={30} style={{ color: 'var(--lm-accent)' }} />
          <p className="dd-lm-h2" style={{ margin: 0 }}>{t('common.conversion_successful', 'Conversion successful!')}</p>
          <code className="dd-lm-note-code">{success}</code>
          <button type="button" className="dd-lm-btn dd-lm-btn--accent dd-lm-btn--sm" onClick={handleClose}>{t('common.close', 'Close')}</button>
        </div>
      ) : (
        <form className="dd-lm-form" onSubmit={submit} noValidate>
          <p className="dd-lm-sub" style={{ margin: 0 }}>{t('rewards.convertDesc', 'Enter the amount of points you want to convert to store credit.')}</p>
          <div className="dd-lm-field">
            <label className="dd-lm-label" htmlFor="dd-lm-tr-pts">{t('common.points_convert', 'Points to convert')}</label>
            <input
              id="dd-lm-tr-pts"
              type="number"
              min={minPoints}
              max={balance}
              inputMode="numeric"
              className="dd-lm-input"
              value={points}
              onChange={(e) => { setPoints(e.target.value); if (error) setError(null); }}
              placeholder={`e.g. ${minPoints}`}
              autoComplete="off"
            />
            <span className="dd-lm-hint">{t('rewards.currentBalance', 'Current balance')}: {balance.toLocaleString()} pts</span>
          </div>
          <div className="dd-lm-cashbox">
            <span className="dd-lm-kicker">{t('common.cash_value', 'Cash equivalent')}</span>
            <strong>{fmt(cash, currency)}</strong>
          </div>
          {error && <p className="dd-lm-err" role="alert">{error}</p>}
          <div className="dd-lm-modal-actions">
            <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={handleClose} disabled={busy}>{t('common.cancel', 'Cancel')}</button>
            <button type="submit" className="dd-lm-btn dd-lm-btn--accent" disabled={busy || overLimit || !num} aria-busy={busy}>
              {busy ? t('rewards.converting', 'Converting...') : t('common.confirm_conversion', 'Confirm conversion')}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
