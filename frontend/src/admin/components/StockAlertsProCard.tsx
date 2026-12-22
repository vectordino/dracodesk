import React from 'react'
import { AlertTriangle, BellRing, Package } from 'lucide-react'
import { t } from '../../shared/i18n'
import ProShowcase from './ProShowcase'

/**
 * Paid stock-alert teaser used inside the analytics/report pages.
 *
 * Same card language as every other locked surface: no skeleton, no disabled
 * control. The real engine lives in the paid add-on, so the free plugin shows a
 * product preview and one upgrade link.
 */
const StockAlertsProCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <ProShowcase
    compact
    className={className}
    eyebrow="DRACODESK PRO"
    title={t('admin.stock_alerts.locked_title', 'Stock alerts are available in DracoDesk Pro')}
    desc={t(
      'admin.stock_alerts.locked_desc',
      'Know what needs restocking before it sells out. Smart thresholds flag low and out-of-stock products automatically.',
    )}
    features={[
      {
        icon: Package,
        title: t('admin.stock_alerts.point_1', 'Low-stock and out-of-stock alerts'),
        desc: '',
      },
      {
        icon: AlertTriangle,
        title: t('admin.stock_alerts.point_2', 'Automatic smart thresholds'),
        desc: '',
      },
      {
        icon: BellRing,
        title: t('admin.stock_alerts.point_3', 'Restock from the same report'),
        desc: '',
      },
    ]}
    note={t(
      'common.pro_install_note',
      'The full controls appear here automatically once the Pro add-on is installed and licensed.',
    )}
    art="stock"
  />
)

export default StockAlertsProCard
