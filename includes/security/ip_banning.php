<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Canonical IP normaliser.
 *
 * Accepts IPv4, IPv6, IPv4-mapped IPv6 (`::ffff:192.0.2.5`) and bracketed IPv6
 * with an optional port (`[2001:db8::1]:443`). Returns '' for anything that is
 * not a real IP, so a malformed header can never become a rate-limit key or a
 * ban row.
 */
function dracodesk_normalize_ip_value($ip){
  $ip = trim((string)$ip);
  if ($ip === '') return '';

  // [2001:db8::1]:443  or  [2001:db8::1]
  if (preg_match('/^\[([0-9a-fA-F:.]+)\](?::\d+)?$/', $ip, $m)){
    $ip = $m[1];
  } elseif (preg_match('/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/', $ip, $m)){
    // 192.0.2.5:443
    $ip = $m[1];
  }

  // IPv4-mapped IPv6 -> plain IPv4, so a ban on one form covers the other.
  if (stripos($ip, '::ffff:') === 0){
    $v4 = substr($ip, 7);
    if (filter_var($v4, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)){
      $ip = $v4;
    }
  }

  if (!filter_var($ip, FILTER_VALIDATE_IP)){
    return '';
  }
  return strtolower($ip);
}

/**
 * IPv4/IPv6 CIDR matcher (binary compare, no regex shortcuts).
 */
function dracodesk_ip_in_cidr($ip, $cidr){
  $ip = dracodesk_normalize_ip_value($ip);
  $cidr = trim((string)$cidr);
  if ($ip === '' || $cidr === '') return false;

  $parts = explode('/', $cidr, 2);
  $net = dracodesk_normalize_ip_value($parts[0]);
  if ($net === '') return false;

  $ip_bin = @inet_pton($ip);
  $net_bin = @inet_pton($net);
  if ($ip_bin === false || $net_bin === false || strlen($ip_bin) !== strlen($net_bin)){
    return false;
  }

  $max_bits = strlen($ip_bin) * 8;
  $bits = (isset($parts[1]) && $parts[1] !== '') ? (int)$parts[1] : $max_bits;
  if ($bits < 0) $bits = 0;
  if ($bits > $max_bits) $bits = $max_bits;

  $bytes = intdiv($bits, 8);
  $rem = $bits % 8;
  if ($bytes > 0 && strncmp($ip_bin, $net_bin, $bytes) !== 0){
    return false;
  }
  if ($rem === 0){
    return true;
  }
  $mask = (0xFF << (8 - $rem)) & 0xFF;
  return (ord($ip_bin[$bytes]) & $mask) === (ord($net_bin[$bytes]) & $mask);
}

function dracodesk_ip_in_ranges($ip, $ranges){
  if (!is_array($ranges)) return false;
  foreach ($ranges as $range){
    if (is_string($range) && $range !== '' && dracodesk_ip_in_cidr($ip, $range)){
      return true;
    }
  }
  return false;
}

/**
 * Cloudflare's published edge ranges.
 *
 * Two jobs:
 *  1. They are the ONLY proof that `CF-Connecting-IP` may be trusted (a direct
 *     request can never make REMOTE_ADDR fall inside one of these).
 *  2. They are hard-protected: banning an edge would block every site behind it.
 * Filterable so the list can be refreshed without a plugin release.
 */
function dracodesk_cloudflare_ip_ranges(){
  $ranges = array(
    // IPv4
    '173.245.48.0/20','103.21.244.0/22','103.22.200.0/22','103.31.4.0/22',
    '141.101.64.0/18','108.162.192.0/18','190.93.240.0/20','188.114.96.0/20',
    '197.234.240.0/22','198.41.128.0/17','162.158.0.0/15','104.16.0.0/13',
    '104.24.0.0/14','172.64.0.0/13','131.0.72.0/22',
    // IPv6
    '2400:cb00::/32','2606:4700::/32','2803:f800::/32','2405:b500::/32',
    '2405:8100::/32','2a06:98c0::/29','2c0f:f248::/32',
  );
  $ranges = apply_filters('dracodesk_cloudflare_ip_ranges', $ranges);
  if (is_string($ranges)) $ranges = explode(',', $ranges);
  return is_array($ranges) ? $ranges : array();
}

/**
 * Proxies whose forwarded headers we may trust.
 *
 * EMPTY by default: without an explicit list the plugin uses REMOTE_ADDR only,
 * which is the safe default on every ordinary host. Configure with:
 *   define('DRACODESK_TRUSTED_PROXIES', '10.0.0.0/8,192.168.0.0/16');
 * or the `dracodesk_trusted_proxies` filter.
 */
function dracodesk_trusted_proxies(){
  $ranges = array();
  if (defined('DRACODESK_TRUSTED_PROXIES')){
    $const = constant('DRACODESK_TRUSTED_PROXIES');
    if (is_array($const)){
      $ranges = $const;
    } elseif (is_string($const)){
      $ranges = explode(',', $const);
    }
  }
  $ranges = apply_filters('dracodesk_trusted_proxies', $ranges);
  if (is_string($ranges)) $ranges = explode(',', $ranges);
  if (!is_array($ranges)) return array();

  $out = array();
  foreach ($ranges as $range){
    $range = trim((string)$range);
    if ($range !== '') $out[] = $range;
  }
  return array_values(array_unique($out));
}

/**
 * Right-to-left X-Forwarded-For walk.
 *
 * The rightmost value is the one the nearest proxy wrote; the leftmost value is
 * whatever the client chose to send, so it must never be read first. We skip
 * every trusted proxy and Cloudflare edge and take the first real client.
 */
function dracodesk_resolve_forwarded_for($header, $cf_ranges, $proxy_ranges){
  $parts = explode(',', (string)$header);
  $ips = array();
  foreach ($parts as $part){
    $ip = dracodesk_normalize_ip_value($part);
    if ($ip !== '') $ips[] = $ip;
  }

  for ($i = count($ips) - 1; $i >= 0; $i--){
    $ip = $ips[$i];
    if (dracodesk_ip_in_ranges($ip, $cf_ranges)) continue;
    if (dracodesk_ip_in_ranges($ip, $proxy_ranges)) continue;
    return $ip;
  }
  return '';
}

