<?php
/**
 * WooCommerce Coupon Categories Filter
 * This hooks into WooCommerce to validate category restrictions and free shipping
 *
 * NOTE: Hook registration moved to dracodesk_wc_init() in integration.php
 * to ensure hooks are only registered when WooCommerce is active (Graceful Degradation).
 * Function definitions remain here and are always loaded (definitions are safe; only
 * callbacks require WooCommerce runtime).
 */

if (!defined('ABSPATH')) exit;

/**
 * Category ids as int arrays. Shared by both category predicates below.
 */
function dracodesk_coupon_category_ids($value){
  if (is_string($value)){
    $value = !empty($value) ? explode(',', $value) : array();
  } elseif (!is_array($value)){
    $value = array();
  }
  return array_filter(array_map('intval', $value));
}

/**
 * The single category predicate (whole coupon vs the whole cart).
 *
 * Returns array('allowed'=>bool,'reason'=>string,'names'=>string[]).
 *
 * `reason` is one of:
 *   'ok'             → the coupon may be used (also returned when there is no
 *                      restriction, no category list, or an empty cart)
 *   'excluded'       → the cart holds a product from an excluded category;
 *                      `names` are the matched excluded category names
 *   'not_in_allowed' → no product matches the allowed categories;
 *                      `names` are the allowed category names
 *
 * Category restrictions are free and live in the free core, so every install
 * evaluates them with no plan gate and no paid add-on dependency.
 *
 * @return array{allowed:bool,reason:string,names:array}
 */
function dracodesk_coupon_category_decision($coupon, $cart_items){
  $out = array('allowed' => true, 'reason' => 'ok', 'names' => array());
  if (!is_array($coupon)) return $out;

  $restricted = isset($coupon['categories_restricted']) ? (int)$coupon['categories_restricted'] : 0;
  if ($restricted !== 1) return $out;

  $allowed  = dracodesk_coupon_category_ids(isset($coupon['allowed_categories']) ? $coupon['allowed_categories'] : '');
  $excluded = dracodesk_coupon_category_ids(isset($coupon['excluded_categories']) ? $coupon['excluded_categories'] : '');
  if (empty($allowed) && empty($excluded)) return $out;
  if (!is_array($cart_items) || empty($cart_items)) return $out;

  $has_valid_product = false;
  $invalid_names     = array();

  foreach ($cart_items as $item){
    $product_id = isset($item['product_id']) ? (int)$item['product_id'] : 0;
    if ($product_id <= 0) continue;

    $product_categories = wp_get_post_terms($product_id, 'product_cat', array('fields' => 'ids'));
    if (is_wp_error($product_categories)) continue;

    if (!empty($excluded)){
      $hit = array_intersect($product_categories, $excluded);
      foreach ($hit as $cat_id){
        $term = get_term($cat_id, 'product_cat');
        if ($term && !is_wp_error($term)) $invalid_names[] = $term->name;
      }
    }

    if (!empty($allowed)){
      if (!empty(array_intersect($product_categories, $allowed))){
        $has_valid_product = true;
      }
    } else {
      if (empty($excluded) || empty(array_intersect($product_categories, $excluded))){
        $has_valid_product = true;
      }
    }
  }

  $invalid_names = array_values(array_unique($invalid_names));

  if (!empty($invalid_names)){
    $out['allowed'] = false;
    $out['reason']  = 'excluded';
    $out['names']   = $invalid_names;
    return $out;
  }

  if (!empty($allowed) && !$has_valid_product){
    $names = array();
    foreach ($allowed as $cat_id){
      $term = get_term($cat_id, 'product_cat');
      if ($term && !is_wp_error($term)) $names[] = $term->name;
    }
    $out['allowed'] = false;
    $out['reason']  = 'not_in_allowed';
    $out['names']   = $names;
  }

  return $out;
}

/**
 * Per-cart-item half of the same predicate (the discount lever).
 *
 * The decision is free: every install gets the same answer with no plan gate.
 */
function dracodesk_coupon_item_discountable($coupon, $cart_item){
  if (!is_array($coupon)) return true;

  $restricted = isset($coupon['categories_restricted']) ? (int)$coupon['categories_restricted'] : 0;
  if ($restricted !== 1) return true;

  $allowed  = dracodesk_coupon_category_ids(isset($coupon['allowed_categories']) ? $coupon['allowed_categories'] : '');
  $excluded = dracodesk_coupon_category_ids(isset($coupon['excluded_categories']) ? $coupon['excluded_categories'] : '');
  if (empty($allowed) && empty($excluded)) return true;
  if (!is_array($cart_item)) return false;

  $product_id = isset($cart_item['product_id']) ? (int)$cart_item['product_id'] : 0;
  if ($product_id <= 0) return false;

  $product_categories = wp_get_post_terms($product_id, 'product_cat', array('fields' => 'ids'));
  if (is_wp_error($product_categories)) return false;

  if (!empty($excluded) && !empty(array_intersect($product_categories, $excluded))) return false;
  if (!empty($allowed) && empty(array_intersect($product_categories, $allowed))) return false;

  return true;
}

