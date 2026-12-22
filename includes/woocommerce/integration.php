<?php
/**
 * DracoDesk - WooCommerce Integration
 * 
 * التكامل مع WooCommerce
 * 
 * المهام:
 * - ربط الطلبات بنظام العملاء
 * - إنشاء حقول مخصصة لمراحل التتبع
 * - مزامنة بيانات العملاء
 * - نظام الإشعارات لتغييرات الطلبات
 * - ربط الطلبات القديمة بالمستخدم المرآة
 */

if (!defined('ABSPATH')) { exit; }

/**
 * Resolve the DracoDesk customer behind an order.
 *
 * Order meta is the fast path, but it is only written by the email/phone
 * matcher. A logged-in customer who edits the billing email at checkout therefore
 * ends up with an order that carries NO `_dracodesk_customer_id` — and the loyalty
 * coupon gate (which reads the WP user's meta) still lets that customer apply the
 * coupon. If the usage recorder trusted order meta alone, the coupon was never
 * consumed and could be reused forever. The mirror user is the identifier both
 * sides agree on, so it is checked before the contact fallback.
 */
function dracodesk_wc_order_dracodesk_customer_id($order){
    if (!$order || !is_a($order, 'WC_Order')){ return 0; }

    // Who is acting right now (checkout request) is the most trustworthy identity:
    // the order linker below rewrites the order's customer from the billing email,
    // and a customer can edit that email.
    $current_uid = function_exists('get_current_user_id') ? (int) get_current_user_id() : 0;
    if ($current_uid > 0){
        $current_cid = (int) get_user_meta($current_uid, 'dracodesk_customer_id', true);
        if ($current_cid > 0){ return $current_cid; }
    }

    $cid = (int) $order->get_meta('_dracodesk_customer_id', true);
    if ($cid > 0){ return $cid; }

    $wp_uid = (int) $order->get_customer_id();
    if ($wp_uid > 0){
        $mapped = (int) get_user_meta($wp_uid, 'dracodesk_customer_id', true);
        if ($mapped > 0){ return $mapped; }
    }

    if (function_exists('dracodesk_wc_find_customer')){
        $cust = dracodesk_wc_find_customer((string) $order->get_billing_email(), (string) $order->get_billing_phone());
        if (is_array($cust) && !empty($cust['id'])){ return (int) $cust['id']; }
    }

    return 0;
}

function dracodesk_wc_record_internal_loyalty_coupon_usage($order){
    if (!$order || !is_a($order, 'WC_Order')){ return; }
    if (!function_exists('dracodesk_table_prefix')){ return; }

    $flag = $order->get_meta('_dracodesk_loyalty_coupons_recorded', true);
    if (!empty($flag)){ return; }

    $order_id = (int) $order->get_id();
    if ($order_id <= 0){ return; }

    $coupon_codes = $order->get_coupon_codes();
    if (!is_array($coupon_codes) || empty($coupon_codes)){
        if (function_exists('WC') && WC() && is_object(WC()->cart)){
            $cart_codes = WC()->cart->get_applied_coupons();
            if (is_array($cart_codes) && !empty($cart_codes)){
                $coupon_codes = $cart_codes;
            }
        }
    }
    if (!is_array($coupon_codes) || empty($coupon_codes)){
        return;
    }

    // The coupon CODE is the identity here, not the order's customer mapping.
    // A customer can edit the billing email at checkout and the order linker then
    // rewrites `_dracodesk_customer_id` (and even the WC customer) from that email.
    // Matching on the rewritten customer id left the real owner's coupon unused —
    // and reusable. The gate already proved the code belongs to the current user
    // before it could enter the cart; the row itself stores the owner.
    $current_uid = function_exists('get_current_user_id') ? (int) get_current_user_id() : 0;
    $current_cid = $current_uid > 0 ? (int) get_user_meta($current_uid, 'dracodesk_customer_id', true) : 0;

    global $wpdb;
    $p = dracodesk_table_prefix();
    $now = current_time('mysql');

    $updated_any = false;
    foreach($coupon_codes as $code){
        $code = strtoupper(trim((string)$code));
        if ($code === '') continue;
        $row = $wpdb->get_row($wpdb->prepare(
            "SELECT id, customer_id, coupon_is_used FROM %i WHERE coupon_code=%s LIMIT 1", $p . 'loyalty_transactions',
            $code
        ), ARRAY_A);
        if (!is_array($row) || empty($row['id'])){ continue; }
        if (!empty($row['coupon_is_used'])){ continue; }
        // At checkout we know who is applying it; never consume another
        // customer's code even if it somehow reached this order. Async/admin
        // contexts have no current customer and fall through to the code itself.
        if ($current_cid > 0 && (int)$row['customer_id'] !== $current_cid){ continue; }

        $ok = $wpdb->update(
            $p.'loyalty_transactions',
            array('coupon_is_used'=>1,'coupon_used_order_id'=>$order_id,'coupon_used_at'=>$now),
            array('id'=>(int)$row['id'],'coupon_is_used'=>0),
            array('%d','%d','%s'),
            array('%d','%d')
        );
        if ($ok !== false && $ok > 0){
            $updated_any = true;
        }
    }

    if ($updated_any){
        $order->update_meta_data('_dracodesk_loyalty_coupons_recorded', 'yes');
        $order->save();
    }
}

function dracodesk_wc_record_internal_loyalty_coupon_usage_by_order_id($order_id){
    $order_id = (int)$order_id;
    if ($order_id <= 0){ return; }
    if (!function_exists('wc_get_order')){ return; }
    $order = wc_get_order($order_id);
    if ($order && is_a($order, 'WC_Order')){
        dracodesk_wc_record_internal_loyalty_coupon_usage($order);
    }
}

/**
 * Re-claim the coupon when an order reaches a committed status.
 *
 * Creation hooks consume the coupon as soon as the order exists, which is what
 * stops two pending checkouts from spending the same code. But the coupon is
 * restored on cancel/fail/refund, and an order can be revived from one of those
 * statuses (payment retried, refund reversed). Without this hook the revived
 * order keeps its discount while the coupon becomes reusable. The recorded flag
 * and the `coupon_is_used=0` guard keep this idempotent.
 */
function dracodesk_wc_record_internal_loyalty_coupon_usage_on_status($order_id, $old_status, $new_status, $order){
    if (!in_array((string)$new_status, array('processing','completed','on-hold'), true)){
        return;
    }
    if (!$order || !is_a($order, 'WC_Order')){
        if (!function_exists('wc_get_order')){ return; }
        $order = wc_get_order($order_id);
    }
    if ($order && is_a($order, 'WC_Order')){
        dracodesk_wc_record_internal_loyalty_coupon_usage($order);
    }
}

function dracodesk_wc_restore_internal_loyalty_coupon_on_cancel($order_id, $old_status, $new_status, $order){
    $new_status = (string)$new_status;
    // A full refund undoes the purchase the coupon was spent on. The points were
    // paid at redemption time and are never refunded by the reversal (that only
    // claws back the points the order EARNED), so keeping the coupon marked used
    // would silently destroy the customer's credit. 'refunded' is therefore
    // restored exactly like a cancellation. Partial refunds keep the order status,
    // so they do not reach this branch.
    if (!in_array($new_status, array('cancelled','failed','refunded'), true)){
        return;
    }
    if (!$order || !is_a($order, 'WC_Order')){ return; }
    if (!function_exists('dracodesk_table_prefix')){ return; }

    global $wpdb;
    $p = dracodesk_table_prefix();
    $table = $p.'loyalty_transactions';
    $col = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $table, 'coupon_code'));
    if (!$col){
        return;
    }

    $order_id = (int)$order_id;
    if ($order_id <= 0){ return; }

    $coupon_codes = $order->get_coupon_codes();
    if (!is_array($coupon_codes) || empty($coupon_codes)){
        return;
    }

    foreach($coupon_codes as $code){
        $code = strtoupper(trim((string)$code));
        if ($code === '') continue;

        // Restore by code + the order that consumed it. The customer mapping on the
        // order can be rewritten from the billing email, so it must not decide which
        // owner's coupon is released.
        $row = $wpdb->get_row($wpdb->prepare(
            "SELECT id FROM %i WHERE coupon_code=%s AND coupon_is_used=1 AND coupon_used_order_id=%d LIMIT 1", $table,
            $code,
            $order_id
        ), ARRAY_A);
        if (!is_array($row) || empty($row['id'])){ continue; }

        $wpdb->update(
            $table,
            array('coupon_is_used'=>0,'coupon_used_order_id'=>null,'coupon_used_at'=>null),
            array('id'=>(int)$row['id']),
            array('%d','%d','%s'),
            array('%d')
        );
    }

    $order->delete_meta_data('_dracodesk_loyalty_coupons_recorded');
    $order->save();
}

/**
 * التحقق من تفعيل WooCommerce
 */
function dracodesk_wc_is_active() {
    return class_exists('WooCommerce');
}

/**
 * تهيئة التكامل مع WooCommerce
 */
function dracodesk_wc_init() {
    if (!dracodesk_wc_is_active()) {
        return;
    }
    
    // تسجيل مراحل التتبع المخصصة
    add_action('init', 'dracodesk_wc_register_tracking_stages', 20);
    
    // ربط الطلبات الجديدة بعميل DracoDesk
    add_action('woocommerce_checkout_order_created', 'dracodesk_wc_link_order_to_customer', 10, 1);
    add_action('woocommerce_new_order', 'dracodesk_wc_on_new_order', 10, 2);
    
    // تغيير الحالة الافتراضية للدفع عند الاستلام (COD) من on-hold إلى pending
    add_filter('woocommerce_cod_process_payment_order_status', 'dracodesk_wc_cod_order_status', 10, 2);
    
    // تغيير الحالة الافتراضية لطرق الدفع الأخرى
    add_filter('woocommerce_payment_complete_order_status', 'dracodesk_wc_payment_complete_status', 10, 3);
    
    // تغيير الحالة الافتراضية للطلبات الجديدة بشكل عام
    add_filter('woocommerce_default_order_status', 'dracodesk_wc_default_order_status', 10, 1);
    
    // تغيير حالة الطلب بعد إنشائه مباشرة
    add_action('woocommerce_checkout_order_created', 'dracodesk_wc_force_pending_status', 999, 1);
    
    // معالجة الطلبات المنشأة من لوحة التحكم
    add_action('woocommerce_process_shop_order_meta', 'dracodesk_wc_admin_order_created', 999, 1);
    
    // مزامنة بيانات العميل عند تحديث الطلب
    add_action('woocommerce_order_status_changed', 'dracodesk_wc_on_order_status_changed', 10, 4);
    
    // تم إزالة كارت "تتبع الطلب - DracoDesk" من صفحة تفاصيل الطلب في ووكومرس
    // لأن التتبع يُعرض بالكامل في لوحة DracoDesk (Modal + Timeline + History).
    // الدوال dracodesk_wc_add_tracking_fields و dracodesk_wc_save_tracking_fields
    // محتفظ بها ككود غير مستدعى لأغراض التوافق.
    
    // منع عملاء DracoDesk من الوصول لـ wp-admin
    add_action('admin_init', 'dracodesk_wc_restrict_admin_access');
    
    // إخفاء عملاء DracoDesk من قوائم المستخدمين
    add_action('pre_get_users', 'dracodesk_wc_hide_mirror_users');
    
    // تعديل عدد المستخدمين في لوحة التحكم
    add_filter('views_users', 'dracodesk_wc_adjust_user_counts');

    add_filter('woocommerce_get_coupon_data', 'dracodesk_wc_internal_loyalty_coupon_data', 9, 2);
    add_filter('woocommerce_get_shop_coupon_data', 'dracodesk_wc_virtual_coupon_data', 10, 2);
    add_filter('woocommerce_get_shop_coupon_data', 'dracodesk_wc_internal_loyalty_coupon_data', 9, 2);
    add_filter('woocommerce_coupon_is_valid', 'dracodesk_wc_virtual_coupon_is_valid', 10, 2);
    add_action('woocommerce_checkout_process', 'dracodesk_wc_final_coupon_validation', 10);
    add_action('woocommerce_checkout_create_order', 'dracodesk_wc_record_virtual_coupon_usage', 19, 1);
    add_action('woocommerce_checkout_create_order', 'dracodesk_wc_record_internal_loyalty_coupon_usage', 18, 1);
    add_action('woocommerce_checkout_order_created', 'dracodesk_wc_record_virtual_coupon_usage', 30, 1);
    add_action('woocommerce_checkout_order_created', 'dracodesk_wc_record_internal_loyalty_coupon_usage', 29, 1);
    add_action('woocommerce_new_order', 'dracodesk_wc_record_virtual_coupon_usage_by_order_id', 50, 1);
    add_action('woocommerce_new_order', 'dracodesk_wc_record_internal_loyalty_coupon_usage_by_order_id', 49, 1);
    add_action('woocommerce_checkout_order_processed', 'dracodesk_wc_record_virtual_coupon_usage_by_order_id', 20, 1);
    add_action('woocommerce_checkout_order_processed', 'dracodesk_wc_record_internal_loyalty_coupon_usage_by_order_id', 19, 1);
    add_action('woocommerce_order_status_changed', 'dracodesk_wc_record_virtual_coupon_usage_on_complete', 19, 4);
    add_action('woocommerce_order_status_changed', 'dracodesk_wc_virtual_coupon_on_status_changed', 20, 4);
    add_action('woocommerce_order_status_changed', 'dracodesk_wc_restore_internal_loyalty_coupon_on_cancel', 22, 4);
    // After the restore (22): a revived order re-claims the coupon it still holds.
    add_action('woocommerce_order_status_changed', 'dracodesk_wc_record_internal_loyalty_coupon_usage_on_status', 23, 4);

    // Coupon categories filter & free-shipping hooks (moved from coupon-categories-filter.php
    // so they are only registered when WooCommerce is active — Graceful Degradation).
    // Function definitions live in coupon-categories-filter.php which is always loaded.
    add_filter('woocommerce_coupon_is_valid', 'dracodesk_wc_validate_coupon_categories', 10, 3);
    add_filter('woocommerce_coupon_get_discount_amount', 'dracodesk_wc_calculate_category_discount', 10, 5);
    add_filter('woocommerce_shipping_free_shipping_is_available', 'dracodesk_wc_enable_free_shipping', 10, 3);
    add_filter('woocommerce_package_rates', 'dracodesk_wc_add_free_shipping_rate', 10, 2);
    add_filter('woocommerce_shipping_chosen_method', 'dracodesk_wc_set_default_free_shipping', 10, 3);
    add_action('woocommerce_applied_coupon', 'dracodesk_wc_add_free_shipping_notice');
}
add_action('plugins_loaded', 'dracodesk_wc_init', 20);

