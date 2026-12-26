import React, { createContext, useContext, useCallback, useMemo, type ReactNode } from 'react';

/**
 * Admin access context.
 *
 * DracoDesk is a single-administrator product: the admin screen is registered
 * with `manage_options` and every `/admin/*` REST route requires the same
 * capability. The shell therefore runs with full access and has no per-user
 * permission map to fetch. The context keeps the `can()` / `canAccessTab()`
 * helpers so components and add-on tabs share one stable API.
 */
interface PermissionsContextType {
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
  can: (permission: string) => boolean;
  canAccessTab: (tab: string) => boolean;
  refreshPermissions: () => Promise<void>;
}

const PermissionsContext = createContext<PermissionsContextType | undefined>(undefined);

interface PermissionsProviderProps {
  children: ReactNode;
}

export function PermissionsProvider({ children }: PermissionsProviderProps) {
  const can = useCallback((_permission: string): boolean => true, []);
  const canAccessTab = useCallback((_tab: string): boolean => true, []);
  const refreshPermissions = useCallback(async (): Promise<void> => {}, []);

  const value = useMemo<PermissionsContextType>(() => ({
    isAdmin: true,
    loading: false,
    error: null,
    can,
    canAccessTab,
    refreshPermissions,
  }), [can, canAccessTab, refreshPermissions]);

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissions() {
  const context = useContext(PermissionsContext);
  if (context === undefined) {
    throw new Error('usePermissions must be used within a PermissionsProvider');
  }
  return context;
}