/**
 * The visitor's real IP.
 *
 * Security model:
 *  - REMOTE_ADDR is the base and the only value trusted by default.
 *  - Forwarded headers are read ONLY when REMOTE_ADDR is a trusted proxy.
 *  - Cloudflare's CF-Connecting-IP is trusted only when REMOTE_ADDR is inside
 *    Cloudflare's published ranges (a direct request cannot fake that).
 *  - HTTP_CLIENT_IP is never read (no legitimate proxy relies on it).
 *  - The result is validated and normalised; garbage never returns.
 *
 * Hosts behind Cloudflare Tunnel or a local reverse proxy see REMOTE_ADDR as
 * 127.0.0.1. Add 127.0.0.1/32 (or the proxy's CIDR) to
 * DRACODESK_TRUSTED_PROXIES so the forwarded headers are read; otherwise the
 * resolver deliberately keeps the proxy address and the guard fails open
 * instead of blocking every visitor.
 */
if (!function_exists('dracodesk_get_request_ip')){
  function dracodesk_get_request_ip(){
    // The resolver runs on every request (guard + every auth endpoint). Cache
    // the answer for the exact header combination so the CIDR checks happen
    // once, not once per caller.
    static $cache = array();

    $remote_raw = (isset($_SERVER['REMOTE_ADDR']) && is_string($_SERVER['REMOTE_ADDR'])) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    $cf_raw = (isset($_SERVER['HTTP_CF_CONNECTING_IP']) && is_string($_SERVER['HTTP_CF_CONNECTING_IP'])) ? sanitize_text_field(wp_unslash($_SERVER['HTTP_CF_CONNECTING_IP'])) : '';
    $xff_raw = (isset($_SERVER['HTTP_X_FORWARDED_FOR']) && is_string($_SERVER['HTTP_X_FORWARDED_FOR'])) ? sanitize_text_field(wp_unslash($_SERVER['HTTP_X_FORWARDED_FOR'])) : '';
    $cache_key = md5($remote_raw . '|' . $cf_raw . '|' . $xff_raw);
    if (array_key_exists($cache_key, $cache)){
      return $cache[$cache_key];
    }

    $remote = dracodesk_normalize_ip_value($remote_raw);
    if ($remote === ''){
      $cache[$cache_key] = 'unknown';
      return 'unknown';
    }

    $cf_ranges = dracodesk_cloudflare_ip_ranges();
    $proxy_ranges = dracodesk_trusted_proxies();
    $remote_is_cf = dracodesk_ip_in_ranges($remote, $cf_ranges);
    $remote_is_proxy = $remote_is_cf || dracodesk_ip_in_ranges($remote, $proxy_ranges);

    $resolved = '';
    if ($remote_is_proxy){
      if ($remote_is_cf && $cf_raw !== ''){
        $resolved = dracodesk_normalize_ip_value($cf_raw);
      }
      if ($resolved === '' && $xff_raw !== ''){
        $resolved = dracodesk_resolve_forwarded_for(
          $xff_raw,
          $cf_ranges,
          $proxy_ranges
        );
      }
    }

    $ip = $resolved !== '' ? $resolved : $remote;
    $ip = apply_filters('dracodesk_request_ip', $ip, $remote);
    $ip = dracodesk_normalize_ip_value($ip);
    $cache[$cache_key] = ($ip !== '' ? $ip : 'unknown');
    return $cache[$cache_key];
  }
}

/**
 * The server's own addresses.
 *
 * SERVER_ADDR / LOCAL_ADDR are always collected (cheap). Resolving the site
 * hostname (DNS) is optional: only ban creation pays for it, never the hot
 * request guard.
 */
function dracodesk_server_ip_addresses($resolve_host = true){
  static $cache = array();
  $cache_key = $resolve_host ? '1' : '0';
  if (isset($cache[$cache_key])) return $cache[$cache_key];

  $ips = array();
  foreach (array('SERVER_ADDR','LOCAL_ADDR') as $key){
    if (!empty($_SERVER[$key]) && is_string($_SERVER[$key])){
      $ip = dracodesk_normalize_ip_value(sanitize_text_field(wp_unslash($_SERVER[$key])));
      if ($ip !== '') $ips[] = $ip;
    }
  }

  if ($resolve_host && function_exists('home_url') && function_exists('wp_parse_url')){
    $host = wp_parse_url(home_url('/'), PHP_URL_HOST);
    if (is_string($host) && $host !== ''){
      $resolved = @gethostbyname($host);
      if (is_string($resolved) && $resolved !== $host){
        $ip = dracodesk_normalize_ip_value($resolved);
        if ($ip !== '') $ips[] = $ip;
      }
    }
  }

  $cache[$cache_key] = array_values(array_unique($ips));
  return $cache[$cache_key];
}

/**
 * Ranges that must NEVER become a ban row: loopback, private, link-local,
 * CGNAT, reserved/documentation, multicast, IPv6 special, Cloudflare edges,
 * configured proxies and the server itself.
 */
function dracodesk_ip_ban_hard_protected_ranges(){
  $ranges = array(
    '0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
    '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.168.0.0/16',
    '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/4',
    '240.0.0.0/4','255.255.255.255/32',
    '::/128','::1/128','fc00::/7','fe80::/10','ff00::/8','2001:db8::/32',
  );
  $ranges = apply_filters('dracodesk_ip_ban_protected_ranges', $ranges);
  if (is_string($ranges)) $ranges = explode(',', $ranges);
  return is_array($ranges) ? $ranges : array();
}

