<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_rl_key($bucket,$id){ return 'dracodesk_rl_'.$bucket.'_'.$id; }
function dracodesk_rl_inc($bucket,$id,$ttl=30){
  $key = dracodesk_rl_key($bucket,$id);
  $count = (int) get_transient($key);
  $count++;
  set_transient($key,$count,$ttl);
  return $count;
}
function dracodesk_rl_get($bucket,$id){ return (int) get_transient(dracodesk_rl_key($bucket,$id)); }

function dracodesk_rl_reset($bucket,$id){
  if (function_exists('delete_transient')){
    delete_transient(dracodesk_rl_key($bucket,$id));
  }
}

function dracodesk_security_cfg(){
  return array(
    // Identity/account lock policy.
    'identity_window_seconds' => 15 * MINUTE_IN_SECONDS,
    'identity_level1_after' => 5,
    'identity_level1_lock_seconds' => 15 * MINUTE_IN_SECONDS,

    // IP escalation policy.
    'ip_l2_window_seconds' => 30 * MINUTE_IN_SECONDS,
    'ip_l2_after' => 10,
    'ip_l2_lock_seconds' => 60 * MINUTE_IN_SECONDS,

    'ip_l3_window_seconds' => DAY_IN_SECONDS,
    'ip_l3_after' => 20,
    'ip_l3_lock_seconds' => 6 * HOUR_IN_SECONDS,
    'ip_l3_repeat_l2_window_seconds' => DAY_IN_SECONDS,
    'ip_l3_repeat_l2_after' => 2,

    'ip_l4_window_seconds' => DAY_IN_SECONDS,
    'ip_l4_after' => 35,
    'ip_l4_lock_seconds' => DAY_IN_SECONDS,
    'ip_l4_repeat_l3_window_seconds' => 7 * DAY_IN_SECONDS,
    'ip_l4_repeat_l3_after' => 2,

    // Register flood guard.
    'register_window_seconds' => 60 * MINUTE_IN_SECONDS,
    'register_limit_per_hour' => 20,
  );
}

function dracodesk_security_now(){
  return time();
}

function dracodesk_security_identity_normalize($value){
  $v = strtolower(trim((string)$value));
  if ($v === '') return '';
  return $v;
}

function dracodesk_security_state_key($scope, $id){
  return 'dracodesk_sec_'.$scope.'_'.md5((string)$id);
}

function dracodesk_security_state_get($scope, $id){
  $key = dracodesk_security_state_key($scope, $id);
  $raw = get_transient($key);
  if (!is_array($raw)) return array();
  return $raw;
}

function dracodesk_security_state_set($scope, $id, $state, $ttl){
  $key = dracodesk_security_state_key($scope, $id);
  set_transient($key, $state, max(60, (int)$ttl));
}

function dracodesk_security_state_delete($scope, $id){
  $key = dracodesk_security_state_key($scope, $id);
  delete_transient($key);
}

function dracodesk_security_events_prune($events, $window_seconds, $now){
  $out = array();
  if (!is_array($events)){
    return $out;
  }
  foreach($events as $ts){
    $t = (int)$ts;
    if ($t <= 0) continue;
    if (($now - $t) <= (int)$window_seconds){
      $out[] = $t;
    }
  }
  return $out;
}

function dracodesk_security_ip_state_ttl($cfg){
  $ttl = max(
    (int)$cfg['ip_l4_repeat_l3_window_seconds'],
    (int)$cfg['ip_l4_window_seconds'],
    (int)$cfg['ip_l3_window_seconds']
  );
  return $ttl + DAY_IN_SECONDS;
}

function dracodesk_security_existing_ip_ban($ip){
  if (!function_exists('dracodesk_get_ip_ban')){
    return null;
  }
  $row = dracodesk_get_ip_ban($ip);
  return is_array($row) ? $row : null;
}

function dracodesk_security_ip_ban_scope($row){
  if (!is_array($row)){
    return '';
  }
  if (!empty($row['scope'])){
    $s = strtolower(trim((string)$row['scope']));
    if ($s === 'site_wide' || $s === 'auth_only'){
      return $s;
    }
  }
  $t = isset($row['type']) ? strtolower(trim((string)$row['type'])) : 'auto';
  return ($t === 'manual') ? 'site_wide' : 'auth_only';
}

