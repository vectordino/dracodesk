<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Account Deletion System
 * =======================
 * Allows a customer to schedule their account for deletion with a 14-day
 * grace period (right-to-be-forgotten / GDPR-friendly).
 *
 * Flow:
 *  1. Customer requests deletion from Profile (password required).
 *     - deletion_requested_at = now, deletion_scheduled_at = now + 14 days
 *     - Incomplete WooCommerce orders are cancelled permanently.
 *     - Customer is logged out (becomes a guest).
 *  2. During the 14-day window the customer is a guest. Logging in with the
 *     same credentials returns `deletion_pending`. Confirming cancels the
 *     deletion and restores the account. Cancelled orders stay cancelled.
 *  3. After deletion_scheduled_at passes, a WP-Cron job permanently deletes
 *     all customer data and reassigns remaining (completed) orders to guest.
 */

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

/**
 * Schedule account deletion for a customer.
 *
 * @param int    $customer_id
 * @param string $password     Current password (security check).
 * @return array{success:bool,error?:string,scheduled_at?:string}
 */
function dracodesk_request_account_deletion($customer_id, $password){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $customer_id = (int)$customer_id;

  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');

  // Safety: refuse scheduling for a non-existent customer.
  $row = $wpdb->get_row($wpdb->prepare("SELECT id,password_hash FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $customer_id), ARRAY_A);
  if (!$row) return array('success'=>false,'error'=>'not_found');

  // A customer row can belong to a WordPress administrator or a staff member
  // (the dashboard is usable with any WP account). Never let a 14-day cron
  // delete a privileged WordPress user.
  $wp_uid = function_exists('dracodesk_customer_get_wp_user_id_by_customer_id')
    ? (int)dracodesk_customer_get_wp_user_id_by_customer_id($customer_id)
    : (function_exists('dracodesk_find_wp_user_by_customer') ? (int)dracodesk_find_wp_user_by_customer($customer_id) : 0);
  if ($wp_uid > 0){
    $wp_user = get_user_by('id', $wp_uid);
    if ($wp_user){
      $roles = is_array($wp_user->roles) ? $wp_user->roles : array();
      if (user_can($wp_uid, 'manage_options') || in_array('dracodesk_staff', $roles, true)){
        return array('success'=>false,'error'=>'protected_account');
      }
    }
  }

  // Verify current password (security check before destructive action).
  $has_customer_hash = !empty($row['password_hash']);
  $ok = false;
  if ($has_customer_hash){
    $ok = function_exists('dracodesk_check_password') ? dracodesk_check_password($password, $row['password_hash']) : wp_check_password($password, $row['password_hash']);
  }
  if (!$ok){
    // Fallback for a WP password changed through a route that did not fire the
    // sync hook (older WordPress versions did not have the wp_set_password
    // action). The mutation still demands the CURRENT password.
    $wp_uid_check = function_exists('dracodesk_customer_get_wp_user_id_by_customer_id')
      ? (int)dracodesk_customer_get_wp_user_id_by_customer_id($customer_id)
      : 0;
    if ($wp_uid_check > 0){
      $wp_user_check = get_user_by('id', $wp_uid_check);
      if ($wp_user_check && !empty($wp_user_check->user_pass)){
        $ok = wp_check_password($password, $wp_user_check->user_pass, $wp_uid_check);
      }
    }
  }
  if (!$ok){
    if (!$has_customer_hash) return array('success'=>false,'error'=>'cannot_verify');
    return array('success'=>false,'error'=>'invalid_old_password');
  }

  // Already scheduled → no-op (idempotent).
  $already = $wpdb->get_var($wpdb->prepare("SELECT deletion_scheduled_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $customer_id));
  if ($already) return array('success'=>true, 'scheduled_at'=>(string)$already);

  $now = current_time('mysql');
  $scheduled = gmdate('Y-m-d H:i:s', strtotime('+14 days', strtotime($now)));

  $wpdb->update(
    $p.'customers',
    array('deletion_requested_at'=>$now, 'deletion_scheduled_at'=>$scheduled),
    array('id'=>$customer_id),
    array('%s','%s'),
    array('%d')
  );

  // Cancel incomplete WooCommerce orders (permanent).
  dracodesk_cancel_incomplete_orders($customer_id);

  // Log the customer out everywhere (they become a guest).
  if (function_exists('dracodesk_destroy_all_sessions')){
    dracodesk_destroy_all_sessions($customer_id);
  }
  if (function_exists('wp_clear_auth_cookie')) { wp_clear_auth_cookie(); }
  if (function_exists('wp_logout')) { wp_logout(); }

  return array('success'=>true, 'scheduled_at'=>$scheduled);
}

/**
 * Cancel incomplete WooCommerce orders for a customer. Permanent — cancelled
 * orders are never reverted, even if the account deletion is cancelled later.
 *
 * @param int $customer_id
 */
function dracodesk_cancel_incomplete_orders($customer_id){
  $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($customer_id);
  if ($wp_user_id <= 0) return;
  if (!class_exists('WC_Order') || !function_exists('wc_get_orders')) return;

  $incomplete = array('pending', 'processing', 'on-hold', 'failed');

  $order_ids = wc_get_orders(array(
    'customer' => $wp_user_id,
    'status'      => $incomplete,
    'limit'       => -1,
    'return'      => 'ids',
  ));

  foreach ((array)$order_ids as $order_id){
    $order = wc_get_order($order_id);
    if (!$order) continue;
    $order->update_status('cancelled', __('Account deletion requested by customer.', 'dracodesk'));
    $order->update_meta_data('_dracodesk_cancelled_by_deletion', 1);
    $order->save();
  }
}

/**
 * Cancel the scheduled deletion and restore the account.
 *
 * @param int $customer_id
 * @return array{success:bool}
 */
function dracodesk_cancel_account_deletion($customer_id){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');

  $wpdb->update(
    $p.'customers',
    array('deletion_requested_at'=>null, 'deletion_scheduled_at'=>null),
    array('id'=>$customer_id),
    array('%s','%s'),
    array('%d')
  );

  return array('success'=>true);
}

/**
 * Check whether a customer has a scheduled deletion and return its details.
 *
 * @param int $customer_id
 * @return array{requested:bool,requested_at:?string,scheduled_at:?string}
 */
function dracodesk_get_account_deletion_status($customer_id){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0){
    return array('requested'=>false,'requested_at'=>null,'scheduled_at'=>null);
  }

  // Belt-and-suspenders: ensure the columns exist before querying them.
  if (function_exists('dracodesk_add_account_deletion_columns')){
    dracodesk_add_account_deletion_columns();
  }

  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT deletion_requested_at, deletion_scheduled_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers',
    $customer_id
  ), ARRAY_A);

  if (!$row || empty($row['deletion_scheduled_at'])){
    return array('requested'=>false,'requested_at'=>null,'scheduled_at'=>null);
  }

  return array(
    'requested'   => true,
    'requested_at'=> $row['deletion_requested_at'] ? (string)$row['deletion_requested_at'] : null,
    'scheduled_at'=> (string)$row['deletion_scheduled_at'],
  );
}

/**
 * Cheap per-request check (static-cached) — is this customer currently in the
 * scheduled-deletion window? Used by the session validator / resolvers to
 * hard-block every customer endpoint while the deletion is pending.
 *
 * @param int $customer_id
 * @return bool
 */
function dracodesk_customer_deletion_pending($customer_id){
  static $cache = array();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return false;
  if (isset($cache[$customer_id])) return $cache[$customer_id];

  global $wpdb;
  $p = dracodesk_table_prefix();
  $value = $wpdb->get_var($wpdb->prepare(
    "SELECT deletion_scheduled_at FROM %i WHERE id=%d LIMIT 1", $p . 'customers',
    $customer_id
  ));
  $pending = ($value && $value !== '1970-01-01 00:00:00' && $value !== '0000-00-00 00:00:00');
  $cache[$customer_id] = (bool)$pending;
  return $cache[$customer_id];
}

/**
 * Short-lived pending-deletion token (NOT a real session). Issued by the login
 * gate. Usable ONLY by /customer/cancel-deletion so a scheduled account can
 * never obtain a working dashboard session without explicitly confirming.
 *
 * @param int $customer_id
 * @return string
 */
function dracodesk_create_pending_deletion_token($customer_id){
  $token = wp_generate_password(48, false, false);
  set_transient('dracodesk_pd_'.md5($token), array(
    'cid' => (int)$customer_id,
    'expires' => time() + 1200,
  ), 1200);
  return $token;
}

/**
 * Validate a pending-deletion token → return customer id or 0.
 *
 * @param string $token
 * @return int
 */
function dracodesk_validate_pending_deletion_token($token){
  if (!$token || !is_string($token) || trim($token) === '') return 0;
  $token = trim($token);
  if (!preg_match('/^[A-Za-z0-9]{20,96}$/', $token)) return 0;
  $data = get_transient('dracodesk_pd_'.md5($token));
  if (!is_array($data) || empty($data['cid'])) return 0;
  return (int)$data['cid'];
}

/**
 * Start a real WordPress session for a (just-cancelled) customer so the
 * frontend can enter the dashboard immediately after confirming cancellation.
 *
 * @param int $customer_id
 * @return string  dracodesk session token
 */
function dracodesk_start_session_after_cancellation($customer_id){
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return '';
  global $wpdb;
  $p = dracodesk_table_prefix();
  $exists = (int)$wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $customer_id));
  if ($exists <= 0) return '';
  $token = function_exists('dracodesk_create_internal_session') ? dracodesk_create_internal_session($customer_id, false) : '';
  $wp_user_id = function_exists('dracodesk_find_wp_user_by_customer') ? (int)dracodesk_find_wp_user_by_customer($customer_id) : 0;
  if ($wp_user_id > 0){
    if (function_exists('wp_set_current_user')){ wp_set_current_user($wp_user_id); }
    if (function_exists('wp_set_auth_cookie')){ wp_set_auth_cookie($wp_user_id, false, is_ssl()); }
  }
  return $token;
}

