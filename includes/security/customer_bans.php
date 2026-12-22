<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Parse DB datetime into unix timestamp.
 */
function dracodesk_parse_datetime_ts($value){
  $v = trim((string)$value);
  if ($v === '' || $v === '0000-00-00 00:00:00') return 0;
  $ts = strtotime($v);
  return $ts ? (int)$ts : 0;
}

/**
 * Return active ban row for a customer, pruning expired bans.
 */
function dracodesk_banned_customers_has_type_col(){
  static $has = null;
  if ($has !== null) return $has;
  global $wpdb;
  $p = dracodesk_table_prefix();
  if (function_exists('dracodesk_table_has_column')){
    $has = dracodesk_table_has_column($p . 'banned_customers', 'type');
    return $has;
  }
  $has = (bool)$wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $p.'banned_customers', 'type'
  ));
  return $has;
}

function &dracodesk_customer_ban_cache_store(){
  static $cache = array();
  return $cache;
}

function dracodesk_get_customer_ban($customer_id){
  $cid = (int)$customer_id;
  if ($cid <= 0) return null;

  // Request-scoped cache: the customer resolver and the endpoint it guards
  // both ask this question, and a ban write in the same request clears it.
  $cache =& dracodesk_customer_ban_cache_store();
  if (array_key_exists($cid, $cache)){
    return $cache[$cid];
  }

  global $wpdb;
  $p = dracodesk_table_prefix();
  $has_type = dracodesk_banned_customers_has_type_col();
  $row = $has_type
    ? $wpdb->get_row($wpdb->prepare("SELECT id,type,reason,expires_at,created_at FROM %i WHERE customer_id=%d LIMIT 1", $p . 'banned_customers', $cid), ARRAY_A)
    : $wpdb->get_row($wpdb->prepare("SELECT id,reason,expires_at,created_at FROM %i WHERE customer_id=%d LIMIT 1", $p . 'banned_customers', $cid), ARRAY_A);
  if (!$row){
    $cache[$cid] = null;
    return null;
  }

  $exp_ts = dracodesk_parse_datetime_ts(isset($row['expires_at']) ? $row['expires_at'] : '');
  if ($exp_ts > 0 && $exp_ts <= time()){
    $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE customer_id=%d", $p . 'banned_customers', $cid));
    $cache[$cid] = null;
    return null;
  }

  $cache[$cid] = array(
    'id' => (int)$row['id'],
    'type' => isset($row['type']) ? (string)$row['type'] : 'manual',
    'reason' => isset($row['reason']) ? (string)$row['reason'] : '',
    'expires_at' => isset($row['expires_at']) ? (string)$row['expires_at'] : null,
    'created_at' => isset($row['created_at']) ? (string)$row['created_at'] : null,
    'expires_ts' => $exp_ts,
  );
  return $cache[$cid];
}

function dracodesk_customer_ban_cache_clear($customer_id){
  $cid = (int)$customer_id;
  if ($cid <= 0) return;
  $cache =& dracodesk_customer_ban_cache_store();
  unset($cache[$cid]);
}

function dracodesk_customer_is_banned($customer_id){
  return dracodesk_get_customer_ban((int)$customer_id) ? true : false;
}

/**
 * Does the active ban block *existing sessions*?
 *
 * Automatic bans (repeated failed logins) only block new login attempts: a
 * customer who is already signed in keeps working. Manual bans are the
 * merchant's decision and block everything, including live sessions.
 *
 * @param int $customer_id
 * @return bool
 */
function dracodesk_customer_ban_blocks_sessions($customer_id){
  $ban = dracodesk_get_customer_ban((int)$customer_id);
  if (!$ban) return false;
  $type = isset($ban['type']) ? (string)$ban['type'] : 'manual';
  return ($type === 'manual');
}

/**
 * Create or update a customer ban.
 * $expires_at accepts null/empty (permanent), ISO datetime, unix timestamp, or mysql datetime.
 */
