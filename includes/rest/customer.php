<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Permanently revoke the customer token carried by this request.
 *
 * Used when an auth-only IP ban is detected: the presented token was issued
 * before the ban and must not become usable again if the ban is lifted.
 */
function dracodesk_customer_request_token(WP_REST_Request $req){
  $token = '';
  $header = $req->get_header('X-Customer-Token');
  if (is_string($header)) $token = trim($header);
  if ($token === ''){
    $header = $req->get_header('X-DracoDesk-Token');
    if (is_string($header)) $token = trim($header);
  }
  if ($token === ''){
    $header = $req->get_header('Authorization');
    if (is_string($header) && stripos($header, 'Bearer ') === 0){
      $token = trim(substr($header, 7));
    }
  }
  return $token;
}

function dracodesk_customer_revoke_request_token(WP_REST_Request $req){
  $token = dracodesk_customer_request_token($req);
  if ($token === '') return;

  if (function_exists('dracodesk_destroy_session_token')){
    dracodesk_destroy_session_token($token);
    return;
  }

  global $wpdb;
  $p = dracodesk_table_prefix();
  $token_hash = function_exists('dracodesk_session_token_hash') ? dracodesk_session_token_hash($token) : hash('sha256', (string)$token);
  $wpdb->delete($p.'sessions', array('token'=>$token_hash), array('%s'));
  if (function_exists('dracodesk_sess_cache_delete')){
    dracodesk_sess_cache_delete($token_hash);
  }
}

function dracodesk_customer_req_customer_id_from_request(WP_REST_Request $req){
  // An auth-only IP ban revokes existing authentication too. Returning 0 makes
  // every caller answer `unauthorized`, which is exactly what the customer app
  // treats as an invalid session (and clears its token on refresh).
  if (function_exists('dracodesk_ip_ban_request_blocks_sessions') && dracodesk_ip_ban_request_blocks_sessions()){
    dracodesk_customer_revoke_request_token($req);
    return 0;
  }
  $uid = get_current_user_id();
  if ($uid){
    $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true);
    if ($cid > 0){
      // Defence in depth: the init-time guard normally logs a banned customer
      // out, but a direct REST call must not depend on that request order.
      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){ return 0; }
      // Hard block: a scheduled-deletion account cannot access customer data.
      if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid)){ return 0; }
      return $cid;
    }
  }

  $token = $req->get_header('X-Customer-Token');
  if ($token && is_string($token) && $token !== '' && function_exists('dracodesk_session_get_customer_by_token')){
    $cust = dracodesk_session_get_customer_by_token($token);
    if (is_array($cust) && !empty($cust['id'])){
      $fid = (int)$cust['id'];
      if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($fid)){ return 0; }
      return $fid;
    }
  }

  if (function_exists('dracodesk_req_customer_id')){
    $cid = (int) dracodesk_req_customer_id();
    if ($cid > 0){
      if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid)){ return 0; }
      return $cid;
    }
  }

  return 0;
}

if (!function_exists('dracodesk_customer_is_banned')){
  function dracodesk_customer_is_banned($cid){
    $cid = (int)$cid;
    if ($cid <= 0) return false;
    if (function_exists('dracodesk_get_customer_ban')){
      return dracodesk_get_customer_ban($cid) ? true : false;
    }
    global $wpdb; $p = dracodesk_table_prefix();
    $b = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE customer_id=%d LIMIT 1", $p . 'banned_customers', $cid));
    return $b ? true : false;
  }
}

/**
 * Request-scoped cache for DracoDesk's options table.
 *
 * The avatar resolver reads one option per customer that has no user meta. On a
 * list screen that is one query per row; batching the reads is done by the
 * callers (orders/customers endpoints), and this cache is where they land.
 *
 * @return array<string,string|null>
 */
function &dracodesk_customer_option_cache(){
  static $cache = array();
  return $cache;
}

function dracodesk_customer_get_option_value($name){
  $name = (string) $name;
  $cache =& dracodesk_customer_option_cache();
  if (array_key_exists($name, $cache)){ return $cache[$name]; }
  global $wpdb; $p = dracodesk_table_prefix();
  $row = $wpdb->get_row($wpdb->prepare("SELECT value FROM %i WHERE name=%s LIMIT 1", $p . 'options', $name), ARRAY_A);
  $cache[$name] = $row ? (string)$row['value'] : null;
  return $cache[$name];
}

function dracodesk_customer_set_option_value($name, $value){
  global $wpdb; $p = dracodesk_table_prefix();
  $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE name=%s LIMIT 1", $p . 'options', (string)$name));
  if ($exists){
    $wpdb->update($p.'options', array('value'=>$value), array('name'=>$name), array('%s'), array('%s'));
  } else {
    $wpdb->insert($p.'options', array('name'=>$name,'value'=>$value), array('%s','%s'));
  }
  $cache =& dracodesk_customer_option_cache();
  $cache[(string) $name] = (string) $value;
}

