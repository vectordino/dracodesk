<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_password_reset_table(){
  return dracodesk_table_prefix() . 'password_reset_codes';
}

/**
 * Alphabets available to the free password-reset code issuer.
 *
 * I/O and 0/1 are intentionally omitted from the lettered sets so customers do
 * not confuse them when reading a code from an email on a phone.
 *
 * @return array<string,string>
 */
function dracodesk_password_reset_code_alphabets(){
  return array(
    'numeric'      => '0123456789',
    'letters'      => 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'alphanumeric' => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  );
}

/**
 * The free policy for password-reset codes.
 *
 * All three types and lengths 4..8 are free. The option lists live in the
 * Extension API and may still be filtered by an add-on, but the built-in
 * defaults no longer restrict the free tier to six numeric digits.
 *
 * @param string $type   Requested code type.
 * @param int    $length Requested code length.
 * @return array{type:string,length:int,alphabet:string}
 */
function dracodesk_password_reset_free_policy($type = 'numeric', $length = 6){
  $types = function_exists('dracodesk_extension_forgot_code_types')
    ? (array) dracodesk_extension_forgot_code_types()
    : array('numeric', 'letters', 'alphanumeric');
  $want_type = strtolower(trim((string) $type));
  if (!in_array($want_type, $types, true)){
    $want_type = 'numeric';
  }

  $ranges = function_exists('dracodesk_extension_forgot_code_lengths')
    ? dracodesk_extension_forgot_code_lengths()
    : array('min' => 4, 'max' => 8, 'default' => 6);
  $want_length = (int) $length;
  if ($want_length <= 0){
    $want_length = (int) ($ranges['default'] ?? 6);
  }
  if ($want_length < (int) $ranges['min']) $want_length = (int) $ranges['min'];
  if ($want_length > (int) $ranges['max']) $want_length = (int) $ranges['max'];

  $alphabets = dracodesk_password_reset_code_alphabets();
  $alphabet = isset($alphabets[$want_type]) ? $alphabets[$want_type] : $alphabets['numeric'];
  if ($alphabet === '') {
    $alphabet = $alphabets['numeric'];
    $want_type = 'numeric';
  }

  return array(
    'type'     => $want_type,
    'length'   => $want_length,
    'alphabet' => $alphabet,
  );
}

/**
 * The one place the free core decides what code it is allowed to ISSUE.
 *
 * The add-on may answer through `dracodesk_forgot_code_policy` with
 * `array('type','length','alphabet')`. The answer is validated against the two
 * published seams and against a strict ASCII alphanumeric alphabet before it is
 * used; any invalid answer falls back to the free policy.
 *
 * @param string $type   Requested code type.
 * @param int    $length Requested code length.
 * @return array{type:string,length:int,alphabet:string}
 */
function dracodesk_password_reset_code_policy($type, $length){
  $requested_type = strtolower(trim((string) $type));
  $requested_length = (int) $length;
  $free = dracodesk_password_reset_free_policy($requested_type, $requested_length);

  $answer = null;
  if (function_exists('apply_filters')){
    $answer = apply_filters('dracodesk_forgot_code_policy', null, $requested_type, $requested_length);
  }
  if (!is_array($answer)){
    return $free;
  }

  $types = function_exists('dracodesk_extension_forgot_code_types')
    ? (array) dracodesk_extension_forgot_code_types()
    : array('numeric', 'letters', 'alphanumeric');
  $got = isset($answer['type']) ? strtolower(trim((string) $answer['type'])) : '';
  if ($got === '' || !in_array($got, $types, true)){
    return $free;
  }

  $alphabet = (isset($answer['alphabet']) && is_string($answer['alphabet']))
    ? strtoupper(trim($answer['alphabet']))
    : '';
  if ($alphabet === '' || !preg_match('/^[A-Z0-9]+$/', $alphabet)){
    return $free;
  }

  $ranges = function_exists('dracodesk_extension_forgot_code_lengths')
    ? dracodesk_extension_forgot_code_lengths()
    : array('min' => 4, 'max' => 8, 'default' => 6);
  $want = isset($answer['length']) ? (int) $answer['length'] : (int) $ranges['min'];
  if ($want < (int) $ranges['min']) $want = (int) $ranges['min'];
  if ($want > (int) $ranges['max']) $want = (int) $ranges['max'];

  return array('type' => $got, 'length' => $want, 'alphabet' => $alphabet);
}