function dracodesk_ip_ban_is_hard_protected($ip, $include_server = true){
  static $cache = array();
  $ip = dracodesk_normalize_ip_value($ip);
  $cache_key = $ip . '|' . ($include_server ? '1' : '0');
  if (array_key_exists($cache_key, $cache)){
    return $cache[$cache_key];
  }

  $result = false;
  if ($ip === ''){
    $result = true;
  } elseif (dracodesk_ip_in_ranges($ip, dracodesk_ip_ban_hard_protected_ranges())){
    $result = true;
  } elseif (dracodesk_ip_in_ranges($ip, dracodesk_cloudflare_ip_ranges())){
    $result = true;
  } elseif (dracodesk_ip_in_ranges($ip, dracodesk_trusted_proxies())){
    $result = true;
  } elseif ($include_server && in_array($ip, dracodesk_server_ip_addresses(true), true)){
    $result = true;
  } elseif (!$include_server && in_array($ip, dracodesk_server_ip_addresses(false), true)){
    // SERVER_ADDR/LOCAL_ADDR are cheap: the hot guard still refuses a ban on
    // the machine it is running on without paying for a DNS lookup.
    $result = true;
  }

  $cache[$cache_key] = $result;
  return $result;
}

function dracodesk_ip_ban_is_own_ip($ip){
  $ip = dracodesk_normalize_ip_value($ip);
  if ($ip === '') return false;
  $me = dracodesk_get_request_ip();
  return ($me !== '' && $me !== 'unknown' && $me === $ip);
}

/**
 * Why this address may not be banned ('' = allowed).
 *
 * `$force` only bypasses the "this is your own current IP" rule, and only via an
 * explicit REST request. Hard-protected ranges (CDN / server / private /
 * loopback) can never be forced.
 */
function dracodesk_ip_ban_protection_reason($ip, $force = false, $check_own = true){
  $ip = dracodesk_normalize_ip_value($ip);
  if ($ip === '') return 'invalid_ip';
  if (dracodesk_ip_ban_is_hard_protected($ip)) return 'protected_ip';
  // The "own IP" rule protects the operator from a manual click. Automatic
  // protection must be allowed to ban the request's own address; otherwise no
  // automatic ban could ever be written (the target is always the requester).
  if ($check_own && !$force && dracodesk_ip_ban_is_own_ip($ip)) return 'own_ip';
  return '';
}

function dracodesk_ip_ban_option_name(){
  return 'dracodesk_banned_ips_cache';
}

function dracodesk_ip_ban_scope_normalize($scope, $type = 'auto'){
  $s = strtolower(trim((string)$scope));
  if ($s === 'site_wide' || $s === 'auth_only'){
    return $s;
  }
  $t = strtolower(trim((string)$type));
  return ($t === 'manual') ? 'site_wide' : 'auth_only';
}

function dracodesk_ip_ban_row_scope($row){
  $type = isset($row['type']) ? (string)$row['type'] : 'auto';
  $scope = isset($row['scope']) ? (string)$row['scope'] : '';
  $normalized = dracodesk_ip_ban_scope_normalize($scope, $type);

  // An automatic ban is never allowed to block the whole site. This also
  // neutralises rows written by older versions: the level-3/4 escalation and
  // the forgot-password escalation used to create `site_wide` rows with these
  // exact reason prefixes, so they are downgraded on read instead of locking a
  // shared IP out of the site.
  if ($type === 'auto'){
    return 'auth_only';
  }
  $reason = isset($row['reason']) ? (string)$row['reason'] : '';
  if (stripos($reason, 'Automatic comprehensive IP block') === 0){
    return 'auth_only';
  }
  if (stripos($reason, 'Auto site-wide IP block') === 0){
    return 'auth_only';
  }

  return $normalized;
}

function dracodesk_ip_ban_has_scope_column(){
  static $has = null;
  if ($has !== null){
    return $has;
  }
  global $wpdb;
  $p = dracodesk_table_prefix();
  $has = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'banned_ips', 'scope')) ? true : false;
  return $has;
}

function dracodesk_ip_ban_normalize_ip($ip){
  $raw = strtolower(trim((string)$ip));
  if ($raw === '') return '';
  if ($raw === 'localhost') return 'localhost';
  return dracodesk_normalize_ip_value($raw);
}

function dracodesk_ip_ban_support_path(){
  $auth = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  // Complaint feature must be explicitly enabled and a support page URL must be set,
  // otherwise the support page is NOT exempted from the site-wide ban guard.
  if (!is_array($auth) || empty($auth['complaint_enabled'])){
    return '';
  }
  $url = '';
  if (!empty($auth['support_page_url'])){
    $url = (string)$auth['support_page_url'];
  }
  if ($url === '') return '';
  $parts = wp_parse_url($url);
  if (!is_array($parts) || empty($parts['path'])) return '';
  $path = '/'.ltrim((string)$parts['path'], '/');
  if ($path !== '/' && substr($path, -1) === '/'){
    $path = rtrim($path, '/');
  }
  return $path;
}

function dracodesk_ip_ban_request_path(){
  $uri = isset($_SERVER['REQUEST_URI']) ? sanitize_text_field(wp_unslash($_SERVER['REQUEST_URI'])) : '/';
  if ($uri === '') $uri = '/';
  $parts = wp_parse_url($uri);
  $path = is_array($parts) && isset($parts['path']) ? (string)$parts['path'] : '/';
  $path = '/'.ltrim($path, '/');
  if ($path !== '/' && substr($path, -1) === '/'){
    $path = rtrim($path, '/');
  }
  return $path;
}

function dracodesk_ip_ban_is_rest_request(){
  if (defined('REST_REQUEST') && REST_REQUEST) return true;
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $route = isset($_GET['rest_route']) ? sanitize_text_field(wp_unslash($_GET['rest_route'])) : '';
  if ($route !== '') return true;
  $path = dracodesk_ip_ban_request_path();
  if (strpos($path, '/wp-json/') === 0) return true;
  return false;
}