function dracodesk_security_ip_should_issue_auto_lock($existing_ban, $new_until_ts){
  $new_until_ts = (int)$new_until_ts;
  if ($new_until_ts <= 0){
    return false;
  }
  if (!$existing_ban){
    return true;
  }
  $type = isset($existing_ban['type']) ? (string)$existing_ban['type'] : '';
  $scope = dracodesk_security_ip_ban_scope($existing_ban);
  $exp_ts = isset($existing_ban['expires_ts']) ? (int)$existing_ban['expires_ts'] : dracodesk_parse_datetime_ts(isset($existing_ban['expires_at']) ? $existing_ban['expires_at'] : '');
  if ($scope === 'site_wide' || $type === 'manual'){
    return false;
  }
  if ($type === 'auto'){
    return ($exp_ts <= 0 || $new_until_ts > $exp_ts);
  }
  return true;
}

function dracodesk_security_ip_should_issue_manual_lock($existing_ban, $new_until_ts, $desired_scope = 'site_wide'){
  $new_until_ts = (int)$new_until_ts;
  if ($new_until_ts <= 0){
    return false;
  }
  if (!$existing_ban){
    return true;
  }
  $type = isset($existing_ban['type']) ? (string)$existing_ban['type'] : '';
  $scope = dracodesk_security_ip_ban_scope($existing_ban);
  $desired_scope = (string)$desired_scope === 'site_wide' ? 'site_wide' : 'auth_only';
  $exp_ts = isset($existing_ban['expires_ts']) ? (int)$existing_ban['expires_ts'] : dracodesk_parse_datetime_ts(isset($existing_ban['expires_at']) ? $existing_ban['expires_at'] : '');
  if ($type === 'manual'){
    if ($scope === 'site_wide'){
      // Permanent site-wide bans are never overwritten by automation.
      if ($exp_ts <= 0){
        return false;
      }
      return $new_until_ts > $exp_ts;
    }
    // Allow promotion from auth-only manual to site-wide.
    return true;
  }
  return true;
}

function dracodesk_security_ip_record_failure($ip, $context = 'login_failed'){
  $cfg = dracodesk_security_cfg();
  $now = dracodesk_security_now();
  $ipn = dracodesk_security_identity_normalize($ip);
  if ($ipn === ''){
    $ipn = 'unknown';
  }

  $state = dracodesk_security_state_get('login_ip', $ipn);

  $last_30m = isset($state['last_30m_at']) ? (int)$state['last_30m_at'] : 0;
  $count_30m = isset($state['count_30m']) ? (int)$state['count_30m'] : 0;
  if ($last_30m <= 0 || ($now - $last_30m) > (int)$cfg['ip_l2_window_seconds']){
    $count_30m = 0;
  }
  $count_30m++;
  $state['count_30m'] = $count_30m;
  $state['last_30m_at'] = $now;

  $last_24h = isset($state['last_24h_at']) ? (int)$state['last_24h_at'] : 0;
  $count_24h = isset($state['count_24h']) ? (int)$state['count_24h'] : 0;
  if ($last_24h <= 0 || ($now - $last_24h) > (int)$cfg['ip_l3_window_seconds']){
    $count_24h = 0;
  }
  $count_24h++;
  $state['count_24h'] = $count_24h;
  $state['last_24h_at'] = $now;

  $l2_events = dracodesk_security_events_prune(
    isset($state['l2_events']) ? $state['l2_events'] : array(),
    (int)$cfg['ip_l3_repeat_l2_window_seconds'],
    $now
  );
  $l3_events = dracodesk_security_events_prune(
    isset($state['l3_events']) ? $state['l3_events'] : array(),
    (int)$cfg['ip_l4_repeat_l3_window_seconds'],
    $now
  );

  $desired_level = 0;
  if ($count_24h >= (int)$cfg['ip_l4_after'] || count($l3_events) >= (int)$cfg['ip_l4_repeat_l3_after']){
    $desired_level = 4;
  } elseif ($count_24h >= (int)$cfg['ip_l3_after'] || count($l2_events) >= (int)$cfg['ip_l3_repeat_l2_after']){
    $desired_level = 3;
  } elseif ($count_30m >= (int)$cfg['ip_l2_after']){
    $desired_level = 2;
  }

  $issued_level = 0;
  $retry_after = 0;
  $existing_ban = dracodesk_security_existing_ip_ban($ip);

  if ($desired_level === 2 && function_exists('dracodesk_ip_ban_upsert')){
    $until = $now + (int)$cfg['ip_l2_lock_seconds'];
    if (dracodesk_security_ip_should_issue_auto_lock($existing_ban, $until)){
      if (dracodesk_ip_ban_upsert($ip, 'auto', 'Auto temporary IP block after repeated failed attempts (Level 2).', $until, 'auth_only')){
        $issued_level = 2;
        $l2_events[] = $now;
      }
    }
    $retry_after = (int)$cfg['ip_l2_lock_seconds'];
  } elseif ($desired_level === 3 && function_exists('dracodesk_ip_ban_upsert')){
    $until = $now + (int)$cfg['ip_l3_lock_seconds'];
    if (dracodesk_security_ip_should_issue_auto_lock($existing_ban, $until)){
      // Automatic escalation lengthens the window but never widens the scope.
      // An IP block can only stop sign-in/registration; blocking the whole site
      // stays a human decision.
      if (dracodesk_ip_ban_upsert($ip, 'auto', 'Automatic extended IP block after repeated failed attempts (Level 3).', $until, 'auth_only')){
        $issued_level = 3;
        $l3_events[] = $now;
      }
    }
    $retry_after = (int)$cfg['ip_l3_lock_seconds'];
  } elseif ($desired_level === 4 && function_exists('dracodesk_ip_ban_upsert')){
    $until = $now + (int)$cfg['ip_l4_lock_seconds'];
    if (dracodesk_security_ip_should_issue_auto_lock($existing_ban, $until)){
      if (dracodesk_ip_ban_upsert($ip, 'auto', 'Automatic extended IP block after repeated failed attempts (Level 4).', $until, 'auth_only')){
        $issued_level = 4;
      }
    }
    $retry_after = (int)$cfg['ip_l4_lock_seconds'];
  }

  $state['l2_events'] = $l2_events;
  $state['l3_events'] = $l3_events;
  dracodesk_security_state_set('login_ip', $ipn, $state, dracodesk_security_ip_state_ttl($cfg));

  return array(
    'level' => $desired_level,
    'issued_level' => $issued_level,
    'count_30m' => $count_30m,
    'count_24h' => $count_24h,
    'retry_after' => $retry_after,
    'context' => (string)$context,
  );
}