/**
 * Issue-side normalisers. Both delegate to the single policy decision, so
 * the type/length the REST payload reports and the code that is generated can
 * never disagree with each other.
 */
function dracodesk_password_reset_normalize_code_type($value){
  $policy = dracodesk_password_reset_code_policy($value, 6);
  return $policy['type'];
}

function dracodesk_password_reset_normalize_code_length($value){
  $policy = dracodesk_password_reset_code_policy('numeric', $value);
  return (int) $policy['length'];
}

function dracodesk_password_reset_expiry_minutes(){
  return 10;
}

/**
 * The config every caller reads. Previously this normalised the stored setting
 * with the free clamp, which meant the reported type and the generated code were
 * two independent decisions from two places; both now come out of the one policy
 * answer, so what the REST payload tells the browser, what is generated, and
 * what is written to the row cannot disagree.
 */
function dracodesk_password_reset_get_config(){
  $auth = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  $policy = dracodesk_password_reset_code_policy(
    isset($auth['forgot_password_code_type']) ? $auth['forgot_password_code_type'] : 'numeric',
    isset($auth['forgot_password_code_length']) ? $auth['forgot_password_code_length'] : 6
  );
  return array(
    'code_type' => $policy['type'],
    'code_length' => (int) $policy['length'],
    'expiry_minutes' => dracodesk_password_reset_expiry_minutes(),
  );
}

function dracodesk_password_reset_normalize_email($email){
  $email = trim((string)$email);
  if ($email === '') return '';
  $email = sanitize_email($email);
  return strtolower($email);
}

function dracodesk_password_reset_hash_value($value){
  $secret = function_exists('wp_salt') ? wp_salt('auth') : AUTH_SALT;
  return hash_hmac('sha256', (string)$value, (string)$secret);
}

function dracodesk_password_reset_now_mysql(){
  return current_time('mysql', true);
}

function dracodesk_password_reset_generate_code($type, $length){
  $policy = dracodesk_password_reset_code_policy($type, $length);
  $chars = $policy['alphabet'];
  $max = strlen($chars) - 1;
  $out = '';
  for ($i = 0; $i < (int) $policy['length']; $i++) {
    $out .= $chars[random_int(0, $max)];
  }
  return $out;
}

/**
 * Cleans what a customer typed into the widest sensible reading: A-Z0-9, after
 * upper-casing and dropping spaces. Wider than the generator alphabets on purpose
 * (which omit I/O and 0/1), and type-agnostic on purpose: the add-on owns the
 * type names and their alphabets.
 */
function dracodesk_password_reset_normalize_code_input($code, $type = 'numeric'){
  // $type is accepted for call-site compatibility and deliberately ignored: the
  // free core does not know the add-on's types, and a lettered code must remain
  // redeemable while the add-on is active.
  $code = strtoupper(trim((string)$code));
  $code = preg_replace('/\s+/', '', $code);
  return (string) preg_replace('/[^A-Z0-9]/', '', $code);
}

function dracodesk_password_reset_lookup_customer($email){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $email = dracodesk_password_reset_normalize_email($email);
  if ($email === '') return null;
  $row = $wpdb->get_row($wpdb->prepare("SELECT id, name, email FROM %i WHERE LOWER(email)=%s LIMIT 1", $p . 'customers', $email), ARRAY_A);
  if (!$row || empty($row['id'])) return null;
  return array(
    'id' => (int) $row['id'],
    'name' => isset($row['name']) ? (string)$row['name'] : '',
    'email' => isset($row['email']) ? (string)$row['email'] : $email,
  );
}

function dracodesk_password_reset_cleanup(){
  global $wpdb;
  $table = dracodesk_password_reset_table();
  $now = dracodesk_password_reset_now_mysql();
  $retention = gmdate('Y-m-d H:i:s', time() - DAY_IN_SECONDS);
  $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE expires_at < %s OR (consumed_at IS NOT NULL AND consumed_at < %s)", $table, $now, $retention));
}