function dracodesk_customer_delete_option_value($name){
  global $wpdb; $p = dracodesk_table_prefix();
  $wpdb->delete($p.'options', array('name'=>$name), array('%s'));
  $cache =& dracodesk_customer_option_cache();
  unset($cache[(string) $name]);
}

function dracodesk_customer_get_wp_user_id_by_customer_id($cid){
  $cid = (int)$cid;
  if ($cid <= 0) return 0;
  if (function_exists('dracodesk_find_wp_user_by_customer')){
    $uid = (int) dracodesk_find_wp_user_by_customer($cid);
    if ($uid > 0) return $uid;
  }
  // The meta key is the fast path; the column is the source of truth for rows
  // written before the meta existed (or for an imported customer).
  global $wpdb;
  $p = dracodesk_table_prefix();
  return (int)$wpdb->get_var($wpdb->prepare("SELECT wp_user_id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
}

function dracodesk_customer_default_avatar_src(){
  $svg = "<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128' viewBox='0 0 128 128'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#6366f1'/><stop offset='1' stop-color='#a855f7'/></linearGradient></defs><circle cx='64' cy='64' r='64' fill='url(#g)'/><circle cx='64' cy='52' r='22' fill='rgba(255,255,255,0.95)'/><path d='M20 118c10-26 30-36 44-36s34 10 44 36' fill='rgba(255,255,255,0.95)'/></svg>";
  return 'data:image/svg+xml;utf8,'.rawurlencode($svg);
}

function dracodesk_customer_get_stored_avatar_url_for_customer($cid, $wp_user_id = 0){
  $cid = (int)$cid;
  $wp_user_id = (int)$wp_user_id;
  if ($wp_user_id <= 0){
    $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($cid);
  }

  $avatar = '';
  if ($wp_user_id > 0){
    $meta = get_user_meta($wp_user_id, 'dracodesk_avatar', true);
    if (!empty($meta)){
      $avatar = (string) $meta;
    }
  }

  if ($avatar === ''){
    $avatar_key = 'customer_profile_avatar_'.(int)$cid;
    $opt = dracodesk_customer_get_option_value($avatar_key);
    if (!empty($opt)){
      $avatar = (string) $opt;
    }
  }

  return $avatar !== '' ? $avatar : null;
}

function dracodesk_customer_avatar_url_to_attachment_id($url){
  $u = trim((string)$url);
  if ($u === '') return 0;
  if (function_exists('attachment_url_to_postid')){
    $id = (int) attachment_url_to_postid($u);
    if ($id > 0) return $id;
  }
  global $wpdb;
  $id = (int) $wpdb->get_var($wpdb->prepare("SELECT ID FROM %i WHERE post_type='attachment' AND guid=%s LIMIT 1", $wpdb->posts, $u));
  return $id > 0 ? $id : 0;
}

function dracodesk_customer_get_avatar_url_for_customer($cid, $wp_user_id = 0){
  $cid = (int)$cid;
  $wp_user_id = (int)$wp_user_id;
  if ($wp_user_id <= 0){
    $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($cid);
  }

  $avatar = '';
  if ($wp_user_id > 0){
    $meta = get_user_meta($wp_user_id, 'dracodesk_avatar', true);
    if (!empty($meta)){
      $avatar = (string) $meta;
    }
  }

  if ($avatar === ''){
    $avatar_key = 'customer_profile_avatar_'.(int)$cid;
    $opt = dracodesk_customer_get_option_value($avatar_key);
    if (!empty($opt)){
      $avatar = (string) $opt;
      if ($wp_user_id > 0){
        update_user_meta($wp_user_id, 'dracodesk_avatar', $avatar);
      }
    }
  }

  if ($avatar === '' && $wp_user_id > 0){
    return dracodesk_customer_default_avatar_src();
  }

  return $avatar !== '' ? $avatar : null;
}

/**
 * غلاف مشترك يحوّل جواب عقل الشات (المدفوعة) إلى استجابة REST.
 * نفس اتفاقية `dracodesk_chat_dispatch()` في rest/admin.php.
 */
function dracodesk_customer_chat_dispatch($result){
  if (!is_array($result)){
    return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
  }
  if (isset($result['status'])){
    $status = (int) $result['status'];
    unset($result['status']);
    return new WP_REST_Response($result, $status);
  }
  return new WP_REST_Response($result, empty($result['success']) ? 400 : 200);
}

function dracodesk_register_customer_routes(){
  $chat_context_check = function(){
    if (function_exists('dracodesk_core_module_guard') && !dracodesk_core_module_guard('chat')){
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
    return true;
  };

  register_rest_route('dracodesk/v1','/customer/me',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_ip_ban_request_blocks_sessions') && dracodesk_ip_ban_request_blocks_sessions()){
        if (function_exists('dracodesk_customer_revoke_request_token')){
          dracodesk_customer_revoke_request_token($req);
        }
        return new WP_REST_Response(array('success'=>false,'error'=>'ip_banned'),403);
      }
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      global $wpdb; $p = dracodesk_table_prefix();
      $row = $wpdb->get_row($wpdb->prepare("SELECT id,name,email,phone,status,language,registered_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
      if (!$row){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }
      $ban = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
      $name = isset($row['name']) ? (string)$row['name'] : '';
      if ($name===''){
        $u = null;
        if ($uid){ $u = get_user_by('id',$uid); }
        if (!$u && function_exists('dracodesk_find_wp_user_by_customer')){
          $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          if ($uid){ $u = get_user_by('id',$uid); }
        }
        if ($u && !empty($u->display_name)) { $name = $u->display_name; }
        if ($name==='' || preg_match('/^dracodesk_\d+$/',$name)){
          $meta_name = get_user_meta($uid,'dracodesk_name',true);
          if (!empty($meta_name)) { $name = (string)$meta_name; }
        }
      }
      // phone_auth: hide phone field from /me when locked (server-side enforcement)
      $phone_out = $row['phone'] ?: null;
      if ($phone_out !== null && (!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth'))){
        $phone_out = null;
      }
      $resolved_email = function_exists('dracodesk_customer_resolve_email')
        ? dracodesk_customer_resolve_email($cid, $uid)
        : (string)($row['email'] ?: '');
      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id'=> (int)$row['id'],
        'name'=> $name,
        'email'=> $resolved_email !== '' ? $resolved_email : null,
        'phone'=> $phone_out,
        'status'=> (string)$row['status'],
        'language'=> (string)$row['language'],
        'registered_at'=> function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($row['registered_at']) ? $row['registered_at'] : '', 'db') : (string)$row['registered_at'],
        'banned'=> $ban ? true : false,
        'ban_reason'=> $ban ? (string)$ban['reason'] : null,
        'ban_expires_at'=> $ban ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($ban['expires_at']) ? $ban['expires_at'] : '') : (string)$ban['expires_at']) : null,
      )),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/profile',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      global $wpdb; $p = dracodesk_table_prefix();
      if (function_exists('dracodesk_admin_customers_schema')){
        $profile_schema = dracodesk_admin_customers_schema();
        $has_name = !empty($profile_schema['name']);
      } else {
        $has_name = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'name')) ? true : false;
      }
      $row = $has_name
        ? $wpdb->get_row($wpdb->prepare("SELECT id, name, email, phone, language, registered_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid), ARRAY_A)
        : $wpdb->get_row($wpdb->prepare("SELECT id, '' AS name, email, phone, language, registered_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
      if (!$row) return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);

      $name = isset($row['name']) ? (string)$row['name'] : '';
      if ($name===''){
        $uid = get_current_user_id();
        $u = $uid ? get_user_by('id',$uid) : null;
        if (!$u && function_exists('dracodesk_find_wp_user_by_customer')){
          $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          if ($uid){ $u = get_user_by('id',$uid); }
        }
        if ($u && !empty($u->display_name)) { $name = $u->display_name; }
        if ($name==='' || preg_match('/^dracodesk_\d+$/',$name)){
          $meta_name = $uid ? get_user_meta($uid,'dracodesk_name',true) : '';
          if (!empty($meta_name)) { $name = (string)$meta_name; }
        }
      }

      // phone_auth: hide phone field from profile when locked (server-side enforcement)
      $phone_out = $row['phone'] ?: null;
      if ($phone_out !== null && (!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth'))){
        $phone_out = null;
      }

      $resolved_email = function_exists('dracodesk_customer_resolve_email')
        ? dracodesk_customer_resolve_email($cid, get_current_user_id())
        : (string)($row['email'] ?: '');
      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id'=> (int)$row['id'],
        'name'=> $name,
        'email'=> $resolved_email !== '' ? $resolved_email : null,
        'phone'=> $phone_out,
        'language'=> (string)$row['language'],
        'registered_at'=> function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($row['registered_at']) ? $row['registered_at'] : '', 'db') : (string)$row['registered_at'],
        'avatar'=> null,
      )),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/profile',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      foreach (array('name','email','phone','language') as $field){
        if (array_key_exists($field, $body) && !is_string($body[$field])){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_input'),400);
        }
      }
      $name = array_key_exists('name',$body) ? sanitize_text_field(dracodesk_input_string($body['name'])) : null;
      $email = array_key_exists('email',$body) ? sanitize_email(dracodesk_input_string($body['email'])) : null;
      $phone = array_key_exists('phone',$body) ? sanitize_text_field(dracodesk_input_string($body['phone'])) : null;
      $language = array_key_exists('language',$body) ? sanitize_text_field(dracodesk_input_string($body['language'])) : null;
      // Avatar updates are temporarily disabled
      $avatar = null;

      if ($email !== null && $email === '') $email = null;
      if ($phone !== null && $phone === '') $phone = null;
      if ($language !== null && $language === '') $language = null;
      if ($language !== null && $language !== ''){
        $language = function_exists('dracodesk_normalize_customer_language')
          ? dracodesk_normalize_customer_language($language)
          : 'en_US';
      }

      // phone_auth: the phone is READ-ONLY on the profile.
      //
      // Three things were wrong here before:
      //  1. Locked installs silently dropped the field, which is right, but an
      //     UNLOCKED install accepted ANY string. There was no
      //     `dracodesk_interface_phone_ok()` and no normalization at all --
      //     just `sanitize_text_field`. So a REST caller bypassed the register
      //     form entirely and wrote "abc" into `customers.phone`.
      //  2. The stored value was raw while every other write path canonicalizes,
      //     so one customer could hold "+966 50 123 4567" and the `uniq_phone`
      //     unique key could not see that it matched an existing "966501234567".
      //  3. The UI showed the number as read-only in all five templates and
      //     `useProfile.updateProfile()` did not even accept `phone`, so the
      //     writable REST field was a back door around a deliberately locked UI.
      //
      // The number is now set exactly once, at registration, already canonical.
      // Echoing the same value back is accepted (idempotent, so a client that
      // round-trips the profile it just read is not punished); any attempt to
      // CHANGE it is refused rather than silently ignored, because a silent
      // drop tells the caller the write succeeded.
      $phone_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth');
      $phone_supplied = ($phone !== null);
      if ($phone_supplied){
        global $wpdb;
        $pp = dracodesk_table_prefix();
        $current_phone = $wpdb->get_var($wpdb->prepare(
          "SELECT phone FROM %i WHERE id = %d LIMIT 1", $pp . 'customers',
          $cid
        ));
        $current_phone = ($current_phone === null || $current_phone === '') ? null : (string)$current_phone;
        if ($phone_locked){
          // Locked: the capability does not exist here, so the field is not even
          // part of this customer's profile. Echoing what /profile already
          // reports (which is null while locked) stays a no-op.
          if ($phone !== null && $phone !== $current_phone){
            return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
          }
          $phone = null;
        } elseif ($phone === ''){
          // Clearing the number is a change, not a removal of an absent field.
          if ($current_phone !== null){
            return new WP_REST_Response(array('success'=>false,'error'=>'phone_immutable'),400);
          }
          $phone = null;
        } elseif ($phone !== $current_phone){
          return new WP_REST_Response(array('success'=>false,'error'=>'phone_immutable'),400);
        } else {
          // Same value echoed back: keep it, do not touch the row.
          $phone = null;
        }
      }

      global $wpdb; $p = dracodesk_table_prefix();
      if (function_exists('dracodesk_admin_customers_schema')){
        $profile_schema = dracodesk_admin_customers_schema();
        $has_name = !empty($profile_schema['name']);
      } else {
        $has_name = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $p . 'customers', 'name')) ? true : false;
      }

      // Email is read-only in every customer template, but the REST field was
      // still writable — an authenticated customer could point the row at an
      // address they do not own (impersonation, and it squats that address for
      // future registrations). A change needs an ownership-verification flow,
      // which this portal does not have yet; echo-back stays a no-op.
      if ($email !== null){
        if ($email !== '' && !is_email($email)) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_email'),400);
        // Backfill from the linked WordPress account first, so a client that
        // round-trips the email it just read from /profile is not refused as a
        // "change" when the legacy customers row was empty.
        $resolved_email = '';
        if (function_exists('dracodesk_customer_resolve_email')) {
          $resolved_email = (string) dracodesk_customer_resolve_email($cid, get_current_user_id());
        }
        $current_email = $wpdb->get_var($wpdb->prepare("SELECT email FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
        $current_email = ($current_email === null || $current_email === '') ? null : (string)$current_email;
        if ($current_email === null && $resolved_email !== '') {
          // The address belongs to another customer row, so it could not be
          // persisted here; still accept an echo-back of what /profile showed.
          $current_email = $resolved_email;
        }
        if ($email === ''){
          if ($current_email !== null) return new WP_REST_Response(array('success'=>false,'error'=>'email_immutable'),400);
        } elseif ($current_email === null || strcasecmp($email, $current_email) !== 0){
          return new WP_REST_Response(array('success'=>false,'error'=>'email_immutable'),400);
        }
        // Same value echoed back: do not touch the row.
        $email = null;
      }
      // NOTE: `phone` and `email` are intentionally absent from `$upd`. The
      // read-only blocks above either refuse the request or null the value, so
      // there is no path from this handler to a direct write of either field.

      $upd = array();
      $fmt = array();
      if ($has_name && $name !== null){ $upd['name'] = $name !== '' ? $name : null; $fmt[] = '%s'; }
      if ($language !== null){ $upd['language'] = $language; $fmt[] = '%s'; }
      if (!empty($upd)){
        $ok = $wpdb->update($p.'customers', $upd, array('id'=>$cid), $fmt, array('%d'));
        if ($ok === false){ return new WP_REST_Response(array('success'=>false,'error'=>'update_failed'),500); }
      }

      if ($has_name && $name !== null && function_exists('dracodesk_find_wp_user_by_customer')){
        $wp_user_id = (int) dracodesk_find_wp_user_by_customer($cid);
        if ($wp_user_id > 0){
          if ($name !== ''){
            wp_update_user(array('ID'=>$wp_user_id,'display_name'=>$name));
            update_user_meta($wp_user_id,'dracodesk_name',$name);
          }
        }
      }

      // Avatar updates are temporarily disabled; ignore any avatar value in request.
      return new WP_REST_Response(array('success'=>true,'data'=>array('avatar'=>null)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/logout',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      // Logout ends THIS device. The old code called destroy_all_sessions(),
      // which also signed the customer out on every other device for a plain
      // "log out" click.
      if (function_exists('dracodesk_customer_request_token')){
        $token = dracodesk_customer_request_token($req);
        if ($token !== '' && function_exists('dracodesk_destroy_session_token')){
          dracodesk_destroy_session_token($token);
        }
      }
      if (function_exists('wp_logout')){
        wp_logout();
      } elseif (function_exists('wp_clear_auth_cookie')){
        wp_clear_auth_cookie();
      }
      return new WP_REST_Response(array('success'=>true),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/shipping',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      if (!class_exists('WooCommerce') || !class_exists('WC_Customer')){
        return new WP_REST_Response(array('success'=>false,'error'=>'woocommerce_not_active'),400);
      }

      $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($cid);
      if ($wp_user_id <= 0){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_linked'),400);
      }

      $customer = new WC_Customer($wp_user_id);
      return new WP_REST_Response(array('success'=>true,'data'=>array('shipping'=>array(
        'first_name'=> (string) $customer->get_shipping_first_name(),
        'last_name'=> (string) $customer->get_shipping_last_name(),
        'company'=> (string) $customer->get_shipping_company(),
        'address_1'=> (string) $customer->get_shipping_address_1(),
        'address_2'=> (string) $customer->get_shipping_address_2(),
        'city'=> (string) $customer->get_shipping_city(),
        'state'=> (string) $customer->get_shipping_state(),
        'postcode'=> (string) $customer->get_shipping_postcode(),
        'country'=> (string) $customer->get_shipping_country(),
      ))),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/shipping',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      if (!class_exists('WooCommerce') || !class_exists('WC_Customer')){
        return new WP_REST_Response(array('success'=>false,'error'=>'woocommerce_not_active'),400);
      }

      $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($cid);
      if ($wp_user_id <= 0){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_linked'),400);
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $shipping = isset($body['shipping']) && is_array($body['shipping']) ? $body['shipping'] : array();

      $first_name = isset($shipping['first_name']) ? sanitize_text_field((string)$shipping['first_name']) : '';
      $last_name = isset($shipping['last_name']) ? sanitize_text_field((string)$shipping['last_name']) : '';
      $company = isset($shipping['company']) ? sanitize_text_field((string)$shipping['company']) : '';
      $address_1 = isset($shipping['address_1']) ? sanitize_text_field((string)$shipping['address_1']) : '';
      $address_2 = isset($shipping['address_2']) ? sanitize_text_field((string)$shipping['address_2']) : '';
      $city = isset($shipping['city']) ? sanitize_text_field((string)$shipping['city']) : '';
      $state = isset($shipping['state']) ? sanitize_text_field((string)$shipping['state']) : '';
      $postcode = isset($shipping['postcode']) ? sanitize_text_field((string)$shipping['postcode']) : '';
      $country = isset($shipping['country']) ? sanitize_text_field((string)$shipping['country']) : '';

      $customer = new WC_Customer($wp_user_id);
      $customer->set_shipping_first_name($first_name);
      $customer->set_shipping_last_name($last_name);
      $customer->set_shipping_company($company);
      $customer->set_shipping_address_1($address_1);
      $customer->set_shipping_address_2($address_2);
      $customer->set_shipping_city($city);
      $customer->set_shipping_state($state);
      $customer->set_shipping_postcode($postcode);
      $customer->set_shipping_country($country);
      $saved = $customer->save();
      if (!$saved){
        return new WP_REST_Response(array('success'=>false,'error'=>'update_failed'),500);
      }

      return new WP_REST_Response(array('success'=>true),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/change_password',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $old = isset($body['old_password']) ? (string)$body['old_password'] : '';
      $next = isset($body['new_password']) ? (string)$body['new_password'] : '';
      if ($old === '' || $next === '') return new WP_REST_Response(array('success'=>false,'error'=>'missing_fields'),400);
      $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
      $pw_err = '';
      if (function_exists('dracodesk_interface_password_ok')){
        if (!dracodesk_interface_password_ok($next, $iface, $pw_err)){
          return new WP_REST_Response(array('success'=>false,'error'=>($pw_err ?: 'weak_password')),400);
        }
      } elseif (strlen($next) < 6){
        return new WP_REST_Response(array('success'=>false,'error'=>'weak_password'),400);
      }

      global $wpdb; $p = dracodesk_table_prefix();
      $row = $wpdb->get_row($wpdb->prepare("SELECT password_hash FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
      if (!$row) return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);

      $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($cid);
      $wp_user = $wp_user_id > 0 ? get_user_by('id', $wp_user_id) : null;

      // Verify the current password against the customer row, falling back to
      // the WordPress hash when the two ever drift (legacy/imported rows).
      $ok = false;
      if (!empty($row['password_hash'])){
        $ok = function_exists('dracodesk_check_password') ? dracodesk_check_password($old, $row['password_hash']) : wp_check_password($old, $row['password_hash']);
      }
      if (!$ok && $wp_user && !empty($wp_user->user_pass)){
        $ok = wp_check_password($old, $wp_user->user_pass, $wp_user_id);
      }
      if (!$ok) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_old_password'),400);

      $hash = function_exists('dracodesk_hash_password') ? dracodesk_hash_password($next) : wp_hash_password($next);
      $upd = $wpdb->update($p.'customers', array('password_hash'=>$hash), array('id'=>$cid), array('%s'), array('%d'));
      if ($upd === false) return new WP_REST_Response(array('success'=>false,'error'=>'update_failed'),500);

      $fresh_nonce = '';

      // Keep the two password stores in sync. Previously only the DracoDesk
      // row changed, while login authenticates against wp_users: the new
      // password did not work and the OLD one still did.
      if ($wp_user && !empty($wp_user->ID)){
        $current_token = function_exists('dracodesk_customer_request_token') ? dracodesk_customer_request_token($req) : '';
        $current_hash = function_exists('dracodesk_session_token_hash') ? dracodesk_session_token_hash($current_token) : hash('sha256', (string)$current_token);

        wp_set_password($next, $wp_user->ID); // invalidates all WP auth sessions

        // Revoke every other DracoDesk session for this customer, keeping the
        // one that belongs to the browser that just changed the password.
        if (function_exists('dracodesk_sess_cache_delete')){
          $tokens = $wpdb->get_col($wpdb->prepare("SELECT token FROM %i WHERE customer_id=%d", $p . 'sessions', $cid));
          if (is_array($tokens)){
            foreach ($tokens as $t){
              if (!is_string($t) || $t === '' || $t === $current_hash) continue;
              $wpdb->delete($p.'sessions', array('token'=>$t), array('%s'));
              dracodesk_sess_cache_delete($t);
            }
          }
        } else {
          $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE customer_id=%d AND token<>%s", $p . 'sessions', $cid, (string)$current_hash));
        }

        // wp_set_password() destroyed the cookie this tab was using. Re-issue
        // it so the customer stays inside the dashboard, and hand back the
        // matching REST nonce.
        wp_set_current_user($wp_user->ID);
        wp_set_auth_cookie($wp_user->ID, false, is_ssl());
        $fresh_nonce = wp_create_nonce('wp_rest');
      }

      $data = array();
      if ($fresh_nonce !== '') $data['nonce'] = $fresh_nonce;
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/locations',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      if (!class_exists('WooCommerce') || !class_exists('WC_Countries')){
        return new WP_REST_Response(array('success'=>false,'error'=>'woocommerce_not_active'),400);
      }

      $countries_obj = new WC_Countries();
      $allowed_countries = $countries_obj->get_allowed_countries();

      $country_param = $req->get_param('country');
      $country_code = $country_param ? sanitize_text_field((string)$country_param) : '';
      $states = array();
      $has_states = false;
      if ($country_code !== ''){
        $raw_states = $countries_obj->get_states($country_code);
        if (is_array($raw_states) && !empty($raw_states)){
          $has_states = true;
          foreach ($raw_states as $code => $name){
            $states[] = array('code' => (string)$code, 'name' => (string)$name);
          }
        }
      }

      return new WP_REST_Response(array(
        'success' => true,
        'data'    => array(
          'countries'   => (array)$allowed_countries,
          'country'     => $country_code,
          'states'      => $states,
          'has_states'  => $has_states,
        ),
      ),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/messages',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($chat_context_check){
      $gate = $chat_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      // الهوية والحظر حماية فتبقى — والقراءة في المدفوعة (`customer_messages_list`).
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      if (dracodesk_customer_ban_blocks_sessions($cid)){ return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403); }
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $since_id = isset($_GET['since_id']) ? (int)$_GET['since_id'] : 0;
      return dracodesk_customer_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'customer_messages_list', array(
        'customer_id' => $cid, 'page' => $page, 'per_page' => $per_page, 'since_id' => $since_id,
      ), array('user_id' => $uid)));
    }
  ));

  register_rest_route('dracodesk/v1','/customer/messages',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($chat_context_check){
      $gate = $chat_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      // الهوية والحظر حماية فتبقى — والكتابة في المدفوعة (`customer_messages_send`).
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      if (dracodesk_customer_ban_blocks_sessions($cid)){ return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403); }
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $text = isset($body['body']) ? $body['body'] : '';
      $attachments = isset($body['attachments']) ? $body['attachments'] : array();
      return dracodesk_customer_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'customer_messages_send', array(
        'customer_id' => $cid, 'body' => $text, 'attachments' => $attachments,
      ), array('user_id' => $uid)));
    }
  ));

  register_rest_route('dracodesk/v1','/customer/messages/mark_seen',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($chat_context_check){
      $gate = $chat_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      // الهوية تبقى (بلا فحص حظر — كما كان) — والكتابة في المدفوعة (`customer_mark_seen`).
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      return dracodesk_customer_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'customer_mark_seen', array('customer_id' => $cid), array('user_id' => $uid)));
    }
  ));

  register_rest_route('dracodesk/v1','/customer/messages/unread_count',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($chat_context_check){
      $gate = $chat_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      // الهوية تبقى (بلا فحص حظر — كما كان) — والقراءة في المدفوعة (`customer_unread_count`).
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      return dracodesk_customer_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'customer_unread_count', array('customer_id' => $cid), array('user_id' => $uid)));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_customer_routes');

