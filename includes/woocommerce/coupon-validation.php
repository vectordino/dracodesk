<?php
/**
 * Bulletproof Final Coupon Validation
 * This runs at checkout process to prevent any bypass attempts
 */

if (!defined('ABSPATH')) exit;

/**
 * Final validation before order is placed
 * Hook: woocommerce_checkout_process
 */
function dracodesk_wc_final_coupon_validation(){
    if (!function_exists('WC') || !WC() || !is_object(WC()->cart)){ return; }
    if (!function_exists('dracodesk_coupon_get_by_code')){ return; }
    if (!function_exists('dracodesk_coupon_customer_has_any_redemption')){ return; }
    
    $applied_coupons = WC()->cart->get_applied_coupons();
    if (!is_array($applied_coupons) || empty($applied_coupons)){ return; }
    
    // Get customer identifiers
    $customer_id = dracodesk_wc_current_dracodesk_customer_id();
    $email = '';
    
    if (is_object(WC()->customer)){
        $email = (string) WC()->customer->get_billing_email();
    }
    
    // Fallback to POST data
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce checkout nonce is verified upstream.
    if ($email === '' && isset($_POST['billing_email'])){
        // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce checkout nonce is verified upstream.
        $email = sanitize_email(wp_unslash($_POST['billing_email']));
    }
    
    // تفويض التاجر: فحص «الاستخدام المفرد» وحده يحتاج مُعرِّف عميل، أما حاجز
    // التصنيفات فيحتاج السلة وحدها. كان المخرج المبكر أدناه (بلا مُعرِّف) يوقف
    // الدالة كلها ⇒ الزائر بلا بريد كان يتجاوز قيد التصنيفات عند الدفع. فُصل الشرط.
    $has_identity = ($customer_id > 0 || $email !== '');
    
    $cart_items = WC()->cart->get_cart();
    
    foreach($applied_coupons as $code){
        $coupon = dracodesk_coupon_get_by_code($code);
        if (!is_array($coupon) || empty($coupon['id'])){ continue; }
        
        $usage_mode = isset($coupon['usage_mode']) ? (string)$coupon['usage_mode'] : 'single';
        if ($usage_mode !== 'multi'){ $usage_mode = 'single'; }
        
        // BULLETPROOF CHECK: For single-use coupons only
        if ($usage_mode === 'single' && $has_identity){
            $coupon_id = (int)$coupon['id'];
            
            // Direct SQL check: has this customer EVER used this coupon?
            if (dracodesk_coupon_customer_has_any_redemption($coupon_id, $customer_id, $email)){
                // Block the checkout process
                $coupon_code = isset($coupon['code']) ? strtoupper($coupon['code']) : $code;
                wc_add_notice(
                    sprintf(
                        /* translators: %s: coupon code */
                        __('Sorry, the coupon "%s" has already been used and cannot be used again. Please remove it from the cart.', 'dracodesk'),
                        esc_html($coupon_code)
                    ),
                    'error'
                );
                
                // Remove the coupon from cart to prevent order creation
                WC()->cart->remove_coupon($code);
            }
        }
        
        // التحقق من قيود التصنيفات
        // القرار في محرك الكوبونات المجاني، والفعل يبقى هنا كما هو:
        // notice + إزالة الكوبون من السلة.
        $decision = dracodesk_coupon_category_decision($coupon, $cart_items);
        if (!$decision['allowed']) {
            $coupon_code = isset($coupon['code']) ? strtoupper($coupon['code']) : $code;
            $categories_list = esc_html(implode('، ', $decision['names']));
            if ($decision['reason'] === 'not_in_allowed') {
                wc_add_notice(
                    sprintf(
                        /* translators: 1: coupon code, 2: comma-separated category names */
                        __('Sorry, this coupon "%1$s" only applies to specific categories: %2$s', 'dracodesk'),
                        esc_html($coupon_code),
                        $categories_list
                    ),
                    'error'
                );
            } else {
                wc_add_notice(
                    sprintf(
                        /* translators: 1: coupon code, 2: comma-separated category names */
                        __('This coupon "%1$s" cannot be used with products from the category: %2$s', 'dracodesk'),
                        esc_html($coupon_code),
                        $categories_list
                    ),
                    'error'
                );
            }
            WC()->cart->remove_coupon($code);
        }
    }
}
