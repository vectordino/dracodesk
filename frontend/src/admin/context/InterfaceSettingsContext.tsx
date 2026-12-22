import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';

function getConfig() {
  const cfg = (window as any).DracoDeskPro || {};
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
  };
}

function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
  const u = new URL(String(base));
  const r = route.replace(/^\/+/, '');
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/';
    const joined = (v.endsWith('/') ? v : v + '/') + r;
    u.searchParams.set('rest_route', joined);
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/';
    u.pathname = path + r;
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      u.searchParams.set(k, v);
    }
  }
  return u.toString();
}

async function adminFetch(url: string, init?: RequestInit) {
  const cfg = getConfig();
  const headers: Record<string, string> = {
    ...(init?.headers as any),
    'X-WP-Nonce': cfg.nonce,
    'Content-Type': 'application/json',
  };
  return fetch(url, { ...init, headers, credentials: 'include' });
}

interface InterfaceSettingsContextType {
  data: Record<string, any> | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  mergeUpdate: (partial: Record<string, any>) => void;
}

const InterfaceSettingsContext = createContext<InterfaceSettingsContextType | undefined>(undefined);

interface InterfaceSettingsProviderProps {
  children: ReactNode;
}

export function InterfaceSettingsProvider({ children }: InterfaceSettingsProviderProps) {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    const cfg = getConfig();
    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/interface/settings');
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch(url);
      const j = await res.json();
      if (j && j.success && j.data) {
        setData(j.data as Record<string, any>);
      } else {
        setError('failed');
      }
    } catch {
      setError('network');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const cfg = getConfig();
    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/interface/settings');
    setLoading(true);
    setError(null);
    adminFetch(url, { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.success && j.data) {
          setData(j.data as Record<string, any>);
        } else {
          setError('failed');
        }
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        setError('network');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const mergeUpdate = useCallback((partial: Record<string, any>) => {
    setData((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  // Post-12 fix: settings-driven locks (password_reset_locked_ids,
  // dashboard/registration/favorites *_locked, auth tiers…) are computed
  // server-side per request, so they go stale exactly like the flags did.
  // The paid license tab announces activate/deactivate through
  // `dracodesk:features-changed` (same event ModulesContext listens for) —
  // re-read here and every consumer re-syncs via its sharedIface effect.
  // Safe against mid-edit wipes: Settings unmounts inactive tabs, and the
  // event fires from the license tab while others are unmounted.
  useEffect(() => {
    const onFeaturesChanged = () => {
      fetchSettings();
    };
    window.addEventListener('dracodesk:features-changed', onFeaturesChanged);
    return () => window.removeEventListener('dracodesk:features-changed', onFeaturesChanged);
  }, [fetchSettings]);

  const value: InterfaceSettingsContextType = {
    data,
    loading,
    error,
    refetch: fetchSettings,
    mergeUpdate,
  };

  return (
    <InterfaceSettingsContext.Provider value={value}>
      {children}
    </InterfaceSettingsContext.Provider>
  );
}

export function useInterfaceSettings() {
  const context = useContext(InterfaceSettingsContext);
  if (context === undefined) {
    throw new Error('useInterfaceSettings must be used within an InterfaceSettingsProvider');
  }
  return context;
}