function dracodesk_ip_ban_is_support_whitelisted_request(){
  $support_path = dracodesk_ip_ban_support_path();
  if ($support_path === '') return false;

  // Allow viewing support page.
  $request_path = dracodesk_ip_ban_request_path();
  if ($request_path === $support_path) return true;

  // Allow support form submission handler.
  $is_admin_post = (basename($request_path) === 'admin-post.php');
  if ($is_admin_post){
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $action = isset($_REQUEST['action']) ? sanitize_text_field(wp_unslash((string)$_REQUEST['action'])) : '';
    if ($action === 'dracodesk_support_submit') return true;
  }

  return false;
}

function dracodesk_ip_ban_cache_from_db(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $has_scope = dracodesk_ip_ban_has_scope_column();
  $rows = $has_scope
    ? $wpdb->get_results($wpdb->prepare("SELECT ip,type,reason,expires_at,scope FROM %i", $p . 'banned_ips'), ARRAY_A)
    : $wpdb->get_results($wpdb->prepare("SELECT ip,type,reason,expires_at FROM %i", $p . 'banned_ips'), ARRAY_A);
  $items = array();
  $now = time();
  if (is_array($rows)){
    foreach($rows as $r){
      $ip = dracodesk_ip_ban_normalize_ip(isset($r['ip']) ? $r['ip'] : '');
      if ($ip === '') continue;
      $exp = isset($r['expires_at']) ? (string)$r['expires_at'] : null;
      $exp_ts = dracodesk_parse_datetime_ts($exp);
      if ($exp_ts > 0 && $exp_ts <= $now){
        continue;
      }
      $items[$ip] = array(
        'ip' => $ip,
        'type' => (isset($r['type']) && (string)$r['type'] === 'manual') ? 'manual' : 'auto',
        'scope' => dracodesk_ip_ban_row_scope($r),
        'reason' => isset($r['reason']) ? (string)$r['reason'] : '',
        'expires_at' => $exp ?: null,
        'expires_ts' => $exp_ts,
      );
    }
  }

  $cache = array(
    'updated_at' => time(),
    'items' => $items,
  );
  update_option(dracodesk_ip_ban_option_name(), $cache, false);
  return $cache;
}

function dracodesk_ip_ban_get_cache($force_refresh = false){
  // A request-scoped cache held in a global (not a function static) so that a
  // write in the same request can invalidate it. The request guard now reads
  // this cache on `init`; without invalidation, a just-created ban would still
  // be invisible to the code that reads it back after the write.
  global $dracodesk_ip_ban_runtime_cache;

  if ($force_refresh){
    $dracodesk_ip_ban_runtime_cache = null;
  }
  if (is_array($dracodesk_ip_ban_runtime_cache)) return $dracodesk_ip_ban_runtime_cache;

  $raw = get_option(dracodesk_ip_ban_option_name(), null);
  if ($force_refresh || !is_array($raw) || !isset($raw['items']) || !is_array($raw['items'])){
    $raw = dracodesk_ip_ban_cache_from_db();
  }

  $dracodesk_ip_ban_runtime_cache = $raw;
  return $dracodesk_ip_ban_runtime_cache;
}

function dracodesk_ip_ban_refresh_cache(){
  global $dracodesk_ip_ban_runtime_cache;
  $dracodesk_ip_ban_runtime_cache = dracodesk_ip_ban_cache_from_db();
  return $dracodesk_ip_ban_runtime_cache;
}

function dracodesk_ip_ban_cleanup_expired(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE expires_at IS NOT NULL AND expires_at <> '0000-00-00 00:00:00' AND expires_at < UTC_TIMESTAMP()", $p . 'banned_ips'));
  dracodesk_ip_ban_refresh_cache();
}

function dracodesk_ip_ban_maybe_cleanup(){
  $key = 'dracodesk_ip_ban_cleanup_lock';
  if (get_transient($key)) return;
  set_transient($key, 1, 15 * MINUTE_IN_SECONDS);
  dracodesk_ip_ban_cleanup_expired();
}

function dracodesk_get_ip_ban($ip){
  $nip = dracodesk_ip_ban_normalize_ip($ip);
  if ($nip === '' || $nip === 'unknown') return null;

  $cache = dracodesk_ip_ban_get_cache();
  $items = isset($cache['items']) && is_array($cache['items']) ? $cache['items'] : array();
  if (!isset($items[$nip])) return null;
  $row = $items[$nip];
  $exp_ts = isset($row['expires_ts']) ? (int)$row['expires_ts'] : dracodesk_parse_datetime_ts(isset($row['expires_at']) ? $row['expires_at'] : '');
  if ($exp_ts > 0 && $exp_ts <= time()){
    dracodesk_ip_ban_maybe_cleanup();
    return null;
  }
  return $row;
}

function dracodesk_ip_is_banned($ip, $type = null, $scope = null){
  $row = dracodesk_get_ip_ban($ip);
  if (!$row) return false;
  if ($type !== null && ((string)$row['type'] !== (string)$type)){
    return false;
  }
  if ($scope !== null){
    $row_scope = isset($row['scope']) ? (string)$row['scope'] : dracodesk_ip_ban_scope_normalize('', isset($row['type']) ? (string)$row['type'] : 'auto');
    if ($row_scope !== (string)$scope){
      return false;
    }
  }
  return true;
}

/**
 * Scope of an active ban covering the current request's IP ('' when none).
 *
 * Kept separate from the request guard because "is this request allowed to
 * browse?" (site_wide) and "is this request allowed to stay authenticated?"
 * (site_wide + auth_only) are different questions.
 */
function dracodesk_ip_ban_request_scope(){
  if (!function_exists('dracodesk_get_request_ip')) return '';
  $ip = dracodesk_get_request_ip();
  if ($ip === '' || $ip === 'unknown') return '';

  $ban = dracodesk_get_ip_ban($ip);
  if (!is_array($ban)) return '';

  $scope = isset($ban['scope']) ? (string)$ban['scope'] : '';
  if ($scope !== 'site_wide' && $scope !== 'auth_only'){
    $scope = dracodesk_ip_ban_scope_normalize('', isset($ban['type']) ? (string)$ban['type'] : 'auto');
  }
  return $scope;
}