// ── Forgot-password rate-limiting configuration ─────────────────────
function dracodesk_password_reset_rl_cfg(){
  return array(
    // Per-email: 5 requests / hour → block email from requesting new codes for 1 hour.
    'email_window_seconds'       => HOUR_IN_SECONDS,
    'email_max_requests'         => 5,
    'email_block_seconds'        => HOUR_IN_SECONDS,

    // Per-IP: 10 requests / 3 hours → block IP from requesting & verifying for 3 hours.
    'ip_window_seconds'          => 3 * HOUR_IN_SECONDS,
    'ip_max_requests'            => 10,
    'ip_block_seconds'           => 3 * HOUR_IN_SECONDS,

    // Escalation: IP blocked twice in the same day → extended 24h block
    // (auth_only: sign-in/registration, never full-site browsing).
    'ip_escalation_window_seconds' => DAY_IN_SECONDS,
    'ip_escalation_after'          => 2,
    'ip_escalation_ban_seconds'    => DAY_IN_SECONDS,
  );
}

// ── State helpers (same pattern as login rate-limiting) ─────────────
function dracodesk_password_reset_rl_state_key($scope, $id){
  return 'dracodesk_fprl_' . $scope . '_' . md5((string)$id);
}

function dracodesk_password_reset_rl_state_get($scope, $id){
  $key = dracodesk_password_reset_rl_state_key($scope, $id);
  $raw = get_transient($key);
  return is_array($raw) ? $raw : array();
}

function dracodesk_password_reset_rl_state_set($scope, $id, $state, $ttl){
  $key = dracodesk_password_reset_rl_state_key($scope, $id);
  set_transient($key, $state, max(60, (int)$ttl));
}

// ── Pre-check: is the email currently blocked from requesting codes? ─
function dracodesk_password_reset_email_blocked($email){
  $email = dracodesk_password_reset_normalize_email($email);
  if ($email === '') return false;
  $now   = time();
  $state = dracodesk_password_reset_rl_state_get('fp_email', $email);
  $until = isset($state['blocked_until']) ? (int)$state['blocked_until'] : 0;
  return ($until > $now);
}

function dracodesk_password_reset_email_retry_after($email){
  $email = dracodesk_password_reset_normalize_email($email);
  if ($email === '') return 0;
  $now   = time();
  $state = dracodesk_password_reset_rl_state_get('fp_email', $email);
  $until = isset($state['blocked_until']) ? (int)$state['blocked_until'] : 0;
  return ($until > $now) ? ($until - $now) : 0;
}

// ── Pre-check: is the IP currently blocked? ─────────────────────────
function dracodesk_password_reset_ip_blocked($ip){
  $ip = strtolower(trim((string)$ip));
  if ($ip === '') return false;

  // Check hard IP ban (from banned_ips table — covers escalation).
  if (function_exists('dracodesk_security_form_ip_block')){
    $ban = dracodesk_security_form_ip_block($ip);
    if ($ban) return true;
  }

  // Check transient-level IP block for forgot-password.
  $now   = time();
  $state = dracodesk_password_reset_rl_state_get('fp_ip', $ip);
  $until = isset($state['blocked_until']) ? (int)$state['blocked_until'] : 0;
  return ($until > $now);
}

function dracodesk_password_reset_ip_retry_after($ip){
  $ip = strtolower(trim((string)$ip));
  if ($ip === '') return 0;
  $now   = time();
  $state = dracodesk_password_reset_rl_state_get('fp_ip', $ip);
  $until = isset($state['blocked_until']) ? (int)$state['blocked_until'] : 0;
  return ($until > $now) ? ($until - $now) : 0;
}