function dracodesk_wc_internal_loyalty_coupon_get_row($code){
    static $has_cols = null;
    global $wpdb;
    $p = dracodesk_table_prefix();

    if ($has_cols === null){
        $has_cols = false;
        $table = $p.'loyalty_transactions';
        $col = $wpdb->get_var($wpdb->prepare("SHOW COLUMNS FROM %i LIKE %s", $table, 'coupon_code'));
        if ($col){
            $has_cols = true;
        }
    }

    if (!$has_cols){
        return null;
    }

    $code = strtoupper(trim((string)$code));
    if ($code === '') return null;
    return $wpdb->get_row($wpdb->prepare(
        "SELECT id, customer_id, coupon_code, coupon_value, coupon_is_used, coupon_expires_at FROM %i WHERE coupon_code=%s LIMIT 1", $p . 'loyalty_transactions',
        $code
    ), ARRAY_A);
}

function dracodesk_wc_internal_loyalty_coupon_data($data, $code){
    if ($data !== false){ return $data; }
    if (!function_exists('dracodesk_table_prefix')){ return $data; }
    if (!function_exists('dracodesk_wc_current_dracodesk_customer_id')){ return $data; }

    // Require login for loyalty internal coupons
    if (!function_exists('is_user_logged_in') || !is_user_logged_in()){
        return $data;
    }

    $row = dracodesk_wc_internal_loyalty_coupon_get_row($code);
    if (!is_array($row) || empty($row['id'])){ return $data; }

    $wp_uid = get_current_user_id();
    $customer_id = $wp_uid ? (int) get_user_meta($wp_uid, 'dracodesk_customer_id', true) : 0;
    if ($customer_id <= 0){ return $data; }
    if ((int)$row['customer_id'] !== $customer_id){ return $data; }

    if (!empty($row['coupon_is_used'])){ return $data; }

    $expires_at = isset($row['coupon_expires_at']) ? (string)$row['coupon_expires_at'] : '';
    $expired = false;
    if ($expires_at !== ''){
        $ts = function_exists('dracodesk_coupon_local_timestamp') ? dracodesk_coupon_local_timestamp($expires_at) : strtotime($expires_at);
        // Unparseable dates are treated as expired, matching the old coercion
        // (strtotime(false) <= now was true) so checkout never accepts them.
        $expired = ($ts === false) || ($ts !== null && $ts <= time());
    }
    if ($expired){
        return $data;
    }

    $amount = isset($row['coupon_value']) ? (float)$row['coupon_value'] : 0.0;
    if ($amount <= 0){ return $data; }

    return array(
        'id' => 0,
        'code' => isset($row['coupon_code']) ? (string)$row['coupon_code'] : strtoupper((string)$code),
        'description' => 'loyalty_internal',
        'discount_type' => 'fixed_cart',
        'amount' => (string)$amount,
        'individual_use' => false,
        'product_ids' => array(),
        'exclude_product_ids' => array(),
        'usage_limit' => 1,
        'usage_limit_per_user' => 0,
        'limit_usage_to_x_items' => null,
        'free_shipping' => false,
        'exclude_sale_items' => false,
        'minimum_amount' => '',
        'maximum_amount' => '',
        'customer_email' => array(),
    );
}

/**
 * ========================================
 * مراحل التتبع المخصصة
 * ========================================
 */

/**
 * الحصول على مراحل التتبع المتاحة
 */
function dracodesk_wc_get_tracking_stages() {
    return array(
        'pending_confirmation' => array(
            'label' => __('Pending confirmation', 'dracodesk'),
            'color' => '#f59e0b',
            'icon'  => 'clock'
        ),
        'processing' => array(
            'label' => __('Processing', 'dracodesk'),
            'color' => '#3b82f6',
            'icon'  => 'box'
        ),
        'shipped' => array(
            'label' => __('Shipped', 'dracodesk'),
            'color' => '#8b5cf6',
            'icon'  => 'truck'
        ),
        'out_for_delivery' => array(
            'label' => __('Out for delivery', 'dracodesk'),
            'color' => '#06b6d4',
            'icon'  => 'navigation'
        ),
        'delivered' => array(
            'label' => __('Delivered', 'dracodesk'),
            'color' => '#10b981',
            'icon'  => 'check-circle'
        ),
        'cancelled' => array(
            'label' => __('Cancelled', 'dracodesk'),
            'color' => '#ef4444',
            'icon'  => 'x-circle'
        )
    );
}

/**
 * تسجيل مراحل التتبع كـ post meta
 */
function dracodesk_wc_register_tracking_stages() {
    // لا حاجة لتسجيل أي شيء هنا - نستخدم order meta مباشرة
}

/**
 * تهيئة سجل التتبع الأولي للطلب (موقع موحّد لتفادي السباقية).
 *
 * تضبط _dracodesk_tracking_stage إلى pending_confirmation وتُسجّل entry أولي
 * في _dracodesk_tracking_history إذا لم يكن موجوداً. تُستدعى من كل مسارات
 * إنشاء الطلب (checkout، لوحة ووكومرس) بغض النظر عن مطابقة العميل.
 *
 * @param WC_Order $order كائن الطلب.
 * @return bool true إذا تمت التهيئة، false إذا كان السجل موجوداً مسبقاً.
 */
function dracodesk_wc_init_tracking_history($order) {
    if (!$order || !is_a($order, 'WC_Order')) {
        return false;
    }

    $existing_history = $order->get_meta('_dracodesk_tracking_history', true);
    if (is_array($existing_history) && !empty($existing_history)) {
        return false;
    }

    $stages = dracodesk_wc_get_tracking_stages();

    // ضبط المرحلة الأولية إذا لم تكن مضبوطة
    if (empty($order->get_meta('_dracodesk_tracking_stage', true))) {
        $order->update_meta_data('_dracodesk_tracking_stage', 'pending_confirmation');
        $order->update_meta_data('_dracodesk_tracking_updated_at', current_time('mysql'));
    }

    // تسجيل entry أولي في سجل التتبع
    $order->update_meta_data('_dracodesk_tracking_history', array(
        array(
            'stage'      => 'pending_confirmation',
            'label'      => $stages['pending_confirmation']['label'],
            'timestamp'  => current_time('mysql'),
            'note'       => __('Order received', 'dracodesk'),
            'note_meta'  => array('key' => 'order_received'),
            'updated_by' => 0
        )
    ));

    $order->save();
    return true;
}

/**
 * الحصول على مرحلة التتبع الحالية للطلب (قراءة فقط).
 *
 * تعيد قيمة التتبع دون أي كتابة في قاعدة البيانات. إذا كانت meta فارغة،
 * تحسب القيمة من حالة WooCommerce وتعيدها دون حفظها. مناسبة للاستخدام في
 * REST API (طلبات GET) وفي عمليات الفلترة والعرض المتكرر.
 *
 * @param int|WC_Order $order معرف الطلب أو كائن الطلب.
 * @return string|null مرحلة التتبع أو null عند عدم وجود الطلب.
 */
function dracodesk_wc_resolve_order_tracking_stage($order) {
    if (is_object($order) && is_a($order, 'WC_Order')) {
        $order_obj = $order;
    } else {
        $order_obj = wc_get_order($order);
    }
    if (!$order_obj) {
        return null;
    }

    $stage = $order_obj->get_meta('_dracodesk_tracking_stage', true);

    // إذا لم تكن هناك مرحلة محفوظة، نحسبها من حالة WooCommerce دون كتابة.
    if (empty($stage)) {
        $status = $order_obj->get_status();
        $stage = dracodesk_wc_map_wc_status_to_stage($status);
    }

    return $stage;
}

/**
 * الحصول على مرحلة التتبع الحالية للطلب
 * 
 * ملاحظة: هذه الدالة تكتب في قاعدة البيانات عند الحاجة (تهيئة أولية).
 * للاستخدام في عمليات القراءة المتكررة (REST API، الفلترة، العرض) استخدم
 * dracodesk_wc_resolve_order_tracking_stage بدلاً منها لتجنب الكتابة
 * أثناء طلبات GET.
 */
function dracodesk_wc_get_order_tracking_stage($order_id) {
    $order = wc_get_order($order_id);
    if (!$order) {
        return null;
    }
    
    $stage = $order->get_meta('_dracodesk_tracking_stage', true);
    
    // إذا لم تكن هناك مرحلة محددة، نحدد بناءً على حالة WooCommerce
    if (empty($stage)) {
        $status = $order->get_status();
        $stage = dracodesk_wc_map_wc_status_to_stage($status);
        
        // حفظ المرحلة المحددة
        if ($stage) {
            $order->update_meta_data('_dracodesk_tracking_stage', $stage);
            $order->save();
        }
    }
    
    return $stage;
}

/**
 * تحديث مرحلة التتبع للطلب
 */
function dracodesk_wc_update_order_tracking_stage($order_id, $new_stage, $note = '', $note_meta = array()) {
    // حماية من إعادة الدخول المتكرر (Re-entrancy guard).
    // تمنع الحلقة اللانهائية عند مزامنة "تم التوصيل" مع "مكتمل" في WooCommerce.
    static $syncing_delivered_to_completed = false;

    $order = wc_get_order($order_id);
    if (!$order) {
        return false;
    }

    $stages = dracodesk_wc_get_tracking_stages();
    if (!isset($stages[$new_stage])) {
        return false;
    }

    $old_stage = $order->get_meta('_dracodesk_tracking_stage', true);

    // تحديث المرحلة
    $order->update_meta_data('_dracodesk_tracking_stage', $new_stage);
    $order->update_meta_data('_dracodesk_tracking_updated_at', current_time('mysql'));

    // إذا كانت المرحلة "تم الإلغاء"، نحفظ السبب
    if ($new_stage === 'cancelled' && !empty($note)) {
        $order->update_meta_data('_dracodesk_cancellation_reason', sanitize_textarea_field($note));
    }

    // إذا كانت المرحلة "تم التوصيل"، نحفظ تاريخ التوصيل
    if ($new_stage === 'delivered') {
        $order->update_meta_data('_dracodesk_delivered_at', current_time('mysql'));
    }

    // حفظ سجل التتبع
    $tracking_history = $order->get_meta('_dracodesk_tracking_history', true);
    if (!is_array($tracking_history)) {
        $tracking_history = array();
    }

    $history_entry = array(
        'stage'      => $new_stage,
        'label'      => $stages[$new_stage]['label'],
        'timestamp'  => current_time('mysql'),
        'note'       => $note,
        'updated_by' => get_current_user_id()
    );
    if (is_array($note_meta) && !empty($note_meta)) {
        $history_entry['note_meta'] = $note_meta;
    }
    $tracking_history[] = $history_entry;

    $order->update_meta_data('_dracodesk_tracking_history', $tracking_history);
    $order->save();

    // ربط "تم التوصيل" بـ "مكتمل" في WooCommerce:
    // عندما يُعيّن المدير مرحلة التتبع إلى "delivered"، نُحدّث حالة WooCommerce
    // إلى "completed" لضمان احتساب الطلب في الإحصائيات المالية ومنح نقاط الولاء.
    // الحماية: نتأكد أن الطلب ليس مكتمل بالفعل، وأننا لسنا داخل حلقة المزامنة.
    if ($new_stage === 'delivered' && !$syncing_delivered_to_completed) {
        $current_wc_status = $order->get_status();
        if ($current_wc_status !== 'completed') {
            $syncing_delivered_to_completed = true;
            try {
                $order->update_status('completed', __('Automatically updated to "Completed" by DracoDesk when the "Delivered" stage was set.', 'dracodesk'));
            } catch (Exception $e) {
                // في حال فشل تحديث الحالة، نسجل الخطأ ونكمل دون كسر التتبع
                if (defined('WP_DEBUG') && WP_DEBUG) {
                    dracodesk_debug_log('[DracoDesk] Failed to sync delivered->completed for order #' . $order_id . ': ' . $e->getMessage());
                }
            }
            $syncing_delivered_to_completed = false;
        }
    }

    // إطلاق حدث تغيير مرحلة التتبع
    do_action('dracodesk_tracking_stage_changed', $order_id, $old_stage, $new_stage, $note);

    return true;
}

