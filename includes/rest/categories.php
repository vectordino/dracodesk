<?php
/**
 * Categories REST API endpoints
 */

if (!defined('ABSPATH')) {
  exit;
}

function dracodesk_register_admin_categories() {
  register_rest_route('dracodesk/v1', '/admin/categories', array(
    'methods' => 'GET',
    'permission_callback' => function() { return current_user_can('manage_options'); },
    'callback' => function(WP_REST_Request $req) {
      $categories = get_terms(array(
        'taxonomy' => 'product_cat',
        'hide_empty' => false,
        'orderby' => 'name',
        'order' => 'ASC'
      ));

      if (is_wp_error($categories)) {
        return new WP_REST_Response(array(
          'success' => false,
          'error' => 'failed_to_fetch_categories'
        ), 500);
      }

      $result = array();
      foreach ($categories as $cat) {
        $result[] = array(
          'id' => $cat->term_id,
          'name' => $cat->name,
          'slug' => $cat->slug,
          'count' => $cat->count
        );
      }

      return new WP_REST_Response(array(
        'success' => true,
        'data' => $result
      ), 200);
    }
  ));
}
add_action('rest_api_init', 'dracodesk_register_admin_categories');