function dracodesk_security_form_ip_block($ip){
  if (!function_exists('dracodesk_get_ip_ban')) return null;
  $ban = dracodesk_get_ip_ban($ip);
  if (!$ban) return null;
  if (!isset($ban['type'])) return null;
  $type = (string)$ban['type'];
  if ($type === 'manual' || $type === 'auto'){
    return $ban;
  }
  return null;
}

function dracodesk_security_login_precheck($identity, $ip){
  $now = dracodesk_security_now();
  $id = dracodesk_security_identity_normalize($identity);
  if ($id === ''){
    $id = 'ip:'.dracodesk_security_identity_normalize($ip);
  }

  $ip_ban = dracodesk_security_form_ip_block($ip);
  if ($ip_ban){
    $exp = isset($ip_ban['expires_ts']) ? (int)$ip_ban['expires_ts'] : 0;
    return array(
      'blocked' => true,
      'error' => 'ip_temporarily_blocked',
      'status' => 429,
      'retry_after' => ($exp > $now) ? ($exp - $now) : 0,
    );
  }

  $state = dracodesk_security_state_get('login', $id);
  $l1_until = isset($state['level1_until']) ? (int)$state['level1_until'] : 0;
  if ($l1_until > $now){
    return array(
      'blocked' => true,
      'error' => 'account_temporarily_blocked',
      'status' => 429,
      'retry_after' => $l1_until - $now,
    );
  }

  return array('blocked' => false, 'identity' => $id);
}