// ---------------------------------------------------------------------------
// Permanent execution (deletion)
// ---------------------------------------------------------------------------

/**
 * Permanently delete every piece of data belonging to a customer.
 * Called by the WP-Cron job once the grace period has elapsed.
 *
 * @param int $customer_id
 * @return array{success:bool}
 */
function dracodesk_execute_account_deletion($customer_id){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');

  $wp_user_id = dracodesk_customer_get_wp_user_id_by_customer_id($customer_id);
  if ($wp_user_id > 0){
    $wp_user = get_user_by('id', $wp_user_id);
    if ($wp_user){
      $roles = is_array($wp_user->roles) ? $wp_user->roles : array();
      if (user_can($wp_user_id, 'manage_options') || in_array('dracodesk_staff', $roles, true)){
        // Defence in depth: a privileged account is never erased by cron.
        $wpdb->update(
          $p.'customers',
          array('deletion_requested_at'=>null, 'deletion_scheduled_at'=>null),
          array('id'=>$customer_id),
          array('%s','%s'),
          array('%d')
        );
        return array('success'=>false,'error'=>'protected_account');
      }
    }
  }

  // 1. Delete message attachment files from disk (before removing rows).
  dracodesk_delete_message_attachments_files($customer_id);

  // 2. Delete message-related child rows (attachments & reads) first.
  // Static subqueries keep the prepared statements analysable (no imploded
  // placeholder list) and remove a round-trip: the child rows are selected and
  // deleted in one statement, still scoped to this customer.
  $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE message_id IN (SELECT id FROM %i WHERE customer_id=%d)",
    $p . 'message_attachments',
    $p . 'messages',
    $customer_id
  ));
  $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE message_id IN (SELECT id FROM %i WHERE customer_id=%d)",
    $p . 'message_reads',
    $p . 'messages',
    $customer_id
  ));

  // 3. Delete ticket-child rows (ticket_messages).
  $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE ticket_id IN (SELECT id FROM %i WHERE customer_id=%d)",
    $p . 'ticket_messages',
    $p . 'tickets',
    $customer_id
  ));

  // 4. Delete all customer-scoped rows across tables.
  $direct_tables = array(
    'sessions'             => 'customer_id',
    'messages'             => 'customer_id',
    'favorites'            => 'customer_id',
    'loyalty_points'       => 'customer_id',
    'loyalty_transactions' => 'customer_id',
    'coupons'              => 'customer_id',
    'coupon_customers'     => 'customer_id',
    'coupon_redemptions'   => 'customer_id',
    'tickets'              => 'customer_id',
    'customer_notes'       => 'customer_id',
    'support_logs'         => 'customer_id',
    'banned_customers'     => 'customer_id',
    'password_reset_codes' => 'customer_id',
  );
  foreach ($direct_tables as $table => $col){
    $wpdb->delete($p.$table, array($col=>$customer_id), array('%d'));
  }

  // 5. Delete per-customer options rows (keyed by customer_id in name).
  $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE name LIKE %s OR name LIKE %s", $p . 'options',
    '%customer_profile_avatar_'.$customer_id,
    '%customer_messages_last_seen_'.$customer_id
  ));

  // 6. Reassign remaining (completed/refunded) WooCommerce orders to guest,
  //    then drop the DracoDesk orders mirror row.
  if ($wp_user_id > 0){
    if (class_exists('WC_Order') && function_exists('wc_get_orders')){
      $remaining_ids = wc_get_orders(array(
        'customer' => $wp_user_id,
        'limit'       => -1,
        'return'      => 'ids',
      ));
      foreach ((array)$remaining_ids as $order_id){
        $order = wc_get_order($order_id);
        if (!$order) continue;
        $order->set_customer_id(0);
        $order->update_meta_data('_dracodesk_deleted_account', 1);
        $order->save();
      }
    }
  }
  $wpdb->delete($p.'orders', array('customer_id'=>$customer_id), array('%d'));

  // 7. Delete staff audit rows targeting this customer (only if the dormant
  // staff system's table actually exists).
  if (function_exists('dracodesk_table_exists') && dracodesk_table_exists('staff_audit')){
    $wpdb->delete($p.'staff_audit', array('target_type'=>'customer','target_id'=>$customer_id), array('%s','%d'));
  }

  // 8. Delete the customer row itself.
  $wpdb->delete($p.'customers', array('id'=>$customer_id), array('%d'));

  // 9. Delete the associated WordPress user + meta (if any).
  if ($wp_user_id > 0){
    // Consent is evidence, not profile data: wp_delete_user() below erases every
    // user_meta row, so copy the acceptances into the anonymised ledger first —
    // no IP, no user agent, no identity — or the merchant loses the proof the
    // moment the customer asks to be forgotten.
    if (function_exists('dracodesk_consent_ledger_append')){
      dracodesk_consent_ledger_append($wp_user_id);
    }
    delete_user_meta($wp_user_id, 'dracodesk_customer_id');
    delete_user_meta($wp_user_id, 'dracodesk_name');
    delete_user_meta($wp_user_id, 'dracodesk_avatar');
    // Second arg = reassign_posts. We handle orders separately; pass 0.
    // wp_delete_user() lives in an admin include and is NOT loaded on a
    // wp-cron/front-end request; the safe helper loads it first.
    if (function_exists('dracodesk_safe_delete_wp_user')){
      dracodesk_safe_delete_wp_user($wp_user_id, 0);
    } else {
      if (!function_exists('wp_delete_user')){
        $user_admin = ABSPATH . 'wp-admin/includes/user.php';
        if (file_exists($user_admin)) require_once $user_admin;
      }
      if (function_exists('wp_delete_user')){
        wp_delete_user($wp_user_id, 0);
      }
    }
  }

  return array('success'=>true);
}