/**
 * تحويل حالة WooCommerce إلى مرحلة تتبع
 */
function dracodesk_wc_map_wc_status_to_stage($wc_status) {
    $mapping = array(
        'pending'    => 'pending_confirmation',
        'on-hold'    => 'pending_confirmation',
        'processing' => 'processing',
        'completed'  => 'delivered',
        'cancelled'  => 'cancelled',
        'refunded'   => 'cancelled',
        'failed'     => 'cancelled'
    );
    
    return isset($mapping[$wc_status]) ? $mapping[$wc_status] : 'pending_confirmation';
}

/**
 * ========================================
 * ربط الطلبات بنظام العملاء
 * ========================================
 */

/**
 * ربط الطلب الجديد بعميل DracoDesk
 */
function dracodesk_wc_link_order_to_customer($order) {
    if (!$order) {
        return;
    }
    
    $order_id = $order->get_id();
    $customer_email = $order->get_billing_email();
    $customer_phone = $order->get_billing_phone();
    
    // البحث عن عميل DracoDesk بالبريد أو الهاتف
    $dracodesk_customer = dracodesk_wc_find_customer($customer_email, $customer_phone);
    
    if ($dracodesk_customer) {
        // ربط الطلب بعميل DracoDesk
        $order->update_meta_data('_dracodesk_customer_id', $dracodesk_customer['id']);
        
        // التأكد من أن الطلب مرتبط بالمستخدم المرآة
        $mirror_user_id = dracodesk_wc_get_mirror_user_id($dracodesk_customer['id']);
        if ($mirror_user_id && $order->get_customer_id() !== $mirror_user_id) {
            $order->set_customer_id($mirror_user_id);
        }
        
        // تهيئة سجل التتبع الأولي إن لم يُسجّل بعد (موقع موحّد، تفادي السباقية)
        dracodesk_wc_init_tracking_history($order);
        
        // تمييز الطلب كجديد (لم يطلع عليه المدير)
        $order->update_meta_data('_dracodesk_is_new', 'yes');
        
        $order->save();
        
        // إطلاق حدث ربط الطلب
        do_action('dracodesk_order_linked', $order_id, $dracodesk_customer['id']);
    }
}

/**
 * معالجة الطلب الجديد
 */
function dracodesk_wc_on_new_order($order_id, $order = null) {
    if (!$order) {
        $order = wc_get_order($order_id);
    }
    
    if (!$order) {
        return;
    }
    
    // تمييز الطلب كجديد (لم يطلع عليه المدير) — مفتاح موحّد يقرأه العدّاد والدائرة المتوهجة
    $order->update_meta_data('_dracodesk_is_new', 'yes');
    
    // تهيئة سجل التتبع الأولي في موقع موحّد (تفادي السباقية مع link_order_to_customer).
    // ملاحظة: تغيير حالة WooCommerce يتم عبر filters: woocommerce_cod_process_payment_order_status و woocommerce_payment_complete_order_status
    dracodesk_wc_init_tracking_history($order);
    
    // إذا لم يتم الربط بعد
    if (!$order->get_meta('_dracodesk_customer_id', true)) {
        dracodesk_wc_link_order_to_customer($order);
    }
}

/**
 * تغيير الحالة الافتراضية للدفع عند الاستلام (COD)
 * WooCommerce يُعيّن الحالة إلى processing افتراضياً، نُغيّرها إلى on-hold
 * حالة on-hold تعني "قيد الانتظار للمراجعة اليدوية والتجهيز"
 * 
 * @param string $status الحالة الافتراضية
 * @param WC_Order $order كائن الطلب
 * @return string الحالة الجديدة
 */
function dracodesk_wc_cod_order_status($status, $order) {
    return 'on-hold';
}

/**
 * تغيير الحالة الافتراضية بعد اكتمال الدفع
 * يُستخدم لطرق الدفع الإلكترونية
 * 
 * @param string $status الحالة الافتراضية
 * @param int $order_id معرف الطلب
 * @param WC_Order $order كائن الطلب
 * @return string الحالة الجديدة
 */
function dracodesk_wc_payment_complete_status($status, $order_id, $order = null) {
    // للدفع الإلكتروني الناجح، نُعيّن on-hold بدلاً من processing
    return 'on-hold';
}

/**
 * تغيير الحالة الافتراضية للطلبات الجديدة
 * 
 * @param string $status الحالة الافتراضية
 * @return string الحالة الجديدة
 */
function dracodesk_wc_default_order_status($status) {
    return 'pending';
}

/**
 * فرض حالة pending على الطلب بعد إنشائه
 * يتم تنفيذها بأولوية عالية (999) لضمان التنفيذ بعد جميع معالجات WooCommerce
 * حالة pending تعني "قيد الانتظار للمراجعة والتأكيد"
 * 
 * @param WC_Order $order كائن الطلب
 */
function dracodesk_wc_force_pending_status($order) {
    if (!$order) {
        return;
    }
    
    $current_status = $order->get_status();
    // قائمة الحالات المسموح بها: الحالات النهائية + pending + on-hold.
    // إضافة on-hold تمنع إجبار طلبات الدفع عند الاستلام (COD) والدفع الإلكتروني
    // من التحويل القسري إلى pending بعد أن ضبطتها الفلاتر إلى on-hold.
    $final_statuses = array('completed', 'cancelled', 'refunded', 'failed', 'processing', 'pending', 'on-hold');
    
    // إذا لم تكن الحالة نهائية أو pending أو on-hold، نُغيّرها إلى pending
    if (!in_array($current_status, $final_statuses)) {
        $order->set_status('pending', __('Status automatically set to pending by DracoDesk', 'dracodesk'));
        $order->save();
    }
}

/**
 * معالجة الطلبات المنشأة من لوحة التحكم
 */
function dracodesk_wc_admin_order_created($order_id) {
    $order = wc_get_order($order_id);
    
    if (!$order) {
        return;
    }
    
    // التحقق مما إذا كان هذا طلب جديد (لم يتم تعيين مرحلة التتبع بعد)
    $tracking_stage = $order->get_meta('_dracodesk_tracking_stage', true);
    
    if (empty($tracking_stage)) {
        // تهيئة سجل التتبع الأولي في موقع موحّد
        $order->update_meta_data('_dracodesk_is_new', 'yes');
        dracodesk_wc_init_tracking_history($order);
    }
}

/**
 * البحث عن عميل DracoDesk بالبريد أو الهاتف
 */
function dracodesk_wc_find_customer($email, $phone) {
    global $wpdb;
    $p = dracodesk_table_prefix();
    
    $customer = null;
    
    // البحث بالبريد أولاً
    if (!empty($email)) {
        $customer = $wpdb->get_row($wpdb->prepare(
            "SELECT * FROM %i WHERE email = %s LIMIT 1", $p . 'customers',
            sanitize_email($email)
        ), ARRAY_A);
    }
    
    // إذا لم نجد بالبريد، نبحث بالهاتف
    if (!$customer && !empty($phone)) {
        $phone_clean = preg_replace('/[^0-9+]/', '', $phone);
        $customer = $wpdb->get_row($wpdb->prepare(
            "SELECT * FROM %i WHERE phone = %s LIMIT 1", $p . 'customers',
            $phone_clean
        ), ARRAY_A);
    }
    
    return $customer;
}

/**
 * الحصول على معرف المستخدم المرآة لعميل DracoDesk
 */
function dracodesk_wc_get_mirror_user_id($dracodesk_customer_id) {
    static $memo = array();
    $dracodesk_customer_id = (int) $dracodesk_customer_id;
    if ($dracodesk_customer_id <= 0) { return null; }
    if (array_key_exists($dracodesk_customer_id, $memo)) { return $memo[$dracodesk_customer_id]; }
    global $wpdb;
    
    $user_id = $wpdb->get_var($wpdb->prepare(
        "SELECT user_id FROM %i WHERE meta_key = 'dracodesk_customer_id' AND meta_value = %d LIMIT 1", $wpdb->usermeta,
        $dracodesk_customer_id
    ));
    
    $memo[$dracodesk_customer_id] = $user_id ? (int) $user_id : null;
    return $memo[$dracodesk_customer_id];
}

/**
 * الحصول على معرف عميل DracoDesk من المستخدم المرآة
 */
function dracodesk_wc_get_dracodesk_customer_id($wp_user_id) {
    $customer_id = get_user_meta($wp_user_id, 'dracodesk_customer_id', true);
    return $customer_id ? (int) $customer_id : null;
}

function dracodesk_wc_current_dracodesk_customer_id(){
    $wp_user_id = get_current_user_id();
    if ($wp_user_id && function_exists('dracodesk_wc_get_dracodesk_customer_id')){
        $cid = dracodesk_wc_get_dracodesk_customer_id($wp_user_id);
        if ($cid){ return (int) $cid; }
    }
    if (function_exists('WC')){
        $wc = WC();
        if ($wc && isset($wc->customer) && $wc->customer){
            $email = $wc->customer->get_billing_email();
            $phone = $wc->customer->get_billing_phone();
            if (function_exists('dracodesk_wc_find_customer')){
                $cust = dracodesk_wc_find_customer($email, $phone);
                if (is_array($cust) && !empty($cust['id'])){ return (int) $cust['id']; }
            }
        }
    }
    return 0;
}

function dracodesk_wc_virtual_coupon_data($data, $code){
    if ($data !== false){ return $data; }
    if (!function_exists('dracodesk_coupon_get_by_code')){ return $data; }

    $coupon = dracodesk_coupon_get_by_code($code);
    if (!is_array($coupon) || empty($coupon['id'])){ return $data; }

    $type = isset($coupon['type']) ? (string)$coupon['type'] : '';
    $value = isset($coupon['value']) ? (float)$coupon['value'] : 0.0;
    $free_shipping = isset($coupon['free_shipping']) ? (int)$coupon['free_shipping'] : 0;
    
    // السماح بقيمة 0 إذا كان الشحن المجاني مفعّل
    if ($value <= 0 && $free_shipping !== 1){ return $data; }

    $discount_type = $type === 'percent' ? 'percent' : 'fixed_cart';

    $min_amount = isset($coupon['min_amount']) ? (float)$coupon['min_amount'] : 0.0;
    $max_uses = isset($coupon['max_uses']) ? $coupon['max_uses'] : null;
    $usage_limit = 0;
    if ($max_uses !== null){
        $mu = (int)$max_uses;
        if ($mu > 0){
            $usage_limit = $mu;
        }
    }

    return array(
        'id' => 0,
        'code' => isset($coupon['code']) ? (string)$coupon['code'] : strtoupper((string)$code),
        'description' => isset($coupon['description']) ? (string)$coupon['description'] : '',
        'discount_type' => $discount_type,
        'amount' => (string)$value,
        'individual_use' => false,
        'product_ids' => array(),
        'exclude_product_ids' => array(),
        'usage_limit' => $usage_limit,
        'usage_limit_per_user' => 0,
        'limit_usage_to_x_items' => null,
        'free_shipping' => $free_shipping === 1,
        'exclude_sale_items' => false,
        'minimum_amount' => $min_amount > 0 ? (string)$min_amount : '',
        'maximum_amount' => '',
        'customer_email' => array(),
    );
}

function dracodesk_wc_virtual_coupon_error_message($error){
    $error = (string)$error;
    if ($error === 'inactive'){ return __('This coupon is currently unavailable', 'dracodesk'); }
    if ($error === 'not_started'){ return __('This coupon is not available yet', 'dracodesk'); }
    if ($error === 'expired'){ return __('This coupon has expired', 'dracodesk'); }
    if ($error === 'requires_login'){ return __('This coupon is exclusive to site members. Please sign in or create an account to use the discount!', 'dracodesk'); }
    if ($error === 'reserved'){ return __('You cannot use this coupon again until your previous order is completed.', 'dracodesk'); }
    if ($error === 'not_for_customer'){ return __('Sorry, this coupon is not intended for your account.', 'dracodesk'); }
    if ($error === 'already_used'){ return __('This coupon has already been used and cannot be used again', 'dracodesk'); }
    if ($error === 'max_uses_reached'){ return __('This coupon has reached its maximum usage limit', 'dracodesk'); }
    if ($error === 'not_found'){ return __('Invalid coupon code', 'dracodesk'); }
    return __('This coupon cannot be used', 'dracodesk');
}

