import { t } from '../../../../shared/i18n';
import { formatCurrencyIntl } from '../../../lib/utils';
import { useFavorites } from '../../../hooks';
import { Heart, Trash2, ShoppingBag, Star, RefreshCw, Eye, AlertCircle } from 'lucide-react';

export default function FavoritesTab({ token, base }: { token: string; base: string }) {
  const { items, loading, error, notice, remove, clear, addToCart, openProduct, setError, setNotice } = useFavorites(base, token);
  const cfg = (typeof window !== 'undefined' ? (window as any).DracoDeskPro : null) || {};
  const currencyCode = String(cfg.currencyCode || '');
  const currencySymbol = String(cfg.currencySymbol || '');

  const handleAddToCart = async (item: typeof items[number]) => {
    const res = await addToCart(item);
    if (res.ok) {
      setNotice(t('favorites.addedToCart', 'Product added to cart'));
    } else if (res.redirect) {
      window.location.href = res.redirect;
    } else if (res.error) {
      if (res.error === 'out_of_stock') {
        setError(t('common.out_stock', 'Product is out of stock'));
      } else if (res.error === 'not_purchasable') {
        setError(t('favorites.notPurchasable', 'This product is not available for purchase'));
      } else {
        setError(t('favorites.actionError', 'Unable to complete this action'));
      }
    }
  };

  return (
    <div className="dd-space-y-6 dd-h-full dd-overflow-y-auto dd-pb-8">
      {/* Header */}
      <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0">
        <div>
          <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
            {t('common.favorites', 'My Favorites')}
          </h1>
          <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-1">
            {t('favorites.subtitle', 'Items you saved to buy later or track prices.')}
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clear}
            disabled={loading}
            className="dd-text-xs dd-font-bold dd-text-rose-600 hover:dd-text-rose-700 dd-bg-rose-50 hover:dd-bg-rose-100 dd-px-3.5 dd-py-2 dd-rounded-xl dd-transition-colors dd-border dd-border-rose-200/60 disabled:dd-opacity-50 active:dd-scale-95"
          >
            {t('favorites.clearAll', 'Clear All')}
          </button>
        )}
      </div>

      {notice && (
        <div className="dd-bg-emerald-50 dd-border dd-border-emerald-200 dd-rounded-xl dd-p-3.5 dd-text-emerald-800 dd-font-semibold dd-text-xs dd-flex dd-items-center dd-gap-2">
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3.5 dd-text-rose-800 dd-font-semibold dd-text-xs dd-flex dd-items-center dd-gap-2">
          <AlertCircle className="dd-w-4 dd-h-4 dd-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-py-24 dd-gap-3">
          <RefreshCw className="dd-animate-spin dd-text-slate-400" size={32} />
          <p className="dd-text-xs dd-font-medium dd-text-slate-500">{t('favorites.loading', 'Loading favorites...')}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="dd-bg-white dd-rounded-2xl dd-p-12 dd-text-center dd-border dd-border-slate-200/90 dd-shadow-sm">
          <div className="dd-w-16 dd-h-16 dd-bg-slate-50 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mx-auto dd-mb-4 dd-text-slate-300 dd-border dd-border-slate-100">
            <Heart className="dd-w-8 dd-h-8" />
          </div>
          <h3 className="dd-text-base dd-font-bold dd-text-slate-900 dd-mb-1">{t('common.no_favorites_yet', 'No favorites yet')}</h3>
          <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{t('favorites.emptyDesc', 'Items you favorite will appear here.')}</p>
        </div>
      ) : (
        <div className="dd-grid dd-grid-cols-1 sm:dd-grid-cols-2 lg:dd-grid-cols-3 xl:dd-grid-cols-4 dd-gap-4 sm:dd-gap-5">
          {items.map((product) => (
            <div
              key={product.id}
              className="dd-bg-white dd-rounded-2xl dd-overflow-hidden dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-group hover:dd-border-slate-300 hover:dd-shadow-[0_8px_24px_rgba(15,23,42,0.06)] dd-transition-all dd-flex dd-flex-col"
            >
              {/* Product Image */}
              <div className="dd-aspect-square dd-bg-slate-50 dd-relative dd-overflow-hidden dd-border-b dd-border-slate-100">
                <img
                  src={product.image}
                  alt={product.name}
                  className="dd-w-full dd-h-full dd-object-cover group-hover:dd-scale-105 dd-transition-transform dd-duration-500"
                />

                {/* Remove from Favorites Button */}
                <button
                  type="button"
                  onClick={() => remove(product.id)}
                  disabled={loading}
                  className="dd-absolute dd-top-3 dd-right-3 rtl:dd-right-auto rtl:dd-left-3 dd-w-8 dd-h-8 dd-bg-white/90 dd-backdrop-blur-sm dd-rounded-full dd-flex dd-items-center dd-justify-center dd-text-slate-400 hover:dd-text-rose-600 hover:dd-bg-white dd-shadow-sm dd-transition-all active:dd-scale-90 disabled:dd-opacity-50"
                  title={t('common.remove', 'Remove')}
                >
                  <Trash2 className="dd-w-4 dd-h-4" />
                </button>

                {!product.inStock && (
                  <div className="dd-absolute dd-bottom-3 dd-left-3 rtl:dd-left-auto rtl:dd-right-3 dd-bg-slate-900/90 dd-backdrop-blur-sm dd-text-white dd-text-[10px] dd-font-bold dd-px-2.5 dd-py-1 dd-rounded-lg">
                    {t('common.out_stock', 'Out of stock')}
                  </div>
                )}
              </div>

              {/* Product Info */}
              <div className="dd-p-4 dd-flex dd-flex-col dd-flex-1">
                <div className="dd-flex dd-justify-between dd-items-center dd-gap-2 dd-mb-1.5">
                  <span className="dd-text-[11px] dd-font-bold dd-text-slate-500 dd-truncate">
                    {product.category}
                  </span>
                  {product.rating > 0 && (
                    <div className="dd-flex dd-items-center dd-gap-1 dd-text-amber-500 dd-shrink-0">
                      <Star size={12} fill="currentColor" />
                      <span className="dd-text-xs dd-font-bold dd-text-slate-700 tabular-nums">{product.rating}</span>
                    </div>
                  )}
                </div>

                <h3 className="dd-font-bold dd-text-sm dd-text-slate-900 dd-truncate dd-mb-2" title={product.name}>
                  {product.name}
                </h3>

                <div className="dd-flex dd-items-baseline dd-gap-2 dd-mb-4">
                  <p className="dd-text-base dd-font-black dd-text-slate-900 tabular-nums">
                    {formatCurrencyIntl(product.price, currencyCode, currencySymbol)}
                  </p>
                  {product.originalPrice && (
                    <p className="dd-text-xs dd-text-slate-400 dd-line-through dd-font-medium tabular-nums">
                      {formatCurrencyIntl(product.originalPrice, currencyCode, currencySymbol)}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="dd-grid dd-grid-cols-2 dd-gap-2 dd-mt-auto">
                  <button
                    type="button"
                    onClick={() => openProduct(product)}
                    className="dd-h-9 dd-rounded-xl dd-font-bold dd-text-xs dd-border dd-border-slate-200 dd-bg-slate-50 hover:dd-bg-slate-100 dd-text-slate-700 dd-flex dd-items-center dd-justify-center dd-gap-1.5 dd-transition-colors active:dd-scale-95"
                  >
                    <Eye className="dd-w-3.5 dd-h-3.5" />
                    <span>{t('common.view', 'View')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddToCart(product)}
                    disabled={loading || !product.inStock}
                    className={`dd-h-9 dd-rounded-xl dd-font-bold dd-text-xs dd-flex dd-items-center dd-justify-center dd-gap-1.5 dd-transition-colors active:dd-scale-95 ${
                      !product.inStock || loading
                        ? 'dd-bg-slate-100 dd-text-slate-400 dd-cursor-not-allowed'
                        : 'dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-shadow-sm'
                    }`}
                  >
                    <ShoppingBag className="dd-w-3.5 dd-h-3.5" />
                    <span>{t('common.add_cart', 'Add')}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