/**
 * Delete stored message attachment files from disk for a customer.
 *
 * @param int $customer_id
 */
function dracodesk_delete_message_attachments_files($customer_id){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return;

  $attachment_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT attachment_id FROM %i WHERE message_id IN (SELECT id FROM %i WHERE customer_id=%d)",
    $p . 'message_attachments',
    $p . 'messages',
    $customer_id
  ));

  foreach ((array)$attachment_ids as $aid){
    $file = get_attached_file($aid);
    if ($file && file_exists($file)){ wp_delete_file($file); }
    wp_delete_attachment($aid, true);
  }
}

// ---------------------------------------------------------------------------
// WP-Cron
// ---------------------------------------------------------------------------

function dracodesk_register_account_deletion_cron(){
  if (!wp_next_scheduled('dracodesk_process_account_deletions')){
    wp_schedule_event(time(), 'daily', 'dracodesk_process_account_deletions');
  }
}
add_action('init', 'dracodesk_register_account_deletion_cron');

function dracodesk_process_pending_deletions(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $now = current_time('mysql');

  $pending = $wpdb->get_col($wpdb->prepare(
    "SELECT id FROM %i WHERE deletion_scheduled_at IS NOT NULL AND deletion_scheduled_at <= %s", $p . 'customers',
    $now
  ));

  foreach ((array)$pending as $cid){
    try {
      dracodesk_execute_account_deletion((int)$cid);
    } catch (Throwable $e) {
      // One damaged row must not stop the remaining deletions.
      if (defined('WP_DEBUG') && WP_DEBUG){
        dracodesk_debug_log('[DracoDesk] Account deletion failed for customer #'.(int)$cid.': '.$e->getMessage());
      }
    }
  }
}
add_action('dracodesk_process_account_deletions', 'dracodesk_process_pending_deletions');

