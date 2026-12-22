<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_register_admin_auth_settings_rest(){
  register_rest_route('dracodesk/v1','/admin/auth/settings',array(
    'methods'=>'GET',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_auth'); },
    'callback'=>function(WP_REST_Request $req){
      $st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
      return new WP_REST_Response(array('success'=>true,'data'=>$st),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/auth/settings',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_auth'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $body = $req->get_json_params();
      $next = function_exists('dracodesk_auth_update_settings') ? dracodesk_auth_update_settings(is_array($body)?$body:array()) : array();
      return new WP_REST_Response(array('success'=>true,'data'=>$next),200);
    }
  ));

  register_rest_route('dracodesk/v1','/auth/settings',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
      // Only the keys the customer-facing form actually renders. The full row
      // also carries the merchant's support address and internal lock flags;
      // they have no business in a public payload.
      $public_keys = array(
        'registration_method',
        'signup_phone_required',
        'signup_name_required',
        'enable_email_login',
        'complaint_enabled',
        'forgot_password_code_type',
        'forgot_password_code_length',
        'consent_enabled',
        'consent_type',
        'consent_policy_type',
        'consent_terms_url',
        'consent_privacy_url',
        'consent_agreement_text',
      );
      $out = array();
      if (is_array($st)){
        foreach ($public_keys as $k){
          if (array_key_exists($k, $st)) $out[$k] = $st[$k];
        }
      }
      $resp = new WP_REST_Response(array('success'=>true,'data'=>$out),200);
      if (function_exists('nocache_headers')) nocache_headers();
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));

  // Fresh form nonces on demand. A cached login page (or a tab left open past
  // the 12-24h nonce lifetime) otherwise fails every submit with
  // `invalid_nonce`; the auth UI calls this immediately before submitting.
  register_rest_route('dracodesk/v1','/auth/nonces',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_is_same_origin') && !dracodesk_rest_is_same_origin(true)){
        return new WP_REST_Response(array('success'=>false,'error'=>'forbidden_origin'),403);
      }
      $resp = new WP_REST_Response(array('success'=>true,'data'=>array(
        'wp_rest' => wp_create_nonce('wp_rest'),
        'login' => function_exists('dracodesk_create_nonce') ? dracodesk_create_nonce('login') : '',
        'register' => function_exists('dracodesk_create_nonce') ? dracodesk_create_nonce('register') : '',
        'forgot_password_request' => function_exists('dracodesk_create_nonce') ? dracodesk_create_nonce('forgot_password_request') : '',
        'forgot_password_verify' => function_exists('dracodesk_create_nonce') ? dracodesk_create_nonce('forgot_password_verify') : '',
        'forgot_password_reset' => function_exists('dracodesk_create_nonce') ? dracodesk_create_nonce('forgot_password_reset') : '',
      )),200);
      if (function_exists('nocache_headers')) nocache_headers();
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_auth_settings_rest');