function dracodesk_register_customer_upload(){
  register_rest_route('dracodesk/v1','/customer/upload_attachment',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $uid = get_current_user_id();
      $cid = 0;
      if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
      if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }
      if (!$cid){ return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401); }
      if (dracodesk_customer_ban_blocks_sessions($cid)){ return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403); }
      if (function_exists('dracodesk_ticket_rate_check')){
        $rate = dracodesk_ticket_rate_check($cid, 'upload');
        if (!empty($rate['blocked'])){
          return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited','retry_after'=>(int)$rate['retry_after']),429);
        }
      }
      $files = $req->get_file_params();
      $items = array();
      if (isset($files['files'])){
        $fs = $files['files'];
        if (is_array($fs) && isset($fs['name'])){
          if (is_array($fs['name'])){
            $count = count($fs['name']);
            for ($i=0;$i<$count;$i++){
              $items[] = array('name'=>$fs['name'][$i],'type'=>$fs['type'][$i],'tmp_name'=>$fs['tmp_name'][$i],'error'=>$fs['error'][$i],'size'=>$fs['size'][$i]);
            }
          } else {
            $items[] = $fs;
          }
        }
      }
      if (isset($files['file'])){ $items[] = $files['file']; }
      if (empty($items)){ return new WP_REST_Response(array('success'=>false,'error'=>'no_files'),400); }

      $purpose = sanitize_text_field((string) $req->get_param('purpose'));
      $is_avatar_upload = ($purpose === 'avatar');

      // Avatar uploads are temporarily disabled
      if ($is_avatar_upload){
        return new WP_REST_Response(array('success'=>false,'error'=>'avatar_disabled'),403);
      }

      require_once ABSPATH.'wp-admin/includes/file.php';
      require_once ABSPATH.'wp-admin/includes/image.php';
      $allowed_ext = array('jpg','jpeg','png','webp');
      $allowed_types = array('image/jpeg','image/png','image/webp');
      $result = array();
      foreach ($items as $f){
        if (!is_array($f) || !empty($f['error'])){ continue; }
        $size = isset($f['size']) ? (int)$f['size'] : 0;
        if ($size<=0 || $size> (2*1024*1024)){ continue; }
        $type = isset($f['type']) ? (string)$f['type'] : '';
        $name = isset($f['name']) ? (string)$f['name'] : '';
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        if (!in_array($ext,$allowed_ext,true) && !in_array($type,$allowed_types,true)){ continue; }
        $upload = wp_handle_upload($f, array('test_form'=>false));
        if (isset($upload['error'])){ continue; }
        $filetype = wp_check_filetype(basename($upload['file']), null);
        $attachment = array('post_mime_type'=>$filetype['type'],'post_title'=>preg_replace('/\.[^.]+$/','',basename($upload['file'])),'post_status'=>'inherit','post_author'=>$uid);
        $attach_id = wp_insert_attachment($attachment, $upload['file']);
        if (!$attach_id){ continue; }
        $attach_data = wp_generate_attachment_metadata($attach_id, $upload['file']);
        if ($attach_data){ wp_update_attachment_metadata($attach_id, $attach_data); }
        $url = wp_get_attachment_url($attach_id);
        if ($url){
          $result[] = array('id'=>$attach_id,'url'=>$url);
          if (function_exists('dracodesk_ticket_rate_add_bytes')){
            dracodesk_ticket_rate_add_bytes($cid, (int)$f['size']);
          }
        }
      }
      if (empty($result)){ return new WP_REST_Response(array('success'=>false,'error'=>'upload_failed'),400); }
      return new WP_REST_Response(array('success'=>true,'attachments'=>$result),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_customer_upload');

function dracodesk_register_nonce_endpoint(){
  register_rest_route('dracodesk/v1','/nonce',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_is_same_origin') && !dracodesk_rest_is_same_origin(true)){
        return new WP_REST_Response(array('success'=>false,'error'=>'forbidden_origin'),403);
      }
      $uid = get_current_user_id();
      // REST cookie auth is disabled without X-WP-Nonce (core sets the user to
      // 0). This endpoint's whole job is to HAND OUT that nonce, so validate
      // the signed logged-in cookie directly instead of returning a user-0
      // nonce that the next authenticated request would reject.
      if (!$uid && function_exists('wp_validate_auth_cookie')){
        $cookie_uid = (int) wp_validate_auth_cookie('', 'logged_in');
        if ($cookie_uid > 0){
          $cookie_user = get_user_by('id', $cookie_uid);
          if ($cookie_user instanceof WP_User && !empty($cookie_user->ID)){
            wp_set_current_user($cookie_user->ID);
            $uid = (int)$cookie_user->ID;
          }
        }
      }
      $cid = $uid ? (int) get_user_meta($uid,'dracodesk_customer_id',true) : 0;
      $nonce = wp_create_nonce('wp_rest');
      $resp = new WP_REST_Response(array('success'=>true,'nonce'=>$nonce,'user_id'=>$uid,'customer_id'=>$cid,'logged_in'=> $uid ? true : false),200);
      if (function_exists('nocache_headers')) nocache_headers();
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));
}
add_action('rest_api_init','dracodesk_register_nonce_endpoint');