// ---------------------------------------------------------------------------
// REST API
// ---------------------------------------------------------------------------

function dracodesk_register_account_deletion_routes(){

  // POST /customer/request-deletion — schedule deletion (password required).
  register_rest_route('dracodesk/v1', '/customer/request-deletion', array(
    'methods'  => 'POST',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $password = isset($body['password']) ? (string)$body['password'] : '';
      if ($password === '') return new WP_REST_Response(array('success'=>false,'error'=>'missing_fields'),400);

      $result = dracodesk_request_account_deletion($cid, $password);
      if (!empty($result['error'])){
        $status = ($result['error'] === 'invalid_old_password') ? 400 : (($result['error'] === 'protected_account') ? 403 : 404);
        return new WP_REST_Response($result, $status);
      }
      return new WP_REST_Response($result, 200);
    },
  ));

  // POST /customer/cancel-deletion — cancel a scheduled deletion.
  // Authenticated by the short-lived pending token issued at login (a scheduled
  // account has NO working session, so this is the only sanctioned way back in).
  register_rest_route('dracodesk/v1', '/customer/cancel-deletion', array(
    'methods'  => 'POST',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      if (function_exists('dracodesk_ip_ban_request_auth_blocked') && dracodesk_ip_ban_request_auth_blocked()){
        return new WP_REST_Response(array('success'=>false,'error'=>'ip_banned'),403);
      }
      $pending_token = (string)$req->get_header('X-Customer-Pending-Token');
      if ($pending_token === ''){
        $body = $req->get_json_params();
        if (is_array($body) && isset($body['pending_token'])) $pending_token = (string)$body['pending_token'];
      }
      $cid = dracodesk_validate_pending_deletion_token($pending_token);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      $result = dracodesk_cancel_account_deletion($cid);
      if (!empty($result['error'])) return new WP_REST_Response($result, 400);

      // Purge the pending token first, so a replay cannot cancel/start twice.
      delete_transient('dracodesk_pd_'.md5($pending_token));

      // A banned account can cancel its deletion (that is a legitimate account
      // action) but must not receive a working session.
      if (function_exists('dracodesk_get_customer_ban') && dracodesk_get_customer_ban($cid)){
        return new WP_REST_Response(array('success'=>true,'token'=>'','customer_id'=>$cid), 200);
      }

      // Start a real session for immediate entry.
      $session_token = dracodesk_start_session_after_cancellation($cid);

      return new WP_REST_Response(array('success'=>true,'token'=>$session_token,'customer_id'=>$cid), 200);
    },
  ));

  // GET /customer/deletion-status — current scheduled-deletion state.
  register_rest_route('dracodesk/v1', '/customer/deletion-status', array(
    'methods'  => 'GET',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      $status = dracodesk_get_account_deletion_status($cid);
      return new WP_REST_Response(array('success'=>true,'data'=>$status), 200);
    },
  ));
}
add_action('rest_api_init', 'dracodesk_register_account_deletion_routes');