function dracodesk_wc_virtual_coupon_is_valid($valid, $wc_coupon){
    if (!$wc_coupon || !is_a($wc_coupon, 'WC_Coupon')){ return $valid; }
    if ((int)$wc_coupon->get_id() > 0){ return $valid; }

    // For virtual coupons, respect core WooCommerce validation first (e.g., minimum spend).
    if ($valid === false){
        return false;
    }

    $code = $wc_coupon->get_code();

    // Internal Loyalty Coupons (stored only in loyalty_transactions)
    if (function_exists('dracodesk_table_prefix') && function_exists('dracodesk_wc_internal_loyalty_coupon_get_row')){
        $row = dracodesk_wc_internal_loyalty_coupon_get_row($code);
        if (is_array($row) && !empty($row['id'])){
            if (!function_exists('is_user_logged_in') || !is_user_logged_in()){
                throw new Exception(esc_html__('This coupon is exclusive to site members. Please sign in or create an account to use the discount!', 'dracodesk'));
            }
            $wp_uid = get_current_user_id();
            $customer_id = $wp_uid ? (int) get_user_meta($wp_uid, 'dracodesk_customer_id', true) : 0;
            if ((int)$customer_id <= 0){ throw new Exception(esc_html__('This coupon is for the account owner only', 'dracodesk')); }
            if ((int)$row['customer_id'] !== (int)$customer_id){
                throw new Exception(esc_html__('Sorry, this coupon is not intended for your account.', 'dracodesk'));
            }
            if (!empty($row['coupon_is_used'])){
                throw new Exception(esc_html__('This coupon has already been used and cannot be used again', 'dracodesk'));
            }
            $expires_at = isset($row['coupon_expires_at']) ? (string)$row['coupon_expires_at'] : '';
            if ($expires_at !== ''){
                $ts = function_exists('dracodesk_coupon_local_timestamp') ? dracodesk_coupon_local_timestamp($expires_at) : strtotime($expires_at);
                if ($ts === false || ($ts !== null && $ts <= time())){
                    throw new Exception(esc_html__('This coupon has expired', 'dracodesk'));
                }
            }
            $coupon_value = isset($row['coupon_value']) ? (float)$row['coupon_value'] : 0;
            if ($coupon_value > 0 && function_exists('WC') && WC() && is_object(WC()->cart)){
                $cart_total = (float) WC()->cart->get_subtotal();
                if ($cart_total < $coupon_value){
                    throw new Exception(wp_kses_post(sprintf(
                        /* translators: %s: minimum order amount */
                        __('This coupon only applies to orders of %s or more', 'dracodesk'),
                        wc_price($coupon_value)
                    )));
                }
            }
            return true;
        }
    }

    if (!function_exists('dracodesk_coupon_get_by_code') || !function_exists('dracodesk_coupon_validate_for_customer')){
        return $valid;
    }
    $coupon = dracodesk_coupon_get_by_code($code);
    if (!is_array($coupon) || empty($coupon['id'])){ return $valid; }

    // requires_login: 1 = members only. -1 is the hidden/manual audience and
    // must NOT require login (it is only excluded from the customer dashboard).
    if ((int)($coupon['requires_login'] ?? 0) === 1 && function_exists('is_user_logged_in') && !is_user_logged_in()){
        $msg = dracodesk_wc_virtual_coupon_error_message('requires_login');
        throw new Exception(esc_html($msg));
    }

    $customer_id = dracodesk_wc_current_dracodesk_customer_id();
    $email = '';
    if (function_exists('WC') && WC() && is_object(WC()->customer)){
        $email = (string) WC()->customer->get_billing_email();
    }
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce checkout nonce is verified upstream.
    if ($email === '' && isset($_POST['billing_email'])){
        // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce checkout nonce is verified upstream.
        $email = sanitize_email(wp_unslash($_POST['billing_email']));
    }
    
    $res = dracodesk_coupon_validate_for_customer($coupon, $customer_id, $email);
    if (!is_array($res) || empty($res['valid'])){
        $msg = dracodesk_wc_virtual_coupon_error_message($res['error'] ?? 'invalid');
        throw new Exception(esc_html($msg));
    }

    return true;
}

function dracodesk_wc_record_virtual_coupon_usage($order){
    if (!$order || !is_a($order, 'WC_Order')){ return; }
    if (!function_exists('dracodesk_coupon_get_by_code') || !function_exists('dracodesk_coupon_mark_used')){ return; }

    $flag = $order->get_meta('_dracodesk_virtual_coupons_recorded', true);
    if (!empty($flag)){ return; }

    $order_id = $order->get_id();
    $coupon_codes = $order->get_coupon_codes();
    if (!is_array($coupon_codes) || empty($coupon_codes)){
        if (function_exists('WC') && WC() && is_object(WC()->cart)){
            $cart_codes = WC()->cart->get_applied_coupons();
            if (is_array($cart_codes) && !empty($cart_codes)){
                $coupon_codes = $cart_codes;
            }
        }
    }
    if (!is_array($coupon_codes) || empty($coupon_codes)){
        return;
    }

    $dracodesk_customer_id = dracodesk_wc_order_dracodesk_customer_id($order);
    if ($dracodesk_customer_id <= 0){
        $email = $order->get_billing_email();
        $phone = $order->get_billing_phone();
        if (function_exists('dracodesk_wc_find_customer')){
            $cust = dracodesk_wc_find_customer($email, $phone);
            if (is_array($cust) && !empty($cust['id'])){ $dracodesk_customer_id = (int) $cust['id']; }
        }
    }

    $billing_email = (string) $order->get_billing_email();
    if ($billing_email !== ''){
        $billing_email = sanitize_email($billing_email);
    }

    $recorded_any = false;
    foreach($coupon_codes as $code){
        $c = dracodesk_coupon_get_by_code($code);
        if (!is_array($c) || empty($c['id'])){ continue; }
        $ok = dracodesk_coupon_mark_used((int)$c['id'], $dracodesk_customer_id, $order_id, $billing_email);
        if ($ok){
            $recorded_any = true;
        }
    }

    if ($recorded_any){
        $order->update_meta_data('_dracodesk_virtual_coupons_recorded', 'yes');
        $order->save();
    }
}

function dracodesk_wc_record_virtual_coupon_usage_by_order_id($order_id){
    $order_id = (int)$order_id;
    if ($order_id <= 0){ return; }
    if (!function_exists('wc_get_order')){ return; }
    $order = wc_get_order($order_id);
    if ($order && is_a($order, 'WC_Order')){
        dracodesk_wc_record_virtual_coupon_usage($order);
    }
}

function dracodesk_wc_record_virtual_coupon_usage_on_complete($order_id, $old_status, $new_status, $order){
    $new_status = (string)$new_status;
    if (!in_array($new_status, array('processing','completed'), true)){
        return;
    }
    if ($order && is_a($order, 'WC_Order') && function_exists('dracodesk_wc_record_virtual_coupon_usage')){
        dracodesk_wc_record_virtual_coupon_usage($order);
    }
}

function dracodesk_wc_virtual_coupon_on_status_changed($order_id, $old_status, $new_status, $order){
    $new_status = (string)$new_status;
    if (!in_array($new_status, array('cancelled','failed'), true)){
        return;
    }
    if (function_exists('dracodesk_coupon_release_redemptions_by_order')){
        dracodesk_coupon_release_redemptions_by_order((int)$order_id);
    }
}

/**
 * ========================================
 * مزامنة بيانات العملاء
 * ========================================
 */

/**
 * مزامنة بيانات العميل من الطلب إلى DracoDesk
 */
function dracodesk_wc_sync_customer_from_order($order) {
    global $wpdb;
    $p = dracodesk_table_prefix();
    
    $dracodesk_customer_id = $order->get_meta('_dracodesk_customer_id', true);
    if (!$dracodesk_customer_id) {
        return false;
    }
    
    // جلب بيانات العميل الحالية
    $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM %i WHERE id = %d", $p . 'customers',
        $dracodesk_customer_id
    ), ARRAY_A);
    
    if (!$customer) {
        return false;
    }
    
    $updates = array();
    $formats = array();
    
    // تحديث الاسم إذا كان فارغاً
    if (empty($customer['name'])) {
        $billing_name = trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name());
        if (!empty($billing_name)) {
            $updates['name'] = $billing_name;
            $formats[] = '%s';
        }
    }
    
    // Do NOT copy the order's billing email onto the customer record here.
    //
    // `customers.email` is not just a display field: the login resolver and the
    // forgot-password flow look a customer up by this column, and the reset then
    // applies to the linked WordPress user. A guest order matched by phone can
    // carry any billing address, so filling this column from it would let the
    // order's author receive the account's reset code. The email is set only by
    // registration or by the authenticated profile flow (or by the merchant in
    // the admin). Orders still link to the customer by phone for order history.
    
    // تحديث الهاتف إذا كان فارغاً
    //
    // This fill-in goes through the same paid seam as
    // registration, for two reasons.
    //
    //  1. It wrote `preg_replace('/[^0-9+]/','', ...)` -- a raw string with the
    //     plus sign intact. Registration stores canonical E.164 WITHOUT the
    //     plus (that is what libphonenumber returns and what
    //     `dracodesk_phone_decision()` publishes). So an order could create
    //     "+966501234567" on one row while a registration created
    //     "966501234567" on another, and the `uniq_phone` unique key could not
    //     see that they are the same number. Two customers, one phone.
    //  2. Like every other phone write it is now a PAID capability, so it asks
    //     the add-on rather than formatting the number here.
    //
    // Silence means nobody answered, and silence means do not write: the
    // customer's phone stays empty and the order sync simply carries on, exactly
    // as it did when the billing phone was blank.
    if (empty($customer['phone'])) {
        $billing_phone = $order->get_billing_phone();
        if (!empty($billing_phone)
            && function_exists('dracodesk_core_module_guard')
            && dracodesk_core_module_guard('phone_auth')) {
            $phone_answer = apply_filters('dracodesk_phone_decision', null, $billing_phone, 'woocommerce_order');
            if (is_array($phone_answer) && !empty($phone_answer['ok']) && !empty($phone_answer['phone'])) {
                $phone_clean = (string)$phone_answer['phone'];
                // التأكد من عدم وجود هاتف مكرر
                $exists = $wpdb->get_var($wpdb->prepare(
                    "SELECT id FROM %i WHERE phone = %s AND id != %d", $p . 'customers',
                    $phone_clean, $dracodesk_customer_id
                ));
                if (!$exists) {
                    $updates['phone'] = $phone_clean;
                    $formats[] = '%s';
                }
            }
        }
    }
    
    // تنفيذ التحديث إذا كان هناك تغييرات
    if (!empty($updates)) {
        $wpdb->update(
            $p . 'customers',
            $updates,
            array('id' => $dracodesk_customer_id),
            $formats,
            array('%d')
        );
        
        // تحديث المستخدم المرآة أيضاً
        $mirror_user_id = dracodesk_wc_get_mirror_user_id($dracodesk_customer_id);
        if ($mirror_user_id) {
            if (isset($updates['name'])) {
                wp_update_user(array('ID' => $mirror_user_id, 'display_name' => $updates['name']));
                update_user_meta($mirror_user_id, 'dracodesk_name', $updates['name']);
            }
            // Email is intentionally not synced from the order here; see the
            // note above the $updates array.
        }
        
        return true;
    }
    
    return false;
}

/**
 * ========================================
 * نظام الإشعارات لتغييرات الطلبات
 * ========================================
 */

/**
 * معالجة تغيير حالة الطلب
 */
function dracodesk_wc_on_order_status_changed($order_id, $old_status, $new_status, $order) {
    if (!$order) {
        $order = wc_get_order($order_id);
    }
    
    if (!$order) {
        return;
    }
    
    // مزامنة بيانات العميل
    dracodesk_wc_sync_customer_from_order($order);
    
    // تحديث مرحلة التتبع بناءً على حالة WooCommerce
    $new_stage = dracodesk_wc_map_wc_status_to_stage($new_status);
    $current_stage = $order->get_meta('_dracodesk_tracking_stage', true);
    
    // تحديث المرحلة فقط إذا كانت مختلفة
    if ($new_stage !== $current_stage) {
        $note = sprintf(
            /* translators: 1: old order status, 2: new order status */
            __('Status automatically updated from %1$s to %2$s', 'dracodesk'),
            wc_get_order_status_name($old_status),
            wc_get_order_status_name($new_status)
        );
        $note_meta = array(
            'key'        => 'status_auto_updated',
            'old_status' => $old_status,
            'new_status' => $new_status,
        );
        
        dracodesk_wc_update_order_tracking_stage($order_id, $new_stage, $note, $note_meta);
    }
    
    // إطلاق حدث تغيير حالة الطلب
    $dracodesk_customer_id = $order->get_meta('_dracodesk_customer_id', true);
    if ($dracodesk_customer_id) {
        do_action('dracodesk_order_status_changed', $order_id, $dracodesk_customer_id, $old_status, $new_status);
        
        // جدولة إرسال إشعار للعميل (سيتم تنفيذه في نظام الإخطارات)
        do_action('dracodesk_send_order_notification', $order_id, $dracodesk_customer_id, 'status_changed', array(
            'old_status' => $old_status,
            'new_status' => $new_status
        ));
    }
}

/**
 * ========================================
 * ربط الطلبات القديمة بالمستخدم المرآة
 * ========================================
 */

/**
 * ربط الطلبات القديمة بالمستخدم المرآة عند إنشائه
 */
