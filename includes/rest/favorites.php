<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_favorites_req_customer_id_from_request(WP_REST_Request $req){
  // One resolver for every customer endpoint: IP auth bans, account bans and
  // scheduled deletions all have to be answered the same way here as they are
  // for /customer/*. The local copy used to skip the ban and deletion checks
  // whenever the request was authenticated by the WordPress cookie.
  if (function_exists('dracodesk_customer_req_customer_id_from_request')){
    return (int) dracodesk_customer_req_customer_id_from_request($req);
  }

  // Keep the favorites resolver aligned with the shared customer resolver: an
  // auth-only IP ban revokes the session even when the request is authenticated
  // by the WordPress cookie rather than a customer token.
  if (function_exists('dracodesk_ip_ban_request_blocks_sessions') && dracodesk_ip_ban_request_blocks_sessions()){
    if (function_exists('dracodesk_customer_revoke_request_token')){
      dracodesk_customer_revoke_request_token($req);
    }
    return 0;
  }
  $uid = get_current_user_id();
  if ($uid){
    $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true);
    if ($cid > 0){
      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)) return 0;
      if (function_exists('dracodesk_customer_deletion_pending') && dracodesk_customer_deletion_pending($cid)) return 0;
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

function dracodesk_favorites_product_payload($product){
  if (!$product || !is_object($product)) return null;
  if (!method_exists($product, 'get_id')) return null;
  $pid = (int) $product->get_id();
  if ($pid <= 0) return null;

  $type = method_exists($product, 'get_type') ? (string) $product->get_type() : '';
  $permalink = function_exists('get_permalink') ? (string) get_permalink($pid) : '';

  $img_id = method_exists($product, 'get_image_id') ? (int) $product->get_image_id() : 0;
  $img = $img_id ? wp_get_attachment_image_url($img_id, 'medium') : '';
  if (!$img && function_exists('wc_placeholder_img_src')){ $img = wc_placeholder_img_src('medium'); }

  $price = method_exists($product, 'get_price') ? (float) $product->get_price() : 0;
  $regular = method_exists($product, 'get_regular_price') ? (float) $product->get_regular_price() : 0;
  $sale = method_exists($product, 'get_sale_price') ? (float) $product->get_sale_price() : 0;
  $original = 0;
  if ($sale > 0 && $regular > 0 && $regular > $sale){
    $original = $regular;
  }

  $rating = method_exists($product, 'get_average_rating') ? (float) $product->get_average_rating() : 0;
  $reviews = method_exists($product, 'get_review_count') ? (int) $product->get_review_count() : 0;
  $in_stock = method_exists($product, 'is_in_stock') ? (bool) $product->is_in_stock() : true;
  $purchasable = method_exists($product, 'is_purchasable') ? (bool) $product->is_purchasable() : true;

  $category = '';
  if (function_exists('wc_get_product_category_list')){
    $names = wp_get_post_terms($pid, 'product_cat', array('fields' => 'names'));
    if (is_array($names) && !empty($names)){
      $category = (string) $names[0];
    }
  }

  $payload = array(
    'id' => $pid,
    'permalink' => $permalink,
    'type' => $type,
    'name' => method_exists($product, 'get_name') ? (string) $product->get_name() : '',
    'price' => $price,
    'image' => (string) $img,
    'rating' => $rating,
    'reviews' => $reviews,
    'inStock' => $in_stock,
    'purchasable' => $purchasable,
    'category' => $category,
  );
  if ($original > 0){
    $payload['originalPrice'] = $original;
  }
  return $payload;
}

