import { useEffect, useMemo, useState, type ComponentType } from 'react';
import vellumCss from './index.css?inline';
import ShellNav from './ShellNav';
import OrdersTab from './OrdersTab';
import FavoritesTab from './FavoritesTab';
import CouponsTab from './CouponsTab';
import { useRegisteredCustomerTab } from '../../customerTabRegistry';
import SupportTicketsTab from './SupportTicketsTab';
import ProfileTab, { ProfileModals } from './ProfileTab';
import { useCustomerContext } from '../../hooks/useCustomerContext';
import { useProfile } from '../../hooks/useProfile';
import { useDashboard } from '../../hooks/useDashboard';
import { DEFAULT_TABS } from '../../lib/utils';
import { t } from '../../../shared/i18n';
import type { TabId } from './types';

/** ترتيب ثابت لتبويبات Vellum لحساب التبويب الفعّال الأول عند الحاجة. */
const TAB_ORDER: TabId[] = ['orders', 'favorites', 'rewards', 'coupons', 'support', 'profile'];

/**
 * تبويبة المكافآت مدفوعة: Pro يسجّل مكوّنها لهذا القالب عبر سجل تبويبات
 * لوحة العميل (customerTabRegistry)؛ المجاني لا يحتوي واجهة ولاء.
 */
function RewardsTabSlot({ token, base }: { token: string; base: string }) {
  const RewardsTab = useRegisteredCustomerTab('rewards', 'vellum');
  if (!RewardsTab) return null;
  return <RewardsTab token={token} base={base} />;
}

type VellumChatComponent = ComponentType<{ token: string; base: string }>;

/**
 * تبويبة الشات المباشر مدفوعة: Pro يعرّض مكوّنها على الناقل المشترك
 * (`window.DracoDeskPro.customerChat.vellumSupport`) من حزمة `customer-chat/main`.
 * المجاني يحتفظ بالفتحة والشكل الاحتياطي فقط، بلا أي منطق محادثة.
 */
function getInjectedVellumChatTab(): VellumChatComponent | null {
  try {
    const w = window as unknown as { DracoDeskPro?: { customerChat?: { vellumSupport?: unknown } } };
    const c = w?.DracoDeskPro?.customerChat?.vellumSupport;
    return typeof c === 'function' ? (c as VellumChatComponent) : null;
  } catch {
    return null;
  }
}

function VellumChatUnavailable() {
  return (
    <section className="dd-lm-pane dd-lm-pane--fill">
      <div className="dd-lm-void" style={{ margin: 'auto', padding: 28 }}>
        <p>{t('support.unavailable', 'Live chat is currently unavailable')}</p>
      </div>
    </section>
  );
}

function InjectedVellumChatTab({ token, base }: { token: string; base: string }) {
  const Injected = getInjectedVellumChatTab();
  if (Injected) return <Injected token={token} base={base} />;
  return <VellumChatUnavailable />;
}

interface Props {
  token: string;
}