function dracodesk_wc_link_old_orders($dracodesk_customer_id, $mirror_user_id) {
    // Security: a guest order carries only a billing email, and registration
    // does not yet prove that the visitor owns that address. Linking old guest
    // orders at this point would let anyone who registers with a victim's email
    // read that victim's order history. Linking is therefore opt-in until the
    // email-verification feature is available; that feature will return true
    // here only for a customer whose email is confirmed.
    $allowed = (bool) apply_filters('dracodesk_link_old_orders_allowed', false, (int)$dracodesk_customer_id, (int)$mirror_user_id);
    if (!$allowed) { return 0; }

    global $wpdb;
    $p = dracodesk_table_prefix();
    
    // جلب بيانات العميل
    $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT email, phone FROM %i WHERE id = %d", $p . 'customers',
        $dracodesk_customer_id
    ), ARRAY_A);
    
    if (!$customer) {
        return 0;
    }
    
    $linked_count = 0;
    
    // البحث عن الطلبات بالبريد الإلكتروني
    if (!empty($customer['email'])) {
        $orders = wc_get_orders(array(
            'type'          => 'shop_order',
            'billing_email' => $customer['email'],
            'customer'   => 0, // الطلبات غير المرتبطة بمستخدم
            'limit'         => -1,
            'return'        => 'ids'
        ));
        
        foreach ($orders as $order_id) {
            $order = wc_get_order($order_id);
            if ($order && $order->get_customer_id() === 0) {
                $order->set_customer_id($mirror_user_id);
                $order->update_meta_data('_dracodesk_customer_id', $dracodesk_customer_id);
                
                // تعيين مرحلة التتبع إذا لم تكن موجودة
                if (!$order->get_meta('_dracodesk_tracking_stage', true)) {
                    $stage = dracodesk_wc_map_wc_status_to_stage($order->get_status());
                    $order->update_meta_data('_dracodesk_tracking_stage', $stage);
                    $order->update_meta_data('_dracodesk_tracking_updated_at', current_time('mysql'));
                }
                
                $order->save();
                $linked_count++;
            }
        }
    }
    
    // البحث عن الطلبات بالهاتف
    if (!empty($customer['phone'])) {
        $phone_clean = preg_replace('/[^0-9+]/', '', $customer['phone']);
        
        $orders = wc_get_orders(array(
            'type'          => 'shop_order',
            'billing_phone' => $phone_clean,
            'customer'   => 0,
            'limit'         => -1,
            'return'        => 'ids'
        ));
        
        foreach ($orders as $order_id) {
            $order = wc_get_order($order_id);
            if ($order && $order->get_customer_id() === 0) {
                $order->set_customer_id($mirror_user_id);
                $order->update_meta_data('_dracodesk_customer_id', $dracodesk_customer_id);
                
                if (!$order->get_meta('_dracodesk_tracking_stage', true)) {
                    $stage = dracodesk_wc_map_wc_status_to_stage($order->get_status());
                    $order->update_meta_data('_dracodesk_tracking_stage', $stage);
                    $order->update_meta_data('_dracodesk_tracking_updated_at', current_time('mysql'));
                }
                
                $order->save();
                $linked_count++;
            }
        }
    }
    
    return $linked_count;
}

/**
 * جدولة مهمة ربط الطلبات القديمة
 */
function dracodesk_wc_schedule_link_old_orders($dracodesk_customer_id, $mirror_user_id) {
    // Same gate as dracodesk_wc_link_old_orders(): no verification, no linking.
    $allowed = (bool) apply_filters('dracodesk_link_old_orders_allowed', false, (int)$dracodesk_customer_id, (int)$mirror_user_id);
    if (!$allowed) { return; }
    if (!wp_next_scheduled('dracodesk_link_old_orders_event', array($dracodesk_customer_id, $mirror_user_id))) {
        wp_schedule_single_event(time() + 5, 'dracodesk_link_old_orders_event', array($dracodesk_customer_id, $mirror_user_id));
    }
}
add_action('dracodesk_link_old_orders_event', 'dracodesk_wc_link_old_orders', 10, 2);

/**
 * ========================================
 * حقول التتبع في صفحة الطلب (Admin)
 * ========================================
 */

/**
 * إضافة حقول التتبع في صفحة تفاصيل الطلب
 */
function dracodesk_wc_add_tracking_fields($order) {
    $order_id = $order->get_id();
    $current_stage = dracodesk_wc_get_order_tracking_stage($order_id);
    $stages = dracodesk_wc_get_tracking_stages();
    $cancellation_reason = $order->get_meta('_dracodesk_cancellation_reason', true);
    $delivered_at = $order->get_meta('_dracodesk_delivered_at', true);
    $dracodesk_customer_id = $order->get_meta('_dracodesk_customer_id', true);
    
    ?>
    <div class="order_data_column" style="margin-top: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px;">
        <h4 style="margin: 0 0 15px; color: #1e3a5f; display: flex; align-items: center; gap: 8px;">
            <span class="dashicons dashicons-location"></span>
            <?php esc_html_e('Order Tracking - DracoDesk', 'dracodesk'); ?>
        </h4>
        
        <?php if ($dracodesk_customer_id): ?>
        <p style="margin: 0 0 10px; font-size: 12px; color: #666;">
            <?php
            /* translators: %d: customer ID */
            printf(esc_html__('Customer ID: %d', 'dracodesk'), (int) $dracodesk_customer_id);
            ?>
        </p>
        <?php endif; ?>
        
        <p class="form-field form-field-wide">
            <label for="dracodesk_tracking_stage"><?php esc_html_e('Tracking stage', 'dracodesk'); ?></label>
            <select id="dracodesk_tracking_stage" name="dracodesk_tracking_stage" class="wc-enhanced-select" style="width: 100%;">
                <?php foreach ($stages as $key => $stage): ?>
                <option value="<?php echo esc_attr($key); ?>" <?php selected($current_stage, $key); ?>>
                    <?php echo esc_html($stage['label']); ?>
                </option>
                <?php endforeach; ?>
            </select>
        </p>
        
        <p class="form-field form-field-wide" id="dracodesk_cancellation_reason_field" style="<?php echo $current_stage !== 'cancelled' ? 'display:none;' : ''; ?>">
            <label for="dracodesk_cancellation_reason"><?php esc_html_e('Cancellation reason', 'dracodesk'); ?></label>
            <textarea id="dracodesk_cancellation_reason" name="dracodesk_cancellation_reason" rows="2" style="width: 100%;"><?php echo esc_textarea($cancellation_reason); ?></textarea>
        </p>
        
        <?php if ($delivered_at): ?>
        <p style="margin: 10px 0 0; font-size: 12px; color: #10b981;">
            <span class="dashicons dashicons-yes-alt"></span>
            <?php
            /* translators: %s: delivery date and time */
            printf(esc_html__('Delivered at: %s', 'dracodesk'), esc_html(date_i18n(get_option('date_format') . ' ' . get_option('time_format'), strtotime($delivered_at))));
            ?>
        </p>
        <?php endif; ?>
    </div>
    
    <?php
    $dracodesk_tracking_js = <<<'JS'
jQuery(function($) {
    $('#dracodesk_tracking_stage').on('change', function() {
        if ($(this).val() === 'cancelled') {
            $('#dracodesk_cancellation_reason_field').show();
        } else {
            $('#dracodesk_cancellation_reason_field').hide();
        }
    });
});
JS;
    if (function_exists('wp_enqueue_script') && function_exists('wp_add_inline_script')) {
        wp_enqueue_script('jquery');
        wp_add_inline_script('jquery', $dracodesk_tracking_js);
    }
}

/**
 * حفظ حقول التتبع
 */
function dracodesk_wc_save_tracking_fields($order_id) {
    $order_id = (int) $order_id;
    if ($order_id <= 0 || !current_user_can('edit_shop_order', $order_id)) {
        return;
    }
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the order-save nonce upstream.
    if (!isset($_POST['dracodesk_tracking_stage'])) {
        return;
    }
    
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the order-save nonce upstream.
    $new_stage = sanitize_text_field(wp_unslash($_POST['dracodesk_tracking_stage']));
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the order-save nonce upstream.
    $note = isset($_POST['dracodesk_cancellation_reason']) ? sanitize_textarea_field(wp_unslash($_POST['dracodesk_cancellation_reason'])) : '';
    
    dracodesk_wc_update_order_tracking_stage($order_id, $new_stage, $note);
}

/**
 * ========================================
 * حماية الوصول وإخفاء المستخدمين المرآة
 * ========================================
 */

/**
 * منع عملاء DracoDesk من الوصول لـ wp-admin
 */
function dracodesk_wc_restrict_admin_access() {
    if (is_admin() && !defined('DOING_AJAX') && !defined('DOING_CRON')) {
        $user = wp_get_current_user();
        if ($user && in_array('dracodesk_customer', (array) $user->roles, true)) {
            wp_safe_redirect(home_url());
            exit;
        }
    }
}

/**
 * إخفاء المستخدمين المرآة من قوائم المستخدمين
 */
function dracodesk_wc_hide_mirror_users($query) {
    global $pagenow;
    
    if (!is_admin() || $pagenow !== 'users.php') {
        return;
    }
    
    // Check if this is a DracoDesk-related query
    $role = $query->get('role');
    
    // If user is explicitly filtering by dracodesk_customer role (legacy) or customer role with dracodesk meta, show them
    if ($role === 'dracodesk_customer' || $role === 'customer') {
        return;
    }
    
    // Hide legacy dracodesk_customer role users from all other views
    // Note: New DracoDesk users will have 'customer' or 'subscriber' role
    $query->set('role__not_in', array('dracodesk_customer'));
}

/**
 * تعديل عدد المستخدمين في لوحة التحكم
 */
function dracodesk_wc_adjust_user_counts($views) {
    global $wpdb;
    
    // Count users linked to DracoDesk (by dracodesk_customer_id meta)
    // This works with both new 'customer'/'subscriber' roles and legacy 'dracodesk_customer' role
    $dracodesk_count = $wpdb->get_var(
        $wpdb->prepare("SELECT COUNT(DISTINCT user_id) FROM %i WHERE meta_key = 'dracodesk_customer_id'", $wpdb->usermeta)
    );
    
    // Add a new view for DracoDesk customers if there are any
    if ($dracodesk_count > 0) {
        $views['dracodesk_customers'] = sprintf(
            '<a href="%s">%s <span class="count">(%d)</span></a>',
            add_query_arg(array('role' => 'customer', 'dracodesk_filter' => '1'), admin_url('users.php')),
            __('DracoDesk Customers', 'dracodesk'),
            $dracodesk_count
        );
    }
    
    return $views;
}

/**
 * ========================================
 * دوال مساعدة للـ REST API
 * ========================================
 */

/**
 * الحصول على طلبات عميل DracoDesk
 */
function dracodesk_wc_get_customer_orders($dracodesk_customer_id, $args = array()) {
    $mirror_user_id = dracodesk_wc_get_mirror_user_id($dracodesk_customer_id);
    
    if (!$mirror_user_id) {
        return array();
    }
    
    $default_args = array(
        'customer_id' => $mirror_user_id,
        'type'        => 'shop_order',
        'limit'       => 20,
        'orderby'     => 'date',
        'order'       => 'DESC',
        'return'      => 'objects'
    );
    
    $args = wp_parse_args($args, $default_args);
    
    return wc_get_orders($args);
}

/**
 * تحويل كود المنطقة (state code) إلى اسم حقيقي.
 *
 * WooCommerce يخزّن المنطقة ككود (مثلاً EGGZ للجيزة). هذه الدالة تحوّل الكود
 * إلى الاسم الحقيقي المعروض للعميل باستخدام WC()->countries->get_states().
 * إذا لم يوجد اسم، تعيد الكود كما هو.
 *
 * @param string $state_code كود المنطقة.
 * @param string $country_code كود الدولة.
 * @return string الاسم الحقيقي أو الكود.
 */
function dracodesk_wc_resolve_state_name($state_code, $country_code) {
    $state_code = (string) $state_code;
    $country_code = (string) $country_code;
    if ($state_code === '' || $country_code === '') {
        return $state_code;
    }
    if (!function_exists('WC') || !WC() || !is_object(WC()->countries)) {
        return $state_code;
    }
    $states = WC()->countries->get_states($country_code);
    if (is_array($states) && isset($states[$state_code])) {
        return (string) $states[$state_code];
    }
    return $state_code;
}

/**
 * تحويل كود الدولة (country code) إلى اسم حقيقي.
 *
 * WooCommerce يخزّن الدولة ككود ISO (مثلاً EG لمصر). هذه الدالة تحوّل الكود
 * إلى الاسم الحقيقي باستخدام WC()->countries->get_countries().
 * إذا لم يوجد اسم، تعيد الكود كما هو.
 *
 * @param string $country_code كود الدولة.
 * @return string الاسم الحقيقي أو الكود.
 */
function dracodesk_wc_resolve_country_name($country_code) {
    $country_code = (string) $country_code;
    if ($country_code === '') {
        return $country_code;
    }
    if (!function_exists('WC') || !WC() || !is_object(WC()->countries)) {
        return $country_code;
    }
    $countries = WC()->countries->get_countries();
    if (is_array($countries) && isset($countries[$country_code])) {
        return (string) $countries[$country_code];
    }
    return $country_code;
}

/**
 * تحويل طلب WooCommerce إلى مصفوفة للـ API
 */
