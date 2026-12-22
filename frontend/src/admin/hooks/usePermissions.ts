import { useCallback } from 'react';
import { usePermissions as usePermissionsContext } from '../context/PermissionsContext';

/**
 * Enhanced hook for permission checking with convenience methods
 * Built on top of PermissionsContext
 */

export function usePermissions() {
  const context = usePermissionsContext();

  // Convenience methods for customer actions
  const canCustomer = useCallback((action: string) => {
    return context.can(`customers.${action}`);
  }, [context]);

  // Convenience methods for support actions
  const canSupport = useCallback((action: string) => {
    return context.can(`support.${action}`);
  }, [context]);

  // Convenience methods for order actions
  const canOrder = useCallback((action: string) => {
    return context.can(`orders.${action}`);
  }, [context]);

  // Convenience methods for coupon actions
  const canCoupon = useCallback((action: string) => {
    return context.can(`coupons.${action}`);
  }, [context]);

  // Convenience methods for ticket actions
  const canTicket = useCallback((action: string) => {
    return context.can(`tickets.${action}`);
  }, [context]);

  // Convenience methods for message actions
  const canMessage = useCallback((action: string) => {
    return context.can(`messages.${action}`);
  }, [context]);

  // Convenience methods for stats actions
  const canStats = useCallback((action: string) => {
    return context.can(`stats.${action}`);
  }, [context]);

  // Convenience methods for settings actions
  const canSettings = useCallback((action: string) => {
    return context.can(`settings.${action}`);
  }, [context]);

  // Check if user can manage staff
  const canManageStaff = useCallback(() => {
    return context.can('settings.manage_staff');
  }, [context]);

  // Check ban button visibility based on customer state and permissions
  const canShowBanButton = useCallback((isBanned: boolean) => {
    if (isBanned) {
      // If customer is banned, only show unban button if user has unban permission
      return context.can('customers.unban');
    } else {
      // If customer is not banned, only show ban button if user has ban permission
      return context.can('customers.ban');
    }
  }, [context]);

  // Check IP ban button visibility
  const canShowIpBanButton = useCallback((isBanned: boolean) => {
    if (isBanned) {
      return context.can('support.unban_ip');
    } else {
      return context.can('support.ban_ip');
    }
  }, [context]);

  return {
    ...context,
    // Convenience methods
    canCustomer,
    canSupport,
    canOrder,
    canCoupon,
    canTicket,
    canMessage,
    canStats,
    canSettings,
    canManageStaff,
    canShowBanButton,
    canShowIpBanButton,
  };
}

/**
 * Hook specifically for checking if current user can access staff management
 */
export function useStaffManager() {
  const { canManageStaff, isStaff, loading } = usePermissions();

  return {
    canManageStaff,
    isStaff,
    loading,
    isStaffManager: canManageStaff(),
  };
}

/**
 * Hook for tab access checking
 */
export function useTabAccess() {
  const { canAccessTab, permissions } = usePermissions();

  const accessibleTabs = Object.entries(permissions?.tabs || {})
    .filter(([, enabled]) => enabled)
    .map(([tab]) => tab);

  return {
    canAccessTab,
    accessibleTabs,
    hasAnyTab: accessibleTabs.length > 0,
  };
}

/**
 * Hook for batch permission checking
 * Useful when you need to check multiple permissions at once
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