export default function VellumDashboard({ token }: Props) {
  const { base, config } = useCustomerContext(token);
  const { profileData, setProfileData, logout, updateProfile, changePassword, requestDeletion } = useProfile(base, token);
  const { iface, loading: dashboardLoading } = useDashboard(base);
  const supportMode = iface?.support_mode || 'tickets';
  const [active, setActive] = useState<TabId>('orders');
  const [pwdOpen, setPwdOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cssReady, setCssReady] = useState(false);
  // إعادة رسم صامتة عند وصول حزمة شات Pro (قد يتأخر تقييمها عن أول رسم).
  const [chatTick, setChatTick] = useState(0);
  void chatTick;
  useEffect(() => {
    const onReady = () => setChatTick((n) => n + 1);
    window.addEventListener('dracodesk-customer-chat-ready', onReady);
    return () => window.removeEventListener('dracodesk-customer-chat-ready', onReady);
  }, []);

  // التبويبات المفعّلة من إعدادات الواجهة (نفس قواعد useDashboard):
  // messages → support و details → profile، والولاء يشرط وجود الوحدة.
  const visibleTabIds = useMemo((): Set<TabId> => {
    const mapping: Record<string, TabId> = {
      orders: 'orders',
      favorites: 'favorites',
      rewards: 'rewards',
      coupons: 'coupons',
      messages: 'support',
      details: 'profile',
    };
    const src = iface && Array.isArray(iface.dashboard_tabs) && iface.dashboard_tabs.length > 0
      ? iface.dashboard_tabs
      : DEFAULT_TABS;
    const set = new Set<TabId>();
    for (const item of src) {
      if (!item || !Number(item.enabled)) continue;
      const id = mapping[String(item.id)];
      if (id) set.add(id);
    }
    // The loop above already respected dashboard_tabs: a tab the merchant
    // disabled is not in the set. Only the loyalty gate is applied here.
    // (The old code deleted the tab and re-added it whenever loyalty was on,
    // which made the merchant's per-tab switch ineffective on this template.)
    if (iface?.loyalty_enabled !== 1) set.delete('rewards');
    return set;
  }, [iface]);

  const activeResolved: TabId | null = visibleTabIds.has(active)
    ? active
    : (TAB_ORDER.find((id) => visibleTabIds.has(id)) || null);

  // احتياط: إذا جاءت الإعدادات فارغة كلياً، اعرض كل التبويبات بدل لوحة مغلقة.
  const navVisible = visibleTabIds.size > 0 ? visibleTabIds : new Set<TabId>(TAB_ORDER);

  useEffect(() => {
    document.body.style.overflow = '';
    const host = document.getElementById('dracodesk-customer-app');
    const shadow = host?.shadowRoot;
    if (shadow) {
      const existing = shadow.querySelector('style[data-vellum-css]');
      if (!existing) {
        const style = document.createElement('style');
        style.setAttribute('data-vellum-css', '');
        style.textContent = vellumCss;
        shadow.appendChild(style);
      }
      // let the injected style apply before first paint to avoid a flash
      requestAnimationFrame(() => setCssReady(true));
    } else {
      setCssReady(true);
    }
  }, []);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1800);
  }

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
    }
  };

  const siteName = String(config?.siteName || '').trim();
  const userName = profileData.name || '';
  const userEmail = profileData.email || '';
  const userInitials = userName ? userName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) : '';

  async function handleSaveName(name: string): Promise<{ ok: boolean; error?: string }> {
    const res = await updateProfile({ name });
    if (res.ok) setProfileData((prev) => ({ ...prev, name }));
    return res;
  }

  if (dashboardLoading) {
    return (
      <div className="dd-lm-root" style={{ opacity: cssReady ? 1 : 0 }}>
        <main className="dd-lm-main">
          <div className="dd-lm-pane">
            <div className="dd-lm-void" style={{ margin: 'auto' }}>
              <p>{'...'}</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="dd-lm-root" style={{ opacity: cssReady ? 1 : 0 }}>
      <ShellNav active={activeResolved || 'orders'} visible={navVisible} onChange={setActive} user={{ name: userName, initials: userInitials, email: userEmail }} siteName={siteName} supportMode={supportMode} />

      <main className="dd-lm-main" aria-live="polite">
        {activeResolved === 'orders' && <OrdersTab token={token} base={base} />}
        {activeResolved === 'favorites' && <FavoritesTab token={token} base={base} />}
        {activeResolved === 'rewards' && <RewardsTabSlot token={token} base={base} />}
        {activeResolved === 'coupons' && <CouponsTab token={token} base={base} />}
        {activeResolved === 'support' && supportMode === 'live_chat' && <InjectedVellumChatTab token={token} base={base} />}
        {activeResolved === 'support' && supportMode === 'tickets' && <SupportTicketsTab token={token} base={base} />}
        {activeResolved === 'profile' && (
          <ProfileTab
            toast={toast}
            openPassword={() => setPwdOpen(true)}
            openLogout={() => setOutOpen(true)}
            openDelete={() => setDelOpen(true)}
            onSaveName={handleSaveName}
            user={{ name: userName, email: userEmail, phone: profileData.phone || '', registered_at: profileData.registered_at || '', initials: userInitials }}
          />
        )}
      </main>

      <ProfileModals
        base={base}
        passwordModal={pwdOpen}
        logoutModal={outOpen}
        deleteModal={delOpen}
        closePassword={() => setPwdOpen(false)}
        closeLogout={() => setOutOpen(false)}
        closeDelete={() => setDelOpen(false)}
        changePassword={changePassword}
        requestDeletion={requestDeletion}
        onPasswordUpdated={() => flash(t('profile.passwordChanged', 'Password updated'))}
        onLoggedOut={handleLogout}
      />
    </div>
  );
}
