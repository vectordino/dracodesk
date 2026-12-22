import React from 'react'
import { Gift, Heart, SlidersHorizontal, Star } from 'lucide-react'
import { t } from '../../shared/i18n'
import { AdminTabContainer } from '../../shared/components/AdminTabContainer'
import ProShowcase, { type ProShowcaseFeature } from './ProShowcase'

/**
 * Loyalty settings shell (free tier).
 *
 * The paid add-on owns the whole settings form: it registers the
 * `loyalty_settings` slot and injects the real component only while the
 * `loyalty` module is unlocked. The free plugin keeps the slot and the
 * showcase card, exactly like the forgot-code panel.
 */
const loyaltyProFeatures: ProShowcaseFeature[] = [
  {
    icon: Star,
    title: t('admin.loyalty.pro_f1_title', 'Earn on every order'),
    desc: t('admin.loyalty.pro_f1_desc', 'Give points on the order total with your own earn rate and minimum.'),
  },
  {
    icon: Gift,
    title: t('admin.loyalty.pro_f2_title', 'Turn points into coupons'),
    desc: t('admin.loyalty.pro_f2_desc', 'Let customers redeem points for discount coupons using rules you control.'),
  },
  {
    icon: SlidersHorizontal,
    title: t('admin.loyalty.pro_f3_title', 'Full control over the rules'),
    desc: t('admin.loyalty.pro_f3_desc', 'Exclude shipping and tax, and choose which order statuses award points.'),
  },
  {
    icon: Heart,
    title: t('admin.loyalty.pro_f4_title', 'Give customers a reason to return'),
    desc: t('admin.loyalty.pro_f4_desc', 'Reward repeat purchases and build lasting customer loyalty.'),
  },
]

const LoyaltySettings: React.FC<{
  onToast?: (message: string) => void
  onError?: (message: string) => void
}> = () => (
  <div className="dd-loy">
    <AdminTabContainer
      tabId="loyalty_settings"
      fallback={
        <ProShowcase
          eyebrow="DRACODESK PRO"
          title={
            <>
              {t('admin.loyalty.hero.title_1', 'Reward every')}{' '}
              <em>{t('common.loyalty', 'loyalty')}</em>.
            </>
          }
          desc={t(
            'admin.loyalty.reward_every_purchase_points_make_coming',
            'Reward every purchase with points and make coming back worth it.',
          )}
          features={loyaltyProFeatures}
          ctaLabel={t('common.unlock_with_pro', 'Unlock with Pro')}
          note={t(
            'admin.loyalty.pro_note',
            'The loyalty setup fields appear here automatically once the DracoDesk Pro add-on is installed and active.',
          )}
          art="loyalty"
        />
      }
    />
  </div>
)

export default LoyaltySettings
