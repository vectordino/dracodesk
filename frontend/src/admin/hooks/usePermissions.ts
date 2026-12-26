import { useCallback } from 'react';
import { usePermissions as usePermissionsContext } from '../context/PermissionsContext';

/**
 * Convenience helpers built on top of the admin access context.
 * DracoDesk is admin-only, so every check resolves to true for the signed-in
 * administrator; the REST routes enforce `manage_options` on the server.
 */

const ADMIN_TABS = ['stats', 'customers', 'support_logs', 'orders', 'coupons', 'tickets', 'messages', 'settings'];

export function usePermissions() {
  const context = usePermissionsContext();

  const canCustomer = useCallback((action: string) => context.can(`customers.${action}`), [context]);
  const canSupport = useCallback((action: string) => context.can(`support.${action}`), [context]);
  const canOrder = useCallback((action: string) => context.can(`orders.${action}`), [context]);
  const canCoupon = useCallback((action: string) => context.can(`coupons.${action}`), [context]);
  const canTicket = useCallback((action: string) => context.can(`tickets.${action}`), [context]);
  const canMessage = useCallback((action: string) => context.can(`messages.${action}`), [context]);
  const canStats = useCallback((action: string) => context.can(`stats.${action}`), [context]);
  const canSettings = useCallback((action: string) => context.can(`settings.${action}`), [context]);

  // Ban button visibility based on customer state.
  const canShowBanButton = useCallback((isBanned: boolean) => {
    return isBanned ? context.can('customers.unban') : context.can('customers.ban');
  }, [context]);

  // IP ban button visibility.
  const canShowIpBanButton = useCallback((isBanned: boolean) => {
    return isBanned ? context.can('support.unban_ip') : context.can('support.ban_ip');
  }, [context]);

  return {
    ...context,
    canCustomer,
    canSupport,
    canOrder,
    canCoupon,
    canTicket,
    canMessage,
    canStats,
    canSettings,
    canShowBanButton,
    canShowIpBanButton,
  };
}

/**
 * Hook for tab access checking.
 */
export function useTabAccess() {
  const { canAccessTab } = usePermissions();

  return {
    canAccessTab,
    accessibleTabs: ADMIN_TABS.filter((tab) => canAccessTab(tab)),
    hasAnyTab: ADMIN_TABS.length > 0,
  };
}

/**
 * Hook for batch permission checking.
 */
export function useBatchPermissions() {
  const { can } = usePermissions();

  const checkAll = useCallback((permissions: string[]) => {
    return permissions.every(permission => can(permission));
  }, [can]);

  const checkAny = useCallback((permissions: string[]) => {
    return permissions.some(permission => can(permission));
  }, [can]);

  const getPermissionMap = useCallback((permissions: string[]) => {
    const map: Record<string, boolean> = {};
    permissions.forEach(permission => {
      map[permission] = can(permission);
    });
    return map;
  }, [can]);

  return {
    checkAll,
    checkAny,
    getPermissionMap,
  };
}
