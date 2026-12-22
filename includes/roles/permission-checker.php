<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Permission checker — the free-side authorization mantle.
 *
 * The staff roles engine (role tables, assignments, audit) lives in the paid
 * add-on. This file keeps only the checks every free REST route needs:
 *   - WordPress administrators always pass,
 *   - non-admins are decided by the paid bridge through one filter,
 *   - no role rows are read or written here.
 *
 * With no add-on the filter is silent, so the free plugin behaves exactly like
 * a site without a staff system: administrators have full access and nobody
 * else has staff permissions.
 */

/**
 * Full permission map for a WordPress administrator.
 *
 * Mirrors the role template used by the (paid) staff manager so the admin UI
 * receives the same shape whether or not the add-on is present.
 *
 * @return array
 */
function dracodesk_admin_permissions_payload() {
    $true_section = static function ($keys) {
        $out = array();
        foreach ($keys as $key) {
            $out[$key] = true;
        }
        return $out;
    };

    return array(
        'tabs' => $true_section(array(
            'customers', 'support', 'orders', 'coupons', 'tickets', 'messages', 'stats', 'settings', 'staff',
        )),
        'customers' => $true_section(array(
            'view', 'edit', 'ban', 'unban', 'add_note', 'view_full_profile', 'view_loyalty',
            'adjust_loyalty', 'send_message', 'download_reports',
        )),
        'support' => $true_section(array(
            'view_logs', 'ban_ip', 'unban_ip', 'reply_to_form',
        )),
        'orders' => $true_section(array(
            'view', 'update_status', 'cancel', 'refund', 'view_stats', 'download_reports',
        )),
        'coupons' => $true_section(array(
            'view', 'create', 'edit', 'delete', 'assign_to_customer',
        )),
        'tickets' => $true_section(array(
            'view', 'reply', 'update_status', 'delete', 'assign',
        )),
        'messages' => $true_section(array(
            'view', 'send', 'view_all_conversations',
        )),
        'stats' => $true_section(array(
            'view_customers', 'view_orders', 'view_revenue', 'view_loyalty', 'download_reports',
        )),
        'settings' => $true_section(array(
            'view', 'edit_interface', 'edit_auth', 'edit_smtp', 'edit_notifications', 'edit_loyalty', 'manage_staff',
        )),
    );
}

/**
 * Check if current user has a specific permission.
 *
 * @param string $permission Permission string (e.g., 'customers.ban').
 * @return bool
 */
function dracodesk_has_permission($permission) {
    $user_id = get_current_user_id();
    if (!$user_id) {
        return false;
    }

    if (is_super_admin($user_id) || current_user_can('manage_options')) {
        return true;
    }

    return (bool) apply_filters('dracodesk_staff_permission', false, (string) $permission, (int) $user_id);
}

/**
 * Check a permission for a specific user.
 *
 * @param int    $user_id
 * @param string $permission
 * @return bool
 */
function dracodesk_user_has_permission($user_id, $permission) {
    $user_id = (int) $user_id;
    if ($user_id <= 0) {
        return false;
    }

    if (is_super_admin($user_id)) {
        return true;
    }

    $user = get_user_by('id', $user_id);
    if (!$user) {
        return false;
    }

    if (user_can($user, 'manage_options')) {
        return true;
    }

    return (bool) apply_filters('dracodesk_staff_user_permission', false, (string) $permission, $user_id);
}

/**
 * Check permission in a permissions array (dot notation).
 *
 * @param string $permission
 * @param array  $permissions
 * @return bool
 */
function dracodesk_check_permission_in_array($permission, $permissions) {
    $parts = explode('.', (string) $permission);

    if (count($parts) === 1) {
        if (isset($permissions[$parts[0]])) {
            return filter_var($permissions[$parts[0]], FILTER_VALIDATE_BOOLEAN);
        }
        return false;
    }

    if (count($parts) === 2) {
        $section = $parts[0];
        $action = $parts[1];

        if (isset($permissions[$section][$action])) {
            return filter_var($permissions[$section][$action], FILTER_VALIDATE_BOOLEAN);
        }

        if (isset($permissions[$section]['*'])) {
            return filter_var($permissions[$section]['*'], FILTER_VALIDATE_BOOLEAN);
        }

        return false;
    }

    return false;
}

/**
 * @param string   $tab
 * @param int|null $user_id
 * @return bool
 */