/**
 * Shared guard chain for the two call sites that ask about the whole cart.
 *
 * Returns the coupon array when the question is worth asking, or null when it is not
 * (wrong coupon, no restriction, no cart, empty cart) — in which case the caller
 * returns early.
 */
function dracodesk_coupon_category_gate($coupon_or_code){
  if (!function_exists('dracodesk_coupon_get_by_code')) return null;
  if (!function_exists('WC') || !WC() || !is_object(WC()->cart)) return null;

  // Native WooCommerce coupons must never inherit DracoDesk restrictions just
  // because a DracoDesk row happens to share the same code.
  if (is_object($coupon_or_code) && method_exists($coupon_or_code, 'get_id') && (int)$coupon_or_code->get_id() > 0){
    return null;
  }

  $coupon_code = (is_object($coupon_or_code) && method_exists($coupon_or_code, 'get_code'))
    ? $coupon_or_code->get_code()
    : (is_string($coupon_or_code) ? $coupon_or_code : '');
  if (empty($coupon_code)) return null;

  $coupon = dracodesk_coupon_get_by_code($coupon_code);
  if (!is_array($coupon) || empty($coupon['id'])) return null;

  $restricted = isset($coupon['categories_restricted']) ? (int) $coupon['categories_restricted'] : 0;
  if ($restricted !== 1) return null;

  if (empty(WC()->cart->get_cart())) return null;

  return $coupon;
}

/**
 * Validate category restrictions for a coupon.
 * Hook: woocommerce_coupon_is_valid (registered in integration.php::dracodesk_wc_init)
 *
 * ACTION (unchanged): deny by throwing an Exception, which WooCommerce catches and
 * converts to a WP_Error carrying this exact Arabic message.
 */
function dracodesk_wc_validate_coupon_categories($valid, $coupon, $discount = null) {
  if (!$valid) return $valid;

  // نفس قيمة الكود التي كانت تُستخدم سابقاً (من كائن الكوبون عند WooCommerce).
  $coupon_code = (is_object($coupon) && method_exists($coupon, 'get_code'))
    ? $coupon->get_code()
    : (is_string($coupon) ? $coupon : '');

  $dracodesk_coupon = dracodesk_coupon_category_gate($coupon);
  if ($dracodesk_coupon === null) return $valid;

  $decision = dracodesk_coupon_category_decision($dracodesk_coupon, WC()->cart->get_cart());
  if ($decision['allowed']) return $valid;

  $categories_list = implode('، ', $decision['names']);

  if ($decision['reason'] === 'not_in_allowed') {
    throw new Exception(esc_html(sprintf(
      /* translators: 1: coupon code, 2: comma-separated category names */
      __('Sorry, this coupon "%1$s" only applies to specific categories: %2$s', 'dracodesk'),
      $coupon_code,
      $categories_list
    )));
  }

  throw new Exception(esc_html(sprintf(
    /* translators: 1: coupon code, 2: comma-separated category names */
    __('This coupon "%1$s" cannot be used with products from the category: %2$s', 'dracodesk'),
    $coupon_code,
    $categories_list
  )));
}

/**
 * Calculate discount only for products in allowed categories.
 * Hook: woocommerce_coupon_get_discount_amount (registered in integration.php::dracodesk_wc_init)
 *
 * ACTION (unchanged): zero the discount for a disallowed item, pass it through
 * otherwise. The money itself is computed by WooCommerce core — this filter can only
 * zero a discount, never re-price one.
 */
function dracodesk_wc_calculate_category_discount($discount, $discounting_amount, $cart_item, $single, $coupon) {
  $dracodesk_coupon = dracodesk_coupon_category_gate($coupon);
  if ($dracodesk_coupon === null) return $discount;

  if (!dracodesk_coupon_item_discountable($dracodesk_coupon, $cart_item)) return 0;

  return $discount;
}

/**
 * Enable free shipping when a DracoDesk coupon with free_shipping is applied.
 * Hook: woocommerce_shipping_free_shipping_is_available (registered in integration.php::dracodesk_wc_init)
 *
 * هذا الفلتر يضمن ظهور طريقة الشحن المجاني حتى لو لم تكن مفعلة في إعدادات المنطقة
 */
function dracodesk_wc_enable_free_shipping($is_available, $package, $shipping_method) {
  if (!function_exists('dracodesk_coupon_get_by_code')) return $is_available;
  if (!function_exists('WC') || !WC() || !is_object(WC()->cart)) return $is_available;

  $applied_coupons = WC()->cart->get_applied_coupons();
  if (empty($applied_coupons)) return $is_available;

  foreach ($applied_coupons as $coupon_code) {
    $dracodesk_coupon = dracodesk_coupon_get_by_code($coupon_code);
    if (!is_array($dracodesk_coupon) || empty($dracodesk_coupon['id'])) continue;

    $free_shipping = isset($dracodesk_coupon['free_shipping']) ? (int)$dracodesk_coupon['free_shipping'] : 0;

    if ($free_shipping === 1) {
      // تفعيل الشحن المجاني بشكل احترافي
      return true;
    }
  }

  return $is_available;
}