function dracodesk_ban_customer($customer_id, $reason = '', $expires_at = null, $type = 'manual'){
  $cid = (int)$customer_id;
  if ($cid <= 0) return false;

  $reason = sanitize_text_field((string)$reason);
  $type = in_array($type, array('manual','auto'), true) ? $type : 'manual';

  // Never downgrade an active manual ban to an automatic one. An attacker who
  // triggers five failed logins must not be able to turn the merchant's ban
  // into a temporary lock that spares existing sessions.
  if ($type === 'auto'){
    $existing_ban = dracodesk_get_customer_ban($cid);
    if ($existing_ban && isset($existing_ban['type']) && (string)$existing_ban['type'] === 'manual'){
      return true;
    }
  }

  $exp = null;
  if ($expires_at !== null && $expires_at !== ''){
    if (is_numeric($expires_at)){
      $exp = gmdate('Y-m-d H:i:s', (int)$expires_at);
    } else {
      $ts = strtotime((string)$expires_at);
      if ($ts){ $exp = gmdate('Y-m-d H:i:s', $ts); }
    }
  }

  global $wpdb;
  $p = dracodesk_table_prefix();
  $has_type = dracodesk_banned_customers_has_type_col();
  $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE customer_id=%d LIMIT 1", $p . 'banned_customers', $cid));
  if ($exists){
    $data   = $has_type ? array('reason' => $reason, 'expires_at' => $exp, 'type' => $type) : array('reason' => $reason, 'expires_at' => $exp);
    $format = $has_type ? array('%s','%s','%s') : array('%s','%s');
    $ok = $wpdb->update(
      $p.'banned_customers',
      $data,
      array('customer_id' => $cid),
      $format,
      array('%d')
    );
    if ($ok === false) return false;
  } else {
    $data   = $has_type ? array('customer_id' => $cid, 'type' => $type, 'reason' => $reason, 'expires_at' => $exp) : array('customer_id' => $cid, 'reason' => $reason, 'expires_at' => $exp);
    $format = $has_type ? array('%d','%s','%s','%s') : array('%d','%s','%s');
    $ok = $wpdb->insert(
      $p.'banned_customers',
      $data,
      $format
    );
    if (!$ok) return false;
  }

  // Automatic locks keep live sessions; only a manual ban revokes them.
  if ($type === 'manual' && function_exists('dracodesk_destroy_all_sessions')){
    dracodesk_destroy_all_sessions($cid);
  }
  if (function_exists('dracodesk_customer_ban_cache_clear')){
    dracodesk_customer_ban_cache_clear($cid);
  }
  return true;
}

function dracodesk_unban_customer($customer_id){
  $cid = (int)$customer_id;
  if ($cid <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $ok = $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE customer_id=%d", $p . 'banned_customers', $cid));
  if (function_exists('dracodesk_customer_ban_cache_clear')){
    dracodesk_customer_ban_cache_clear($cid);
  }
  return $ok !== false;
}

/**
 * Remove expired temporary customer bans.
 */
function dracodesk_cleanup_expired_customer_bans(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE expires_at IS NOT NULL AND expires_at <> '0000-00-00 00:00:00' AND expires_at < UTC_TIMESTAMP()", $p . 'banned_customers'));
}

/**
 * Revoke the WordPress session of a banned customer on the next request.
 *
 * The account ban already deletes the plugin's own session rows, but the
 * WordPress auth cookie is independent: in the customer app the dashboard is
 * driven by a token in localStorage, so a page refresh used to keep rendering
 * a half-broken shell until the user manually logged out. Logging out here —
 * before the page/REST request is served — makes a refresh behave like a real
 * logout without polling.
 *
 * The same rule applies to an `auth_only` IP ban: that scope means "no
 * authentication", so an already-issued session must stop being valid too
 * (site-wide bans are already handled by the IP request guard, which exits).
 */
function dracodesk_customer_ban_request_guard(){
  if (defined('WP_CLI') && WP_CLI) return;
  if (defined('DOING_CRON') && DOING_CRON) return;
  if (!is_user_logged_in()) return;
  if (current_user_can('manage_options')) return;

  $uid = get_current_user_id();
  if ($uid <= 0) return;
  // Staff accounts may also have a linked customer row; never log them out.
  // Role/capability checks are cached with the user object (no extra query).
  $user = wp_get_current_user();
  if ($user && (in_array('dracodesk_staff', (array) $user->roles, true) || user_can($user, 'dracodesk_staff'))){
    return;
  }

  $cid = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
  if ($cid <= 0) return;

  $should_logout = function_exists('dracodesk_customer_ban_blocks_sessions') ? dracodesk_customer_ban_blocks_sessions($cid) : false;
  // A scheduled-deletion account must not keep a WordPress session either: the
  // dashboard APIs are blocked by the customer resolver, but a live WP cookie
  // would still satisfy endpoints that authenticate by cookie alone.
  if (!$should_logout && function_exists('dracodesk_customer_deletion_pending')){
    $should_logout = dracodesk_customer_deletion_pending($cid);
  }
  if (!$should_logout && function_exists('dracodesk_ip_ban_request_blocks_sessions')){
    $should_logout = dracodesk_ip_ban_request_blocks_sessions();
  }
  if (!$should_logout) return;

  if (function_exists('dracodesk_destroy_all_sessions')){
    dracodesk_destroy_all_sessions($cid);
  }
  if (function_exists('wp_logout')){
    wp_logout();
  }
  if (function_exists('wp_clear_auth_cookie')){
    wp_clear_auth_cookie();
  }
}
add_action('init', 'dracodesk_customer_ban_request_guard', 2);