function dracodesk_can_access_tab($tab, $user_id = null) {
    if ($user_id === null) {
        return dracodesk_has_permission("tabs.{$tab}");
    }
    return dracodesk_user_has_permission($user_id, "tabs.{$tab}");
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_customer_action($action, $user_id = null) {
    $permission = "customers.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_support_action($action, $user_id = null) {
    $permission = "support.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_order_action($action, $user_id = null) {
    $permission = "orders.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_coupon_action($action, $user_id = null) {
    $permission = "coupons.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_ticket_action($action, $user_id = null) {
    $permission = "tickets.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_message_action($action, $user_id = null) {
    $permission = "messages.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_stats_action($action, $user_id = null) {
    $permission = "stats.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param string $action @param int|null $user_id @return bool */
function dracodesk_can_settings_action($action, $user_id = null) {
    $permission = "settings.{$action}";
    if ($user_id === null) {
        return dracodesk_has_permission($permission);
    }
    return dracodesk_user_has_permission($user_id, $permission);
}

/** @param int|null $user_id @return bool */
function dracodesk_can_manage_staff($user_id = null) {
    return dracodesk_can_settings_action('manage_staff', $user_id);
}

/**
 * Get all permissions for the current user.
 *
 * @return array
 */
function dracodesk_get_current_user_permissions() {
    $user_id = get_current_user_id();
    if (!$user_id) {
        return array();
    }

    if (is_super_admin($user_id) || current_user_can('manage_options')) {
        return dracodesk_admin_permissions_payload();
    }

    $permissions = apply_filters('dracodesk_staff_current_permissions', array(), (int) $user_id);
    return is_array($permissions) ? $permissions : array();
}

/**
 * @param string $required_permission
 * @return callable
 */
function dracodesk_require_permission($required_permission) {
    return function () use ($required_permission) {
        return dracodesk_has_permission($required_permission);
    };
}

/**
 * @param array $permissions
 * @return callable
 */
function dracodesk_require_any_permission($permissions) {
    return function () use ($permissions) {
        foreach ($permissions as $permission) {
            if (dracodesk_has_permission($permission)) {
                return true;
            }
        }
        return false;
    };
}

/**
 * @param array $permissions
 * @return callable
 */
function dracodesk_require_all_permissions($permissions) {
    return function () use ($permissions) {
        foreach ($permissions as $permission) {
            if (!dracodesk_has_permission($permission)) {
                return false;
            }
        }
        return true;
    };
}

/**
 * REST permission callback factory.
 *
 * @param string $required_permission
 * @return callable
 */
function dracodesk_rest_permission_check($required_permission) {
    return function () use ($required_permission) {
        $user_id = get_current_user_id();

        if (is_super_admin($user_id) || current_user_can('manage_options')) {
            return true;
        }

        return dracodesk_has_permission($required_permission);
    };
}

/**
 * Boolean form for use inside a permission_callback closure.
 *
 * @param string $required_permission
 * @return bool
 */
function dracodesk_rest_permission_allows($required_permission) {
    $check = dracodesk_rest_permission_check($required_permission);
    return (bool) $check();
}

/**
 * Admin endpoint check: WordPress admin, or a staff user with any permissions
 * when the paid bridge grants one.
 *
 * @return bool
 */
function dracodesk_admin_permission_check() {
    if (current_user_can('manage_options')) {
        return true;
    }

    $role = dracodesk_get_staff_role(get_current_user_id());
    if ($role && !empty($role->permissions)) {
        return true;
    }

    return false;
}

/**
 * Strict admin check.
 *
 * @return bool
 */
function dracodesk_strict_admin_permission_check() {
    return current_user_can('manage_options');
}

/**
 * Whether a paid/feature module is available to the current request.
 *
 * This is a business gate, not a user-permission gate: it must be checked inside
 * the route callback after the permission callback has authorised the user.
 *
 * @param string $module Module id.
 * @return bool
 */
function dracodesk_rest_module_allows($module) {
    return !function_exists('dracodesk_core_module_guard') || dracodesk_core_module_guard((string) $module);
}

/**
 * Standard JSON response for a route whose module is locked.
 *
 * Never return this from a permission_callback: WordPress treats any non-false,
 * non-WP_Error value as permission granted.
 *
 * @return WP_REST_Response
 */
function dracodesk_rest_module_locked_response() {
    return new WP_REST_Response(array('success' => false, 'error' => 'module_locked'), 403);
}