function dracodesk_req_customer_id(){
  $auth = '';
  if (isset($_SERVER['HTTP_AUTHORIZATION'])){ $auth = trim(sanitize_text_field(wp_unslash($_SERVER['HTTP_AUTHORIZATION']))); }
  else if (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])){ $auth = trim(sanitize_text_field(wp_unslash($_SERVER['REDIRECT_HTTP_AUTHORIZATION']))); }
  if ($auth===''){
    if (function_exists('getallheaders')){
      $headers = getallheaders();
      foreach($headers as $k=>$v){ if (strtolower(trim($k))==='authorization'){ $auth = trim((string)$v); break; } }
    }
  }
  $auth = sanitize_text_field($auth);
  $token = '';
  if ($auth){ if (stripos($auth,'Bearer ')===0){ $token = trim(substr($auth,7)); } }
  if ($token===''){
    // Accept every supported header spelling on every customer endpoint, so a
    // token that works on one route also works on the rest.
    $x = isset($_SERVER['HTTP_X_CUSTOMER_TOKEN']) ? trim(sanitize_text_field(wp_unslash($_SERVER['HTTP_X_CUSTOMER_TOKEN']))) : '';
    if ($x===''){
      $x = isset($_SERVER['HTTP_X_DRACODESK_TOKEN']) ? trim(sanitize_text_field(wp_unslash($_SERVER['HTTP_X_DRACODESK_TOKEN']))) : '';
    }
    if ($x==='' && function_exists('getallheaders')){
      $headers = getallheaders();
      foreach($headers as $k=>$v){
        $header_key = strtolower(trim($k));
        if ($header_key==='x-customer-token' || $header_key==='x-dracodesk-token'){
          $x = trim((string)$v);
          break;
        }
      }
    }
    if ($x!==''){ $token = sanitize_text_field($x); }
  }
  if ($token && function_exists('dracodesk_validate_session')){
    $s = dracodesk_validate_session($token);
    if (is_array($s) && !empty($s['customer_id'])){ return (int) $s['customer_id']; }
  }
  return 0;
}
