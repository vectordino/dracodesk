import { useState } from 'react';
import { useFavorites } from '../../hooks/useFavorites';
import { t } from '../../../shared/i18n';
import type { FavoriteItem } from '../../types';
import { CartIcon, CheckIcon, TrashIcon, RefreshCwIcon, PackageIcon } from './icons';
import ModalShell from './ModalShell';

interface Props {
  token: string;
  base: string;
}

function fmt(amount: number) {
  const cfg = (window as any).DracoDeskPro || {};
  const code: string | undefined = cfg.currencyCode;
  const symbol: string | undefined = cfg.currencySymbol;
  if (code) {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(amount);
    } catch {}
  }
  const cur = symbol || '';
  return cur ? `${cur} ${amount.toFixed(2)}` : amount.toFixed(2);
}

export default function FavoritesTab({ token, base }: Props) {
  const { items, loading, error, notice, remove, clear, addToCart, openProduct, setError, setNotice, refresh } = useFavorites(base, token);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 1800);
  }

  async function handleAddToCart(item: FavoriteItem) {
    setBusyId(item.id);
    const res = await addToCart(item);
    setBusyId(null);
    if (res.ok) {
      flash(t('favorites.addedToCart', 'Added to cart'));
    } else if (res.redirect) {
      window.location.href = res.redirect;
    } else if (res.error) {
      if (res.error === 'out_of_stock') {
        setError(t('common.out_stock', 'Out of stock'));
      } else if (res.error === 'not_purchasable') {
        setError(t('favorites.notPurchasable', 'Not available for purchase'));
      } else {
        setError(t('favorites.actionError', 'Unable to complete this action'));
      }
    }
  }

  async function handleClearAll() {
    setClearing(true);
    const res = await clear();
    setClearing(false);
    setClearOpen(false);
    if (res.ok) {
      flash(t('favorites.cleared', 'All favorites removed'));
    } else {
      setError(t('favorites.clearError', 'Unable to clear favorites'));
    }
  }

  async function handleRemove(id: number) {
    setBusyId(id);
    const res = await remove(id);
    setBusyId(null);
    if (res.ok) {
      flash(t('favorites.removed', 'Removed from favorites'));
    } else {
      setError(t('favorites.removeError', 'Unable to remove item'));
    }
  }

  if (loading && items.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.favorites', 'Favorites')}>
        <div className="dd-lm-void">
          <p>{t('common.loading', 'Loading...')}</p>
        </div>
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section className="dd-lm-pane dd-lm-warp" aria-label={t('common.favorites', 'Favorites')}>
        <div className="dd-lm-void">
          <p>{error}</p>
          <button type="button" className="dd-lm-btn dd-lm-btn--sm" onClick={() => setError(null)}>
            <RefreshCwIcon width={14} height={14} /> {t('common.retry', 'Retry')}
          </button>
        </div>
      </section>
    );
  }

  const totalValue = items.reduce((s, it) => s + (Number(it.price) || 0), 0);
  const outOfStock = items.filter((it) => it.inStock === false).length;

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-fav-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('favorites.eyebrow', 'Saved')}</span>
          <h2 id="dd-lm-fav-title" className="dd-lm-h1" style={{ marginTop: 6 }}>{t('common.favorites', 'Favorites')}</h2>
          <p className="dd-lm-sub" style={{ marginTop: 4 }}>{t('favorites.subtitleIndex', 'Every saved item in one index. Hover a row to act on it.')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="dd-lm-ibtn" onClick={() => refresh()} disabled={loading} title={t('common.refresh', 'Refresh')} aria-label={t('common.refresh', 'Refresh')}>
            <RefreshCwIcon width={16} height={16} />
          </button>
          {items.length > 0 && (
            <button type="button" className="dd-lm-btn dd-lm-btn--danger dd-lm-btn--sm" onClick={() => setClearOpen(true)}>
              <TrashIcon width={14} height={14} />
              {t('favorites.clearAll', 'Clear All')}
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div className="dd-lm-toast" role="status">
          <CheckIcon width={16} height={16} />
          {notice}
        </div>
      )}

      {items.length === 0 ? (
        <div className="dd-lm-void">
          <strong>{t('common.no_favorites_yet', 'No favorites yet')}</strong>
          <p>{t('favorites.emptyDesc', 'Items you favorite will appear here.')}</p>
        </div>
      ) : (
        <>
          {/* spec strip */}
          <div className="dd-lm-stripstats" aria-hidden="true">
            <div className="dd-lm-stripstat">
              <span className="dd-lm-kicker">{t('favorites.statItems', 'Items')}</span>
              <strong>{items.length}</strong>
            </div>
            <div className="dd-lm-stripstat">
              <span className="dd-lm-kicker">{t('favorites.statValue', 'List value')}</span>
              <strong>{fmt(totalValue)}</strong>
            </div>
            <div className="dd-lm-stripstat">
              <span className="dd-lm-kicker">{t('common.out_stock', 'Out of stock')}</span>
              <strong>{outOfStock}</strong>
            </div>
          </div>

          <div className="dd-lm-indexlist">
            {items.map((item) => {
              const soldOut = item.inStock === false || item.purchasable === false;
              const busy = busyId === item.id;
              return (
                <div key={item.id} className="dd-lm-ixrow">
                  <span className="dd-lm-ixthumb" aria-hidden="true">
                    {item.image ? <img src={item.image} alt="" /> : <PackageIcon width={18} height={18} />}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    {item.permalink ? (
                      <a
                        href={item.permalink}
                        className="dd-lm-ixname"
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {item.name}
                      </a>
                    ) : (
                      <span className="dd-lm-ixname">{item.name}</span>
                    )}
                    <span className="dd-lm-ixcat">
                      {item.category ? item.category : t('favorites.noCategory', 'Catalog')}
                      {soldOut ? ` - ${t('common.out_stock', 'Out of stock')}` : ''}
                    </span>
                  </span>
                  <span className="dd-lm-ixprice">{fmt(item.price)}</span>
                  <span className="dd-lm-ixactions">
                    <button
                      type="button"
                      className="dd-lm-btn dd-lm-btn--accent dd-lm-btn--sm"
                      onClick={() => handleAddToCart(item)}
                      disabled={busy || soldOut}
                    >
                      <CartIcon width={14} height={14} />
                      {soldOut ? t('common.out_stock', 'Out of stock') : busy ? t('favorites.adding', 'Adding...') : t('common.add_cart', 'Add to cart')}
                    </button>
                    <button
                      type="button"
                      className="dd-lm-ibtn"
                      onClick={() => handleRemove(item.id)}
                      disabled={busy}
                      title={t('common.remove', 'Remove')}
                      aria-label={t('common.remove', 'Remove')}
                    >
                      <TrashIcon width={15} height={15} />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      <ModalShell open={clearOpen} onClose={() => setClearOpen(false)} eyebrow={t('favorites.clearAll', 'Clear All')} title={t('favorites.clearConfirmTitle', 'Remove all favorites?')} tone="danger" size="sm">
        <p className="dd-lm-sub">{t('favorites.clearConfirmDesc', 'This will remove all products from your favorites. You can add them again later.')}</p>
        <div className="dd-lm-modal-actions">
          <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={() => setClearOpen(false)} disabled={clearing}>
            {t('common.cancel', 'Cancel')}
          </button>
          <button type="button" className="dd-lm-btn dd-lm-btn--danger" onClick={handleClearAll} disabled={clearing}>
            {clearing ? t('favorites.clearing', 'Removing...') : t('favorites.clearConfirm', 'Yes, clear all')}
          </button>
        </div>
      </ModalShell>
    </section>
  );
}
