<?php
if (!defined('ABSPATH')) { exit; }

// Include WordPress authentication helpers
require_once __DIR__ . '/wp-auth-helpers.php';

/**
 * Authoritative customer-ID resolver for a successful WP login.
 * Tries user-meta, customers.wp_user_id, customers.email, customers.phone —
 * so the deletion gate can NEVER miss because the customer row was not
 * matched by the primary identity query.
 *
 * @param WP_User|null $wp_user
 * @param string|null  $email
 * @param string|null  $phone
 * @return int
 */
function dracodesk_login_resolve_customer_id($wp_user, $email = null, $phone = null){
  global $wpdb;
  $p = dracodesk_table_prefix();
  if (!is_object($wp_user) || empty($wp_user->ID)) return 0;

  $uid = (int)$wp_user->ID;

  // 1. Registered linkage meta.
  $meta = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
  if ($meta > 0) return $meta;

  // 2. Customers row linked by wp_user_id.
  $by_uid = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE wp_user_id=%d LIMIT 1", $p . 'customers', $uid));
  if ($by_uid > 0) return $by_uid;

  // 3. Customers row by email.
  if ($email && $email !== ''){
    $by_email = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE email=%s LIMIT 1", $p . 'customers', $email));
    if ($by_email > 0) return $by_email;
  }

  // 4. Customers row by phone.
  if ($phone && $phone !== ''){
    $by_phone = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE phone=%s LIMIT 1", $p . 'customers', $phone));
    if ($by_phone > 0) return $by_phone;
  }

  return 0;
}

function dracodesk_register_login(){
  register_rest_route('dracodesk/v1','/login',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>'dracodesk_handle_login'
  ));
}
add_action('rest_api_init','dracodesk_register_login');

/**
 * Unified WordPress Authentication Handler
 * Supports both email and phone login using WordPress authentication
 */