// ── Record a request and enforce limits ──────────────────────────────
function dracodesk_password_reset_can_request($email, $ip){
  $cfg   = dracodesk_password_reset_rl_cfg();
  $now   = time();
  $email = dracodesk_password_reset_normalize_email($email);
  $ipn   = strtolower(trim((string)$ip));

  // 1) Check if IP is already banned (hard ban or transient block).
  if (dracodesk_password_reset_ip_blocked($ipn)){
    return array('allowed' => false, 'reason' => 'ip_blocked', 'retry_after' => dracodesk_password_reset_ip_retry_after($ipn));
  }

  // 2) Check if email is already blocked.
  if (dracodesk_password_reset_email_blocked($email)){
    return array('allowed' => false, 'reason' => 'email_blocked', 'retry_after' => dracodesk_password_reset_email_retry_after($email));
  }

  // 3) Increment email counter.
  $e_state = dracodesk_password_reset_rl_state_get('fp_email', $email);
  $e_last  = isset($e_state['last_at']) ? (int)$e_state['last_at'] : 0;
  $e_count = isset($e_state['count'])   ? (int)$e_state['count']   : 0;
  if ($e_last <= 0 || ($now - $e_last) > (int)$cfg['email_window_seconds']){
    $e_count = 0;
  }
  $e_count++;
  $e_state['count']   = $e_count;
  $e_state['last_at'] = $now;

  if ($e_count > (int)$cfg['email_max_requests']){
    $e_state['blocked_until'] = $now + (int)$cfg['email_block_seconds'];
    dracodesk_password_reset_rl_state_set('fp_email', $email, $e_state, (int)$cfg['email_block_seconds'] + 600);
    return array('allowed' => false, 'reason' => 'email_blocked', 'retry_after' => (int)$cfg['email_block_seconds']);
  }
  dracodesk_password_reset_rl_state_set('fp_email', $email, $e_state, (int)$cfg['email_window_seconds'] + 600);

  // 4) Increment IP counter.
  $i_state = dracodesk_password_reset_rl_state_get('fp_ip', $ipn);
  $i_last  = isset($i_state['last_at']) ? (int)$i_state['last_at'] : 0;
  $i_count = isset($i_state['count'])   ? (int)$i_state['count']   : 0;
  if ($i_last <= 0 || ($now - $i_last) > (int)$cfg['ip_window_seconds']){
    $i_count = 0;
  }
  $i_count++;
  $i_state['count']   = $i_count;
  $i_state['last_at'] = $now;

  if ($i_count > (int)$cfg['ip_max_requests']){
    // Block IP from requesting & verifying for 3 hours.
    $i_state['blocked_until'] = $now + (int)$cfg['ip_block_seconds'];

    // Track IP block events for escalation.
    $block_events = isset($i_state['block_events']) ? (array)$i_state['block_events'] : array();
    // Prune old events outside escalation window.
    $block_events = array_values(array_filter($block_events, function($ts) use ($now, $cfg){
      return ((int)$ts > 0 && ($now - (int)$ts) <= (int)$cfg['ip_escalation_window_seconds']);
    }));
    $block_events[] = $now;
    $i_state['block_events'] = $block_events;

    dracodesk_password_reset_rl_state_set('fp_ip', $ipn, $i_state, (int)$cfg['ip_escalation_window_seconds'] + DAY_IN_SECONDS);

    // 5) Escalation: if blocked twice in same day → longer IP block.
    // Automatic escalation is auth_only (sign-in/registration) and can never
    // widen to the whole site; blocking browsing stays a manual act.
    if (count($block_events) >= (int)$cfg['ip_escalation_after']){
      if (function_exists('dracodesk_ip_ban_upsert')){
        $ban_until = $now + (int)$cfg['ip_escalation_ban_seconds'];
        dracodesk_ip_ban_upsert($ip, 'auto', 'Automatic extended IP block after excessive forgot-password requests (escalation).', $ban_until, 'auth_only');
      }
      return array('allowed' => false, 'reason' => 'ip_blocked', 'retry_after' => (int)$cfg['ip_escalation_ban_seconds']);
    }

    return array('allowed' => false, 'reason' => 'ip_blocked', 'retry_after' => (int)$cfg['ip_block_seconds']);
  }
  dracodesk_password_reset_rl_state_set('fp_ip', $ipn, $i_state, (int)$cfg['ip_window_seconds'] + 600);

  return array('allowed' => true);
}

// ── Verify rate-limiting (respects IP block) ────────────────────────
function dracodesk_password_reset_can_verify($email, $ip){
  $ipn = strtolower(trim((string)$ip));

  // If IP is blocked (from requesting too much), also block verifying.
  if (dracodesk_password_reset_ip_blocked($ipn)){
    return array('allowed' => false, 'reason' => 'ip_blocked', 'retry_after' => dracodesk_password_reset_ip_retry_after($ipn));
  }

  // Per (email+IP) verify counter — keep existing 12/10min as extra guard.
  $email = dracodesk_password_reset_normalize_email($email);
  $key   = md5($email . '|' . $ipn);
  $count = function_exists('dracodesk_rl_inc') ? dracodesk_rl_inc('forgot_verify', $key, 10 * MINUTE_IN_SECONDS) : 1;
  if ($count > 12){
    return array('allowed' => false, 'reason' => 'verify_rate_limited', 'retry_after' => 600);
  }

  return array('allowed' => true);
}

function dracodesk_password_reset_neutral_notice(){
  return __('If the email address can receive reset codes, a verification code will arrive shortly.', 'dracodesk');
}

