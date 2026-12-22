/**
 * LoyaltyStatus — Module-level singleton (no React Context Provider needed).
 *
 * WHY NOT React Context?
 * Vite/Rollup code-splitting can create duplicate module instances of a
 * Context module across lazy-loaded chunks. When a lazy chunk (e.g.
 * LoyaltySettings.tsx) imports `useLoyaltyStatus`, it may receive a DIFFERENT
 * context object than the one the Provider rendered with, causing
 * "useLoyaltyStatus must be used within a LoyaltyStatusProvider" even though
 * the Provider is correctly mounted.
 *
 * SOLUTION: store the loyalty-enabled state in module scope (shared across all
 * importers) and expose it via `useSyncExternalStore`, which is immune to
 * context duplication. A window CustomEvent ("dracodesk:loyalty-status-changed")
 * lets any component (lazy or not) request a refresh.
 */
import { useSyncExternalStore, useCallback } from 'react';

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

// --- Module-level store (shared across all chunks) ---

type Status = {
  loyaltyEnabled: boolean | null;
  loading: boolean;
  error: string | null;
};

const STATUS_EVENT = 'dracodesk:loyalty-status-changed';

let state: Status = {
  loyaltyEnabled: null,
  loading: true,
  error: null,
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<Status>) {
  state = { ...state, ...next };
  emit();
}

let inflight: Promise<void> | null = null;

async function fetchStatus(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    const cfg = getConfig();
    const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/loyalty/enabled', { _ts: String(Date.now()) });
    setState({ loading: true, error: null });
    try {
      const res = await adminFetch(url);
      const j = await res.json();
      if (j && j.success && j.data && typeof j.data.enabled !== 'undefined') {
        setState({ loyaltyEnabled: !!j.data.enabled, loading: false, error: null });
      } else {
        // Conservative default: treat as enabled so we never hide widgets
        // unexpectedly when the endpoint fails (matches pre-change behavior).
        setState({ loyaltyEnabled: true, loading: false, error: 'failed' });
      }
    } catch {
      setState({ loyaltyEnabled: true, loading: false, error: 'network' });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// Kick off the initial fetch once on module load (shared by all chunks).
// Defer slightly so window.DracoDeskPro config (restUrl/nonce) is available.
if (typeof window !== 'undefined') {
  window.addEventListener(STATUS_EVENT, () => {
    fetchStatus();
  });
  // Use a microtask to ensure config is populated before first fetch.
  Promise.resolve().then(() => fetchStatus());
}

// --- React binding via useSyncExternalStore (immune to context duplication) ---

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): Status {
  return state;
}

export interface LoyaltyStatusHook {
  loyaltyEnabled: boolean | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useLoyaltyStatus(): LoyaltyStatusHook {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const refetch = useCallback(() => fetchStatus(), []);
  return {
    loyaltyEnabled: snapshot.loyaltyEnabled,
    loading: snapshot.loading,
    error: snapshot.error,
    refetch,
  };
}

/**
 * Request a refresh of the loyalty status from any context (lazy chunks,
 * non-React code, etc.). Dispatches a window event that triggers fetchStatus().
 */
export function refreshLoyaltyStatus() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STATUS_EVENT));
  }
}

// Backward-compat: keep the Provider export as a no-op so existing imports
// in main.tsx do not break. It simply renders children (the store is global).
import type { ReactNode } from 'react';
export function LoyaltyStatusProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}