/**
 * True when the current IP holds any active ban. An `auth_only` ban means
 * sign-in *and* existing authenticated sessions are revoked; it must never be
 * confused with the site_wide browser block, which is handled by the request
 * guard below.
 */
function dracodesk_ip_ban_request_auth_blocked(){
  $scope = dracodesk_ip_ban_request_scope();
  return ($scope === 'auth_only' || $scope === 'site_wide');
}

/**
 * IP ban row covering the current request (null when none).
 *
 * @return array|null
 */
function dracodesk_ip_ban_request_row(){
  if (!function_exists('dracodesk_get_request_ip')) return null;
  $ip = dracodesk_get_request_ip();
  if ($ip === '' || $ip === 'unknown') return null;
  $ban = dracodesk_get_ip_ban($ip);
  return is_array($ban) ? $ban : null;
}

/**
 * Does the active IP ban invalidate *existing sessions*?
 *
 * Automatic IP bans (repeated failures) are temporary and only block new
 * authentication; manual IP bans are the operator's decision and revoke live
 * sessions too.
 *
 * @return bool
 */
function dracodesk_ip_ban_request_blocks_sessions(){
  $ban = dracodesk_ip_ban_request_row();
  if (!is_array($ban)) return false;
  $type = isset($ban['type']) ? (string)$ban['type'] : 'auto';
  return ($type === 'manual');
}

function dracodesk_ip_ban_upsert($ip, $type = 'auto', $reason = '', $expires_at = null, $scope = null, $force = false){
  $nip = dracodesk_ip_ban_normalize_ip($ip);
  if ($nip === '' || $nip === 'unknown') return false;
  $type = ((string)$type === 'manual') ? 'manual' : 'auto';

  // Automatic protection may lengthen but never widen: an auto ban is always
  // auth_only. Only a human (manual) action can block the whole site.
  if ($type !== 'manual'){
    $scope = 'auth_only';
  }
  $scope = dracodesk_ip_ban_scope_normalize($scope, $type);
  $reason = sanitize_text_field((string)$reason);

  // Hard-protected addresses (CDN edges, the server, private/loopback ranges)
  // can never be banned. The acting admin's own current IP needs an explicit
  // `force` (REST only), so a normal UI click cannot lock the operator out.
  if (dracodesk_ip_ban_protection_reason($nip, (bool)$force, $type === 'manual') !== ''){
    return false;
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
  if ($type === 'manual' && ($exp === null || $exp === '')){
    $exp = null;
  }
  // Automatic protection is always temporary: never let an auto caller create
  // a permanent row by forgetting the expiry.
  if ($type !== 'manual' && ($exp === null || $exp === '')){
    $exp = gmdate('Y-m-d H:i:s', time() + HOUR_IN_SECONDS);
  }

  global $wpdb;
  $p = dracodesk_table_prefix();
  $has_scope = dracodesk_ip_ban_has_scope_column();
  $row = $has_scope
    ? $wpdb->get_row($wpdb->prepare("SELECT id,type,expires_at,scope FROM %i WHERE ip=%s LIMIT 1", $p . 'banned_ips', $nip), ARRAY_A)
    : $wpdb->get_row($wpdb->prepare("SELECT id,type,expires_at FROM %i WHERE ip=%s LIMIT 1", $p . 'banned_ips', $nip), ARRAY_A);
  if ($row){
    $current_type = isset($row['type']) ? (string)$row['type'] : 'auto';
    $current_scope = dracodesk_ip_ban_row_scope($row);
    if ($current_type === 'manual' && $current_scope === 'site_wide' && ($type !== 'manual' || $scope !== 'site_wide')){
      return true;
    }

    // Preserve longer temporary window on auto->auto updates.
    if ($current_type === 'auto' && $type === 'auto'){
      $cur_ts = dracodesk_parse_datetime_ts(isset($row['expires_at']) ? $row['expires_at'] : '');
      $new_ts = dracodesk_parse_datetime_ts($exp);
      if ($cur_ts > $new_ts){ $exp = isset($row['expires_at']) ? (string)$row['expires_at'] : $exp; }
    }

    $data = array('type'=>$type, 'reason'=>$reason, 'expires_at'=>$exp);
    $fmt = array('%s','%s','%s');
    if ($has_scope){
      $data['scope'] = $scope;
      $fmt[] = '%s';
    }
    $ok = $wpdb->update($p.'banned_ips', $data, array('ip'=>$nip), $fmt, array('%s'));
    if ($ok === false) return false;
  } else {
    $data = array('ip'=>$nip, 'type'=>$type, 'reason'=>$reason, 'expires_at'=>$exp);
    $fmt = array('%s','%s','%s','%s');
    if ($has_scope){
      $data['scope'] = $scope;
      $fmt[] = '%s';
    }
    $ok = $wpdb->insert($p.'banned_ips', $data, $fmt);
    if (!$ok) return false;
  }

  dracodesk_ip_ban_refresh_cache();
  return true;
}

function dracodesk_ip_unban($ip){
  $nip = dracodesk_ip_ban_normalize_ip($ip);
  if ($nip === '' || $nip === 'unknown') return false;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE ip=%s", $p . 'banned_ips', $nip));
  dracodesk_ip_ban_refresh_cache();
  return true;
}

function dracodesk_find_customer_ips($customer_id){
  $cid = (int)$customer_id;
  if ($cid <= 0) return array();
  $ips = array();
  global $wpdb;
  $p = dracodesk_table_prefix();

  // 1) registration_ip column (if exists). Column existence never changes at
  // runtime, so resolve it once instead of once per listed customer.
  static $has_reg_ip = null;
  if ($has_reg_ip === null){
    $has_reg_ip = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'registration_ip')) ? true : false;
  }
  if ($has_reg_ip){
    $reg_ip = $wpdb->get_var($wpdb->prepare("SELECT registration_ip FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
    $nip = dracodesk_ip_ban_normalize_ip($reg_ip);
    if ($nip !== '') $ips[$nip] = true;
  }

  // 2) recent support logs by customer.
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT ip FROM %i WHERE customer_id=%d ORDER BY created_at DESC LIMIT 10", $p . 'support_logs',
    $cid
  ), ARRAY_A);
  if (is_array($rows)){
    foreach($rows as $r){
      $nip = dracodesk_ip_ban_normalize_ip(isset($r['ip']) ? $r['ip'] : '');
      if ($nip !== '') $ips[$nip] = true;
    }
  }

  // 3) recent Woo order IP by linked WP user.
  $uid = function_exists('dracodesk_find_wp_user_by_customer') ? (int)dracodesk_find_wp_user_by_customer($cid) : 0;
  if ($uid > 0){
    $ip_rows = $wpdb->get_results($wpdb->prepare(
      "SELECT pm.meta_value FROM %i pm
       INNER JOIN %i p ON p.ID = pm.post_id
       INNER JOIN %i cu ON cu.post_id = p.ID AND cu.meta_key='_customer_user'
       WHERE pm.meta_key='_customer_ip_address'
         AND p.post_type IN ('shop_order','shop_order_placehold')
         AND cu.meta_value=%d
       ORDER BY p.post_date_gmt DESC LIMIT 10", $wpdb->postmeta, $wpdb->posts, $wpdb->postmeta,
      $uid
    ), ARRAY_A);
    if (is_array($ip_rows)){
      foreach($ip_rows as $r){
        $nip = dracodesk_ip_ban_normalize_ip(isset($r['meta_value']) ? $r['meta_value'] : '');
        if ($nip !== '') $ips[$nip] = true;
      }
    }
  }

  return array_keys($ips);
}