/**
 * Add a free shipping rate to available rates when a DracoDesk free-shipping coupon is applied.
 * Hook: woocommerce_package_rates (registered in integration.php::dracodesk_wc_init)
 *
 * يضمن ظهور "الشحن المجاني" كخيار حتى لو لم يكن مفعلاً في إعدادات المنطقة
 */
function dracodesk_wc_add_free_shipping_rate($rates, $package) {
  if (!function_exists('dracodesk_coupon_get_by_code')) return $rates;
  if (!function_exists('WC') || !WC() || !is_object(WC()->cart)) return $rates;

  $applied_coupons = WC()->cart->get_applied_coupons();
  if (empty($applied_coupons)) return $rates;

  $has_free_shipping_coupon = false;

  foreach ($applied_coupons as $coupon_code) {
    $dracodesk_coupon = dracodesk_coupon_get_by_code($coupon_code);
    if (!is_array($dracodesk_coupon) || empty($dracodesk_coupon['id'])) continue;

    $free_shipping = isset($dracodesk_coupon['free_shipping']) ? (int)$dracodesk_coupon['free_shipping'] : 0;

    if ($free_shipping === 1) {
      $has_free_shipping_coupon = true;
      break;
    }
  }

  if (!$has_free_shipping_coupon) return $rates;

  // التحقق من وجود طريقة شحن مجاني بالفعل
  $has_free_shipping = false;
  foreach ($rates as $rate_id => $rate) {
    if ($rate->method_id === 'free_shipping') {
      $has_free_shipping = true;
      break;
    }
  }

  // إذا لم تكن هناك طريقة شحن مجاني، نضيفها
  if (!$has_free_shipping) {
    if (!class_exists('WC_Shipping_Rate')) {
      return $rates;
    }
    $free_shipping_rate = new WC_Shipping_Rate(
      'dracodesk_free_shipping',
      __('Free shipping', 'dracodesk'),
      0,
      array(),
      'free_shipping'
    );

    // إضافة الطريقة في البداية لتكون الخيار الأول
    $rates = array('dracodesk_free_shipping' => $free_shipping_rate) + $rates;
  }

  return $rates;
}

/**
 * Select free shipping as the default option when a DracoDesk free-shipping coupon is applied.
 * Hook: woocommerce_shipping_chosen_method (registered in integration.php::dracodesk_wc_init)
 *
 * يجعل "الشحن المجاني" الخيار المحدد تلقائياً في صفحة الدفع
 */
function dracodesk_wc_set_default_free_shipping($chosen_method, $available_methods, $package) {
  if (!function_exists('dracodesk_coupon_get_by_code')) return $chosen_method;
  if (!function_exists('WC') || !WC() || !is_object(WC()->cart)) return $chosen_method;

  $applied_coupons = WC()->cart->get_applied_coupons();
  if (empty($applied_coupons)) return $chosen_method;

  $has_free_shipping_coupon = false;

  foreach ($applied_coupons as $coupon_code) {
    $dracodesk_coupon = dracodesk_coupon_get_by_code($coupon_code);
    if (!is_array($dracodesk_coupon) || empty($dracodesk_coupon['id'])) continue;

    $free_shipping = isset($dracodesk_coupon['free_shipping']) ? (int)$dracodesk_coupon['free_shipping'] : 0;

    if ($free_shipping === 1) {
      $has_free_shipping_coupon = true;
      break;
    }
  }

  if (!$has_free_shipping_coupon) return $chosen_method;

  // البحث عن طريقة الشحن المجاني في الطرق المتاحة
  foreach ($available_methods as $method_id => $method) {
    if ($method->method_id === 'free_shipping' || $method_id === 'dracodesk_free_shipping') {
      return $method_id;
    }
  }

  return $chosen_method;
}

/**
 * Add a success notice when a free-shipping coupon is applied.
 * Hook: woocommerce_applied_coupon (registered in integration.php::dracodesk_wc_init)
 *
 * يعرض رسالة للعميل تؤكد حصوله على الشحن المجاني
 */
function dracodesk_wc_add_free_shipping_notice($coupon_code) {
  if (!function_exists('dracodesk_coupon_get_by_code')) return;

  $dracodesk_coupon = dracodesk_coupon_get_by_code($coupon_code);
  if (!is_array($dracodesk_coupon) || empty($dracodesk_coupon['id'])) return;

  $free_shipping = isset($dracodesk_coupon['free_shipping']) ? (int)$dracodesk_coupon['free_shipping'] : 0;

  if ($free_shipping === 1) {
    if (!function_exists('wc_has_notice') || !function_exists('wc_add_notice')) {
      return;
    }
    if (!wc_has_notice(__('🎉 You got free shipping!', 'dracodesk'), 'success')) {
      wc_add_notice(__('🎉 You got free shipping!', 'dracodesk'), 'success');
    }
  }
}
