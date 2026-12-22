<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Free-side permissions endpoint.
 *
 * The admin shell asks for the current user's permission map on every load.
 * The free answer is intentionally small: WordPress administrators get the
 * full map, everyone else gets an empty map unless the paid staff bridge
 * answers the filter. Role CRUD, permission checks and definitions belong to
 * the paid staff system, not here.
 */

add_action('rest_api_init', 'dracodesk_staff_permissions_register_routes');

function dracodesk_staff_permissions_register_routes() {
    register_rest_route('dracodesk/v1', '/staff/permissions', array(
        array(
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => 'dracodesk_rest_get_current_permissions',
            'permission_callback' => 'dracodesk_admin_permission_check',
        ),
    ));
}

/**
 * GET /staff/permissions — current user's permission map.
 *
 * @return WP_REST_Response
 */
function dracodesk_rest_get_current_permissions() {
    $user_id = get_current_user_id();
    $is_admin = current_user_can('manage_options');

    return new WP_REST_Response(array(
        'success' => true,
        'data'    => array(
            'user_id'     => $user_id,
            'is_staff'    => dracodesk_is_staff($user_id),
            'is_admin'    => $is_admin,
            'role'        => dracodesk_get_staff_role($user_id),
            'permissions' => dracodesk_get_current_user_permissions(),
        ),
    ), 200);
}
