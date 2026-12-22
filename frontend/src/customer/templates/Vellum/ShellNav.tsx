import { useEffect, useRef } from 'react';
import type { TabId, TabMeta } from './types';
import {
  OrdersIcon, FavoritesIcon, RewardsIcon, CouponsIcon,
  HeadsetIcon, ProfileIcon,
} from './icons';
import { t } from '../../../shared/i18n';

const TABS: TabMeta[] = [
  { id: 'orders', label: 'common.orders', short: 'common.orders' },
  { id: 'favorites', label: 'common.favorites', short: 'tabs.saved' },
  { id: 'rewards', label: 'common.rewards', short: 'common.rewards' },
  { id: 'coupons', label: 'common.coupons', short: 'common.coupons' },
  { id: 'support', label: 'common.support', short: 'common.support' },
  { id: 'profile', label: 'common.profile', short: 'common.profile' },
];

const NUMBERS: Record<TabId, string> = {
  orders: '01',
  favorites: '02',
  rewards: '03',
  coupons: '04',
  support: '05',
  profile: '06',
};

const ICONS: Record<TabId, (p: React.SVGProps<SVGSVGElement>) => React.ReactElement> = {
  orders: OrdersIcon,
  favorites: FavoritesIcon,
  rewards: RewardsIcon,
  coupons: CouponsIcon,
  support: HeadsetIcon,
  profile: ProfileIcon,
};

interface User {
  name: string;
  initials: string;
  email: string;
}

interface Props {
  active: TabId;
  visible?: Set<TabId>;
  onChange: (id: TabId) => void;
  user: User;
  siteName: string;
  supportMode: string;
}

export default function ShellNav({ active, visible, onChange, user, siteName, supportMode: _supportMode }: Props) {
  const activeTab = TABS.find((tab) => tab.id === active)!;
  const shownTabs: TabMeta[] = TABS.filter((tab) => !visible || visible.has(tab.id));
  const stripRef = useRef<HTMLElement | null>(null);

  // keep the mobile strip's active item in view
  useEffect(() => {
    if (!stripRef.current) return;
    const on = stripRef.current.querySelector('.dd-lm-strip-item--on');
    if (on) {
      on.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [active]);

  const first = (user.name || '').trim().split(' ')[0] || '';

  return (
    <>
      <aside className="dd-lm-side" aria-label={t('customer.nav.account_navigation', 'Account navigation')}>
        <a className="dd-lm-brand" href="#account" aria-label={t('common.home', 'Home')}>
          <span className="dd-lm-brand-name">{siteName || 'Vellum'}</span>
          <span className="dd-lm-brand-bar" aria-hidden="true" />
        </a>

        <nav className="dd-lm-side-nav" aria-label={t('customer.nav.sections', 'Sections')}>
          <span className="dd-lm-rail-label dd-lm-kicker">{t('vellum.index', 'Index')}</span>
          <ul role="list">
            {shownTabs.map((tab, i) => {
              const on = tab.id === active;
              const num = NUMBERS[tab.id];
              return (
                <li key={tab.id}>
                  <button
                    type="button"
                    className={`dd-lm-idbtn ${on ? 'dd-lm-idbtn--on' : ''}`}
                    onClick={() => onChange(tab.id)}
                    aria-current={on ? 'page' : undefined}
                  >
                    <span className="dd-lm-idbtn-num" aria-hidden="true">{num}</span>
                    <span className="dd-lm-idbtn-label">{t(tab.label, tab.label)}</span>
                    <span className="dd-lm-idbtn-dot" aria-hidden="true" style={{ visibility: on ? 'visible' : 'hidden' }} />


                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="dd-lm-side-foot">
          {(!visible || visible.has('profile')) && (
            <button
              type="button"
              className="dd-lm-side-user"
              onClick={() => onChange('profile')}
              aria-label={t('common.profile', 'Profile')}
            >
              <span className="dd-lm-idtag" aria-hidden="true">{user.initials || '-'}</span>
              <span className="dd-lm-side-user-body">
                <strong>{user.name || '-'}</strong>
                <span>{user.email}</span>
              </span>
            </button>
          )}
        </div>
      </aside>

      <header className="dd-lm-topbar">
        <nav className="dd-lm-crumbs" aria-label={t('common.breadcrumb', 'Breadcrumb')}>
          <span>{t('common.account', 'Account')}</span>
          <span aria-hidden="true">/</span>
          <strong>{t(activeTab.label, activeTab.label)}</strong>
        </nav>
        {first && (
          <p className="dd-lm-topbar-hello">
            {t('vellum.welcome_back', 'Welcome back, {name}.').replace('{name}', first)}
          </p>
        )}
      </header>

      <nav className="dd-lm-strip" ref={stripRef} aria-label={t('customer.nav.sections', 'Sections')}>
        {shownTabs.map((tab) => {
          const on = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              className={`dd-lm-strip-item ${on ? 'dd-lm-strip-item--on' : ''}`}
              onClick={() => onChange(tab.id)}
              aria-current={on ? 'page' : undefined}
            >
              <span className="dd-lm-strip-num" aria-hidden="true">{NUMBERS[tab.id]}</span>
              {t(tab.short, tab.short)}
            </button>
          );
        })}
      </nav>
    </>
  );
}
