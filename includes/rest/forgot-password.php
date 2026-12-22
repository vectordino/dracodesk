<?php
if (!defined('ABSPATH')) { exit; }

// Include WordPress authentication helpers
require_once __DIR__ . '/wp-auth-helpers.php';

function dracodesk_register_forgot_password_routes(){
  register_rest_route('dracodesk/v1', '/forgot-password/request', array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => 'dracodesk_handle_forgot_password_request',
  ));

  register_rest_route('dracodesk/v1', '/forgot-password/verify', array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => 'dracodesk_handle_forgot_password_verify',
  ));

  register_rest_route('dracodesk/v1', '/forgot-password/reset', array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => 'dracodesk_handle_forgot_password_reset',
  ));
}
add_action('rest_api_init', 'dracodesk_register_forgot_password_routes');

function dracodesk_handle_forgot_password_request(WP_REST_Request $req){
  $started = microtime(true);
  global $wpdb;
  $body = $req->get_json_params();
  if (!is_array($body)) $body = array();

  $nonce = isset($body['n']) ? sanitize_text_field((string)$body['n']) : '';
  if (!function_exists('dracodesk_verify_nonce') || !dracodesk_verify_nonce($nonce, 'forgot_password_request')){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
  }

  // Password reset is email-only.
  //
  // The old phone branch wrote a reset row but delivered the code to nobody,
  // so it was removed instead of being kept as a dead path.
  $email = isset($body['email']) ? dracodesk_password_reset_normalize_email($body['email']) : '';

  if (empty($email) || !is_email($email)) {
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_identity'), 400);
  }

  // Neutral answer for every caller: found or not, `success` with the same
  // notice. Enumeration stays closed.
  $identity = $email;
  $customer = null;
  $wp_user = null;
  $p = dracodesk_table_prefix();

  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown');
  $rl = dracodesk_password_reset_can_request($identity, $ip);
  if (is_array($rl) && empty($rl['allowed'])){
    $out = array('success' => false, 'error' => isset($rl['reason']) ? (string)$rl['reason'] : 'rate_limited');
    if (!empty($rl['retry_after'])) $out['retry_after'] = (int)$rl['retry_after'];
    return new WP_REST_Response($out, 429);
  }

  // Find customer by email (after the limiter, so a blocked caller cannot use
  // this endpoint to create mirror rows).
  $customer = $wpdb->get_row($wpdb->prepare(
    "SELECT id, name, wp_user_id FROM %i WHERE email = %s LIMIT 1", $p . 'customers',
    $email
  ), ARRAY_A);
  if (!$customer) {
    // A WordPress/WooCommerce account can predate DracoDesk. Mirror it so the
    // owner can actually recover the account (the reset is applied to the
    // customer row and the linked WP user).
    $wp_user = get_user_by('email', $email);
    if ($wp_user && function_exists('dracodesk_ensure_customer_for_wp_user')){
      $ensured = dracodesk_ensure_customer_for_wp_user($wp_user);
      if (!empty($ensured['customer_id'])){
        $customer = $wpdb->get_row($wpdb->prepare(
          "SELECT id, name, wp_user_id FROM %i WHERE id = %d LIMIT 1", $p . 'customers',
          (int)$ensured['customer_id']
        ), ARRAY_A);
      }
    }
  }

  dracodesk_password_reset_cleanup();
  $config = dracodesk_password_reset_get_config();

  // Only a real account gets a code. Sending to an arbitrary address turned
  // this endpoint into an email-bombing relay and trained recipients to expect
  // reset mail they never asked for. The response stays neutral either way, so
  // no enumeration signal is added.
  if ($customer){
    $code = dracodesk_password_reset_generate_code($config['code_type'], $config['code_length']);

    // The delivery target is always the real, requested email address.
    $target_email = $email;

    $stored = dracodesk_password_reset_store_code($customer, $target_email, $code, $config, $ip);
    if ($stored) {
      dracodesk_password_reset_send_email($target_email, $code, (int)$config['expiry_minutes'], isset($customer['name']) ? (string)$customer['name'] : '');
    }
  }

  dracodesk_password_reset_sleep_floor($started, 1400);

  return new WP_REST_Response(array(
    'success' => true,
    'message' => dracodesk_password_reset_neutral_notice(),
    'data' => array(
      'code_type' => $config['code_type'],
      'code_length' => (int)$config['code_length'],
      'expires_minutes' => (int)$config['expiry_minutes'],
    ),
  ), 200);
}