function dracodesk_handle_login(WP_REST_Request $req){
  global $wpdb;
  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown');
  $ua = isset($_SERVER['HTTP_USER_AGENT']) ? sanitize_text_field(wp_unslash((string)$_SERVER['HTTP_USER_AGENT'])) : '';

  $body = $req->get_json_params();
  $email_raw = dracodesk_input_string(isset($body['email']) ? $body['email'] : '');
  $email = $email_raw !== '' ? sanitize_email($email_raw) : '';
  if ($email==='') $email=null;
  $phone = sanitize_text_field(dracodesk_input_string(isset($body['phone']) ? $body['phone'] : ''));

  // Rate-limit identity. For a phone request this is the raw submitted number:
  // the canonical form is only known after the paid module answers, which
  // happens below the nonce and reCAPTCHA checks. Keying the limiter on the raw
  // input is deliberate -- it must work even when nobody answers the phone seam.
  $identity = $email ? (string)$email : trim((string)$phone);
  $ip_key = ($ip === 'unknown' && $ua !== '') ? ('ua_'.md5($ua)) : (string)$ip;
  $rl_id = md5(strtolower($ip_key.'|'.$identity));

  $auth_st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();

  // Advanced security pre-check (auto IP ban + escalation locks).
  if (function_exists('dracodesk_security_login_precheck')){
    $pre = dracodesk_security_login_precheck($identity, $ip);
    if (is_array($pre) && !empty($pre['blocked'])){
      $pre_error = isset($pre['error']) ? (string)$pre['error'] : 'rate_limited';
      if (function_exists('dracodesk_security_login_record_blocked_attempt')){
        dracodesk_security_login_record_blocked_attempt($identity, $ip, $pre_error);
        // Re-evaluate after counting blocked attempt (important for IP escalation while account is locked).
        $pre2 = dracodesk_security_login_precheck($identity, $ip);
        if (is_array($pre2) && !empty($pre2['blocked'])){
          $pre = $pre2;
        }
      }
      $out = array('success'=>false,'error'=>isset($pre['error']) ? (string)$pre['error'] : 'rate_limited');
      if (!empty($pre['retry_after'])) $out['retry_after'] = (int)$pre['retry_after'];
      return new WP_REST_Response($out, isset($pre['status']) ? (int)$pre['status'] : 429);
    }
  } else {
    // Legacy fallback limiter.
    $blocked = function_exists('dracodesk_rl_get') ? dracodesk_rl_get('login_block',$rl_id) : 0;
    if ($blocked > 0){
      return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited'),429);
    }
  }

  $n = sanitize_text_field(dracodesk_input_string(isset($body['n']) ? $body['n'] : ''));
  if (!function_exists('dracodesk_verify_nonce') || !dracodesk_verify_nonce($n,'login')){
    return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
  }

  $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
  $rc_error = '';
  $rc_token = sanitize_text_field(dracodesk_input_string(isset($body['recaptcha_token']) ? $body['recaptcha_token'] : ''));
  if (function_exists('dracodesk_interface_verify_recaptcha')){
    $ok_rc = dracodesk_interface_verify_recaptcha($rc_token, $iface, 'login', $ip, $rc_error);
    if (!$ok_rc){
      return new WP_REST_Response(array('success'=>false,'error'=>($rc_error ?: 'recaptcha_failed')),403);
    }
  }

  $password = dracodesk_input_string(isset($body['password']) ? $body['password'] : '', false);
  $remember = !empty($body['remember']);
  $enable_email_login = isset($auth_st['enable_email_login']) ? ((int)$auth_st['enable_email_login'] ? 1 : 0) : 1;
  if (!$enable_email_login){
    return new WP_REST_Response(array('success'=>false,'error'=>'login_disabled'),403);
  }
  // phone_auth: a phone identity is a paid capability. Locked → refuse
  // explicitly (same shape as rest/register.php), so the request never reaches
  // the phone lookup nor falls through to a misleading missing_identity error.
  if (!$email && $phone !== ''){
    if (!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth')){
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
  }
  if (!$email && trim((string)$phone) === ''){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_identity'),400);
  }
  if (!$password){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_password'),400);
  }

  // Determine login method and find WordPress user
  $wp_user = null;
  $customer = null;
  $p = dracodesk_table_prefix();
  
  if ($email) {
    // Email login
    $wp_user = get_user_by('email', $email);
    if (!$wp_user) {
      $wp_user = get_user_by('login', $email);
    }
    
    // Find associated customer
    if ($wp_user) {
      $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id, wp_user_id, status FROM %i WHERE email = %s OR wp_user_id = %d LIMIT 1", $p . 'customers',
        $email,
        $wp_user->ID
      ));
    } else {
      // WordPress user not found - try to find customer anyway for rate limiting
      $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id FROM %i WHERE email = %s LIMIT 1", $p . 'customers',
        $email
      ));
    }
  } else {
    // Phone login -- paid capability.
    //
    // This branch used to canonicalize the number with
    // `dracodesk_normalize_phone()` and query `customers.phone` inline, which
    // made the free core depend on the number library. It was also unreachable:
    // the `if (!$email)` check above returned `missing_identity` first, so the
    // `else` could never run. Both are fixed here -- the guard admits the request
    // once the capability is unlocked, and the paid module answers.
    //
    // The answer shape distinguishes the two failure modes on purpose:
    //   null                      -> nobody answered (add-on missing/deactivated).
    //                                That is a broken install, not a bad password,
    //                                so it is reported as 503 and never as success.
    //   array('wp_user_id' => 0)  -> the module answered: no such number. That is
    //                                an ordinary miss and falls through to the
    //                                same generic failure the email path uses.
    $phone_answer = apply_filters('dracodesk_login_by_phone', null, $phone, 'login');
    if (!is_array($phone_answer)){
      return new WP_REST_Response(array('success'=>false,'error'=>'phone_auth_unavailable'),503);
    }
    $identity = isset($phone_answer['identity']) && $phone_answer['identity'] !== ''
      ? (string)$phone_answer['identity']
      : $phone;
    // Keep the canonical form for the later resolver / rate-limit keys.
    $phone = $identity;
    $phone_user_id = isset($phone_answer['wp_user_id']) ? (int)$phone_answer['wp_user_id'] : 0;
    if ($phone_user_id > 0){
      $wp_user = get_user_by('id', $phone_user_id);
    }
    // Always resolve the customer row: the rate limiter below needs its id even
    // when the number is unknown.
    $customer = $wpdb->get_row($wpdb->prepare(
      "SELECT id, email, wp_user_id, status FROM %i WHERE phone = %s LIMIT 1", $p . 'customers',
      $identity
    ));
    if (!$wp_user && $customer && !empty($customer->wp_user_id)){
      $wp_user = get_user_by('id', (int)$customer->wp_user_id);
    }
  }

  // Check if WordPress user exists
  if (!$wp_user) {
    // Normalise timing: an unknown address used to return before any password
    // hashing, which made account enumeration measurable. One dummy verify per
    // unknown identity costs the same order of magnitude as a real attempt.
    static $dracodesk_dummy_hash = null;
    if ($dracodesk_dummy_hash === null && function_exists('wp_hash_password')){
      $dracodesk_dummy_hash = wp_hash_password('dracodesk-timing-equalizer');
    }
    if (is_string($dracodesk_dummy_hash) && $dracodesk_dummy_hash !== '' && $password !== ''){
      wp_check_password($password, $dracodesk_dummy_hash);
    }
    if (function_exists('dracodesk_security_login_record_failure')){
      $fail = dracodesk_security_login_record_failure($identity, $ip, $customer ? (int)$customer->id : 0);
      if (is_array($fail) && !empty($fail['level']) && (int)$fail['level'] >= 1){
        $out = array('success'=>false,'error'=>'rate_limited');
        if (!empty($fail['retry_after'])) $out['retry_after'] = (int)$fail['retry_after'];
        return new WP_REST_Response($out,429);
      }
    } else {
      $count = function_exists('dracodesk_rl_inc') ? dracodesk_rl_inc('login',$rl_id,300) : 1;
      if ($count > 5){
        if (function_exists('set_transient') && function_exists('dracodesk_rl_key')){
          set_transient(dracodesk_rl_key('login_block',$rl_id), 1, 1800);
        }
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited'),429);
      }
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'invalid_credentials'),401);
  }

  // WordPress Authentication
  $auth_result = wp_authenticate($wp_user->user_login, $password);
  
  if (is_wp_error($auth_result)) {
    // Authentication failed
    if (function_exists('dracodesk_security_login_record_failure')){
      $fail = dracodesk_security_login_record_failure($identity, $ip, $customer ? (int)$customer->id : 0);
      if (is_array($fail) && !empty($fail['level']) && (int)$fail['level'] >= 1){
        $out = array('success'=>false,'error'=>'rate_limited');
        if (!empty($fail['retry_after'])) $out['retry_after'] = (int)$fail['retry_after'];
        return new WP_REST_Response($out,429);
      }
    } else {
      $count = function_exists('dracodesk_rl_inc') ? dracodesk_rl_inc('login',$rl_id,300) : 1;
      if ($count > 5){
        if (function_exists('set_transient') && function_exists('dracodesk_rl_key')){
          set_transient(dracodesk_rl_key('login_block',$rl_id), 1, 1800);
        }
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited'),429);
      }
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'invalid_credentials'),401);
  }

  // -----------------------------------------------------------------------
  // Authentication succeeded. Resolve (or create) the DracoDesk customer row.
  //
  // A store that already had WooCommerce/WordPress accounts has WP users with
  // no `customers` row. The old code only tried to FIND one, then returned
  // `success: true` with an empty token — and registration refused the same
  // address with `user_exists`. Those customers could never enter the app.
  // Mirroring the existing account here (without touching its password) is
  // what makes the dashboard usable on an established store.
  // -----------------------------------------------------------------------
  $cid = 0;
  $ensure_error = '';
  if ($customer) {
    $cid = (int)$customer->id;
  } elseif (function_exists('dracodesk_ensure_customer_for_wp_user')) {
    $ensured = dracodesk_ensure_customer_for_wp_user($wp_user);
    if (!empty($ensured['error'])) $ensure_error = (string)$ensured['error'];
    if (!empty($ensured['customer_id'])){
      $cid = (int)$ensured['customer_id'];
      if (!empty($ensured['created']) && function_exists('dracodesk_wc_schedule_link_old_orders')){
        dracodesk_wc_schedule_link_old_orders($cid, (int)$wp_user->ID);
      }
      $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id, wp_user_id, status FROM %i WHERE id=%d LIMIT 1", $p . 'customers',
        $cid
      ));
    }
  }

  // Authoritative fallback: user-meta / wp_user_id / email / phone.
  if (!$cid && function_exists('dracodesk_login_resolve_customer_id')){
    $cid = (int) dracodesk_login_resolve_customer_id($wp_user, $email, $phone);
    if ($cid > 0 && !$customer){
      $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id, wp_user_id, status FROM %i WHERE id=%d LIMIT 1", $p . 'customers',
        $cid
      ));
    }
  }

  if (!$cid){
    // No deliverable identity could be mirrored. Do not leave a half-login
    // (WordPress cookie without a dashboard session) behind.
    if (function_exists('wp_clear_auth_cookie')) { wp_clear_auth_cookie(); }
    if ($ensure_error === 'privileged_account'){
      return new WP_REST_Response(array('success'=>false,'error'=>'privileged_account'),403);
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'account_unavailable'),403);
  }

  // Account ban check (authoritative). Automatic locks are temporary and must
  // read as a lock, not as the merchant's "you are banned" notice: five typos
  // used to show the ban page and log the customer out of every device.
  $ban = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
  if ($ban){
    $ban_type = isset($ban['type']) ? (string)$ban['type'] : 'manual';
    if ($ban_type !== 'manual'){
      $out = array('success'=>false,'error'=>'account_temporarily_blocked');
      $ban_exp = isset($ban['expires_ts']) ? (int)$ban['expires_ts'] : 0;
      if ($ban_exp > time()) $out['retry_after'] = $ban_exp - time();
      return new WP_REST_Response($out,429);
    }
    if (function_exists('wp_clear_auth_cookie')) { wp_clear_auth_cookie(); }
    $auth_st2 = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
    $ban_html = '';
    if (is_array($auth_st2) && isset($auth_st2['ban_message_html']) && is_string($auth_st2['ban_message_html'])){
      $ban_html = (string)$auth_st2['ban_message_html'];
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'banned','ban_message_html'=>$ban_html),403);
  }

  // Update wp_user_id linkage if missing
  if ($customer && empty($customer->wp_user_id)) {
    $wpdb->update(
      $p . 'customers',
      array('wp_user_id' => $wp_user->ID),
      array('id' => $cid),
      array('%d'),
      array('%d')
    );
    update_user_meta($wp_user->ID, 'dracodesk_customer_id', $cid);
  }

  // Deletion-pending gate (AUTHORITATIVE): a customer whose account is
  // scheduled for deletion must NEVER be given a working dashboard session.
  // We issue only a short-lived pending token usable by cancel-deletion.
  // Uses the SAME check the session validator uses (proven to block APIs).
  if ($cid) {
    $pending = function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid);
    if ($pending){
      $scheduled_at = $wpdb->get_var($wpdb->prepare(
        "SELECT deletion_scheduled_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers',
        $cid
      ));
      $pending_token = function_exists('dracodesk_create_pending_deletion_token') ? dracodesk_create_pending_deletion_token($cid) : '';
      return new WP_REST_Response(array(
        'success' => true,
        'token' => $pending_token,
        'customer_id' => $cid,
        'wp_user_id' => $wp_user->ID,
        'deletion_pending' => true,
        'deletion_scheduled_for' => $scheduled_at ? (string)$scheduled_at : '',
      ), 200);
    }
  }

  // Create DracoDesk session (only for a real, resolved customer)
  $token = '';
  if ($cid){
    $token = dracodesk_create_internal_session($cid,$remember);
  }

  if ($token === ''){
    // The session row could not be written. Do not leave a WordPress cookie
    // behind that makes the next page reload look logged-in with no token.
    if (function_exists('wp_clear_auth_cookie')) { wp_clear_auth_cookie(); }
    return new WP_REST_Response(array('success'=>false,'error'=>'session_failed'),500);
  }

  // Also set WordPress auth cookie for seamless integration
  wp_set_auth_cookie($wp_user->ID, $remember, is_ssl());

  if (function_exists('dracodesk_security_login_record_success')){
    dracodesk_security_login_record_success($identity, $ip);
  }
  if (function_exists('dracodesk_rl_reset')){
    dracodesk_rl_reset('login', $rl_id);
    dracodesk_rl_reset('login_block', $rl_id);
  }
  
  return new WP_REST_Response(array(
    'success' => true,
    'token' => $token,
    'customer_id' => $cid,
    'wp_user_id' => $wp_user->ID
  ), 200);
}