function dracodesk_ip_ban_block_page_strings(){
  $locale = function_exists('get_locale') ? get_locale() : 'en_US';
  $lang = strtolower(substr($locale, 0, 2));

  $strings = array(
    'en' => array(
      'page_title'     => 'Access Restricted',
      'heading'        => 'Access Restricted',
      'temp_line1'     => 'Access to this site has been temporarily restricted.',
      'perm_line1'     => 'Access to this site has been restricted.',
      'reason'         => 'Unusual activity that violates security policies.',
      'reason_label'   => 'Reason',
      'duration_label' => 'Duration',
      'hours'          => 'hours',
      'hour'           => 'hour',
      'minutes'        => 'minutes',
      'minute'         => 'minute',
      'help'           => 'If you believe this block was made in error, please contact the site administration.',
      'support_btn'    => 'Contact Support',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'ar' => array(
      'page_title'     => 'تقييد الوصول',
      'heading'        => 'تم تقييد الوصول',
      'temp_line1'     => 'تم تقييد الوصول إلى هذا الموقع مؤقتاً.',
      'perm_line1'     => 'تم تقييد الوصول إلى هذا الموقع.',
      'reason'         => 'نشاط غير معتاد يخالف سياسات الأمان.',
      'reason_label'   => 'السبب',
      'duration_label' => 'المدة',
      'hours'          => 'ساعة',
      'hour'           => 'ساعة',
      'minutes'        => 'دقيقة',
      'minute'         => 'دقيقة',
      'help'           => 'يرجى التواصل مع إدارة الموقع إذا كنت تعتقد أن هذا الحظر حدث بالخطأ.',
      'support_btn'    => 'تواصل مع الدعم',
      'dir'            => 'rtl',
      'font'           => "Tahoma, 'Segoe UI', Arial, sans-serif",
    ),
    'de' => array(
      'page_title'     => 'Zugriff eingeschränkt',
      'heading'        => 'Zugriff eingeschränkt',
      'temp_line1'     => 'Der Zugriff auf diese Website wurde vorübergehend eingeschränkt.',
      'perm_line1'     => 'Der Zugriff auf diese Website wurde eingeschränkt.',
      'reason'         => 'Ungewöhnliche Aktivitäten, die gegen die Sicherheitsrichtlinien verstoßen.',
      'reason_label'   => 'Grund',
      'duration_label' => 'Dauer',
      'hours'          => 'Stunden',
      'hour'           => 'Stunde',
      'minutes'        => 'Minuten',
      'minute'         => 'Minute',
      'help'           => 'Bitte kontaktieren Sie die Seitenverwaltung, wenn Sie glauben, dass diese Sperrung irrtümlich erfolgt ist.',
      'support_btn'    => 'Support kontaktieren',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'fr' => array(
      'page_title'     => 'Accès restreint',
      'heading'        => 'Accès restreint',
      'temp_line1'     => "L'accès à ce site a été temporairement restreint.",
      'perm_line1'     => "L'accès à ce site a été restreint.",
      'reason'         => 'Activité inhabituelle en violation des politiques de sécurité.',
      'reason_label'   => 'Raison',
      'duration_label' => 'Durée',
      'hours'          => 'heures',
      'hour'           => 'heure',
      'minutes'        => 'minutes',
      'minute'         => 'minute',
      'help'           => "Veuillez contacter l'administration du site si vous pensez que ce blocage est une erreur.",
      'support_btn'    => 'Contacter le support',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'es' => array(
      'page_title'     => 'Acceso restringido',
      'heading'        => 'Acceso restringido',
      'temp_line1'     => 'El acceso a este sitio ha sido restringido temporalmente.',
      'perm_line1'     => 'El acceso a este sitio ha sido restringido.',
      'reason'         => 'Actividad inusual que viola las políticas de seguridad.',
      'reason_label'   => 'Motivo',
      'duration_label' => 'Duración',
      'hours'          => 'horas',
      'hour'           => 'hora',
      'minutes'        => 'minutos',
      'minute'         => 'minuto',
      'help'           => 'Comuníquese con la administración del sitio si cree que este bloqueo fue un error.',
      'support_btn'    => 'Contactar soporte',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'hi' => array(
      'page_title'     => 'पहुँच प्रतिबंधित',
      'heading'        => 'पहुँच प्रतिबंधित',
      'temp_line1'     => 'इस साइट तक पहुँच अस्थायी रूप से प्रतिबंधित कर दी गई है।',
      'perm_line1'     => 'इस साइट तक पहुँच प्रतिबंधित कर दी गई है।',
      'reason'         => 'सुरक्षा नीतियों का उल्लंघन करने वाली असामान्य गतिविधि।',
      'reason_label'   => 'कारण',
      'duration_label' => 'अवधि',
      'hours'          => 'घंटे',
      'hour'           => 'घंटा',
      'minutes'        => 'मिनट',
      'minute'         => 'मिनट',
      'help'           => 'यदि आपको लगता है कि यह ब्लॉक गलती से हुआ है, तो कृपया साइट प्रशासन से संपर्क करें।',
      'support_btn'    => 'सहायता से संपर्क करें',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'pt' => array(
      'page_title'     => 'Acesso restrito',
      'heading'        => 'Acesso restrito',
      'temp_line1'     => 'O acesso a este site foi temporariamente restrito.',
      'perm_line1'     => 'O acesso a este site foi restrito.',
      'reason'         => 'Atividade incomum que viola as políticas de segurança.',
      'reason_label'   => 'Motivo',
      'duration_label' => 'Duração',
      'hours'          => 'horas',
      'hour'           => 'hora',
      'minutes'        => 'minutos',
      'minute'         => 'minuto',
      'help'           => 'Entre em contato com a administração do site se acreditar que este bloqueio foi um erro.',
      'support_btn'    => 'Contatar suporte',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
    'ru' => array(
      'page_title'     => 'Доступ ограничен',
      'heading'        => 'Доступ ограничен',
      'temp_line1'     => 'Доступ к этому сайту временно ограничен.',
      'perm_line1'     => 'Доступ к этому сайту ограничен.',
      'reason'         => 'Необычная активность, нарушающая политику безопасности.',
      'reason_label'   => 'Причина',
      'duration_label' => 'Длительность',
      'hours'          => 'часов',
      'hour'           => 'час',
      'minutes'        => 'минут',
      'minute'         => 'минута',
      'help'           => 'Пожалуйста, свяжитесь с администрацией сайта, если считаете, что блокировка произошла по ошибке.',
      'support_btn'    => 'Связаться с поддержкой',
      'dir'            => 'ltr',
      'font'           => "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    ),
  );

  return isset($strings[$lang]) ? $strings[$lang] : $strings['en'];
}

function dracodesk_ip_ban_format_duration($seconds, $s){
  $seconds = max(0, (int)$seconds);
  if ($seconds <= 0) return '';
  $h = floor($seconds / 3600);
  $m = ceil(($seconds % 3600) / 60);
  if ($h >= 1 && $m > 0 && $m < 60){
    $h_label = ($h == 1) ? $s['hour'] : $s['hours'];
    $m_label = ($m == 1) ? $s['minute'] : $s['minutes'];
    return $h . ' ' . $h_label . ' ' . $m . ' ' . $m_label;
  }
  if ($h >= 1){
    $h_label = ($h == 1) ? $s['hour'] : $s['hours'];
    return $h . ' ' . $h_label;
  }
  $m_label = ($m == 1) ? $s['minute'] : $s['minutes'];
  return $m . ' ' . $m_label;
}

function dracodesk_ip_ban_emit_block_response($ban_row){
  $code = 403;
  status_header($code);
  nocache_headers();

  $ban_type = 'manual';
  $exp_ts   = 0;
  if (is_array($ban_row)){
    $ban_type = isset($ban_row['type']) ? (string)$ban_row['type'] : 'auto';
    $exp_ts   = isset($ban_row['expires_ts']) ? (int)$ban_row['expires_ts'] : 0;
    if ($exp_ts <= 0 && !empty($ban_row['expires_at'])){
      $exp_ts = dracodesk_parse_datetime_ts($ban_row['expires_at']);
    }
  }
  $is_temporary = ($exp_ts > 0 && $exp_ts > time());
  $remaining    = $is_temporary ? ($exp_ts - time()) : 0;

  // Tell well-behaved clients how long to wait (the JSON body also carries it).
  if ($is_temporary && $remaining > 0){
    @header('Retry-After: ' . (int)$remaining);
  }

  $support_url = '';
  $auth = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  // Show complaint button only when the complaint feature is enabled AND a support page URL is set.
  if (is_array($auth) && !empty($auth['complaint_enabled']) && !empty($auth['support_page_url'])){
    $support_url = esc_url((string)$auth['support_page_url']);
  }

  // AJAX / REST: JSON response.
  if ((function_exists('wp_doing_ajax') && wp_doing_ajax()) || dracodesk_ip_ban_is_rest_request()){
    $json = array(
      'success'    => false,
      'error'      => 'ip_banned',
      'code'       => $is_temporary ? 'ip_banned_site_wide' : 'ip_banned_manual',
      'message'    => 'Access denied.',
      'temporary'  => $is_temporary,
    );
    if ($is_temporary && $remaining > 0){
      $json['retry_after'] = $remaining;
    }
    if ($support_url !== ''){
      $json['support_url'] = $support_url;
    }
    wp_send_json($json, $code);
  }

  // Full HTML block page.
  $s = dracodesk_ip_ban_block_page_strings();
  $line1 = $is_temporary ? esc_html($s['temp_line1']) : esc_html($s['perm_line1']);
  $duration_html = '';
  if ($is_temporary && $remaining > 0){
    $dur = dracodesk_ip_ban_format_duration($remaining, $s);
    if ($dur !== ''){
      $duration_html = '<div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span style="color:#64748b;font-size:14px;font-weight:600">'.esc_html($s['duration_label']).':</span><span style="color:#0f172a;font-size:15px;font-weight:700">'.esc_html($dur).'</span></div>';
    }
  }
  $support_btn = '';
  if ($support_url !== ''){
    $support_btn = '<a href="'.esc_attr($support_url).'" style="display:inline-block;margin-top:8px;padding:11px 28px;background:#1e293b;color:#fff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:700;letter-spacing:0.3px;transition:background .2s" onmouseover="this.style.background=\'#334155\'" onmouseout="this.style.background=\'#1e293b\'">'.esc_html($s['support_btn']).'</a>';
  }

  // Standalone ban page: it is sent before the theme loads and intentionally
  // does not call wp_head()/wp_footer(), so wp_enqueue_* cannot reach it. The
  // CSS still goes through the WordPress style registry instead of a hand-built
  // <style> tag.
  $ban_css = '*{margin:0;padding:0;box-sizing:border-box}' . "\n"
    . 'body{min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#f1f5f9 0%,#e2e8f0 100%);font-family:' . $s['font'] . ';color:#0f172a;padding:20px}' . "\n"
    . '.ban-card{width:100%;max-width:520px;background:#fff;border-radius:20px;box-shadow:0 4px 24px rgba(0,0,0,.06),0 1px 4px rgba(0,0,0,.04);padding:44px 40px;text-align:center}' . "\n"
    . '.ban-icon{width:64px;height:64px;margin:0 auto 20px;border-radius:50%;background:linear-gradient(135deg,#fef2f2,#fee2e2);display:flex;align-items:center;justify-content:center}' . "\n"
    . '.ban-icon svg{width:32px;height:32px;color:#dc2626}' . "\n"
    . '.ban-heading{font-size:22px;font-weight:800;color:#0f172a;margin-bottom:16px;letter-spacing:-0.3px}' . "\n"
    . '.ban-message{font-size:15px;line-height:1.75;color:#475569;margin-bottom:20px}' . "\n"
    . '.ban-details{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin-bottom:20px;text-align:start}' . "\n"
    . '.ban-detail-row{display:flex;align-items:baseline;gap:8px}' . "\n"
    . '.ban-detail-row+.ban-detail-row{margin-top:6px}' . "\n"
    . '.ban-detail-label{color:#64748b;font-size:14px;font-weight:600;white-space:nowrap}' . "\n"
    . '.ban-detail-value{color:#0f172a;font-size:15px}' . "\n"
    . '.ban-help{font-size:13px;line-height:1.7;color:#94a3b8;margin-top:16px}' . "\n"
    . '@media(max-width:560px){.ban-card{padding:32px 24px}.ban-heading{font-size:19px}}';
  $ban_css_tag = function_exists('dracodesk_get_inline_style_tag')
    ? dracodesk_get_inline_style_tag($ban_css, 'ip-ban-page')
    : '';

  $html = '<!doctype html>
<html lang="'.esc_attr(substr(function_exists('get_locale') ? get_locale() : 'en', 0, 2)).'" dir="'.esc_attr($s['dir']).'">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>'.esc_html($s['page_title']).'</title>
'.$ban_css_tag.'
</head>
<body>
<div class="ban-card">
  <div class="ban-icon"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"/></svg></div>
  <h1 class="ban-heading">'.esc_html($s['heading']).'</h1>
  <p class="ban-message">'.$line1.'</p>
  <div class="ban-details">
    <div class="ban-detail-row"><span class="ban-detail-label">'.esc_html($s['reason_label']).':</span><span class="ban-detail-value">'.esc_html($s['reason']).'</span></div>
    '.$duration_html.'
  </div>
  '.$support_btn.'
  <p class="ban-help">'.esc_html($s['help']).'</p>
</div>
</body>
</html>';
  // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The 403 page escapes its own dynamic values.
  wp_die($html, esc_html($s['page_title']), array('response' => 403));
}

function dracodesk_ip_ban_request_guard(){
  static $done = false;
  if ($done) return;
  $done = true;

  if (defined('WP_CLI') && WP_CLI) return;
  if (defined('DOING_CRON') && DOING_CRON) return;

  // Never lock out administrators from backend management.
  if (is_user_logged_in() && current_user_can('manage_options')) return;

  // The login screen is never blocked by a site-wide ban. An administrator
  // whose address was banned by mistake (or by an older version) must still be
  // able to sign in and lift it; rate limiting and account locks still apply.
  if (function_exists('dracodesk_ip_ban_request_path')
      && basename(dracodesk_ip_ban_request_path()) === 'wp-login.php'){
    return;
  }

  $ip = dracodesk_get_request_ip();

  // Never enforce a ban on an address that must never be banned (Cloudflare
  // edge, the server itself, loopback/private/CGNAT). This is the last line of
  // defence against "ban the world": if REMOTE_ADDR is a proxy address because
  // the host has not configured DRACODESK_TRUSTED_PROXIES, the guard fails
  // open instead of blocking every visitor.
  if (dracodesk_ip_ban_is_hard_protected($ip, false)){
    return;
  }

  $ban = dracodesk_get_ip_ban($ip);
  if (!$ban) return;

  // Global hard block applies only for site-wide scope bans.
  $scope = isset($ban['scope']) ? (string)$ban['scope'] : dracodesk_ip_ban_scope_normalize('', isset($ban['type']) ? (string)$ban['type'] : 'auto');
  if ($scope !== 'site_wide') return;

  if (dracodesk_ip_ban_is_support_whitelisted_request()) return;

  if (function_exists('wp_logout') && is_user_logged_in()){
    wp_logout();
  }
  if (function_exists('wp_clear_auth_cookie')){
    wp_clear_auth_cookie();
  }

  dracodesk_ip_ban_emit_block_response($ban);
}
add_action('init', 'dracodesk_ip_ban_request_guard', 1);
