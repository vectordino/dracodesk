<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Small, free-side bridge for the staff system.
 *
 * The staff feature itself (roles, assignments, audit, shifts, admin UI) lives
 * in the paid add-on. The free core keeps only the answers its own routes need
 * while the feature is absent:
 *   - the module state (always locked without the add-on),
 *   - the permission mantle around `dracodesk_has_permission()`,
 *   - the "no shift required" gate used by tickets and admin actions,
 *   - an activity-log seam that does nothing without the add-on.
 *
 * Nothing here stores roles, reads the staff tables, or renders a staff screen.
 * When the add-on is present and the module is enabled, its bridge answers the
 * filters below; otherwise the free plugin behaves exactly like a site without
 * a staff system.
 */

/**
 * True only while the staff module (roles/shifts) is unlocked.
 */
function dracodesk_staff_module_active() {
    if (!function_exists('dracodesk_core_module_guard')) {
        return false;
    }
    return (bool) dracodesk_core_module_guard('staff_roles');
}

/**
 * Free fallback for the staff identity reader. The paid bridge answers the
 * filter while its module is enabled.
 *
 * @param int $wp_user_id
 * @return bool
 */
function dracodesk_is_staff($wp_user_id) {
    $wp_user_id = (int) $wp_user_id;
    if ($wp_user_id <= 0) {
        return false;
    }
    return (bool) apply_filters('dracodesk_staff_is_staff', false, $wp_user_id);
}

/**
 * Free fallback for the staff role reader. The paid bridge answers the filter
 * while its module is enabled.
 *
 * @param int $wp_user_id
 * @return object|null
 */
function dracodesk_get_staff_role($wp_user_id) {
    $wp_user_id = (int) $wp_user_id;
    if ($wp_user_id <= 0) {
        return null;
    }
    $role = apply_filters('dracodesk_staff_role', null, $wp_user_id);
    return is_object($role) ? $role : null;
}

/**
 * The error payload free ticket/admin routes return when a shift is required.
 * Kept free because the routes that return it are free.
 *
 * @return array
 */
function dracodesk_get_shift_required_error() {
    return array(
        'success' => false,
        'error' => 'no_active_shift',
        'message' => __('You must start your work shift before performing this action. Please start your shift first.', 'dracodesk'),
        'code' => 'SHIFT_REQUIRED',
    );
}

/**
 * Free-side shift gate. With no staff system there is no shift requirement, so
 * the default answer is "allowed". The paid bridge returns the real state while
 * `staff_shifts` is enabled.
 *
 * @param int|null $user_id
 * @return bool
 */
function dracodesk_staff_has_active_shift($user_id = null) {
    $user_id = $user_id ? (int) $user_id : (int) get_current_user_id();
    if ($user_id <= 0) {
        return false;
    }
    if (!dracodesk_staff_module_active()) {
        return true;
    }
    return (bool) apply_filters('dracodesk_staff_has_active_shift', true, $user_id);
}

/**
 * Free-side activity seam. The paid staff module records the row; without it
 * the call is a silent no-op (the same behaviour the free plugin had when the
 * activity table was missing).
 *
 * @param int         $user_id
 * @param string      $action_type
 * @param string|null $entity_type
 * @param int|null    $entity_id
 * @param string      $description
 * @param array|null  $metadata
 * @return void
 */
function dracodesk_log_staff_activity($user_id, $action_type, $entity_type = null, $entity_id = null, $description = '', $metadata = null) {
    do_action('dracodesk_staff_activity_log', $user_id, $action_type, $entity_type, $entity_id, $description, $metadata);
}
