import { Package, Heart, Gift, Ticket, MessageSquare, User, RefreshCw, Sparkles } from 'lucide-react';
import { getUiDir, t } from '../../../shared/i18n';
import { useCustomerContext, useDashboard, useProfile, useMessages, useTickets } from '../../hooks';
import type { TicketsHookResult } from '../../hooks';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ComponentType } from 'react';
import type { DashboardTabId } from '../../lib/utils';
import OrdersTab from './tabs/OrdersTab';
import FavoritesTab from './tabs/FavoritesTab';
import CouponsTab from './tabs/CouponsTab';
import { useRegisteredCustomerTab } from '../../customerTabRegistry';
// q10-9/د: تبويبة شات الافتراضي تعيش في المدفوعة (`customer-chat/main` يعرّضها
// على الناقل) — حُذف استيرادها الثابت. TicketsTab يبقى (مجاني).
import TicketsTab from './tabs/TicketsTab';
import ProfileTab from './tabs/ProfileTab';

type TabComponent = React.FC<{ token: string; base: string }>;

const TAB_META: Record<DashboardTabId, { label: string; fallback: string; icon: React.FC<any> }> = {
  orders: { label: 'common.orders', fallback: 'Orders', icon: Package },
  favorites: { label: 'common.favorites', fallback: 'Favorites', icon: Heart },
  rewards: { label: 'common.rewards', fallback: 'Rewards', icon: Gift },
  coupons: { label: 'common.coupons', fallback: 'Coupons', icon: Ticket },
  messages: { label: 'common.support', fallback: 'Support', icon: MessageSquare },
  details: { label: 'common.profile', fallback: 'Profile', icon: User },
};

type SupportTabComponent = ComponentType<{ token: string; base: string }>;

// q10-9/د: قراءة دفاعية لمكوّن الشات المحقون (تضعه المدفوعة على الناقل المشترك
// عند تقييم حزمتها — قبل اكتمال جلب الواجهة غالباً). لا بنية حقن جديدة:
// نفس كائن window.DracoDeskPro، ومفتاح خاص بالعميل فلا يمسّ مقبس الأدمن.
function getInjectedSupportTab(): SupportTabComponent | null {
  try {
    const w = window as unknown as { DracoDeskPro?: { customerChat?: { defaultSupport?: unknown } } };
    const c = w?.DracoDeskPro?.customerChat?.defaultSupport;
    return typeof c === 'function' ? (c as SupportTabComponent) : null;
  } catch {
    return null;
  }
}

// شكل بلا عقل يُعرض لو فشلت حزمة المدفوعة بالتحميل. نظرياً لا يظهر أبداً:
// الخادم لا يرسل support_mode=live_chat إلا بوجود عقل الشات (قفل الوحدة).
function ChatUnavailable() {
  return (
    <div className="dd-flex-1 dd-flex dd-items-center dd-justify-center dd-bg-white dd-rounded-2xl dd-shadow-sm dd-border dd-border-slate-200 dd-p-10">
      <p className="dd-text-sm dd-font-bold dd-text-slate-500">{t('support.unavailable', 'Live chat is currently unavailable')}</p>
    </div>
  );
}

/*
 * استمرارية التبويب عبر الاستطلاع الدوري:
 * حالة تذاكر الدعم تعيش في Dashboard وتتغير كل دورية استطلاع (8 ثوانٍ). لو كان
 * عنصر التبويب من نوع دالة (inline) يُعاد إنشاؤه في كل رسم كان React يفكك
 * التبويب ويعيد تركيبه كل ثوانٍ: تنغلق نافذة "تذكرة جديدة" وحدها، وتُعاد رسم
 * رسائل المحادثة وما يليها رعشة/وميض. الحل: نوع مكوّن ثابت في مستوى الملف يقرأ
 * الحالة من Context — الحالة تتغير والنوع لا يتغيّر، فلا unmount أبداً.
 */
const TicketsStateContext = createContext<TicketsHookResult | null>(null);

function TicketsTabStable({ token, base }: { token: string; base: string }) {
  const state = useContext(TicketsStateContext);
  if (!state) return null;
  return <TicketsTab token={token} base={base} state={state} />;
}

