import { useState } from 'react';
import { useCoupons } from '../../hooks/useCoupons';
import { t } from '../../../shared/i18n';
import { formatDate } from '../../../shared/datetime';
import type { Coupon } from '../../types';
import { CopyIcon, CheckIcon, RefreshCwIcon } from './icons';

interface Props {
  token: string;
  base: string;
}

function fmtDate(dateStr: string | null) {
  if (!dateStr) return '';
  return formatDate(dateStr, undefined, { month: 'short', day: 'numeric', year: 'numeric' }) || dateStr;
}

function getCurrency() {
  const cfg = (window as any).DracoDeskPro || {};
  return {
    code: cfg.currencyCode as string | undefined,
    symbol: cfg.currencySymbol as string | undefined,
  };
}

function fmtDiscount(c: Coupon) {
  if (c.type === 'percent') return `${c.value}%`;
  const { code, symbol } = getCurrency();
  const amount = c.value.toFixed(2);
  if (code) {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(c.value);
    } catch {}
  }
  return symbol ? `${amount} ${symbol}` : amount;
}

export default function CouponsTab({ token, base }: Props) {
  const { coupons, loading, error, refresh, copyCode } = useCoupons(base, token);
  const [copied, setCopied] = useState<string | null>(null);

  const active = coupons.filter((c) => c.can_use && c.status === 'active');
  const others = coupons.filter((c) => !c.can_use || c.status !== 'active');

  async function handleCopy(code: string) {
    const ok = await copyCode(code);
    if (ok) {
      setCopied(code);
      setTimeout(() => setCopied(null), 1500);
    }
  }

  if (loading && coupons.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.coupons', 'Coupons')}>
        <div className="dd-lm-void">
          <p>{t('common.loading', 'Loading...')}</p>
        </div>
      </section>
    );
  }

  if (error && coupons.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.coupons', 'Coupons')}>
        <div className="dd-lm-void">
          <p>{error}</p>
          <button type="button" className="dd-lm-btn dd-lm-btn--sm" onClick={refresh}>
            <RefreshCwIcon width={14} height={14} /> {t('common.retry', 'Retry')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-coup-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('coupons.eyebrow', 'Discounts')}</span>
          <h2 id="dd-lm-coup-title" className="dd-lm-h1" style={{ marginTop: 6 }}>{t('coupons.title', 'Coupons')}</h2>
          <p className="dd-lm-sub" style={{ marginTop: 4 }}>{t('coupons.subtitleTickets', 'Your active coupons as tickets. Tear off a code to use it.')}</p>
        </div>
      </header>

      {active.length > 0 ? (
        <section aria-label={t('admin.coupons.active_coupons', 'Active coupons')}>
          <div className="dd-lm-tickets">
            {active.map((c, i) => (
              <Ticket key={c.id} coupon={c} copied={copied === c.code} onCopy={() => handleCopy(c.code)} prime={i === 0} />
            ))}
          </div>
        </section>
      ) : (
        <div className="dd-lm-void">
          <strong>{t('coupons.noActive', 'No active coupons right now')}</strong>
        </div>
      )}

      {others.length > 0 && (
        <section aria-label={t('coupons.usedExpired', 'Used & expired')}>
          <div className="dd-lm-rule-title" style={{ marginTop: 4 }}>
            <h3 className="dd-lm-h2">{t('coupons.usedExpired', 'Used & expired')}</h3>
            <span className="dd-lm-count">{others.length}</span>
          </div>
          <div className="dd-lm-tickets" style={{ marginTop: 12 }}>
            {others.map((c) => (
              <Ticket key={c.id} coupon={c} copied={copied === c.code} onCopy={() => handleCopy(c.code)} grey />
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function Ticket({ coupon, copied, onCopy, prime = false, grey = false }: { coupon: Coupon; copied: boolean; onCopy: () => void; prime?: boolean; grey?: boolean }) {
  const isExpired = coupon.status === 'expired' || !coupon.can_use;

  return (
    <article className={`dd-lm-ticket ${prime ? 'dd-lm-ticket--prime' : ''} ${grey ? 'dd-lm-ticket--grey' : ''}`}>
      <div className="dd-lm-ticket-main">
        <span className="dd-lm-kicker">{grey ? (isExpired ? t('common.expired', 'Expired') : t('common.used', 'Used')) : prime ? t('coupons.featured', 'Featured') : t('coupons.ticketLabel', 'Coupon')}</span>
        <strong className="dd-lm-ticket-value">{fmtDiscount(coupon)}</strong>
        {coupon.description && <p className="dd-lm-ticket-desc">{coupon.description}</p>}
        {coupon.expires_at && <span className="dd-lm-ticket-exp">{t('common.expires_on', 'Expires')} {fmtDate(coupon.expires_at)}</span>}
      </div>
      <div className="dd-lm-ticket-stub">
        <span className="dd-lm-ticket-code">{coupon.code}</span>
        <button
          type="button"
          className={`dd-lm-copybtn ${copied ? 'dd-lm-copybtn--done' : ''}`}
          onClick={onCopy}
          disabled={grey}
        >
          {copied ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
          {copied ? t('common.copied', 'Copied') : t('common.copy_code', 'Copy')}
        </button>
      </div>
    </article>
  );
}
