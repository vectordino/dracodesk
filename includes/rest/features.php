<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Feature flags endpoint.
 *
 * Read-only, permission-free by design (__return_true), serves both the admin
 * and the customer UI, and knows nothing about licensing — it only reports the
 * provider-registry state via dracodesk_core_feature_flags().
 */

function dracodesk_register_features_rest(){
  // Feature flags for frontend gating — read-only, safe for both admin and customer UI
  register_rest_route('dracodesk/v1', '/features', array(
    'methods' => 'GET',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();
      $resp = new WP_REST_Response(array(
        'success' => true,
        'data' => $flags,
      ), 200);
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));
}
add_action('rest_api_init', 'dracodesk_register_features_rest');
