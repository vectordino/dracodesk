<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_loyalty_req_customer_id_from_request(WP_REST_Request $req){
  $uid = get_current_user_id();
  if ($uid){
    $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true);
    if ($cid > 0){
      // A WordPress auth cookie must not outlive a ban or a scheduled deletion.
      // The token path validates the session; this shortcut used to skip that
      // check, so a banned customer with a live cookie could still redeem.
      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return 0;
      }
      if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid)){
        return 0;
      }
      return $cid;
    }
  }

  $token = $req->get_header('X-Customer-Token');
  if ($token && is_string($token) && $token !== '' && function_exists('dracodesk_session_get_customer_by_token')){
    $cust = dracodesk_session_get_customer_by_token($token);
    if (is_array($cust) && !empty($cust['id'])) return (int)$cust['id'];
  }

  if (function_exists('dracodesk_req_customer_id')){
    $cid = (int) dracodesk_req_customer_id();
    if ($cid > 0) return $cid;
  }

  return 0;
}

function dracodesk_register_loyalty_rest(){
  $loyalty_context_check = function(){
    if (function_exists('dracodesk_core_module_guard') && !dracodesk_core_module_guard('loyalty')){
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
    return true;
  };

  register_rest_route('dracodesk/v1','/customer/loyalty',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_loyalty_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_loyalty_ensure_coupon_columns')){
        dracodesk_loyalty_ensure_coupon_columns();
      }

      $balance = function_exists('dracodesk_loyalty_get_balance') ? dracodesk_loyalty_get_balance($cid) : 0;
      $lifetime = function_exists('dracodesk_loyalty_get_lifetime_earned') ? dracodesk_loyalty_get_lifetime_earned($cid) : 0;
      $st = function_exists('dracodesk_loyalty_get_settings') ? dracodesk_loyalty_get_settings() : array();
      $ppc = isset($st['redeem_points_per_currency']) ? max(1,(int)$st['redeem_points_per_currency']) : 10;
      $min_points = isset($st['redeem_min_points']) ? max(1,(int)$st['redeem_min_points']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      $tx = function_exists('dracodesk_loyalty_list_transactions') ? dracodesk_loyalty_list_transactions($cid, $page, $per_page) : array('items'=>array(),'total'=>0,'page'=>$page,'per_page'=>$per_page);

      // Never ship internal audit fields to the customer: `meta` carries the
      // administrator's user id and the signed adjustment delta, and `ref_*`
      // is bookkeeping. The customer UI only reads points/type/note/dates.
      if (isset($tx['items']) && is_array($tx['items'])){
        foreach ($tx['items'] as $i => $item){
          if (!is_array($item)) continue;
          unset($tx['items'][$i]['meta'], $tx['items'][$i]['ref_type'], $tx['items'][$i]['ref_id'], $tx['items'][$i]['ref_key']);
        }
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        // A negative balance is a debt created by an order reversal after the
        // points were spent. The ledger keeps it (so future earnings repay it),
        // but the customer-facing figure is never negative.
        'balance'=> max(0, (int)$balance),
        'lifetime_earned'=> (int)$lifetime,
        'redeem_points_per_currency'=> (int)$ppc,
        'redeem_min_points'=> (int)$min_points,
        'currency_symbol'=> function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol()) : '',
        'currency_code'=> function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : '',
        'transactions'=> $tx,
      )),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/loyalty/redeem',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_loyalty_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_loyalty_ensure_coupon_columns')){
        dracodesk_loyalty_ensure_coupon_columns();
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $points = (isset($body['points']) && is_numeric($body['points'])) ? (int)$body['points'] : 0;
      if ($points <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_points'),400);

      if (!function_exists('dracodesk_loyalty_redeem_points_to_coupon')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $res = dracodesk_loyalty_redeem_points_to_coupon($cid, $points);
      if (!is_array($res) || empty($res['success'])){
        $err = is_array($res) && isset($res['error']) ? (string)$res['error'] : 'redeem_failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }

      if (isset($res['data']['balance'])){
        $res['data']['balance'] = max(0, (int)$res['data']['balance']);
      }

      return new WP_REST_Response(array('success'=>true,'data'=>$res['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/loyalty/coupons',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_loyalty_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_loyalty_ensure_coupon_columns')){
        dracodesk_loyalty_ensure_coupon_columns();
      }

      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;

      if (!function_exists('dracodesk_loyalty_list_unused_internal_coupons')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $data = dracodesk_loyalty_list_unused_internal_coupons($cid, $page, $per_page);
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/loyalty/settings',array(
    'methods'=>'GET',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_loyalty'); },
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $st = function_exists('dracodesk_loyalty_get_settings') ? dracodesk_loyalty_get_settings() : array();
      return new WP_REST_Response(array('success'=>true,'data'=>$st),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/loyalty/settings',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_loyalty'); },
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $body = $req->get_json_params();
      $next = function_exists('dracodesk_loyalty_update_settings') ? dracodesk_loyalty_update_settings(is_array($body)?$body:array()) : array();
      return new WP_REST_Response(array('success'=>true,'data'=>$next),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/loyalty/customers/(?P<id>\d+)/balance',array(
    'methods'=>'GET',
    // Same capability as the canonical /admin/customers/{id} reader. Using
    // settings.manage_staff here let a staff role that can manage staff read
    // any customer's balance without customers.view_loyalty.
    'permission_callback'=>function(){ return dracodesk_has_permission('customers.view_loyalty'); },
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = (int) $req->get_param('id');
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400);
      $balance = function_exists('dracodesk_loyalty_get_balance') ? dracodesk_loyalty_get_balance($cid) : 0;
      return new WP_REST_Response(array('success'=>true,'data'=>array('customer_id'=>$cid,'balance'=>(int)$balance)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/loyalty/customers/(?P<id>\d+)/transactions',array(
    'methods'=>'GET',
    'permission_callback'=>function(){ return dracodesk_has_permission('customers.view_loyalty'); },
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = (int) $req->get_param('id');
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400);
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      $tx = function_exists('dracodesk_loyalty_list_transactions') ? dracodesk_loyalty_list_transactions($cid, $page, $per_page) : array('items'=>array(),'total'=>0,'page'=>$page,'per_page'=>$per_page);
      return new WP_REST_Response(array('success'=>true,'data'=>$tx),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/loyalty/customers/(?P<id>\d+)/adjust',array(
    'methods'=>'POST',
    // The canonical adjust route (rest/admin.php) requires customers.adjust_loyalty.
    // This duplicate must not be a weaker side door into the same ledger writer.
    'permission_callback'=>function(){ return dracodesk_has_permission('customers.adjust_loyalty'); },
    'callback'=>function(WP_REST_Request $req) use ($loyalty_context_check){
      $gate = $loyalty_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $cid = (int) $req->get_param('id');
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400);
      global $wpdb;
      $p = function_exists('dracodesk_table_prefix') ? dracodesk_table_prefix() : $wpdb->prefix.'dracodesk_';
      $exists = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
      if ($exists <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $points = (isset($body['points']) && is_numeric($body['points'])) ? (int)$body['points'] : 0;
      $note = isset($body['note']) && is_scalar($body['note']) ? sanitize_text_field((string)$body['note']) : '';
      if ($points === 0) return new WP_REST_Response(array('success'=>false,'error'=>'zero_points'),400);

      $check = function_exists('dracodesk_loyalty_adjust_validate') ? dracodesk_loyalty_adjust_validate($points, $body) : array('ok'=>true);
      if (empty($check['ok'])){
        $out = array('success'=>false,'error'=>$check['error']);
        if (isset($check['max'])) $out['max'] = (int)$check['max'];
        if (isset($check['threshold'])) $out['threshold'] = (int)$check['threshold'];
        return new WP_REST_Response($out, (int)$check['status']);
      }

      if (!function_exists('dracodesk_loyalty_add_transaction')){
        return new WP_REST_Response(array('success'=>false,'error'=>'engine_unavailable'),503);
      }

      $type = $points > 0 ? 'earned' : 'spent';

      // This is the older duplicate of /admin/customers/{id}/loyalty/adjust in rest/admin.php.
      // Both routes now share one writer with identical semantics:
      //   - ref_type stays NULL. It used to be 'admin', and uniq_sync made that constant
      //     unique per customer, so the SECOND adjustment for one customer always failed
      //     with insert_failed. uniq_sync has since been dropped by
      //     dracodesk_remove_loyalty_sync_unique_constraint(), and provenance is
      //     recorded in meta instead, which the ledger writes schema-gated.
      //   - the last argument is false so the earn rate (which scales what an ORDER is
      //     worth) does not multiply a figure the administrator typed.
      // No admin UI calls this route today; it is kept working for compatibility and can
      // be retired once the two routes are confirmed dead.
      $res = dracodesk_loyalty_add_transaction(
        $cid,
        abs($points),
        $type,
        $note !== '' ? $note : 'admin_adjust',
        null,
        null,
        null,
        array('source'=>'admin_adjust_route','user_id'=>get_current_user_id(),'signed_delta'=>$points),
        false
      );

      if (!is_array($res) || empty($res['success'])){
        $err = (is_array($res) && isset($res['error'])) ? (string)$res['error'] : 'unknown_error';
        $status = ($err === 'insufficient_balance') ? 409 : 400;
        return new WP_REST_Response(array('success'=>false,'error'=>$err), $status);
      }

      $balance = function_exists('dracodesk_loyalty_get_balance') ? (int)dracodesk_loyalty_get_balance($cid) : 0;
      // balance is exposed at the top level as well as inside data so that both the old
      // data.balance consumer and the admin.php-style j.balance consumer keep working.
      return new WP_REST_Response(array(
        'success'=>true,
        'balance'=>$balance,
        'data'=>array('transaction'=>$res['data'],'balance'=>$balance)
      ),200);
    }
  ));

  // Public read-only endpoint: returns only whether the loyalty system is usable.
  // Used by admin UI components (Statistics, Customers, Orders, GeneralSettings) to
  // hide loyalty widgets without requiring the settings.edit_loyalty capability.
  // Also used by the customer dashboard: "enabled" must include the module gate,
  // otherwise an expired licence advertises a Rewards tab whose every request is
  // answered with module_locked.
  // Safe: exposes a single boolean, no sensitive settings.
  register_rest_route('dracodesk/v1','/loyalty/enabled',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $st = function_exists('dracodesk_loyalty_get_settings') ? dracodesk_loyalty_get_settings() : array('enabled'=>0);
      $module_ok = !function_exists('dracodesk_core_module_guard') || dracodesk_core_module_guard('loyalty');
      $enabled = (!empty($st['enabled']) && $module_ok) ? 1 : 0;
      $resp = new WP_REST_Response(array('success'=>true,'data'=>array('enabled'=>$enabled)),200);
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));
}
add_action('rest_api_init','dracodesk_register_loyalty_rest');
