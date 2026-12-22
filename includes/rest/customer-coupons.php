<?php
/**
 * REST API Endpoints for Customer Coupons
 */

if (!defined('ABSPATH')) exit;

function dracodesk_register_customer_coupons_api(){
  /**
   * GET /dracodesk/v1/customer/coupons
   * Get all coupons assigned to the current customer
   */
  register_rest_route('dracodesk/v1', '/customer/coupons', array(
    'methods' => 'GET',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      // Get customer from token
      $token = $req->get_header('X-Customer-Token');
      if (!$token || !is_string($token) || $token === ''){
        return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'), 401);
      }
      
      if (!function_exists('dracodesk_session_get_customer_by_token')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'), 400);
      }
      
      $customer = dracodesk_session_get_customer_by_token($token);
      if (!is_array($customer) || empty($customer['id'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_token'), 401);
      }
      
      $customer_id = (int)$customer['id'];
      $customer_email = isset($customer['email']) ? (string)$customer['email'] : '';
      
      global $wpdb;
      $p = dracodesk_table_prefix();
      
      // Get coupons assigned to this customer
      // Privacy-aware logic:
      // 1. General coupons (customer_id IS NULL AND no specific assignments in coupon_customers)
      // 2. Coupons locked to this customer directly (customer_id = current customer)
      // 3. Coupons assigned to this customer via coupon_customers table
      // 4. Exclude hidden coupons (requires_login=-1 means "do not send to customer dashboard")
      // The statement is kept inline (rather than in a $sql variable) so the
      // prepared placeholders and their arguments stay visible to PCP.
      $rows = $wpdb->get_results($wpdb->prepare(
        "
        SELECT c.id, c.code, c.description, c.type, c.value, c.usage_mode, c.min_amount, 
               c.max_uses, c.requires_login, c.starts_at, c.expires_at, c.status, c.uses, c.customer_id,
          (SELECT COUNT(*) FROM %i cc WHERE cc.coupon_id=c.id) AS assigned_count,
          (SELECT COUNT(*) FROM %i cr WHERE cr.coupon_id=c.id AND (cr.customer_id=%d OR cr.customer_email=%s)) AS redemption_count
        FROM %i c
        LEFT JOIN %i cc ON cc.coupon_id=c.id
        WHERE c.status IN ('active', 'expired')
        AND c.requires_login != -1
        AND (
          (c.customer_id IS NULL AND cc.customer_id IS NULL)
          OR c.customer_id=%d
          OR cc.customer_id=%d
        )
        GROUP BY c.id
        ORDER BY 
          c.id DESC,
          CASE WHEN c.status='active' THEN 0 ELSE 1 END,
          c.expires_at ASC
      ",
        $p . 'coupon_customers',
        $p . 'coupon_redemptions',
        $customer_id,
        $customer_email,
        $p . 'coupons',
        $p . 'coupon_customers',
        $customer_id,
        $customer_id
      ), ARRAY_A);
      
      $items = array();
      if (is_array($rows)){
        foreach($rows as $r){
          $coupon = function_exists('dracodesk_coupon_to_array') ? dracodesk_coupon_to_array($r) : $r;
          
          // Add redemption info
          $coupon['redemption_count'] = isset($r['redemption_count']) ? (int)$r['redemption_count'] : 0;
          $coupon['can_use'] = true;

          // Category restrictions are evaluated by the free coupon engine, so a
          // restricted coupon is directly usable subject to the checks below.

          // Check expiry date dynamically (override DB status if expired).
          // Coupon dates are site wall-clock values; compare them in the same frame.
          if (!empty($coupon['expires_at'])){
            $expiry_time = function_exists('dracodesk_coupon_local_timestamp')
              ? dracodesk_coupon_local_timestamp($coupon['expires_at'])
              : strtotime($coupon['expires_at']);
            if ($expiry_time !== false && $expiry_time !== null && time() >= $expiry_time){
              $coupon['status'] = 'expired';
              $coupon['can_use'] = false;
            }
          }
          
          // Check if customer can use this coupon
          if ($coupon['status'] === 'expired'){
            $coupon['can_use'] = false;
          } else {
            // Not started yet: visible in the list but not usable.
            if (!empty($coupon['starts_at'])){
              $start_time = function_exists('dracodesk_coupon_local_timestamp')
                ? dracodesk_coupon_local_timestamp($coupon['starts_at'])
                : strtotime($coupon['starts_at']);
              if ($start_time !== false && $start_time !== null && time() < $start_time){
                $coupon['can_use'] = false;
              }
            }

            // Check usage mode
            $usage_mode = isset($coupon['usage_mode']) ? (string)$coupon['usage_mode'] : 'single';
            if ($usage_mode !== 'multi'){ $usage_mode = 'single'; }
            if ($usage_mode === 'single' && $coupon['redemption_count'] > 0){
              $coupon['can_use'] = false;
            }
            
            // Check max uses
            $max_uses = isset($coupon['max_uses']) ? (int)$coupon['max_uses'] : 0;
            if ($max_uses > 0 && (int)$coupon['uses'] >= $max_uses){
              $coupon['can_use'] = false;
            }
          }
          
          // Calculate time left
          $coupon['time_left'] = null;
          $expires_at = isset($coupon['expires_at']) ? $coupon['expires_at'] : null;
          if ($expires_at && $coupon['status'] === 'active'){
            $exp_time = function_exists('dracodesk_coupon_local_timestamp')
              ? dracodesk_coupon_local_timestamp($expires_at)
              : strtotime($expires_at);
            if ($exp_time !== false && $exp_time !== null){
              $now = time();
              $diff = $exp_time - $now;
              
              if ($diff > 0){
                $days = floor($diff / 86400);
                $hours = floor(($diff % 86400) / 3600);
                $minutes = floor(($diff % 3600) / 60);
                
                if ($days > 0){
                  /* translators: 1: number of days, 2: number of hours */
                  $coupon['time_left'] = sprintf(__('%1$d days and %2$d hours', 'dracodesk'), $days, $hours);
                } elseif ($hours > 0){
                  /* translators: 1: number of hours, 2: number of minutes */
                  $coupon['time_left'] = sprintf(__('%1$d hours and %2$d minutes', 'dracodesk'), $hours, $minutes);
                } else {
                  /* translators: %d: number of minutes */
                  $coupon['time_left'] = sprintf(__('%d minutes', 'dracodesk'), $minutes);
                }
              } else {
                $coupon['time_left'] = __('Expired', 'dracodesk');
              }
            }
          }
          
          $coupon['source'] = 'standard';
          $coupon['is_loyalty_coupon'] = false;
          $items[] = $coupon;
        }
      }

      if (function_exists('dracodesk_loyalty_list_customer_coupon_records')){
        $loyalty_module_ok = true;
        if (function_exists('dracodesk_core_module_guard') && !dracodesk_core_module_guard('loyalty')){
          $loyalty_module_ok = false;
        }
        if ($loyalty_module_ok){
          $loyalty_records = dracodesk_loyalty_list_customer_coupon_records($customer_id, 1, 200);
          $loyalty_items = isset($loyalty_records['items']) && is_array($loyalty_records['items']) ? $loyalty_records['items'] : array();
          if (!empty($loyalty_items)){
            $seen_codes = array();
            foreach($items as $existing_coupon){
              if (!empty($existing_coupon['code'])){
                $seen_codes[strtoupper((string)$existing_coupon['code'])] = true;
              }
            }
            foreach($loyalty_items as $loyalty_coupon){
              $code_key = !empty($loyalty_coupon['code']) ? strtoupper((string)$loyalty_coupon['code']) : '';
              if ($code_key !== '' && isset($seen_codes[$code_key])){
                continue;
              }
              if ($code_key !== ''){
                $seen_codes[$code_key] = true;
              }
              $items[] = $loyalty_coupon;
            }
          }
        }
      }

      usort($items, function($a, $b){
        $a_created = isset($a['created_at']) ? strtotime((string)$a['created_at']) : 0;
        $b_created = isset($b['created_at']) ? strtotime((string)$b['created_at']) : 0;
        if ($a_created !== $b_created){
          return $b_created <=> $a_created;
        }

        $a_id = isset($a['id']) ? (int)$a['id'] : 0;
        $b_id = isset($b['id']) ? (int)$b['id'] : 0;
        return $b_id <=> $a_id;
      });
      
      return new WP_REST_Response(array(
        'success' => true,
        'data' => $items,
        'total' => count($items)
      ), 200);
    }
  ));
}
add_action('rest_api_init', 'dracodesk_register_customer_coupons_api');