// نفس المبدأ لتبويب الشات المحقون: wrapper ثابت النوع يقرأ العقل المحقون لحظة الرسم.
function InjectedChatTab({ token, base }: { token: string; base: string }) {
  const Injected = getInjectedSupportTab();
  if (Injected) return <Injected token={token} base={base} />;
  return <ChatUnavailable />;
}

// تبويبة المكافآت مدفوعة: المجاني يحتفظ بالفتحة فقط، وPro يسجّل مكوّنها
// عبر سجل تبويبات لوحة العميل (customerTabRegistry). النوع ثابت في مستوى
// الملف حتى لا يُفكَّك التبويب أثناء الرسم.
function RewardsTabSlot({ token, base }: { token: string; base: string }) {
  const RewardsTab = useRegisteredCustomerTab('rewards', 'default');
  if (!RewardsTab) return null;
  return <RewardsTab token={token} base={base} />;
}

function getTabComponent(tabId: DashboardTabId, supportMode: string): TabComponent {
  if (tabId === 'messages') {
    if (supportMode === 'tickets') {
      return TicketsTabStable;
    }
    // q10-9/د: الشات المحقون من المدفوعة (يُقرأ لحظة الرسم — طازج دائماً)، أو الشكل الاحتياطي.
    return InjectedChatTab;
  }
  switch (tabId) {
    case 'orders': return OrdersTab;
    case 'favorites': return FavoritesTab;
    case 'rewards': return RewardsTabSlot;
    case 'coupons': return CouponsTab;
    default: return OrdersTab;
  }
}

type TabContentProps = {
  tabId: DashboardTabId;
  component: TabComponent;
  isActive: boolean;
  isChatTab: boolean;
  token: string;
  base: string;
  profile?: ReturnType<typeof useProfile>;
};

/**
 * Keep-alive wrapper: يُحمّل كل تبويب مرة واحدة عند أول فتح له ويُبقيه mounted.
 * التبويبات غير النشطة تُخفى عبر CSS (hidden) بدلاً من unmount، مما يمنع إعادة
 * جلب البيانات عند التنقل ذهاباً وإياباً. هذا يحافظ على polling/effects نشطاً
 * فقط للتبويبات التي تم فتحها فعلاً، ويحافظ على حالتها (scroll position, إلخ).
 */
function TabContent({ tabId, component: Component, isActive, isChatTab, token, base, profile }: TabContentProps) {
  const [mounted, setMounted] = useState(isActive);
  useEffect(() => {
    if (!mounted && isActive) setMounted(true);
  }, [mounted, isActive]);
  if (!mounted) return null;
  if (tabId === 'details' && profile) {
    return (
      <div className={isActive ? 'dd-flex dd-flex-col dd-flex-1 dd-min-w-0 dd-w-full dd-h-full dd-min-h-0 dd-overflow-hidden' : 'dd-hidden'}>
        <ProfileTab token={token} base={base} profile={profile} />
      </div>
    );
  }
  const wrapperClass = isChatTab
    ? 'dd-flex dd-flex-col dd-flex-1 dd-min-w-0 dd-w-full dd-h-full dd-overflow-hidden'
    : 'dd-flex dd-flex-col dd-flex-1 dd-min-w-0 dd-w-full dd-h-full dd-overflow-hidden';
  return (
    <div className={isActive ? wrapperClass : 'dd-hidden'}>
      <Component token={token} base={base} />
    </div>
  );
}

