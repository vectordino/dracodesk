<?php
if (!defined('ABSPATH')) { exit; }

// Include WordPress authentication helpers
require_once __DIR__ . '/wp-auth-helpers.php';

function dracodesk_register_routes(){
  register_rest_route('dracodesk/v1','/register',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>'dracodesk_handle_register'
  ));
}
add_action('rest_api_init','dracodesk_register_routes');
function dracodesk_handle_register(WP_REST_Request $req){
  global $wpdb;
  $body = $req->get_json_params();

  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown');
  $ua = isset($_SERVER['HTTP_USER_AGENT']) ? sanitize_text_field(wp_unslash((string)$_SERVER['HTTP_USER_AGENT'])) : '';
  $ip_key = ($ip === 'unknown' && $ua !== '') ? ('ua_'.md5($ua)) : (string)$ip;
  $rl_id = md5(strtolower($ip_key));

  $n = sanitize_text_field(dracodesk_input_string(isset($body['n']) ? $body['n'] : ''));
  if (!function_exists('dracodesk_verify_nonce') || !dracodesk_verify_nonce($n,'register')){
    return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
  }

  if (function_exists('dracodesk_security_register_precheck')){
    $pre = dracodesk_security_register_precheck($ip);
    if (is_array($pre) && !empty($pre['blocked'])){
      $out = array('success'=>false,'error'=>isset($pre['error'])?(string)$pre['error']:'rate_limited');
      if (!empty($pre['retry_after'])) $out['retry_after'] = (int)$pre['retry_after'];
      return new WP_REST_Response($out, isset($pre['status']) ? (int)$pre['status'] : 429);
    }
  }
  if (function_exists('dracodesk_security_register_hit')){
    $hit = dracodesk_security_register_hit($ip);
    if (is_array($hit) && !empty($hit['blocked'])){
      $out = array('success'=>false,'error'=>isset($hit['error'])?(string)$hit['error']:'rate_limited');
      if (!empty($hit['retry_after'])) $out['retry_after'] = (int)$hit['retry_after'];
      return new WP_REST_Response($out, isset($hit['status']) ? (int)$hit['status'] : 429);
    }
  } else {
    $count = function_exists('dracodesk_rl_inc') ? dracodesk_rl_inc('register',$rl_id,30) : 1;
    if ($count>30){
      return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited'),429);
    }
  }

  $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
  $rc_error = '';
  $rc_token = sanitize_text_field(dracodesk_input_string(isset($body['recaptcha_token']) ? $body['recaptcha_token'] : ''));
  if (function_exists('dracodesk_interface_verify_recaptcha')){
    $ok_rc = dracodesk_interface_verify_recaptcha($rc_token, $iface, 'signup', $ip, $rc_error);
    if (!$ok_rc){
      return new WP_REST_Response(array('success'=>false,'error'=>($rc_error ?: 'recaptcha_failed')),403);
    }
  }
  $name = sanitize_text_field(dracodesk_input_string(isset($body['name']) ? $body['name'] : ''));
  $email_raw = dracodesk_input_string(isset($body['email']) ? $body['email'] : '');
  $email = $email_raw !== '' ? sanitize_email($email_raw) : '';
  $phone = sanitize_text_field(dracodesk_input_string(isset($body['phone']) ? $body['phone'] : ''));
  $phone = trim((string)$phone);
  if ($phone !== '' && strpos($phone,'00') === 0){
    $phone = '+'.substr($phone, 2);
  }
  $password = dracodesk_input_string(isset($body['password']) ? $body['password'] : '', false);
  $locale = get_locale();
  if ($email==='') $email = null;
  if ($phone==='') $phone = null;

  $auth_st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  $rm = isset($auth_st['registration_method']) ? (string)$auth_st['registration_method'] : 'email';
  if (!in_array($rm, array('email','both'), true)) $rm = 'email';
  // البريد الإلكتروني إجباري دائماً
  $req_email = 1;
  $req_phone = isset($auth_st['signup_phone_required']) ? ((int)$auth_st['signup_phone_required'] ? 1 : 0) : 0;
  $name_field_enabled = isset($iface['name_field_enabled']) ? ((int)$iface['name_field_enabled'] ? 1 : 0) : 1;
  $req_name = $name_field_enabled && isset($auth_st['signup_name_required']) ? ((int)$auth_st['signup_name_required'] ? 1 : 0) : 0;

  // Consent: one shared rule for every published mode, so a type this code has
  // never heard of cannot walk past a check that only knows two names.
  $consent_accepted = (isset($body['consent_accepted']) && is_scalar($body['consent_accepted'])) ? (int)$body['consent_accepted'] : 0;
  if (function_exists('dracodesk_consent_registration_error')){
    $consent_error = (string)dracodesk_consent_registration_error($auth_st, $consent_accepted);
  } else {
    $consent_enabled = isset($auth_st['consent_enabled']) ? (int)$auth_st['consent_enabled'] : 0;
    $consent_type = isset($auth_st['consent_type']) ? (string)$auth_st['consent_type'] : 'implicit';
    $consent_error = ($consent_enabled && $consent_type !== 'implicit' && !$consent_accepted) ? 'consent_required' : '';
  }
  if ($consent_error !== ''){
    return new WP_REST_Response(array('success'=>false,'error'=>$consent_error),400);
  }

  if ($rm === 'email'){
    $req_phone = 0;
    $phone = null;
  }

  if ($req_name && trim((string)$name) === ''){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_name'),400);
  }

  // البريد إجباري دائماً
  if (!$email){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_email'),400);
  }
  if ($req_phone && !$phone){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_phone'),400);
  }

  // phone_auth: gate FIRST, validate SECOND.
  //
  // The `phone_auth` guard must run before `dracodesk_interface_phone_ok()`,
  // so callers without the capability never reach the format check. A gate that
  // is evaluated after the work it protects is not a gate.
  if (!empty($phone) && (!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth'))){
    return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
  }

  if ($phone){
    // The free format rule (country mode, allowed dial codes, length and prefix
    // policy) is free and stays here. The CANONICAL form is a paid decision:
    // the number library that produces E.164 moved to the add-on, so the free
    // core asks for the stored value instead of computing it. Silence is a
    // refusal, never a pass -- see `dracodesk_phone_decision()` in
    // dracodesk-pro/includes/features/phone-auth.php.
    $ph_err = '';
    if (function_exists('dracodesk_interface_phone_ok') && !dracodesk_interface_phone_ok($phone, $iface, $ph_err)){
      return new WP_REST_Response(array('success'=>false,'error'=>($ph_err ?: 'invalid_phone')),400);
    }
    $canonical = apply_filters('dracodesk_phone_decision', null, $phone, 'register');
    if (!is_array($canonical) || empty($canonical['ok'])){
      $err = (is_array($canonical) && !empty($canonical['error'])) ? (string)$canonical['error'] : 'phone_auth_unavailable';
      return new WP_REST_Response(array('success'=>false,'error'=>$err), (!empty($canonical['status']) ? (int)$canonical['status'] : 400));
    }
    $phone = (string)$canonical['phone'];
  }

  $pw_err = '';
  if (!function_exists('dracodesk_interface_password_ok')){
    if (!$password || strlen($password)<6){
      return new WP_REST_Response(array('success'=>false,'error'=>'weak_password'),400);
    }
  } else {
    if (!dracodesk_interface_password_ok($password, $iface, $pw_err)){
      return new WP_REST_Response(array('success'=>false,'error'=>($pw_err ?: 'weak_password')),400);
    }
  }
  $p = dracodesk_table_prefix();
  if ($email){
    $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE email=%s LIMIT 1", $p . 'customers',$email));
    if ($exists){ return new WP_REST_Response(array('success'=>false,'error'=>'email_exists'),409); }
  }
  if ($phone){
    $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE phone=%s LIMIT 1", $p . 'customers',$phone));
    if ($exists){ return new WP_REST_Response(array('success'=>false,'error'=>'phone_exists'),409); }
  }
  // Registration is email-only by contract: `missing_email` above already refused
  // every request without one, so no fallback identity is needed here.
  $effective_email = $email;

  if (empty($effective_email)) {
    return new WP_REST_Response(array('success'=>false,'error'=>'invalid_identity'),400);
  }
  
  // Check if WordPress user already exists
  if (email_exists($effective_email) || username_exists($effective_email)) {
    return new WP_REST_Response(array('success'=>false,'error'=>'user_exists'),409);
  }
  
  // Create WordPress user FIRST (with the same password)
  // Use intelligent role: 'customer' if WooCommerce, 'subscriber' otherwise
  $wp_userdata = array(
    'user_login' => $effective_email,
    'user_email' => $effective_email,
    'user_pass'  => $password, // Use the customer's actual password
    'display_name' => $name ?: '',
    'nickname' => $name ?: '',
    'role' => dracodesk_get_customer_role()
  );
  
  $wp_user_id = wp_insert_user($wp_userdata);
  
  if (is_wp_error($wp_user_id)) {
    return new WP_REST_Response(array('success'=>false,'error'=>'wp_user_create_failed','message'=>$wp_user_id->get_error_message()),500);
  }
  
  // Add WordPress user meta
  update_user_meta($wp_user_id, 'dracodesk_phone', $phone);
  if (!empty($name)) {
    update_user_meta($wp_user_id, 'dracodesk_name', $name);
    $parts = preg_split('/\s+/u', $name);
    if (is_array($parts) && !empty($parts)) {
      update_user_meta($wp_user_id, 'first_name', $parts[0]);
      if (count($parts) > 1) {
        update_user_meta($wp_user_id, 'last_name', implode(' ', array_slice($parts, 1)));
      }
    }
  }
  
  // Persist the acceptance itself, once per published scope. Placed with the other
  // user_meta writes, i.e. still inside wp_insert_user()'s shadow: the customer
  // insert below rolls the whole user back on failure and wp_delete_user() takes
  // the meta with it, so there is no path that leaves an orphan record.
  if (function_exists('dracodesk_consent_record_scopes')){
    dracodesk_consent_record_scopes($wp_user_id, array('ip'=>$ip, 'agent'=>$ua, 'settings'=>$auth_st));
  }
  
  // Hash password for DracoDesk table (legacy, kept for backwards compatibility)
  $hash = dracodesk_hash_password($password);
  
  // Create DracoDesk customer record with wp_user_id linkage
  if (function_exists('dracodesk_admin_customers_schema')){
    $register_schema = dracodesk_admin_customers_schema();
    $has_name = !empty($register_schema['name']);
    $has_registration_ip = !empty($register_schema['registration_ip']);
    $has_wp_user_id = !empty($register_schema['wp_user_id']);
  } else {
    $has_name = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'name')) ? true : false;
    $has_registration_ip = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'registration_ip')) ? true : false;
    $has_wp_user_id = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'wp_user_id')) ? true : false;
  }
  
  $ins_data = array(
    'email' => $email, // never null: `missing_email` refuses earlier
    'phone' => $phone,
    'password_hash' => $hash,
    'status' => 'active',
    'language' => $locale
  );
  $ins_fmt = array('%s', '%s', '%s', '%s', '%s');
  
  if ($has_name) {
    $ins_data['name'] = $name ?: null;
    $ins_fmt[] = '%s';
  }
  if ($has_registration_ip) {
    $ins_data['registration_ip'] = $ip;
    $ins_fmt[] = '%s';
  }
  if ($has_wp_user_id) {
    $ins_data['wp_user_id'] = $wp_user_id;
    $ins_fmt[] = '%d';
  }
  
  $ins = $wpdb->insert($p . 'customers', $ins_data, $ins_fmt);
  
  if (!$ins) {
    // Rollback: delete WordPress user if customer insert failed.
    // Use the safe helper: wp_delete_user() is an admin include and is not
    // loaded on a REST request.
    if (function_exists('dracodesk_safe_delete_wp_user')){
      dracodesk_safe_delete_wp_user($wp_user_id);
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'customer_insert_failed'),500);
  }
  
  $cid = (int)$wpdb->insert_id;
  
  // Update WordPress user meta with customer ID
  update_user_meta($wp_user_id, 'dracodesk_customer_id', $cid);
  
  // إشعار إنشاء عميل جديد (يُستخدم لإبطال كاش نقطة الصفر في الإحصائيات)
  do_action('dracodesk_customer_created', $cid);
  
  // Link old WooCommerce orders (if applicable)
  if (function_exists('dracodesk_wc_schedule_link_old_orders')) {
    dracodesk_wc_schedule_link_old_orders($cid, $wp_user_id);
  }
  
  // Create session
  $token = '';
  if (function_exists('dracodesk_create_internal_session')) {
    try {
      $token = (string)dracodesk_create_internal_session($cid, false);
      // Only a real session should set the WordPress cookie; a failed write
      // must not leave a half-logged-in browser behind.
      if ($token !== '') {
        wp_set_auth_cookie($wp_user_id, false, is_ssl());
      }
    } catch (Throwable $e) {
      $token = '';
    }
  }

  do_action('dracodesk_customer_registered', $cid, $effective_email, $name);

  // Internal ids are not part of the public contract; the token is the only
  // credential the client needs. Keeping the response shape minimal also
  // avoids leaking user/customer numbering.
  return new WP_REST_Response(array(
    'success' => true,
    'token' => $token
  ), 200);
}