function dracodesk_register_favorites_rest(){
  $favorites_context_check = function(){
    if (function_exists('dracodesk_favorites_is_enabled') && !dracodesk_favorites_is_enabled()){
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
    return true;
  };

  register_rest_route('dracodesk/v1','/customer/favorites',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;

      if (!function_exists('dracodesk_favorites_list')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $data = dracodesk_favorites_list($cid, $page, $per_page);
      $items = array();
      $raw_items = (is_array($data) && isset($data['items']) && is_array($data['items'])) ? $data['items'] : array();

      // Resolve the whole page in one product query and prime post meta / terms
      // / attachment metadata. The old loop called wc_get_product() and
      // wp_get_post_terms() per favourite (20 products = ~80 queries).
      $candidate_pids = array();
      foreach ($raw_items as $it){
        $pid = is_array($it) && isset($it['item_id']) ? (int) $it['item_id'] : 0;
        if ($pid > 0){ $candidate_pids[] = $pid; }
      }
      $candidate_pids = array_values(array_unique($candidate_pids));
      $products_by_id = array();
      if (!empty($candidate_pids)){
        if (function_exists('_prime_post_caches')){
          _prime_post_caches($candidate_pids, true, true);
        }
        if (function_exists('wc_get_products')){
          $loaded_products = wc_get_products(array(
            'include' => $candidate_pids,
            'limit'   => count($candidate_pids),
            'return'  => 'objects',
          ));
          if (is_array($loaded_products)){
            foreach ($loaded_products as $loaded_product){
              if (is_object($loaded_product) && method_exists($loaded_product, 'get_id')){
                $products_by_id[(int) $loaded_product->get_id()] = $loaded_product;
              }
            }
          }
        }
        $thumb_ids = array();
        foreach ($products_by_id as $loaded_product){
          $thumb_id = method_exists($loaded_product, 'get_image_id') ? (int) $loaded_product->get_image_id() : 0;
          if ($thumb_id > 0){ $thumb_ids[] = $thumb_id; }
        }
        if (!empty($thumb_ids)){
          $thumb_ids = array_values(array_unique($thumb_ids));
          if (function_exists('_prime_post_caches')){
            _prime_post_caches($thumb_ids, false, true);
          }
          if (function_exists('update_postmeta_cache')){
            update_postmeta_cache($thumb_ids);
          }
        }
      }

      foreach($raw_items as $it){
        $pid = is_array($it) && isset($it['item_id']) ? (int) $it['item_id'] : 0;
        if ($pid <= 0) continue;
        $product = isset($products_by_id[$pid])
          ? $products_by_id[$pid]
          : (function_exists('wc_get_product') ? wc_get_product($pid) : null);
        $p = dracodesk_favorites_product_payload($product);
        if ($p){
          $items[] = $p;
        }
      }
      $out = is_array($data) ? $data : array();
      $out['items'] = $items;
      return new WP_REST_Response(array('success'=>true,'data'=>$out),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/has/(?P<id>\d+)',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      $item_id = (int) $req->get_param('id');
      if ($item_id <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_item'),400);

      if (!function_exists('dracodesk_favorites_has')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $has = dracodesk_favorites_has($cid, $item_id);
      return new WP_REST_Response(array('success'=>true,'data'=>array('item_id'=>$item_id,'has'=>$has)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/add',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $item_id = isset($body['item_id']) ? (int)$body['item_id'] : 0;
      if ($item_id <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_item'),400);

      if (!function_exists('dracodesk_favorites_add')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $res = dracodesk_favorites_add($cid, $item_id);
      if (!is_array($res) || empty($res['success'])){
        $err = is_array($res) && isset($res['error']) ? (string)$res['error'] : 'failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$res['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/remove',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $item_id = isset($body['item_id']) ? (int)$body['item_id'] : 0;
      if ($item_id <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_item'),400);

      if (!function_exists('dracodesk_favorites_remove')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $res = dracodesk_favorites_remove($cid, $item_id);
      if (!is_array($res) || empty($res['success'])){
        $err = is_array($res) && isset($res['error']) ? (string)$res['error'] : 'failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$res['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/toggle',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $item_id = isset($body['item_id']) ? (int)$body['item_id'] : 0;
      if ($item_id <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_item'),400);

      if (!function_exists('dracodesk_favorites_toggle')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $res = dracodesk_favorites_toggle($cid, $item_id);
      if (!is_array($res) || empty($res['success'])){
        $err = is_array($res) && isset($res['error']) ? (string)$res['error'] : 'failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$res['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/clear',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      if (!function_exists('dracodesk_favorites_clear')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $res = dracodesk_favorites_clear($cid);
      if (!is_array($res) || empty($res['success'])){
        $err = is_array($res) && isset($res['error']) ? (string)$res['error'] : 'failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$res['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/customer/favorites/add_to_cart',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req) use ($favorites_context_check){
      $gate = $favorites_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      $cid = dracodesk_favorites_req_customer_id_from_request($req);
      if ($cid <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'unauthorized'),401);

      if (function_exists('dracodesk_customer_ban_blocks_sessions') && dracodesk_customer_ban_blocks_sessions($cid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);
      }

      if (!function_exists('wc_get_product') || !function_exists('WC')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $item_id = isset($body['item_id']) ? (int)$body['item_id'] : 0;
      $qty = isset($body['qty']) ? max(1, (int)$body['qty']) : 1;
      if ($item_id <= 0) return new WP_REST_Response(array('success'=>false,'error'=>'invalid_item'),400);

      $product = wc_get_product($item_id);
      if (!$product){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }

      $type = method_exists($product,'get_type') ? (string) $product->get_type() : '';
      if ($type !== 'simple'){
        return new WP_REST_Response(array('success'=>false,'error'=>'product_requires_options'),400);
      }

      if (method_exists($product,'is_purchasable') && !$product->is_purchasable()){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_purchasable'),400);
      }

      if (method_exists($product,'is_in_stock') && !$product->is_in_stock()){
        return new WP_REST_Response(array('success'=>false,'error'=>'out_of_stock'),400);
      }

      if (function_exists('wc_load_cart')){ wc_load_cart(); }
      $cart = WC()->cart;
      if (!$cart){
        return new WP_REST_Response(array('success'=>false,'error'=>'cart_not_ready'),400);
      }

      $added = $cart->add_to_cart($item_id, $qty);
      if (!$added){
        return new WP_REST_Response(array('success'=>false,'error'=>'add_failed'),400);
      }

      $count = method_exists($cart,'get_cart_contents_count') ? (int) $cart->get_cart_contents_count() : 0;
      return new WP_REST_Response(array('success'=>true,'data'=>array('item_id'=>$item_id,'qty'=>$qty,'cart_count'=>$count)),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_favorites_rest');