function dracodesk_password_reset_send_email($email, $code, $minutes, $customer_name = ''){
  $email = dracodesk_password_reset_normalize_email($email);
  if ($email === '' || !is_email($email)) return false;
  $site_name = wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
  /* translators: %s: site name */
  $subject = sprintf(__('Password reset code - %s', 'dracodesk'), $site_name !== '' ? $site_name : 'DracoDesk');

  if (function_exists('dracodesk_password_reset_email_render')){
    $vars = dracodesk_password_reset_email_variables($email, $code, (int)$minutes, (string)$customer_name);
    $active = dracodesk_password_reset_email_active();
    $body = dracodesk_password_reset_email_render($active, $vars);
    if (is_string($body) && trim($body) !== ''){
      return wp_mail($email, $subject, $body, array('Content-Type: text/html; charset=UTF-8'));
    }
  }

  $name = trim((string)$customer_name);
  /* translators: %s: customer name */
  $greeting = $name !== '' ? sprintf(__('Hello %s,', 'dracodesk'), $name) : __('Hello,', 'dracodesk');
  $message = $greeting . "\n\n"
    /* translators: %s: verification code */
    . sprintf(__('Your password reset code is: %s', 'dracodesk'), $code) . "\n\n"
    /* translators: %d: number of minutes */
    . sprintf(__('This code expires in %d minutes.', 'dracodesk'), (int)$minutes) . "\n\n"
    . __('If you did not request a password reset, you can ignore this email.', 'dracodesk');
  $headers = array('Content-Type: text/plain; charset=UTF-8');
  return wp_mail($email, $subject, $message, $headers);
}

function dracodesk_password_reset_store_code($customer, $email, $code, $config, $ip){
  global $wpdb;
  $table = dracodesk_password_reset_table();
  $email = dracodesk_password_reset_normalize_email($email);
  $code = dracodesk_password_reset_normalize_code_input($code, isset($config['code_type']) ? $config['code_type'] : 'numeric');
  if ($email === '' || $code === '') return false;

  $wpdb->delete($table, array('email' => $email), array('%s'));

  $expires_at = gmdate('Y-m-d H:i:s', current_time('timestamp', true) + (dracodesk_password_reset_expiry_minutes() * MINUTE_IN_SECONDS));
  $inserted = $wpdb->insert(
    $table,
    array(
      'customer_id' => is_array($customer) && !empty($customer['id']) ? (int)$customer['id'] : null,
      'email' => $email,
      'code_hash' => dracodesk_password_reset_hash_value($code),
      'code_type' => isset($config['code_type']) ? dracodesk_password_reset_normalize_code_type($config['code_type']) : 'numeric',
      'code_length' => isset($config['code_length']) ? dracodesk_password_reset_normalize_code_length($config['code_length']) : 6,
      'attempts' => 0,
      'request_ip' => sanitize_text_field((string)$ip),
      'reset_token_hash' => '',
      'verified_at' => null,
      'expires_at' => $expires_at,
      'consumed_at' => null,
      'created_at' => dracodesk_password_reset_now_mysql(),
      'updated_at' => dracodesk_password_reset_now_mysql(),
    ),
    array('%d', '%s', '%s', '%s', '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s')
  );

  return $inserted ? true : false;
}

function dracodesk_password_reset_get_active_row($email){
  global $wpdb;
  $table = dracodesk_password_reset_table();
  $email = dracodesk_password_reset_normalize_email($email);
  if ($email === '') return null;
  $now = dracodesk_password_reset_now_mysql();
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM %i WHERE email=%s AND consumed_at IS NULL AND expires_at >= %s ORDER BY id DESC LIMIT 1", $table,
    $email,
    $now
  ), ARRAY_A);
  return $row ? $row : null;
}