function dracodesk_wc_order_to_array($order) {
    if (!$order) {
        return null;
    }

    if (is_object($order) && method_exists($order, 'get_type')) {
        $t = $order->get_type();
        if ($t === 'shop_order_refund') {
            $parent_id = method_exists($order, 'get_parent_id') ? (int) $order->get_parent_id() : 0;
            if ($parent_id > 0) {
                $parent = wc_get_order($parent_id);
                if ($parent) {
                    $order = $parent;
                } else {
                    return null;
                }
            } else {
                return null;
            }
        }
    }
    
    $order_id = $order->get_id();
    $tracking_stage = dracodesk_wc_resolve_order_tracking_stage($order);
    $stages = dracodesk_wc_get_tracking_stages();
    $tracking_history = $order->get_meta('_dracodesk_tracking_history', true);
    
    // جمع المنتجات
    $items = array();
    foreach ($order->get_items() as $item_id => $item) {
        $product = dracodesk_wc_product_for_item($item);
        
        // Get product image URL with proper size
        // Robust URL generation for blank canvas context
        $image_url = '';
        if ($product) {
            $image_id = $product->get_image_id();
            if ($image_id) {
                // Method 1: wp_get_attachment_image_src - most reliable for thumbnails
                $image_data = wp_get_attachment_image_src($image_id, 'woocommerce_thumbnail');
                if (!$image_data || empty($image_data[0])) {
                    $image_data = wp_get_attachment_image_src($image_id, 'thumbnail');
                }
                if (!$image_data || empty($image_data[0])) {
                    $image_data = wp_get_attachment_image_src($image_id, 'medium');
                }
                
                if ($image_data && !empty($image_data[0])) {
                    $image_url = $image_data[0];
                } else {
                    // Method 2: Try wp_get_attachment_url for original
                    $url = wp_get_attachment_url($image_id);
                    if ($url) {
                        $image_url = $url;
                    } else {
                        // Method 3: Build URL manually from metadata
                        $file = get_post_meta($image_id, '_wp_attached_file', true);
                        if ($file) {
                            $upload_dir = wp_upload_dir();
                            if (isset($upload_dir['baseurl']) && $upload_dir['baseurl']) {
                                $image_url = trailingslashit($upload_dir['baseurl']) . $file;
                            }
                        }
                    }
                }
                
                // Critical: Ensure URL is absolute (required for blank canvas)
                if ($image_url) {
                    // If relative, make absolute
                    if (strpos($image_url, '//') === 0) {
                        // Protocol-relative URL
                        $image_url = (is_ssl() ? 'https:' : 'http:') . $image_url;
                    } elseif (strpos($image_url, '/') === 0 && strpos($image_url, '//') !== 0) {
                        // Absolute path, needs domain
                        $image_url = untrailingslashit(home_url()) . $image_url;
                    } elseif (!preg_match('/^https?:\/\//i', $image_url)) {
                        // Relative path
                        $image_url = trailingslashit(home_url()) . ltrim($image_url, '/');
                    }
                }
            }
            
            // Final fallback to WooCommerce placeholder
            if (empty($image_url) && function_exists('wc_placeholder_img_src')) {
                $image_url = wc_placeholder_img_src('woocommerce_thumbnail');
            }
        }
        
        // Ensure we never send null, always send string (empty or valid URL)
        if (!$image_url) {
            $image_url = '';
        }
        
        $items[] = array(
            'id'           => $item_id,
            'product_id'   => $item->get_product_id(),
            'variation_id' => $item->get_variation_id(),
            'name'         => $item->get_name(),
            'quantity'     => $item->get_quantity(),
            'subtotal'     => (float) $item->get_subtotal(),
            'total'        => (float) $item->get_total(),
            'image'        => $image_url,
            'attributes'   => $item->get_meta_data()
        );
    }
    
    // جلب بيانات عميل DracoDesk حسب الأولويات
    global $wpdb;
    $p = dracodesk_table_prefix();
    $dracodesk_customer = null;
    $dracodesk_customer_link_source = 'none';

    $customer_user_id = method_exists($order, 'get_customer_id') ? (int) $order->get_customer_id() : 0;

    // الأولوية 1: customer_user_id -> dracodesk_customer_id (usermeta) -> customers
    if ($customer_user_id > 0) {
        $cid_from_user_meta = (int) get_user_meta($customer_user_id, 'dracodesk_customer_id', true);
        if ($cid_from_user_meta > 0) {
            $dracodesk_customer = dracodesk_wc_order_customer_by_id($cid_from_user_meta);
            if ($dracodesk_customer) {
                $dracodesk_customer_link_source = 'wp_user_id';
            }
        }

        // مرجع ثانوي: بريد حساب WP المرتبط بهذا user_id
        if (!$dracodesk_customer) {
            $u = get_user_by('id', $customer_user_id);
            $u_email = $u && !empty($u->user_email) ? sanitize_email($u->user_email) : '';
            if ($u_email !== '') {
                $dracodesk_customer = dracodesk_wc_order_customer_by_email($u_email);
                if ($dracodesk_customer) {
                    $dracodesk_customer_link_source = 'wp_user_email';
                }
            }
        }
    }

    // أولوية إضافية (حاليًا موجودة بالمنظومة): meta _dracodesk_customer_id
    if (!$dracodesk_customer) {
        $dracodesk_customer_id = (int) $order->get_meta('_dracodesk_customer_id', true);
        if ($dracodesk_customer_id > 0) {
            $dracodesk_customer = dracodesk_wc_order_customer_by_id($dracodesk_customer_id);
            if ($dracodesk_customer) {
                $dracodesk_customer_link_source = 'order_meta';
            }
        }
    }

    // الأولوية 2: fallback عبر البريد/الهاتف من بيانات الطلب
    if (!$dracodesk_customer) {
        $billing_email = $order->get_billing_email();
        $billing_phone = $order->get_billing_phone();

        if (!empty($billing_email)) {
            $dracodesk_customer = dracodesk_wc_order_customer_by_email($billing_email);
            if ($dracodesk_customer) {
                $dracodesk_customer_link_source = 'billing_email';
            }
        }

        if (!$dracodesk_customer && !empty($billing_phone)) {
            $dracodesk_customer = dracodesk_wc_order_customer_by_phone($billing_phone);
            if ($dracodesk_customer) {
                $dracodesk_customer_link_source = 'billing_phone';
            }
        }
    }

    if (is_array($dracodesk_customer) && !empty($dracodesk_customer['id'])) {
        $cid_for_avatar = (int) $dracodesk_customer['id'];
        $wp_uid_for_avatar = 0;
        if ($customer_user_id > 0) {
            $wp_uid_for_avatar = $customer_user_id;
        } elseif (function_exists('dracodesk_wc_get_mirror_user_id')) {
            $wp_uid_for_avatar = (int) dracodesk_wc_get_mirror_user_id($cid_for_avatar);
        }

        $avatar_url = null;
        if (function_exists('dracodesk_customer_get_avatar_url_for_customer')) {
            $avatar_url = dracodesk_customer_get_avatar_url_for_customer($cid_for_avatar, $wp_uid_for_avatar);
        } elseif ($wp_uid_for_avatar > 0) {
            $meta = get_user_meta($wp_uid_for_avatar, 'dracodesk_avatar', true);
            if (!empty($meta)) {
                $avatar_url = (string) $meta;
            }
        }

        $dracodesk_customer['avatar'] = $avatar_url;
    }

    $shipping_phone = '';
    if (method_exists($order, 'get_shipping_phone')) {
        // WooCommerce treats `_shipping_phone` as internal meta; its getter is
        // the only supported way to read it without a doing-it-wrong notice.
        $shipping_phone = (string) $order->get_shipping_phone();
    } else {
        $shipping_phone = (string) $order->get_meta('_shipping_phone', true);
    }
    if ($shipping_phone === '') {
        $shipping_phone = (string) $order->get_meta('shipping_phone', true);
    }
    if ($shipping_phone === '') {
        $shipping_phone = (string) $order->get_billing_phone();
    }

    $shipping_email = '';
    if (method_exists($order, 'get_shipping_email')) {
        $shipping_email = (string) $order->get_shipping_email();
    } else {
        $shipping_email = (string) $order->get_meta('_shipping_email', true);
    }
    if ($shipping_email === '') {
        $shipping_email = (string) $order->get_meta('shipping_email', true);
    }
    if ($shipping_email === '') {
        $shipping_email = (string) $order->get_billing_email();
    }
    
    $tracking_history_out = array();
    if (is_array($tracking_history)) {
        foreach ($tracking_history as $history_step) {
            if (is_array($history_step) && isset($history_step['timestamp']) && $history_step['timestamp'] !== '') {
                $history_step['timestamp'] = function_exists('dracodesk_api_datetime_iso')
                    ? dracodesk_api_datetime_iso($history_step['timestamp'], 'local')
                    : $history_step['timestamp'];
            }
            $tracking_history_out[] = $history_step;
        }
    }
    $delivered_raw = $order->get_meta('_dracodesk_delivered_at', true);
    $delivered_out = ($delivered_raw !== '' && $delivered_raw !== false && $delivered_raw !== null)
        ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($delivered_raw, 'local') : $delivered_raw)
        : null;

    return array(
        'id'                   => $order_id,
        'order_number'         => $order->get_order_number(),
        'status'               => $order->get_status(),
        'status_label'         => wc_get_order_status_name($order->get_status()),
        'tracking_stage'       => $tracking_stage,
        'tracking_stage_label' => isset($stages[$tracking_stage]) ? $stages[$tracking_stage]['label'] : '',
        'tracking_stage_color' => isset($stages[$tracking_stage]) ? $stages[$tracking_stage]['color'] : '#6b7280',
        'tracking_history'     => $tracking_history_out,
        'cancellation_reason'  => $order->get_meta('_dracodesk_cancellation_reason', true),
        'delivered_at'         => $delivered_out,
        'date_created'         => $order->get_date_created() ? $order->get_date_created()->format('c') : null,
        'date_modified'        => $order->get_date_modified() ? $order->get_date_modified()->format('c') : null,
        'total'                => (float) $order->get_total(),
        'subtotal'             => (float) $order->get_subtotal(),
        'shipping_total'       => (float) $order->get_shipping_total(),
        'discount_total'       => (float) $order->get_discount_total(),
        'tax_total'            => (float) $order->get_total_tax(),
        'currency'             => $order->get_currency(),
        'currency_symbol'      => html_entity_decode(get_woocommerce_currency_symbol($order->get_currency())),
        'payment_method'       => $order->get_payment_method_title(),
        'billing'              => array(
            'first_name' => $order->get_billing_first_name(),
            'last_name'  => $order->get_billing_last_name(),
            'company'    => $order->get_billing_company(),
            'email'      => $order->get_billing_email(),
            'phone'      => $order->get_billing_phone(),
            'address_1'  => $order->get_billing_address_1(),
            'address_2'  => $order->get_billing_address_2(),
            'city'       => $order->get_billing_city(),
            'state'      => dracodesk_wc_resolve_state_name($order->get_billing_state(), $order->get_billing_country()),
            'postcode'   => $order->get_billing_postcode(),
            'country'    => dracodesk_wc_resolve_country_name($order->get_billing_country())
        ),
        'shipping'             => array(
            'first_name' => $order->get_shipping_first_name() ?: $order->get_billing_first_name(),
            'last_name'  => $order->get_shipping_last_name() ?: $order->get_billing_last_name(),
            'company'    => $order->get_shipping_company() ?: $order->get_billing_company(),
            'email'      => $shipping_email,
            'phone'      => $shipping_phone,
            'address_1'  => $order->get_shipping_address_1() ?: $order->get_billing_address_1(),
            'address_2'  => $order->get_shipping_address_2() ?: $order->get_billing_address_2(),
            'city'       => $order->get_shipping_city() ?: $order->get_billing_city(),
            'state'      => dracodesk_wc_resolve_state_name(
                                $order->get_shipping_state() ?: $order->get_billing_state(),
                                $order->get_shipping_country() ?: $order->get_billing_country()
                            ),
            'postcode'   => $order->get_shipping_postcode() ?: $order->get_billing_postcode(),
            'country'    => dracodesk_wc_resolve_country_name(
                                $order->get_shipping_country() ?: $order->get_billing_country()
                            )
        ),
        'items'                => $items,
        'items_count'          => count($items),
        'customer_note'        => $order->get_customer_note(),
        'is_new'               => $order->get_meta('_dracodesk_is_new', true) === 'yes',
        'customer_user_id'     => $customer_user_id,
        'dracodesk_customer'   => $dracodesk_customer,
        'dracodesk_customer_linked' => $dracodesk_customer ? true : false,
        'dracodesk_customer_link_source' => $dracodesk_customer_link_source
    );
}

/**
 * تمييز الطلب كمقروء
 */
function dracodesk_wc_mark_order_as_seen($order_id) {
    $order = wc_get_order($order_id);
    if ($order) {
        $order->delete_meta_data('_dracodesk_is_new');
        $order->save();
        return true;
    }
    return false;
}

/**
 * الحصول على عدد الطلبات الجديدة
 *
 * تدعم تخزين HPOS (Custom Orders Table) عبر wc_get_orders مع فلتر meta،
 * مع fallback للوضع الكلاسيكي (wp_posts/wp_postmeta) لضمان التوافق مع
 * جميع تثبيتات WooCommerce. هذا يضمن عدّ الطلبات المُعلّمة بـ _dracodesk_is_new
 * بصرف النظر عن طبقة التخزين المستخدمة (وهو ما يفشل فيه استعلام wp_postmeta الخام تحت HPOS).
 */
