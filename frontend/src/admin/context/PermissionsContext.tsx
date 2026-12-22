import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { t } from '../../shared/i18n';

// Permission types based on backend structure
export interface TabPermissions {
  customers: boolean;
  support: boolean;
  orders: boolean;
  coupons: boolean;
  tickets: boolean;
  messages: boolean;
  stats: boolean;
  settings: boolean;
  staff: boolean;
}

export interface CustomerPermissions {
  view: boolean;
  edit: boolean;
  ban: boolean;
  unban: boolean;
  add_note: boolean;
  view_full_profile: boolean;
  view_loyalty: boolean;
  adjust_loyalty: boolean;
  send_message: boolean;
  download_reports: boolean;
}

export interface SupportPermissions {
  view_logs: boolean;
  ban_ip: boolean;
  unban_ip: boolean;
  reply_to_form: boolean;
}

export interface OrderPermissions {
  view: boolean;
  update_status: boolean;
  cancel: boolean;
  refund: boolean;
  view_stats: boolean;
  download_reports: boolean;
}

export interface CouponPermissions {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  assign_to_customer: boolean;
}

export interface TicketPermissions {
  view: boolean;
  reply: boolean;
  update_status: boolean;
  delete: boolean;
  assign: boolean;
}

export interface MessagePermissions {
  view: boolean;
  send: boolean;
  view_all_conversations: boolean;
}

export interface StatsPermissions {
  view_customers: boolean;
  view_orders: boolean;
  view_revenue: boolean;
  view_loyalty: boolean;
  download_reports: boolean;
}

export interface SettingsPermissions {
  view: boolean;
  edit_interface: boolean;
  edit_auth: boolean;
  edit_smtp: boolean;
  edit_notifications: boolean;
  edit_loyalty: boolean;
  manage_staff: boolean;
}

export interface Permissions {
  tabs: TabPermissions;
  customers: CustomerPermissions;
  support: SupportPermissions;
  orders: OrderPermissions;
  coupons: CouponPermissions;
  tickets: TicketPermissions;
  messages: MessagePermissions;
  stats: StatsPermissions;
  settings: SettingsPermissions;
}