function dracodesk_password_reset_verify_code($email, $code){
  global $wpdb;
  $row = dracodesk_password_reset_get_active_row($email);
  if (!$row) return array('success' => false, 'error' => 'invalid_or_expired_code');

  $type = isset($row['code_type']) ? (string)$row['code_type'] : 'numeric';
  $normalized = dracodesk_password_reset_normalize_code_input($code, $type);
  if ($normalized === '') return array('success' => false, 'error' => 'invalid_or_expired_code');

  $hash = dracodesk_password_reset_hash_value($normalized);
  if (!hash_equals((string)$row['code_hash'], $hash)) {
    $attempts = max(0, (int)$row['attempts']) + 1;
    $wpdb->update(
      dracodesk_password_reset_table(),
      array('attempts' => $attempts, 'updated_at' => dracodesk_password_reset_now_mysql()),
      array('id' => (int)$row['id']),
      array('%d', '%s'),
      array('%d')
    );
    if ($attempts >= 10) {
      $wpdb->delete(dracodesk_password_reset_table(), array('id' => (int)$row['id']), array('%d'));
    }
    return array('success' => false, 'error' => 'invalid_or_expired_code');
  }

  $reset_token = wp_generate_password(48, false, false);
  $updated = $wpdb->update(
    dracodesk_password_reset_table(),
    array(
      'verified_at' => dracodesk_password_reset_now_mysql(),
      'reset_token_hash' => dracodesk_password_reset_hash_value($reset_token),
      // Consume the code itself: the reset token is the only thing that may be
      // presented from here on. Leaving code_hash in place allowed the same
      // inbox code to mint a fresh reset token repeatedly until it expired.
      'code_hash' => '',
      'updated_at' => dracodesk_password_reset_now_mysql(),
    ),
    array('id' => (int)$row['id']),
    array('%s', '%s', '%s', '%s'),
    array('%d')
  );

  if ($updated === false) {
    return array('success' => false, 'error' => 'server_error');
  }

  return array('success' => true, 'reset_token' => $reset_token, 'customer_id' => (int)$row['customer_id']);
}

function dracodesk_password_reset_apply_new_password($email, $reset_token, $password){
  global $wpdb;
  $row = dracodesk_password_reset_get_active_row($email);
  if (!$row || empty($row['verified_at']) || empty($row['reset_token_hash'])) {
    return array('success' => false, 'error' => 'invalid_reset_session');
  }

  $token_hash = dracodesk_password_reset_hash_value((string)$reset_token);
  if (!hash_equals((string)$row['reset_token_hash'], $token_hash)) {
    return array('success' => false, 'error' => 'invalid_reset_session');
  }

  $cid = (int)$row['customer_id'];
  if ($cid <= 0) {
    $customer = dracodesk_password_reset_lookup_customer($email);
    $cid = is_array($customer) && !empty($customer['id']) ? (int)$customer['id'] : 0;
  }
  if ($cid <= 0) {
    return array('success' => false, 'error' => 'invalid_reset_session');
  }

  $p = dracodesk_table_prefix();

  // Resolve the linked WordPress user first, because wp_set_password() also
  // invalidates every existing WordPress auth session for that user.
  $wp_user_id = function_exists('dracodesk_find_wp_user_by_customer') ? (int) dracodesk_find_wp_user_by_customer($cid) : 0;
  if ($wp_user_id <= 0){
    // The meta key is the fast path; the denormalised column is the fallback
    // for rows linked before the meta was written.
    $wp_user_id = (int)$wpdb->get_var($wpdb->prepare("SELECT wp_user_id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
  }
  if ($wp_user_id <= 0){
    $by_email = get_user_by('email', $email);
    if ($by_email && !empty($by_email->ID)) $wp_user_id = (int)$by_email->ID;
  }
  if ($wp_user_id > 0 && function_exists('wp_set_password')) {
    // The wp_set_password action hook also mirrors the new hash into the
    // customer row; the explicit write below is a safety net for old installs.
    wp_set_password($password, $wp_user_id);
  }

  $hash = dracodesk_hash_password($password);
  $ok = $wpdb->update($p . 'customers', array('password_hash' => $hash), array('id' => $cid), array('%s'), array('%d'));
  if ($ok === false && $wp_user_id <= 0) {
    return array('success' => false, 'error' => 'update_failed');
  }

  if (function_exists('dracodesk_destroy_all_sessions')) {
    dracodesk_destroy_all_sessions($cid);
  }

  $wpdb->update(
    dracodesk_password_reset_table(),
    array(
      'consumed_at' => dracodesk_password_reset_now_mysql(),
      'updated_at' => dracodesk_password_reset_now_mysql(),
    ),
    array('id' => (int)$row['id']),
    array('%s', '%s'),
    array('%d')
  );

  return array('success' => true, 'customer_id' => $cid);
}

function dracodesk_password_reset_sleep_floor($started_at, $minimum_ms = 700){
  $elapsed = (int) round((microtime(true) - (float)$started_at) * 1000);
  $remaining = (int)$minimum_ms - $elapsed;
  if ($remaining > 0) {
    usleep($remaining * 1000);
  }
}