/**
 * P8.1: create a DracoDesk session from the existing WordPress login.
 *
 * The dashboard used to be token-only: a customer already signed into
 * WordPress/WooCommerce saw the auth form until they typed their password
 * again. This endpoint mirrors such accounts (including pre-DracoDesk
 * customers), applies the same ban/deletion gates as the login handler, and
 * returns a normal DracoDesk token for the React app.
 *
 * Public route, but it only ever acts on the current WordPress cookie user and
 * requires a custom request header (cross-origin callers cannot read the token
 * and the preflight blocks them).
 */
function dracodesk_register_wp_session_route(){
  register_rest_route('dracodesk/v1','/customer/wp-session',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>'dracodesk_handle_wp_session'
  ));
}
add_action('rest_api_init','dracodesk_register_wp_session_route');

function dracodesk_handle_wp_session(WP_REST_Request $req){
  if (function_exists('dracodesk_rest_is_same_origin') && !dracodesk_rest_is_same_origin(true)){
    return new WP_REST_Response(array('success'=>false,'error'=>'forbidden_origin'),403);
  }

  $marker = isset($_SERVER['HTTP_X_DRACODESK_AUTO_SESSION']) ? sanitize_text_field(wp_unslash((string)$_SERVER['HTTP_X_DRACODESK_AUTO_SESSION'])) : '';
  if ($marker !== '1'){
    return new WP_REST_Response(array('success'=>false,'error'=>'missing_marker'),400);
  }

  // REST cookie authentication is deliberately disabled by WordPress when the
  // request has no `X-WP-Nonce` (core sets the current user to 0). Sending a
  // page nonce here is unsafe too: a cached/stale page would be rejected with
  // `rest_cookie_invalid_nonce` before this handler runs. Validate the signed
  // `wordpress_logged_in_*` cookie ourselves instead. The custom header above
  // remains the CSRF boundary.
  $wp_user = null;
  if (is_user_logged_in()){
    $wp_user = wp_get_current_user();
  } else {
    $cookie_user_id = function_exists('wp_validate_auth_cookie')
      ? (int) wp_validate_auth_cookie('', 'logged_in')
      : 0;
    if ($cookie_user_id > 0){
      $candidate = get_user_by('id', $cookie_user_id);
      if ($candidate instanceof WP_User && !empty($candidate->ID)){
        wp_set_current_user($candidate->ID);
        $wp_user = $candidate;
      }
    }
  }

  if (!($wp_user instanceof WP_User) || empty($wp_user->ID)){
    // `not_logged_in` is the normal answer for a signed-out visitor, not an
    // error: return 200 so this expected probe does not surface as a red 401
    // in the browser console. The client only reads `success` and `error`.
    return new WP_REST_Response(array('success'=>false,'error'=>'not_logged_in'),200);
  }

  // An IP ban or an account lock must not turn into a token -> profile-403 ->
  // token loop. Apply the same precheck as the password login path.
  $ip = function_exists('dracodesk_get_request_ip')
    ? dracodesk_get_request_ip()
    : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash((string)$_SERVER['REMOTE_ADDR'])) : '');
  if (function_exists('dracodesk_security_login_precheck')){
    $pre = dracodesk_security_login_precheck((string)$wp_user->user_email, $ip);
    if (is_array($pre) && !empty($pre['blocked'])){
      $out = array('success'=>false,'error'=>isset($pre['error']) ? (string)$pre['error'] : 'rate_limited');
      if (!empty($pre['retry_after'])) $out['retry_after'] = (int)$pre['retry_after'];
      return new WP_REST_Response($out, isset($pre['status']) ? (int)$pre['status'] : 429);
    }
  }

  if (!function_exists('dracodesk_ensure_customer_for_wp_user') || !function_exists('dracodesk_create_internal_session')){
    return new WP_REST_Response(array('success'=>false,'error'=>'account_unavailable'),503);
  }

  $ensured = dracodesk_ensure_customer_for_wp_user($wp_user);
  $cid = isset($ensured['customer_id']) ? (int)$ensured['customer_id'] : 0;
  $ensure_error = isset($ensured['error']) ? (string)$ensured['error'] : '';

  if ($cid <= 0){
    $code = ($ensure_error === 'privileged_account') ? 'privileged_account' : 'account_unavailable';
    return new WP_REST_Response(array('success'=>false,'error'=>$code),403);
  }

  if (!empty($ensured['created']) && function_exists('dracodesk_wc_schedule_link_old_orders')){
    dracodesk_wc_schedule_link_old_orders($cid, (int)$wp_user->ID);
  }

  // Same authority as the password login path: manual bans surface the
  // merchant's notice, automatic locks stay temporary, deletion-pending never
  // gets a dashboard session.
  $ban = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
  if ($ban){
    $ban_type = isset($ban['type']) ? (string)$ban['type'] : 'manual';
    if ($ban_type !== 'manual'){
      $out = array('success'=>false,'error'=>'account_temporarily_blocked');
      $ban_exp = isset($ban['expires_ts']) ? (int)$ban['expires_ts'] : 0;
      if ($ban_exp > time()) $out['retry_after'] = $ban_exp - time();
      return new WP_REST_Response($out,429);
    }
    if (function_exists('wp_clear_auth_cookie')) { wp_clear_auth_cookie(); }
    $auth_st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
    $ban_html = '';
    if (is_array($auth_st) && isset($auth_st['ban_message_html']) && is_string($auth_st['ban_message_html'])){
      $ban_html = (string)$auth_st['ban_message_html'];
    }
    return new WP_REST_Response(array('success'=>false,'error'=>'banned','ban_message_html'=>$ban_html),403);
  }

  if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid)){
    return new WP_REST_Response(array('success'=>false,'error'=>'deletion_pending'),403);
  }

  // Keep the linkage parity with the password login path.
  global $wpdb;
  $p = dracodesk_table_prefix();
  $linked = (int)$wpdb->get_var($wpdb->prepare("SELECT wp_user_id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
  if ($linked <= 0){
    $wpdb->update($p . 'customers', array('wp_user_id' => (int)$wp_user->ID), array('id' => $cid), array('%d'), array('%d'));
    update_user_meta($wp_user->ID, 'dracodesk_customer_id', $cid);
  }

  $token = dracodesk_create_internal_session($cid, false);
  if (!is_string($token) || $token === ''){
    return new WP_REST_Response(array('success'=>false,'error'=>'session_failed'),500);
  }

  $resp = new WP_REST_Response(array(
    'success' => true,
    'token' => $token,
    'customer_id' => $cid,
    'wp_user_id' => (int)$wp_user->ID,
  ), 200);
  if (function_exists('nocache_headers')) nocache_headers();
  $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  $resp->header('Pragma', 'no-cache');
  return $resp;
}

// Note: dracodesk_find_wp_user_by_customer() and dracodesk_start_wp_session() 
// are defined in includes/sessions/manage.php and used here for backward compatibility