function dracodesk_security_login_record_failure($identity, $ip, $customer_id = 0){
  $cfg = dracodesk_security_cfg();
  $now = dracodesk_security_now();
  $id = dracodesk_security_identity_normalize($identity);
  if ($id === ''){
    $id = 'ip:'.dracodesk_security_identity_normalize($ip);
  }

  $state = dracodesk_security_state_get('login', $id);
  $last = isset($state['last_failed_at']) ? (int)$state['last_failed_at'] : 0;
  $count = isset($state['count']) ? (int)$state['count'] : 0;
  if ($last <= 0 || ($now - $last) > (int)$cfg['identity_window_seconds']){
    $count = 0;
    $state['level1_until'] = 0;
  }

  $count++;
  $state['count'] = $count;
  $state['last_failed_at'] = $now;

  $level = 0;
  if ($count >= (int)$cfg['identity_level1_after']){
    $level = 1;
    $state['level1_until'] = max(isset($state['level1_until']) ? (int)$state['level1_until'] : 0, $now + (int)$cfg['identity_level1_lock_seconds']);
  }

  $ttl = (int)$cfg['identity_window_seconds'] + 10 * MINUTE_IN_SECONDS;
  if (!empty($state['level1_until']) && (int)$state['level1_until'] > $now){
    $ttl = max($ttl, ((int)$state['level1_until'] - $now) + 10 * MINUTE_IN_SECONDS);
  }
  dracodesk_security_state_set('login', $id, $state, $ttl);

  // Enforce account-level temporary ban in DB for known customers.
  $cid = (int)$customer_id;
  if ($cid > 0 && function_exists('dracodesk_ban_customer')){
    if ($level === 1){
      dracodesk_ban_customer($cid, 'Temporary lock: repeated failed login attempts (Level 1).', $state['level1_until'], 'auto');
    }
  }

  $ip_res = dracodesk_security_ip_record_failure($ip, 'login_failed');
  $overall_level = max((int)$level, isset($ip_res['level']) ? (int)$ip_res['level'] : 0);
  $retry_after = 0;
  if ($overall_level >= 2){
    $retry_after = isset($ip_res['retry_after']) ? (int)$ip_res['retry_after'] : 0;
  } elseif ($overall_level === 1){
    $retry_after = isset($state['level1_until']) ? max(0, ((int)$state['level1_until'] - $now)) : 0;
  }

  return array(
    'identity_count' => $count,
    'identity_level' => $level,
    'count' => $count,
    'level' => $overall_level,
    'level1_until' => isset($state['level1_until']) ? (int)$state['level1_until'] : 0,
    'ip_level' => isset($ip_res['level']) ? (int)$ip_res['level'] : 0,
    'ip_count_30m' => isset($ip_res['count_30m']) ? (int)$ip_res['count_30m'] : 0,
    'ip_count_24h' => isset($ip_res['count_24h']) ? (int)$ip_res['count_24h'] : 0,
    'retry_after' => $retry_after,
  );
}

function dracodesk_security_login_record_blocked_attempt($identity, $ip, $reason = ''){
  $rsn = sanitize_text_field((string)$reason);
  if ($rsn === 'account_temporarily_blocked' || $rsn === 'account_ip_temporarily_blocked'){
    return dracodesk_security_ip_record_failure($ip, 'blocked_attempt');
  }
  return array('level'=>0,'issued_level'=>0,'retry_after'=>0);
}

function dracodesk_security_login_record_success($identity, $ip){
  $id = dracodesk_security_identity_normalize($identity);
  if ($id === ''){
    $id = 'ip:'.dracodesk_security_identity_normalize($ip);
  }
  dracodesk_security_state_delete('login', $id);
}

function dracodesk_security_register_precheck($ip){
  $ban = dracodesk_security_form_ip_block($ip);
  if (!$ban){
    return array('blocked'=>false);
  }
  $now = dracodesk_security_now();
  $exp = isset($ban['expires_ts']) ? (int)$ban['expires_ts'] : 0;
  return array(
    'blocked'=>true,
    'error'=>'ip_temporarily_blocked',
    'status'=>429,
    'retry_after'=> ($exp > $now) ? ($exp - $now) : 0,
  );
}

function dracodesk_security_register_hit($ip){
  $cfg = dracodesk_security_cfg();
  $ipn = dracodesk_security_identity_normalize($ip);
  $state = dracodesk_security_state_get('register', $ipn);
  $now = dracodesk_security_now();
  $last = isset($state['last_at']) ? (int)$state['last_at'] : 0;
  $count = isset($state['count']) ? (int)$state['count'] : 0;
  if ($last <= 0 || ($now - $last) > (int)$cfg['register_window_seconds']){
    $count = 0;
  }
  $count++;
  $state['count'] = $count;
  $state['last_at'] = $now;
  dracodesk_security_state_set('register', $ipn, $state, (int)$cfg['register_window_seconds'] + 10 * MINUTE_IN_SECONDS);

  if ($count > (int)$cfg['register_limit_per_hour']){
    if (function_exists('dracodesk_ip_ban_upsert')){
      dracodesk_ip_ban_upsert($ip, 'auto', 'Auto temporary IP block after excessive registration attempts.', $now + (int)$cfg['ip_l2_lock_seconds'], 'auth_only');
    }
    return array(
      'blocked' => true,
      'error' => 'ip_temporarily_blocked',
      'status' => 429,
      'retry_after' => (int)$cfg['ip_l2_lock_seconds'],
    );
  }

  return array('blocked'=>false, 'count'=>$count);
}