function dracodesk_handle_forgot_password_verify(WP_REST_Request $req){
  $started = microtime(true);
  $body = $req->get_json_params();
  if (!is_array($body)) $body = array();

  $nonce = isset($body['n']) ? sanitize_text_field((string)$body['n']) : '';
  if (!function_exists('dracodesk_verify_nonce') || !dracodesk_verify_nonce($nonce, 'forgot_password_verify')){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
  }

  $email = isset($body['email']) ? dracodesk_password_reset_normalize_email($body['email']) : '';
  $code = isset($body['code']) ? (string)$body['code'] : '';
  if ($email === '' || !is_email($email)){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_email'), 400);
  }

  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash((string)$_SERVER['REMOTE_ADDR'])) : 'unknown');
  $rl = dracodesk_password_reset_can_verify($email, $ip);
  if (is_array($rl) && empty($rl['allowed'])){
    $out = array('success' => false, 'error' => isset($rl['reason']) ? (string)$rl['reason'] : 'rate_limited');
    if (!empty($rl['retry_after'])) $out['retry_after'] = (int)$rl['retry_after'];
    return new WP_REST_Response($out, 429);
  }

  dracodesk_password_reset_cleanup();
  $verified = dracodesk_password_reset_verify_code($email, $code);
  dracodesk_password_reset_sleep_floor($started, 650);

  if (empty($verified['success'])){
    return new WP_REST_Response(array('success' => false, 'error' => isset($verified['error']) ? (string)$verified['error'] : 'invalid_or_expired_code'), 400);
  }

  return new WP_REST_Response(array(
    'success' => true,
    'reset_token' => (string)$verified['reset_token'],
  ), 200);
}

function dracodesk_handle_forgot_password_reset(WP_REST_Request $req){
  $started = microtime(true);
  $body = $req->get_json_params();
  if (!is_array($body)) $body = array();

  $nonce = isset($body['n']) ? sanitize_text_field((string)$body['n']) : '';
  if (!function_exists('dracodesk_verify_nonce') || !dracodesk_verify_nonce($nonce, 'forgot_password_reset')){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
  }

  $email = isset($body['email']) ? dracodesk_password_reset_normalize_email($body['email']) : '';
  $reset_token = isset($body['reset_token']) ? sanitize_text_field((string)$body['reset_token']) : '';
  $password = isset($body['password']) ? (string)$body['password'] : '';

  if ($email === '' || !is_email($email)){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_email'), 400);
  }
  if ($reset_token === ''){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_reset_session'), 400);
  }
  if ($password === ''){
    return new WP_REST_Response(array('success' => false, 'error' => 'missing_password'), 400);
  }

  $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
  $pw_err = '';
  if (function_exists('dracodesk_interface_password_ok') && !dracodesk_interface_password_ok($password, $iface, $pw_err)){
    return new WP_REST_Response(array('success' => false, 'error' => ($pw_err ?: 'weak_password')), 400);
  }

  dracodesk_password_reset_cleanup();
  $result = dracodesk_password_reset_apply_new_password($email, $reset_token, $password);

  dracodesk_password_reset_sleep_floor($started, 700);

  if (empty($result['success'])){
    return new WP_REST_Response(array('success' => false, 'error' => isset($result['error']) ? (string)$result['error'] : 'update_failed'), 400);
  }

  return new WP_REST_Response(array('success' => true), 200);
}