function dracodesk_wc_get_new_orders_count() {
    // HPOS (Custom Orders Table): delegate to wc_get_orders which handles storage internally.
    $use_hpos = false;
    if (class_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil') && method_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil', 'custom_orders_table_usage_is_enabled')) {
        $use_hpos = (bool) \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
    }

    if ($use_hpos && function_exists('wc_get_orders')) {
        $matching = wc_get_orders(array(
            'type'       => 'shop_order',
            'limit'      => -1,
            'return'     => 'ids',
            'orderby'    => 'none',
            'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Dashboard counter for orders flagged as new; bounded order-meta count, not a front-end query.
                array(
                    'key'     => '_dracodesk_is_new',
                    'value'   => 'yes',
                    'compare'  => '=',
                ),
            ),
        ));
        return is_array($matching) ? count($matching) : 0;
    }

    // Classic storage: raw SQL query on wp_posts/wp_postmeta.
    global $wpdb;
    $count = $wpdb->get_var(
        $wpdb->prepare("SELECT COUNT(DISTINCT p.ID)
         FROM %i p
         INNER JOIN %i pm ON p.ID = pm.post_id
         WHERE p.post_type IN ('shop_order', 'shop_order_placehold')
         AND pm.meta_key = '_dracodesk_is_new'
         AND pm.meta_value = 'yes'", $wpdb->posts, $wpdb->postmeta)
    );

    return (int) $count;
}

/**
 * تحديث عدد طلبات العميل عند تغيير حالة الطلب (Data Denormalization)
 */
function dracodesk_wc_update_customer_orders_count($order_id, $old_status, $new_status) {
    if (!function_exists('wc_get_order')) { return; }
    
    $order = wc_get_order($order_id);
    if (!$order) { return; }
    
    // الحصول على معرف العميل من DracoDesk
    $dracodesk_customer_id = (int) $order->get_meta('_dracodesk_customer_id', true);
    
    if ($dracodesk_customer_id <= 0) {
        // محاولة الحصول على معرف عميل DracoDesk الداخلي من WP user ID.
        // ملاحظة: dracodesk_wc_get_dracodesk_customer_id تعيد dracodesk_customer_id من usermeta،
        // وهي الطريقة الصحيحة (عكس dracodesk_find_wp_user_by_customer التي تعيد WP user_id).
        $customer_user_id = (int) $order->get_customer_id();
        if ($customer_user_id > 0 && function_exists('dracodesk_wc_get_dracodesk_customer_id')) {
            $dracodesk_customer_id = (int) dracodesk_wc_get_dracodesk_customer_id($customer_user_id);
        }
    }
    
    if ($dracodesk_customer_id <= 0) { return; }
    
    // الحصول على WP user ID المرتبط بعميل DracoDesk عبر المستخدم المرآة.
    // dracodesk_wc_get_mirror_user_id تعيد WP user_id من dracodesk_customer_id.
    $user_id = function_exists('dracodesk_wc_get_mirror_user_id') ? (int) dracodesk_wc_get_mirror_user_id($dracodesk_customer_id) : 0;
    
    if ($user_id <= 0) { return; }
    
    // الحصول على العميل من قاعدة البيانات
    global $wpdb;
    $p = function_exists('dracodesk_table_prefix') ? dracodesk_table_prefix() : '';
    if ($p === '') { return; }
    
    $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id FROM %i WHERE id = %d", $p . 'customers',
        $dracodesk_customer_id
    ));
    
    if (!$customer) { return; }
    
    // الحصول على العدد الحالي
    $current_count = (int) get_user_meta($user_id, '_dracodesk_total_orders', true);
    
    // تحديث العدد بناءً على الحالة الجديدة والقديمة
    $completed_statuses = array('wc-completed', 'completed');
    $cancelled_statuses = array('wc-cancelled', 'wc-failed', 'cancelled', 'failed');
    
    $was_completed = in_array($old_status, $completed_statuses);
    $is_completed = in_array($new_status, $completed_statuses);
    $was_cancelled = in_array($old_status, $cancelled_statuses);
    $is_cancelled = in_array($new_status, $cancelled_statuses);
    
    if (!$was_completed && $is_completed) {
        // من غير مكتمل إلى مكتمل - زيادة
        $current_count++;
    } elseif ($was_completed && !$is_completed && !$is_cancelled) {
        // من مكتمل إلى غير مكتمل (وليس ملغى) - نقص
        $current_count--;
    } elseif ($was_completed && $is_cancelled) {
        // من مكتمل إلى ملغى - نقص
        $current_count--;
    } elseif (!$was_cancelled && $is_cancelled && $was_completed) {
        // من مكتمل إلى ملغى - نقص
        $current_count--;
    }
    
    // التأكد من أن العدد لا يكون سالباً
    if ($current_count < 0) { $current_count = 0; }
    
    // تحديث meta العميل
    update_user_meta($user_id, '_dracodesk_total_orders', $current_count);
}
add_action('woocommerce_order_status_changed', 'dracodesk_wc_update_customer_orders_count', 10, 3);

/**
 * سكربت تحديث لمرة واحدة (One-time Sync) لحساب عدد طلبات كل عميل
 * استدعاء هذا الدالة مرة واحدة فقط بعد تفعيل النظام
 */
function dracodesk_wc_sync_customer_orders_count() {
    if (!function_exists('wc_get_orders')) { return; }
    if (!function_exists('dracodesk_table_prefix')) { return; }
    
    global $wpdb;
    $p = dracodesk_table_prefix();
    
    // الحصول على جميع العملاء
    $customers = $wpdb->get_results($wpdb->prepare("SELECT id, email, phone FROM %i", $p . 'customers'));
    
    if (!is_array($customers) || empty($customers)) { return; }
    
    $completed_statuses = array('wc-completed', 'completed');
    
    foreach ($customers as $customer) {
        $cid = (int) $customer->id;
        $email = (string) $customer->email;
        $phone = (string) $customer->phone;
        
        // الحصول على WP user ID للعميل
        $user_id = function_exists('dracodesk_find_wp_user_by_customer') ? dracodesk_find_wp_user_by_customer($cid) : 0;
        
        if ($user_id <= 0) { continue; }
        
        // حساب عدد الطلبات المكتملة
        $orders_count = 0;
        
        // البحث عن طريق _dracodesk_customer_id
        $orders = wc_get_orders(array(
            'type' => 'shop_order',
            'limit' => -1,
            'status' => $completed_statuses,
            'return' => 'objects',
            'meta_key' => '_dracodesk_customer_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Single-customer order count by custom order meta; no native WooCommerce equivalent for this legacy meta key.
            'meta_value' => $cid, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Single-customer order count by custom order meta; no native WooCommerce equivalent for this legacy meta key.
        ));
        
        if (is_array($orders) && !empty($orders)) {
            $orders_count = count($orders);
        }
        
        // إذا لم يتم العثور، البحث عن طريق WP user
        if ($orders_count === 0) {
            $orders = wc_get_orders(array(
                'type' => 'shop_order',
                'limit' => -1,
                'status' => $completed_statuses,
                'return' => 'objects',
                'customer' => $user_id,
            ));
            
            if (is_array($orders) && !empty($orders)) {
                $orders_count = count($orders);
            }
        }
        
        // إذا لم يتم العثور، البحث عن طريق billing email
        if ($orders_count === 0 && $email !== '') {
            $orders = wc_get_orders(array(
                'type' => 'shop_order',
                'limit' => -1,
                'status' => $completed_statuses,
                'return' => 'objects',
                'billing_email' => $email,
            ));
            
            if (is_array($orders) && !empty($orders)) {
                $orders_count = count($orders);
            }
        }
        
        // إذا لم يتم العثور، البحث عن طريق billing phone
        if ($orders_count === 0 && $phone !== '') {
            $phone_clean = preg_replace('/[^0-9+]/', '', $phone);
            $orders = wc_get_orders(array(
                'type' => 'shop_order',
                'limit' => -1,
                'status' => $completed_statuses,
                'return' => 'objects',
                'billing_phone' => $phone_clean,
            ));
            
            if (is_array($orders) && !empty($orders)) {
                $orders_count = count($orders);
            }
        }
        
        // تحديث meta العميل
        update_user_meta($user_id, '_dracodesk_total_orders', $orders_count);
    }
}

/**
 * True when WooCommerce keeps orders in its own tables (HPOS) instead of wp_posts.
 *
 * Everything that reports numbers must agree in both modes, so callers branch on
 * this flag instead of assuming wp_posts/postmeta exist.
 *
 * @return bool
 */
function dracodesk_orders_use_hpos(){
    static $use_hpos = null;
    if ($use_hpos !== null) { return $use_hpos; }
    $use_hpos = false;
    if (class_exists('Automattic\WooCommerce\Utilities\OrderUtil')
        && method_exists('Automattic\WooCommerce\Utilities\OrderUtil', 'custom_orders_table_usage_is_enabled')) {
        try {
            $use_hpos = (bool) \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
        } catch (Exception $e) {
            $use_hpos = false;
        }
    }
    return $use_hpos;
}

/**
 * Order count and total per WP user, for one page of the Customers list.
 *
 * Replaces one wc_get_orders() call per row with a single grouped query. The
 * rules match the old per-row logic: cancelled/failed orders are skipped, and so
 * are orders whose DracoDesk tracking stage is "cancelled".
 *
 * @param int[] $uids WP user IDs.
 * @return array<int,array{cnt:int,total:float}> Keyed by WP user ID.
 */
function dracodesk_wc_orders_totals_by_customer($uids, $only_counted = true){
    $uids = array_values(array_unique(array_filter(array_map('intval', (array) $uids))));
    if (empty($uids)) { return array(); }
    global $wpdb;
    $in_int = implode(',', array_fill(0, count($uids), '%d'));
    $in_str = implode(',', array_fill(0, count($uids), '%s'));
    $counted_statuses = $only_counted ? " AND o.status NOT IN ('wc-cancelled','wc-failed','cancelled','failed')" : '';
    $counted_statuses_cpt = $only_counted ? " AND p.post_status NOT IN ('wc-cancelled','wc-failed','trash','auto-draft')" : " AND p.post_status <> 'trash'";

    if (dracodesk_orders_use_hpos()){
        $orders_table = $wpdb->prefix . 'wc_orders';
        $meta_table   = $wpdb->prefix . 'wc_orders_meta';
        $stage_join = $only_counted
            ? "LEFT JOIN %i om ON om.order_id = o.id AND om.meta_key = '_dracodesk_tracking_stage' AND om.meta_value = 'cancelled'"
            : '';
        $stage_where = $only_counted ? " AND om.order_id IS NULL" : '';
        $sql = "SELECT o.customer_id AS uid, COUNT(*) AS cnt, SUM(o.total_amount) AS total
                FROM %i o
                {$stage_join}
                WHERE o.customer_id IN ({$in_int})
                  AND o.type = 'shop_order'
                  {$counted_statuses}
                  {$stage_where}
                GROUP BY o.customer_id";
        $args = $only_counted
            ? array_merge(array($orders_table, $meta_table), $uids)
            : array_merge(array($orders_table), $uids);
    } else {
        $posts    = $wpdb->posts;
        $postmeta = $wpdb->postmeta;
        $stage_join = $only_counted
            ? "LEFT JOIN %i sm ON sm.post_id = p.ID AND sm.meta_key = '_dracodesk_tracking_stage' AND sm.meta_value = 'cancelled'"
            : '';
        $stage_where = $only_counted ? " AND sm.post_id IS NULL" : '';
        // CPT keeps the customer in the `_customer_user` meta, not in post_author
        // (WooCommerce creates the order post as the current admin). Grouping by
        // post_author made every customer show 0 orders while the details modal
        // (wc_get_orders with `customer`) still found them.
        $sql = "SELECT CAST(cu.meta_value AS UNSIGNED) AS uid, COUNT(*) AS cnt, SUM(CAST(tm.meta_value AS DECIMAL(20,6))) AS total
                FROM %i p
                INNER JOIN %i cu ON cu.post_id = p.ID AND cu.meta_key = '_customer_user'
                LEFT JOIN %i tm ON tm.post_id = p.ID AND tm.meta_key = '_order_total'
                {$stage_join}
                WHERE cu.meta_value IN ({$in_str})
                  AND p.post_type IN ('shop_order','shop_order_placehold')
                  {$counted_statuses_cpt}
                  {$stage_where}
                GROUP BY cu.meta_value";
        $meta_args = array_map('strval', $uids);
        $args = $only_counted
            ? array_merge(array($posts, $postmeta, $postmeta, $postmeta), $meta_args)
            : array_merge(array($posts, $postmeta, $postmeta), $meta_args);
    }

    $rows = $wpdb->get_results($wpdb->prepare($sql, $args), ARRAY_A);
    $out = array();
    foreach ((array) $rows as $row){
        $uid = (int) $row['uid'];
        if ($uid <= 0) { continue; }
        $out[$uid] = array(
            'cnt'   => (int) $row['cnt'],
            'total' => (float) $row['total'],
        );
    }
    return $out;
}