export interface StaffRole {
  id: number;
  name: string;
  description: string;
  permissions: Permissions;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

interface PermissionsContextType {
  permissions: Permissions | null;
  isStaff: boolean;
  isAdmin: boolean;
  role: StaffRole | null;
  loading: boolean;
  error: string | null;
  can: (permission: string) => boolean;
  canAccessTab: (tab: keyof TabPermissions) => boolean;
  refreshPermissions: () => Promise<void>;
}

const defaultPermissions: Permissions = {
  tabs: {
    customers: false,
    support: false,
    orders: false,
    coupons: false,
    tickets: false,
    messages: false,
    stats: false,
    settings: false,
    staff: false,
  },
  customers: {
    view: false,
    edit: false,
    ban: false,
    unban: false,
    add_note: false,
    view_full_profile: false,
    view_loyalty: false,
    adjust_loyalty: false,
    send_message: false,
    download_reports: false,
  },
  support: {
    view_logs: false,
    ban_ip: false,
    unban_ip: false,
    reply_to_form: false,
  },
  orders: {
    view: false,
    update_status: false,
    cancel: false,
    refund: false,
    view_stats: false,
    download_reports: false,
  },
  coupons: {
    view: false,
    create: false,
    edit: false,
    delete: false,
    assign_to_customer: false,
  },
  tickets: {
    view: false,
    reply: false,
    update_status: false,
    delete: false,
    assign: false,
  },
  messages: {
    view: false,
    send: false,
    view_all_conversations: false,
  },
  stats: {
    view_customers: false,
    view_orders: false,
    view_revenue: false,
    view_loyalty: false,
    download_reports: false,
  },
  settings: {
    view: false,
    edit_interface: false,
    edit_auth: false,
    edit_smtp: false,
    edit_notifications: false,
    edit_loyalty: false,
    manage_staff: false,
  },
};

const PermissionsContext = createContext<PermissionsContextType | undefined>(undefined);

interface PermissionsProviderProps {
  children: ReactNode;
}

export function PermissionsProvider({ children }: PermissionsProviderProps) {
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [isStaff, setIsStaff] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPermissions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const cfg = (window as any).DracoDeskPro || {};
      const base = String(cfg.restUrl || window.location.origin);
      const u = new URL(base);
      const r = 'dracodesk/v1/staff/permissions';
      if (u.searchParams.has('rest_route')) {
        const v = u.searchParams.get('rest_route') || '/';
        u.searchParams.set('rest_route', (v.endsWith('/') ? v : v + '/') + r);
      } else {
        const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/';
        u.pathname = path + r;
      }
      const permissionsUrl = u.toString();

      const response = await fetch(permissionsUrl, {
        headers: {
          'X-WP-Nonce': cfg.nonce || '',
        },
        credentials: 'same-origin',
      });

      if (!response.ok) {
        // If 403 or not staff, set default empty permissions
        if (response.status === 403) {
          setPermissions(defaultPermissions);
          setIsStaff(false);
          setRole(null);
          setLoading(false);
          return;
        }
        throw new Error('Failed to fetch permissions');
      }

      const data = await response.json();

      if (data.success) {
        // ADMIN OVERRIDE: If user has manage_options (WP Admin), grant full permissions
        // even if not registered in staff table
        const adminFlag = data.data.is_admin === true;
        setIsAdmin(adminFlag);
        
        if (adminFlag) {
          // Create full permissions object with all permissions set to true
          const fullPerms: Permissions = {
            tabs: {
              customers: true, support: true, orders: true, coupons: true,
              tickets: true, messages: true, stats: true, settings: true, staff: true,
            },
            customers: {
              view: true, edit: true, ban: true, unban: true, add_note: true,
              view_full_profile: true, view_loyalty: true, adjust_loyalty: true,
              send_message: true, download_reports: true,
            },
            support: { view_logs: true, ban_ip: true, unban_ip: true, reply_to_form: true },
            orders: { view: true, update_status: true, cancel: true, refund: true, view_stats: true, download_reports: true },
            coupons: { view: true, create: true, edit: true, delete: true, assign_to_customer: true },
            tickets: { view: true, reply: true, update_status: true, delete: true, assign: true },
            messages: { view: true, send: true, view_all_conversations: true },
            stats: { view_customers: true, view_orders: true, view_revenue: true, view_loyalty: true, download_reports: true },
            settings: {
              view: true, edit_interface: true, edit_auth: true, edit_smtp: true,
              edit_notifications: true, edit_loyalty: true, manage_staff: true,
            },
          };
          setPermissions(fullPerms);
          setIsStaff(true);
          setRole({
            id: 0,
            name: 'Administrator',
            description: t('admin.permissions.admin_role_description', 'WordPress Administrator with full access'),
            permissions: fullPerms,
            is_system: true,
            created_at: '',
            updated_at: '',
          });
        } else {
          setPermissions(data.data.permissions || defaultPermissions);
          setIsStaff(data.data.is_staff || false);
          setRole(data.data.role || null);
        }
      } else {
        setPermissions(defaultPermissions);
        setIsStaff(false);
        setRole(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.unknown_error', 'Unknown error'));
      setPermissions(defaultPermissions);
      setIsStaff(false);
      setRole(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  // Check if user has a specific permission (dot notation: 'customers.ban')
  const can = useCallback((permission: string): boolean => {
    if (!permissions) return false;

    const parts = permission.split('.');

    if (parts.length === 1) {
      return !!permissions[parts[0] as keyof Permissions];
    }

    if (parts.length === 2) {
      const [section, action] = parts;
      const sectionPerms = permissions[section as keyof Permissions] as unknown as Record<string, boolean>;
      if (!sectionPerms) return false;
      return !!sectionPerms[action];
    }

    return false;
  }, [permissions]);

  // Check if user can access a specific tab
  const canAccessTab = useCallback((tab: keyof TabPermissions): boolean => {
    return permissions?.tabs[tab] || false;
  }, [permissions]);

  const value: PermissionsContextType = {
    permissions: permissions || defaultPermissions,
    isStaff,
    isAdmin,
    role,
    loading,
    error,
    can,
    canAccessTab,
    refreshPermissions: fetchPermissions,
  };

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