export default function Dashboard({ token }: { token: string }) {
  const { base, config } = useCustomerContext(token);
  const { activeTab, setActiveTab, tabs, iface, loading } = useDashboard(base);
  const supportMode = iface?.support_mode || 'tickets';
  const chatEnabled = supportMode === 'live_chat';
  const ticketsEnabled = supportMode === 'tickets';
  const { unread: chatUnread, refreshUnread } = useMessages(base, token, chatEnabled);
  const ticketsState = useTickets(base, token, ticketsEnabled);
  const profile = useProfile(base, token);
  const uiDir = getUiDir();

  // شارة تبويب الدعم: رسائل شات غير مقروءة في وضع الشات، تذاكر غير مقروءة في وضع التذاكر.
  const unread = chatEnabled ? chatUnread : ticketsState.unreadTotal;

  // اسم الموقع من WordPress (get_bloginfo('name')). يُخفى تماماً إن كان فارغاً.
  const siteName = String(config?.siteName || '').trim();

  // Poll unread count when not on messages tab
  useEffect(() => {
    if (!chatEnabled || activeTab === 'messages') return;
    refreshUnread();
    const iv = window.setInterval(refreshUnread, 5000);
    return () => window.clearInterval(iv);
  }, [chatEnabled, activeTab, refreshUnread]);

  const supportModeReady = !!iface || !loading;

  // q10-9/د: إعادة حساب خريطة المكوّنات لحظة وصول حزمة الشات المحقونة (تقييمها
  // قد يتأخر عن أول رسم). حدث صامت بلا أي منطق.
  const [chatTick, setChatTick] = useState(0);
  void chatTick;
  useEffect(() => {
    const onReady = () => setChatTick((n) => n + 1);
    window.addEventListener('dracodesk-customer-chat-ready', onReady);
    return () => window.removeEventListener('dracodesk-customer-chat-ready', onReady);
  }, []);

  const visibleTabs = tabs.map((tab) => {
    const meta = TAB_META[tab.id];
    return {
      id: tab.id,
      label: meta.label,
      fallback: meta.fallback,
      icon: meta.icon,
      isMessages: tab.id === 'messages',
    };
  });

  // قاموس المكوّنات لكل تبويب مرئي (يُحسب مرة واحدة عند تغيّر التبويبات المرئية).
  // (يُعاد حسابه أيضاً عند وصول حزمة الشات — setChatTick أعلاه.)
  const components = useMemo(() => {
    const map: Partial<Record<DashboardTabId, TabComponent>> = {};
    for (const tab of tabs) {
      map[tab.id] = getTabComponent(tab.id, supportMode);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs, supportMode, chatTick]);

  if (!supportModeReady) {
    return (
      <div className="dd-w-full dd-h-full dd-min-h-screen dd-flex dd-flex-col dd-items-center dd-justify-center dd-bg-slate-50" dir={uiDir}>
        <RefreshCw className="dd-w-8 dd-h-8 dd-animate-spin dd-text-slate-400" />
      </div>
    );
  }

  return (
    <div className="dd-w-full dd-h-full dd-min-h-screen dd-bg-slate-50 dd-text-slate-900 dd-flex dd-flex-col md:dd-flex-row" dir={uiDir}>
      {/* Desktop Sidebar */}
      <aside className="dd-hidden md:dd-flex dd-flex-col dd-w-64 lg:dd-w-72 dd-h-screen dd-bg-white dd-border-r dd-border-slate-200/80 dd-sticky dd-top-0 dd-shrink-0 dd-z-20 dd-shadow-[1px_0_4px_rgba(15,23,42,0.02)]">
        {/* Brand / Site Header */}
        <div className="dd-p-5 sm:dd-p-6 dd-border-b dd-border-slate-100 dd-flex dd-items-center dd-gap-3 dd-shrink-0">
          <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-900 dd-text-white dd-flex dd-items-center dd-justify-center dd-font-black dd-text-base dd-shrink-0 dd-shadow-sm">
            {siteName ? siteName.charAt(0).toUpperCase() : 'C'}
          </div>
           <div className="dd-min-w-0">
             <h2 className="dd-text-sm dd-font-black dd-tracking-tight dd-text-slate-900 dd-truncate">
               {siteName || t('dashboard.portal', 'Client Portal')}
             </h2>
           </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="dd-flex-1 dd-p-3.5 dd-space-y-1.5 dd-overflow-y-auto">
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`dd-tab-btn dd-w-full dd-flex dd-items-center dd-gap-3 dd-px-3.5 dd-py-2.5 dd-rounded-xl dd-transition-all dd-duration-150 dd-font-semibold dd-text-xs sm:dd-text-sm dd-relative ${
                  isActive
                    ? 'dd-bg-slate-900 dd-text-white dd-shadow-sm'
                    : 'dd-text-slate-600 hover:dd-bg-slate-100/80 hover:dd-text-slate-900'
                }`}
              >
                <div className={`dd-w-7 dd-h-7 dd-rounded-lg dd-flex dd-items-center dd-justify-center dd-shrink-0 ${
                  isActive ? 'dd-text-white' : 'dd-text-slate-400'
                }`}>
                  <tab.icon className="dd-w-4 dd-h-4 sm:dd-w-[18px] sm:dd-h-[18px]" />
                </div>
                <span className="dd-flex-1 dd-text-start dd-truncate">
                  {t(tab.label, tab.fallback)}
                </span>
                {tab.isMessages && unread > 0 && (
                  <span className="dd-bg-rose-500 dd-text-white dd-text-[10px] dd-font-bold dd-px-2 dd-h-5 dd-min-w-[1.25rem] dd-flex dd-items-center dd-justify-center dd-rounded-full tabular-nums">
                    {unread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Status Footer in Sidebar */}
        {profile?.profileData?.name && (
          <div className="dd-p-4 dd-border-t dd-border-slate-100 dd-bg-slate-50/50 dd-shrink-0 dd-flex dd-items-center dd-gap-3">
            <div className="dd-w-8 dd-h-8 dd-rounded-lg dd-bg-slate-200 dd-text-slate-700 dd-flex dd-items-center dd-justify-center dd-font-bold dd-text-xs dd-shrink-0">
              {profile.profileData.name.charAt(0).toUpperCase()}
            </div>
            <div className="dd-min-w-0 dd-flex-1">
              <p className="dd-text-xs dd-font-bold dd-text-slate-900 dd-truncate">
                {profile.profileData.name}
              </p>
              <p className="dd-text-[10px] dd-text-emerald-600 dd-font-medium dd-flex dd-items-center dd-gap-1">
                <span className="dd-w-1.5 dd-h-1.5 dd-rounded-full dd-bg-emerald-500"></span>
                <span>{t('common.active', 'Active')}</span>
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="dd-flex-1 dd-flex dd-flex-col dd-min-w-0 dd-pb-20 md:dd-pb-0 dd-relative dd-overflow-hidden dd-h-screen">
        <div className="dd-flex-1 dd-p-4 sm:dd-p-6 lg:dd-p-8 dd-overflow-hidden dd-max-w-6xl dd-mx-auto dd-w-full dd-flex dd-flex-col dd-h-full">
          {/* Keep-alive: كل تبويب يُحمّل مرة واحدة ويُبقى mounted (مخفي إن لم يكن نشطاً) */}
          <TicketsStateContext.Provider value={ticketsState}>
            {visibleTabs.map((tab) => (
              <TabContent
                key={tab.id}
                tabId={tab.id}
                component={components[tab.id] as TabComponent}
                isActive={activeTab === tab.id}
                isChatTab={tab.id === 'messages' && supportMode === 'live_chat'}
                token={token}
                base={base}
                profile={profile}
              />
            ))}
          </TicketsStateContext.Provider>
        </div>
      </main>

      {/* Mobile Floating Bottom Nav */}
      <nav className="md:dd-hidden dd-fixed dd-bottom-0 dd-left-0 dd-right-0 dd-w-full dd-bg-white/95 dd-backdrop-blur-xl dd-shadow-[0_-4px_25px_rgba(15,23,42,0.06)] dd-border-t dd-border-slate-200/80 dd-flex dd-items-center dd-justify-around dd-px-1.5 dd-py-2 dd-z-50">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="dd-relative dd-flex-1 dd-py-1.5 dd-px-1 dd-rounded-xl dd-flex dd-flex-col dd-items-center dd-justify-center dd-transition-colors dd-min-w-0"
            >
              <span className="dd-relative dd-flex dd-items-center dd-justify-center">
                <tab.icon className={`dd-w-5 dd-h-5 dd-transition-all dd-duration-200 ${
                  isActive ? 'dd-text-slate-900 dd-scale-110' : 'dd-text-slate-400'
                }`} />
                {tab.isMessages && unread > 0 && (
                  <span className="dd-absolute -dd-top-1 -dd-right-2 dd-bg-rose-500 dd-text-white dd-text-[8px] dd-font-bold dd-px-1 dd-h-3.5 dd-min-w-[0.875rem] dd-flex dd-items-center dd-justify-center dd-rounded-full tabular-nums">
                    {unread}
                  </span>
                )}
              </span>

              <span className={`dd-text-[10px] dd-font-bold dd-mt-1 dd-transition-colors dd-truncate dd-max-w-full ${
                isActive ? 'dd-text-slate-900' : 'dd-text-slate-400'
              }`}>
                {t(tab.label, tab.fallback)}
              </span>

              {isActive && (
                <div className="dd-absolute dd-bottom-0.5 dd-w-1 dd-h-1 dd-bg-slate-900 dd-rounded-full"></div>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