/**
 * Order count and total per guest billing e-mail / phone.
 *
 * Imported customers (no WP user) can own orders placed as guests; the old list
 * resolved that with one wc_get_orders() call per customer. This keeps the same
 * answer with a single grouped query per field.
 *
 * @param string[] $values Billing e-mails or normalized phone numbers.
 * @param string   $field  'email' or 'phone'.
 * @return array<string,array{cnt:int,total:float}> Keyed by the billing value.
 */
function dracodesk_wc_orders_totals_by_billing($values, $field = 'email', $only_counted = true){
    $values = array_values(array_unique(array_filter(array_map('strval', (array) $values), 'strlen')));
    if (empty($values)) { return array(); }
    $field = ($field === 'phone') ? 'phone' : 'email';
    global $wpdb;
    $placeholders = implode(',', array_fill(0, count($values), '%s'));
    $counted_statuses_col = $only_counted ? " AND o.status NOT IN ('wc-cancelled','wc-failed','cancelled','failed')" : '';
    $counted_statuses_post = $only_counted ? " AND p.post_status NOT IN ('wc-cancelled','wc-failed','trash','auto-draft')" : " AND p.post_status <> 'trash'";

    if (dracodesk_orders_use_hpos()){
        $orders_table = $wpdb->prefix . 'wc_orders';
        $meta_table   = $wpdb->prefix . 'wc_orders_meta';
        $column = ($field === 'phone') ? 'billing_phone' : 'billing_email';
        $stage_join = $only_counted
            ? "LEFT JOIN {$meta_table} om ON om.order_id = o.id AND om.meta_key = '_dracodesk_tracking_stage' AND om.meta_value = 'cancelled'"
            : '';
        $stage_where = $only_counted ? " AND om.order_id IS NULL" : '';
        $sql = "SELECT o.{$column} AS k, COUNT(*) AS cnt, SUM(o.total_amount) AS total
                FROM {$orders_table} o
                {$stage_join}
                WHERE o.customer_id = 0
                  AND o.{$column} IN ({$placeholders})
                  AND o.type = 'shop_order'
                  {$counted_statuses_col}
                  {$stage_where}
                GROUP BY o.{$column}";
    } else {
        $posts    = $wpdb->posts;
        $postmeta = $wpdb->postmeta;
        $meta_key = ($field === 'phone') ? '_billing_phone' : '_billing_email';
        $stage_join = $only_counted
            ? "LEFT JOIN {$postmeta} sm ON sm.post_id = p.ID AND sm.meta_key = '_dracodesk_tracking_stage' AND sm.meta_value = 'cancelled'"
            : '';
        $stage_where = $only_counted ? " AND sm.post_id IS NULL" : '';
        $sql = "SELECT bm.meta_value AS k, COUNT(*) AS cnt, SUM(CAST(tm.meta_value AS DECIMAL(20,6))) AS total
                FROM {$posts} p
                INNER JOIN {$postmeta} bm
                  ON bm.post_id = p.ID AND bm.meta_key = %s
                LEFT JOIN {$postmeta} tm
                  ON tm.post_id = p.ID AND tm.meta_key = '_order_total'
                LEFT JOIN {$postmeta} cu
                  ON cu.post_id = p.ID AND cu.meta_key = '_customer_user'
                {$stage_join}
                WHERE (cu.meta_value IS NULL OR cu.meta_value = '' OR cu.meta_value = '0')
                  AND p.post_type IN ('shop_order','shop_order_placehold')
                  {$counted_statuses_post}
                  AND bm.meta_value IN ({$placeholders})
                  {$stage_where}
                GROUP BY bm.meta_value";
        $values = array_merge(array($meta_key), $values);
    }

    // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Analytics read for the admin list; every value is passed through prepare() (placeholders built above), table names come from $wpdb.
    $rows = $wpdb->get_results($wpdb->prepare($sql, $values), ARRAY_A);
    $out = array();
    foreach ((array) $rows as $row){
        $key = (string) $row['k'];
        if ($key === '') { continue; }
        $out[$key] = array(
            'cnt'   => (int) $row['cnt'],
            'total' => (float) $row['total'],
        );
    }
    return $out;
}

/**
 * Request-scoped cache of DracoDesk customer rows used while rendering orders.
 *
 * @return array{by_id:array,by_email:array,by_phone:array}
 */
function &dracodesk_wc_order_customer_cache(){
    static $cache = array('by_id' => array(), 'by_email' => array(), 'by_phone' => array());
    return $cache;
}

/**
 * DracoDesk customer row by id (cached).
 *
 * @param int $customer_id
 * @return array|null
 */
function dracodesk_wc_order_customer_by_id($customer_id){
    $customer_id = (int) $customer_id;
    if ($customer_id <= 0) { return null; }
    $cache =& dracodesk_wc_order_customer_cache();
    if (array_key_exists($customer_id, $cache['by_id'])) { return $cache['by_id'][$customer_id]; }
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare(
        "SELECT id, name, email, phone FROM %i WHERE id = %d LIMIT 1",
        dracodesk_table_prefix() . 'customers',
        $customer_id
    ), ARRAY_A);
    $cache['by_id'][$customer_id] = $row ? $row : null;
    return $cache['by_id'][$customer_id];
}

/**
 * DracoDesk customer row by e-mail (cached, case-insensitive).
 *
 * @param string $email
 * @return array|null
 */
function dracodesk_wc_order_customer_by_email($email){
    $email = strtolower(trim((string) $email));
    if ($email === '') { return null; }
    $cache =& dracodesk_wc_order_customer_cache();
    if (array_key_exists($email, $cache['by_email'])) { return $cache['by_email'][$email]; }
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare(
        "SELECT id, name, email, phone FROM %i WHERE email = %s LIMIT 1",
        dracodesk_table_prefix() . 'customers',
        sanitize_email($email)
    ), ARRAY_A);
    $cache['by_email'][$email] = $row ? $row : null;
    return $cache['by_email'][$email];
}

/**
 * DracoDesk customer row by normalized phone (cached).
 *
 * @param string $phone
 * @return array|null
 */
function dracodesk_wc_order_customer_by_phone($phone){
    $phone = preg_replace('/[^0-9+]/', '', (string) $phone);
    if ($phone === '') { return null; }
    $cache =& dracodesk_wc_order_customer_cache();
    if (array_key_exists($phone, $cache['by_phone'])) { return $cache['by_phone'][$phone]; }
    global $wpdb;
    $row = $wpdb->get_row($wpdb->prepare(
        "SELECT id, name, email, phone FROM %i WHERE phone = %s LIMIT 1",
        dracodesk_table_prefix() . 'customers',
        $phone
    ), ARRAY_A);
    $cache['by_phone'][$phone] = $row ? $row : null;
    return $cache['by_phone'][$phone];
}

/**
 * Request-scoped cache of order product objects.
 *
 * @return array<int,WC_Product|null>
 */
function &dracodesk_wc_product_cache(){
    static $cache = array();
    return $cache;
}

/**
 * Product object for an order line, memoized for the current request.
 *
 * @param WC_Order_Item_Product $item
 * @return WC_Product|false
 */
function dracodesk_wc_product_for_item($item){
    $key = (int) $item->get_variation_id();
    if ($key <= 0) { $key = (int) $item->get_product_id(); }
    $cache =& dracodesk_wc_product_cache();
    if (array_key_exists($key, $cache)) { return $cache[$key]; }
    $product = $item->get_product();
    if ($key > 0) { $cache[$key] = $product; }
    return $product;
}

/**
 * Preload everything a page of orders needs, in a handful of queries.
 *
 * Products (and their thumbnails), DracoDesk customer rows and avatar options
 * were previously resolved one order/line at a time. This primes the WP object
 * caches and the request-scoped maps the renderer already reads.
 *
 * @param array $orders WC_Order objects.
 * @return void
 */
function dracodesk_wc_prime_orders_context($orders){
    if (!is_array($orders) || empty($orders)) { return; }
    global $wpdb;
    $p = dracodesk_table_prefix();

    $uids = array();
    $emails = array();
    $phones = array();
    $customer_ids = array();
    $product_ids = array();

    foreach ($orders as $order){
        if (!is_object($order) || !method_exists($order, 'get_id')) { continue; }
        $uid = method_exists($order, 'get_customer_id') ? (int) $order->get_customer_id() : 0;
        if ($uid > 0) { $uids[] = $uid; }
        $email = method_exists($order, 'get_billing_email') ? strtolower(trim((string) $order->get_billing_email())) : '';
        if ($email !== '') { $emails[] = $email; }
        $phone = method_exists($order, 'get_billing_phone') ? preg_replace('/[^0-9+]/', '', (string) $order->get_billing_phone()) : '';
        if ($phone !== '') { $phones[] = $phone; }
        if (method_exists($order, 'get_meta')){
            $linked_id = (int) $order->get_meta('_dracodesk_customer_id', true);
            if ($linked_id > 0) { $customer_ids[] = $linked_id; }
        }
        foreach ($order->get_items() as $item){
            $pid = (int) $item->get_product_id();
            if ($pid > 0) { $product_ids[] = $pid; }
            $vid = (int) $item->get_variation_id();
            if ($vid > 0) { $product_ids[] = $vid; }
        }
    }

    $uids = array_values(array_unique(array_filter($uids)));
    if (!empty($uids)) {
        // Prime both the user objects and their meta so the per-order resolver
        // never reaches the database.
        if (function_exists('cache_users')) { cache_users($uids); }
        update_meta_cache('user', $uids);
        foreach ($uids as $uid){
            $linked_id = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
            if ($linked_id > 0) { $customer_ids[] = $linked_id; }
        }
    }

    $cache =& dracodesk_wc_order_customer_cache();

    $customer_ids = array_values(array_unique(array_filter(array_map('intval', $customer_ids))));
    if (!empty($customer_ids)){
        $in = implode(',', array_fill(0, count($customer_ids), '%d'));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, name, email, phone FROM %i WHERE id IN ({$in})",
            ...array_merge(array($p . 'customers'), $customer_ids)
        ), ARRAY_A);
        foreach ((array) $rows as $row){ $cache['by_id'][(int) $row['id']] = $row; }
        foreach ($customer_ids as $id){ if (!array_key_exists($id, $cache['by_id'])) { $cache['by_id'][$id] = null; } }
    }

    $emails = array_values(array_unique(array_filter($emails)));
    if (!empty($emails)){
        $in = implode(',', array_fill(0, count($emails), '%s'));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, name, email, phone FROM %i WHERE email IN ({$in})",
            ...array_merge(array($p . 'customers'), $emails)
        ), ARRAY_A);
        foreach ((array) $rows as $row){ $cache['by_email'][strtolower((string) $row['email'])] = $row; }
        foreach ($emails as $email){ if (!array_key_exists($email, $cache['by_email'])) { $cache['by_email'][$email] = null; } }
    }

    $phones = array_values(array_unique(array_filter($phones)));
    if (!empty($phones)){
        $in = implode(',', array_fill(0, count($phones), '%s'));
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, name, email, phone FROM %i WHERE phone IN ({$in})",
            ...array_merge(array($p . 'customers'), $phones)
        ), ARRAY_A);
        foreach ((array) $rows as $row){ $cache['by_phone'][(string) $row['phone']] = $row; }
        foreach ($phones as $phone){ if (!array_key_exists($phone, $cache['by_phone'])) { $cache['by_phone'][$phone] = null; } }
    }

    // Products: prime post + meta caches, instantiate once, then prime thumbnails.
    $product_ids = array_values(array_unique(array_filter(array_map('intval', $product_ids))));
    if (!empty($product_ids) && function_exists('wc_get_product')){
        _prime_post_caches($product_ids, false, true);
        $product_cache =& dracodesk_wc_product_cache();
        $image_ids = array();
        foreach ($product_ids as $pid){
            if (array_key_exists($pid, $product_cache)) {
                $product = $product_cache[$pid];
            } else {
                $product = wc_get_product($pid);
                $product_cache[$pid] = $product ? $product : null;
            }
            if ($product && method_exists($product, 'get_image_id')){
                $image_id = (int) $product->get_image_id();
                if ($image_id > 0) { $image_ids[] = $image_id; }
            }
        }
        if (!empty($image_ids)){
            _prime_post_caches(array_values(array_unique($image_ids)), false, true);
        }
    }

    // Avatar options for linked users that have no user meta yet.
    if (!empty($uids)){
        $option_names = array();
        foreach ($uids as $uid){
            $avatar_meta = get_user_meta($uid, 'dracodesk_avatar', true);
            if (!empty($avatar_meta)) { continue; }
            $linked_id = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
            if ($linked_id > 0) { $option_names[] = 'customer_profile_avatar_' . $linked_id; }
        }
        if (!empty($option_names)){
            $in = implode(',', array_fill(0, count($option_names), '%s'));
            // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Values go through prepare().
            $rows = $wpdb->get_results($wpdb->prepare("SELECT name, value FROM %i WHERE name IN ({$in})", array_merge(array($p . 'options'), $option_names)), ARRAY_A);
            $option_cache =& dracodesk_customer_option_cache();
            // Seed a miss for every requested name, otherwise the avatar getter
            // would still run one query per customer without a stored option.
            foreach ($option_names as $option_name){ $option_cache[$option_name] = null; }
            foreach ((array) $rows as $row){
                $option_cache[(string) $row['name']] = (string) $row['value'];
            }
        }
    }
}
