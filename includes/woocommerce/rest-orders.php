<?php
/**
 * DracoDesk - WooCommerce Orders REST API
 * 
 * REST API للطلبات
 */

if (!defined('ABSPATH')) { exit; }

/**
 * تسجيل مسارات REST API للطلبات
 */
function dracodesk_wc_register_orders_routes() {
    // مسارات المدير - تتطلب صلاحيات محددة
    register_rest_route('dracodesk/v1', '/admin/orders', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => 'dracodesk_wc_api_get_orders'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/(?P<id>\d+)', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => 'dracodesk_wc_api_get_order'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/(?P<id>\d+)/tracking', array(
        'methods'             => 'POST',
        'permission_callback' => dracodesk_rest_permission_check('orders.update_status'),
        'callback'            => 'dracodesk_wc_api_update_tracking'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/(?P<id>\d+)/status', array(
        'methods'             => 'POST',
        'permission_callback' => dracodesk_rest_permission_check('orders.update_status'),
        'callback'            => 'dracodesk_wc_api_update_order_status'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/(?P<id>\d+)/mark-seen', array(
        'methods'             => 'POST',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => 'dracodesk_wc_api_mark_order_seen'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/new-count', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => 'dracodesk_wc_api_get_new_orders_count'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/stats', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view_stats'),
        'callback'            => 'dracodesk_wc_api_get_orders_stats'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/stock-alerts', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => function(WP_REST_Request $req){
            // تنبيهات المخزون ميزة مدفوعة (analytics_advanced). الـ UX gating يُظهرها
            // مقفولة، والحماية الفعلية هنا: لو الميزة مقفولة، أرجع قائمة فارغة.
            if (function_exists('dracodesk_is_feature_unlocked')){
                if (!dracodesk_is_feature_unlocked('analytics_advanced')){
                    return new WP_REST_Response(array('success'=>true,'data'=>array()), 200);
                }
            }
            // عقل التنبيهات (استعلام المنتجات، قرار الحد، الترتيب، القصّ)
            // صار في إضافة المدفوعة. المجاني هنا هو الشكل والحماية والنقل فقط،
            // فيبقى الرابط ونوع البيانات كما هما ولا يتغيّر شيء في الواجهتين.
            $payload = apply_filters('dracodesk_stock_alerts_payload', null, $req);
            if (!is_array($payload)){
                // لا مزوّد يردّ = لا بيانات. نفس الفراغ الذي كانت ترسله الميزة المقفولة.
                return new WP_REST_Response(array('success'=>true,'data'=>array()), 200);
            }
            $status = empty($payload['success']) ? 400 : 200;
            return new WP_REST_Response($payload, $status);
        }
    ));
    
    register_rest_route('dracodesk/v1', '/admin/update-stock', array(
        'methods'             => 'POST',
        'permission_callback' => dracodesk_rest_permission_check('orders.update_status'),
        'callback'            => 'dracodesk_wc_api_update_stock'
    ));
    
    register_rest_route('dracodesk/v1', '/admin/orders/tracking-stages', array(
        'methods'             => 'GET',
        'permission_callback' => dracodesk_rest_permission_check('orders.view'),
        'callback'            => 'dracodesk_wc_api_get_tracking_stages'
    ));
    
    // مسارات العميل
    register_rest_route('dracodesk/v1', '/customer/orders', array(
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'dracodesk_wc_api_customer_get_orders'
    ));
    
    register_rest_route('dracodesk/v1', '/customer/orders/(?P<id>\d+)', array(
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => 'dracodesk_wc_api_customer_get_order'
    ));
}
add_action('rest_api_init', 'dracodesk_wc_register_orders_routes');

/**
 * ========================================
 * مسارات المدير
 * ========================================
 */

/**
 * Order IDs matching a free-text search (order number, billing data, or the
 * linked DracoDesk customer).
 *
 * The list used to filter only the page it had already loaded, so searching for
 * an older order returned nothing. Resolving the ids in SQL and passing them to
 * wc_get_orders() keeps the search correct on every page while still letting
 * WooCommerce apply the status/date/tracking filters and the pagination.
 *
 * @param string $search
 * @param int    $limit Safety cap for pathological searches.
 * @return int[]
 */
function dracodesk_wc_search_order_ids($search, $limit = 1000) {
    $search = trim((string) $search);
    if ($search === '') { return array(); }
    global $wpdb;
    $limit = max(1, (int) $limit);
    $like = '%' . $wpdb->esc_like($search) . '%';
    $is_numeric = ctype_digit($search);
    $ids = array();

    if (dracodesk_orders_use_hpos()) {
        $orders_table    = $wpdb->prefix . 'wc_orders';
        $addresses_table = $wpdb->prefix . 'wc_order_addresses';
        $customers_table = dracodesk_table_prefix() . 'customers';

        $where = array();
        $args = array();
        if ($is_numeric) {
            $where[] = 'o.id = %d';
            $args[] = (int) $search;
        }
        $where[] = 'o.billing_email LIKE %s'; $args[] = $like;
        $where[] = 'a.email LIKE %s'; $args[] = $like;
        $where[] = 'a.first_name LIKE %s'; $args[] = $like;
        $where[] = 'a.last_name LIKE %s'; $args[] = $like;
        $where[] = 'a.phone LIKE %s'; $args[] = $like;
        $sql = "SELECT DISTINCT o.id
                FROM {$orders_table} o
                LEFT JOIN {$addresses_table} a ON a.order_id = o.id AND a.address_type = 'billing'
                WHERE o.type = 'shop_order' AND (" . implode(' OR ', $where) . ")
                LIMIT {$limit}";
        // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL, every value goes through prepare().
        $ids = array_merge($ids, (array) $wpdb->get_col($wpdb->prepare($sql, $args)));

        $sql_customer = "SELECT DISTINCT o.id
                         FROM {$orders_table} o
                         INNER JOIN {$customers_table} c ON c.wp_user_id = o.customer_id
                         WHERE o.type = 'shop_order'
                           AND (c.name LIKE %s OR c.email LIKE %s OR c.phone LIKE %s)
                         LIMIT {$limit}";
        // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL, values go through prepare().
        $ids = array_merge($ids, (array) $wpdb->get_col($wpdb->prepare($sql_customer, array($like, $like, $like))));
    } else {
        $customers_table = dracodesk_table_prefix() . 'customers';
        $where = array();
        $args = array();
        if ($is_numeric) {
            $where[] = 'p.ID = %d';
            $args[] = (int) $search;
        }
        $where[] = 'em.meta_value LIKE %s'; $args[] = $like;
        $where[] = 'fn.meta_value LIKE %s'; $args[] = $like;
        $where[] = 'ln.meta_value LIKE %s'; $args[] = $like;
        $where[] = 'ph.meta_value LIKE %s'; $args[] = $like;
        $sql = "SELECT DISTINCT p.ID
                FROM {$wpdb->posts} p
                LEFT JOIN {$wpdb->postmeta} em ON em.post_id = p.ID AND em.meta_key = '_billing_email'
                LEFT JOIN {$wpdb->postmeta} fn ON fn.post_id = p.ID AND fn.meta_key = '_billing_first_name'
                LEFT JOIN {$wpdb->postmeta} ln ON ln.post_id = p.ID AND ln.meta_key = '_billing_last_name'
                LEFT JOIN {$wpdb->postmeta} ph ON ph.post_id = p.ID AND ph.meta_key = '_billing_phone'
                WHERE p.post_type IN ('shop_order','shop_order_placehold')
                  AND (" . implode(' OR ', $where) . ")
                LIMIT {$limit}";
        // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL, every value goes through prepare().
        $ids = array_merge($ids, (array) $wpdb->get_col($wpdb->prepare($sql, $args)));

        $sql_customer = "SELECT DISTINCT p.ID
                         FROM {$wpdb->posts} p
                         INNER JOIN (SELECT post_id, CAST(meta_value AS UNSIGNED) AS uid FROM {$wpdb->postmeta} WHERE meta_key = '_customer_user') cu ON cu.post_id = p.ID
                         INNER JOIN {$customers_table} c ON c.wp_user_id = cu.uid
                         WHERE p.post_type IN ('shop_order','shop_order_placehold')
                           AND (c.name LIKE %s OR c.email LIKE %s OR c.phone LIKE %s)
                         LIMIT {$limit}";
        // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL, values go through prepare().
        $ids = array_merge($ids, (array) $wpdb->get_col($wpdb->prepare($sql_customer, array($like, $like, $like))));
    }

    $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
    if (count($ids) > $limit) {
        $ids = array_slice($ids, 0, $limit);
    }
    return $ids;
}

/**
 * الحصول على قائمة الطلبات
 */
function dracodesk_wc_api_get_orders(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $page = (int) $req->get_param('page') ?: 1;
    $per_page = (int) $req->get_param('per_page') ?: 20;
    if ($per_page < 1) { $per_page = 20; }
    if ($per_page > 100) { $per_page = 100; }
    $status = $req->get_param('status');
    $tracking_stage = $req->get_param('tracking_stage');
    $customer_id = (int) $req->get_param('customer_id');
    $search = $req->get_param('search');
    $date_from = $req->get_param('after');
    $date_to = $req->get_param('before');
    $order_dir = strtoupper((string) $req->get_param('order')) === 'ASC' ? 'ASC' : 'DESC';
    
    $args = array(
        'type'    => 'shop_order',
        'limit'   => $per_page,
        'offset'  => ($page - 1) * $per_page,
        'orderby' => 'date',
        'order'   => $order_dir,
        'return'  => 'objects'
    );
    
    // فلترة حسب الحالة
    if ($status && $status !== 'all') {
        $args['status'] = $status;
    } else {
        $args['status'] = array('pending', 'processing', 'on-hold', 'completed', 'cancelled', 'refunded', 'failed');
    }
    
    // فلترة حسب العميل
    if ($customer_id) {
        $mirror_user_id = dracodesk_wc_get_mirror_user_id($customer_id);
        if ($mirror_user_id) {
            $args['customer_id'] = $mirror_user_id;
        } else {
            return new WP_REST_Response(array(
                'success' => true,
                'data'    => array(
                    'orders' => array(),
                    'total'  => 0,
                    'pages'  => 0
                )
            ), 200);
        }
    }
    
    // فلترة حسب التاريخ
    if ($date_from) {
        $args['date_created'] = '>=' . $date_from;
    }
    if ($date_to) {
        if (isset($args['date_created'])) {
            $args['date_created'] = $args['date_created'] . '...' . $date_to;
        } else {
            $args['date_created'] = '<=' . $date_to;
        }
    }
    
    // فلترة حسب مرحلة التتبع (على مستوى query لضمان دقة الترقيم)
    if ($tracking_stage && $tracking_stage !== 'all') {
        $args['meta_key'] = '_dracodesk_tracking_stage'; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Admin order-list filter on a single tracking stage; bounded meta filter.
        $args['meta_value'] = $tracking_stage; // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Admin order-list filter on a single tracking stage; bounded meta filter.
    }
    
    // البحث: يُحلّ على الخادم إلى قائمة معرفات، ثم تمرّ إلى wc_get_orders مع بقية
    // الفلاتر. بهذا يجد البحث أي طلب في المتجر لا الصفحة المعروضة فقط.
    if ($search !== null && $search !== '' && $search !== false) {
        $search_ids = dracodesk_wc_search_order_ids($search, 1000);
        if (empty($search_ids)) {
            return new WP_REST_Response(array(
                'success' => true,
                'data'    => array(
                    'orders' => array(),
                    'total'  => 0,
                    'pages'  => 0,
                    'page'   => $page
                )
            ), 200);
        }
        // wc_get_orders() ignores `include`; the supported query var is post__in
        // (mapped to the id column by the HPOS data store as well).
        $args['post__in'] = $search_ids;
    }

    $orders = wc_get_orders($args);

    // تحويل الطلبات إلى مصفوفات
    $orders_data = array();
    if (is_array($orders) && !empty($orders) && function_exists('dracodesk_wc_prime_orders_context')) {
        // Batch products, thumbnails, customer rows and avatars for the page.
        dracodesk_wc_prime_orders_context($orders);
    }
    foreach ($orders as $order) {
        $row = dracodesk_wc_order_to_array($order);
        if ($row) {
            $orders_data[] = $row;
        }
    }
    
    // حساب العدد الإجمالي (يحترم meta_query و meta_key/meta_value المضافة لـ tracking_stage)
    // paginate=true يجعل WooCommerce يعدّ الصفوف في قاعدة البيانات بدل تحميل كل
    // معرفات الطلبات في الذاكرة (كان limit=-1).
    $count_args = $args;
    $count_args['limit'] = 1;
    $count_args['offset'] = 0;
    $count_args['return'] = 'objects';
    $count_args['paginate'] = true;
    $count_query = new WC_Order_Query($count_args);
    $count_result = $count_query->get_orders();
    $total = (is_object($count_result) && isset($count_result->total)) ? (int) $count_result->total : 0;

    return new WP_REST_Response(array(
        'success' => true,
        'data'    => array(
            'orders' => $orders_data,
            'total'  => $total,
            'pages'  => ceil(max(1, $total) / $per_page),
            'page'   => $page
        )
    ), 200);
}

/**
 * الحصول على تفاصيل طلب واحد
 */
function dracodesk_wc_api_get_order(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $order_id = (int) $req->get_param('id');
    $order = wc_get_order($order_id);
    
    if (!$order) {
        return new WP_REST_Response(array('success' => false, 'error' => 'order_not_found'), 404);
    }
    
    // تمييز الطلب كمقروء
    dracodesk_wc_mark_order_as_seen($order_id);
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => dracodesk_wc_order_to_array($order)
    ), 200);
}

/**
 * تحديث حالة الطلب (WooCommerce Status)
 */
function dracodesk_wc_api_update_order_status(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $order_id = (int) $req->get_param('id');
    $body = $req->get_json_params();
    
    $new_status = isset($body['status']) ? sanitize_text_field($body['status']) : '';
    
    if (empty($new_status)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'missing_status'), 400);
    }
    
    $order = wc_get_order($order_id);
    if (!$order) {
        return new WP_REST_Response(array('success' => false, 'error' => 'order_not_found'), 404);
    }
    
    // قائمة الحالات المسموح بها
    $valid_statuses = array('pending', 'processing', 'on-hold', 'completed', 'cancelled', 'refunded', 'failed');
    if (!in_array($new_status, $valid_statuses)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'invalid_status'), 400);
    }
    
    // تحديث الحالة
    $order->set_status($new_status);
    $order->save();

    // مزامنة مرحلة التتبع لتتوافق مع حالة WooCommerce الجديدة بدلاً من حذفها.
    // هذا يحافظ على الـ Timeline ويمنع ظهور حالتين متناقضتين في الواجهة.
    $mapped_stage = dracodesk_wc_map_wc_status_to_stage($new_status);
    $order->update_meta_data('_dracodesk_tracking_stage', $mapped_stage);
    $order->update_meta_data('_dracodesk_tracking_updated_at', current_time('mysql'));
    $order->save();

    // إعادة جلب الطلب بعد تحديث الحالة
    $order = wc_get_order($order_id);
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => dracodesk_wc_order_to_array($order)
    ), 200);
}

/**
 * تحديث مرحلة التتبع
 */
function dracodesk_wc_api_update_tracking(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $order_id = (int) $req->get_param('id');
    $body = $req->get_json_params();
    
    $stage = isset($body['stage']) ? sanitize_text_field($body['stage']) : '';
    $note = isset($body['note']) ? sanitize_textarea_field($body['note']) : '';
    
    if (empty($stage)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'missing_stage'), 400);
    }
    
    $stages = dracodesk_wc_get_tracking_stages();
    if (!isset($stages[$stage])) {
        return new WP_REST_Response(array('success' => false, 'error' => 'invalid_stage'), 400);
    }
    
    // التحقق من سبب الإلغاء إذا كانت المرحلة "تم الإلغاء"
    if ($stage === 'cancelled' && empty($note)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'cancellation_reason_required'), 400);
    }
    
    $result = dracodesk_wc_update_order_tracking_stage($order_id, $stage, $note);
    
    if (!$result) {
        return new WP_REST_Response(array('success' => false, 'error' => 'update_failed'), 500);
    }
    
    $order = wc_get_order($order_id);
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => dracodesk_wc_order_to_array($order)
    ), 200);
}

/**
 * تمييز الطلب كمقروء
 */
function dracodesk_wc_api_mark_order_seen(WP_REST_Request $req) {
    $order_id = (int) $req->get_param('id');
    
    $result = dracodesk_wc_mark_order_as_seen($order_id);
    
    return new WP_REST_Response(array(
        'success' => $result
    ), $result ? 200 : 404);
}

/**
 * الحصول على عدد الطلبات الجديدة
 */
function dracodesk_wc_api_get_new_orders_count(WP_REST_Request $req) {
    $count = dracodesk_wc_get_new_orders_count();
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => array('count' => $count)
    ), 200);
}

/**
 * الحصول على إحصائيات الطلبات
 */
/**
 * Does this store have the WooCommerce analytics lookup tables?
 *
 * `wc_order_stats` and `wc_order_product_lookup` are created and maintained by
 * WooCommerce itself in both HPOS and CPT modes, which makes them the cheapest
 * source of truth for the dashboard. When they are missing (very old WC, broken
 * install) the caller falls back to the legacy order-object walk.
 *
 * @return bool
 */
function dracodesk_wc_stats_lookup_available(){
    static $available = null;
    if ($available !== null) { return $available; }
    global $wpdb;
    $stats_table  = $wpdb->prefix . 'wc_order_stats';
    $lookup_table = $wpdb->prefix . 'wc_order_product_lookup';
    $found_stats  = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($stats_table)));
    $found_lookup = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($lookup_table)));
    $available = ($found_stats === $stats_table && $found_lookup === $lookup_table);
    return $available;
}

/**
 * Turn a Y-m-d / datetime period pair into SQL datetime bounds.
 *
 * @param array{start:string,end:string} $dates
 * @return array{0:string,1:string}
 */
function dracodesk_wc_stats_bounds($dates){
    $start = (string) $dates['start'];
    $end   = (string) $dates['end'];
    if (strlen($start) <= 10) { $start .= ' 00:00:00'; }
    if (strlen($end) <= 10)   { $end   .= ' 23:59:59'; }
    return array($start, $end);
}

/**
 * Chart bucket expression (no % wildcards, so the SQL can go through prepare()).
 *
 * @param string $mode   hourly|daily|monthly|yearly
 * @param string $column Qualified column name.
 * @return string
 */
function dracodesk_wc_stats_bucket_sql($mode, $column){
    if ($mode === 'hourly') { return "HOUR({$column})"; }
    if ($mode === 'monthly') { return "SUBSTRING(CAST({$column} AS CHAR), 1, 7)"; }
    if ($mode === 'yearly') { return "YEAR({$column})"; }
    return "DATE({$column})";
}

/**
 * Product/variation lines (qty + net revenue) for counted orders in a window.
 *
 * Mirrors the legacy item walk: only completed/processing orders are counted,
 * and each row keeps its variation so the cost lookup can prefer it.
 *
 * @param string $start_dt Local datetime.
 * @param string $end_dt   Local datetime.
 * @return array<int,array{product_id:int,variation_id:int,qty:float,revenue:float}>
 */
function dracodesk_wc_stats_product_lines($start_dt, $end_dt){
    global $wpdb;
    $lookup_table = $wpdb->prefix . 'wc_order_product_lookup';
    $stats_table  = $wpdb->prefix . 'wc_order_stats';
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed JOIN, values go through prepare().
    $rows = $wpdb->get_results($wpdb->prepare(
        "SELECT l.product_id AS product_id,
                l.variation_id AS variation_id,
                SUM(l.product_qty) AS qty,
                SUM(l.product_net_revenue) AS revenue
         FROM {$lookup_table} l
         INNER JOIN {$stats_table} st ON st.order_id = l.order_id
         WHERE l.date_created BETWEEN %s AND %s
           AND st.status IN ('wc-completed','wc-processing','completed','processing')
         GROUP BY l.product_id, l.variation_id",
        $start_dt,
        $end_dt
    ), ARRAY_A);
    return is_array($rows) ? $rows : array();
}

/**
 * Unit cost per product/variation id in one meta query.
 *
 * Same precedence as dracodesk_get_product_cost(): DracoDesk's own cost
 * field first, then the popular cost plugins. Unknown ids simply stay absent
 * (cost 0), which is what the legacy helper returns as well.
 *
 * @param int[] $ids
 * @return array<int,float>
 */
function dracodesk_wc_stats_cost_map($ids){
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) $ids))));
    if (empty($ids)) { return array(); }
    global $wpdb;
    $keys = array('_cl_cost_price', '_wc_cog_cost', '_cost_of_goods_sold', '_cost', '_product_cost_price');
    $in_ids = implode(',', array_fill(0, count($ids), '%d'));
    $in_keys = implode(',', array_fill(0, count($keys), '%s'));
    $rows = $wpdb->get_results($wpdb->prepare(
        "SELECT post_id, meta_key, meta_value FROM %i WHERE post_id IN ({$in_ids}) AND meta_key IN ({$in_keys})",
        ...array_merge(array($wpdb->postmeta), $ids, $keys)
    ), ARRAY_A);
    $by_id = array();
    foreach ((array) $rows as $row){
        $post_id = (int) $row['post_id'];
        if (!isset($by_id[$post_id])) { $by_id[$post_id] = array(); }
        $by_id[$post_id][(string) $row['meta_key']] = (string) $row['meta_value'];
    }
    $map = array();
    foreach ($ids as $id){
        if (empty($by_id[$id])) { continue; }
        foreach ($keys as $key){
            if (isset($by_id[$id][$key]) && $by_id[$id][$key] !== ''){
                $map[$id] = (float) $by_id[$id][$key];
                break;
            }
        }
    }
    return $map;
}

/**
 * Cost + has-cost flag for a set of product lines.
 *
 * @param array $lines    Rows from dracodesk_wc_stats_product_lines().
 * @param array $cost_map Map from dracodesk_wc_stats_cost_map().
 * @return array{cost:float,has:bool}
 */
function dracodesk_wc_stats_lines_cost($lines, $cost_map){
    $total = 0.0;
    $has = false;
    foreach ((array) $lines as $line){
        $variation_id = (int) $line['variation_id'];
        $product_id   = (int) $line['product_id'];
        $cost_id      = $variation_id > 0 ? $variation_id : $product_id;
        $unit_cost    = isset($cost_map[$cost_id]) ? (float) $cost_map[$cost_id] : 0.0;
        if ($unit_cost > 0) { $has = true; }
        $total += $unit_cost * (float) $line['qty'];
    }
    return array('cost' => $total, 'has' => $has);
}

/**
 * Period totals from wc_order_stats (orders + their refund rows).
 *
 * @param string $start_dt Local datetime.
 * @param string $end_dt   Local datetime.
 * @return array<string,float|int>
 */
function dracodesk_wc_stats_period_totals($start_dt, $end_dt){
    global $wpdb;
    $table = $wpdb->prefix . 'wc_order_stats';
    $row = $wpdb->get_row($wpdb->prepare(
        "SELECT SUM(CASE WHEN parent_id = 0 THEN 1 ELSE 0 END) AS orders_count,
                SUM(total_sales) AS total_sales,
                SUM(tax_total) AS total_tax,
                SUM(shipping_total) AS total_shipping,
                SUM(net_total) AS net_total
         FROM %i
         WHERE status IN ('wc-completed','wc-processing','completed','processing')
           AND date_created BETWEEN %s AND %s",
        $table,
        $start_dt,
        $end_dt
    ), ARRAY_A);
    if (!is_array($row)) {
        return array('orders_count' => 0, 'total_sales' => 0.0, 'total_tax' => 0.0, 'total_shipping' => 0.0, 'net_total' => 0.0);
    }
    return array(
        'orders_count'   => (int) $row['orders_count'],
        'total_sales'    => (float) $row['total_sales'],
        'total_tax'      => (float) $row['total_tax'],
        'total_shipping' => (float) $row['total_shipping'],
        'net_total'      => (float) $row['net_total'],
    );
}

/**
 * Total product cost for a period (used for the comparison window).
 *
 * @param string $start_dt Local datetime.
 * @param string $end_dt   Local datetime.
 * @return float
 */
function dracodesk_wc_stats_period_cost($start_dt, $end_dt){
    $lines = dracodesk_wc_stats_product_lines($start_dt, $end_dt);
    if (empty($lines)) { return 0.0; }
    $ids = array();
    foreach ($lines as $line){
        $variation_id = (int) $line['variation_id'];
        $ids[] = $variation_id > 0 ? $variation_id : (int) $line['product_id'];
    }
    $cost_map = dracodesk_wc_stats_cost_map($ids);
    $calc = dracodesk_wc_stats_lines_cost($lines, $cost_map);
    return (float) $calc['cost'];
}

/**
 * Is there at least one WooCommerce order inside this window?
 *
 * Used only to detect a stale/empty analytics table and fall back to the legacy
 * computation instead of showing an empty dashboard.
 *
 * @param string $start_dt Local datetime.
 * @param string $end_dt   Local datetime.
 * @return bool
 */
function dracodesk_wc_stats_orders_exist($start_dt, $end_dt){
    global $wpdb;
    if (function_exists('dracodesk_orders_use_hpos') && dracodesk_orders_use_hpos()){
        $table = $wpdb->prefix . 'wc_orders';
        $start_gmt = get_gmt_from_date($start_dt);
        $end_gmt   = get_gmt_from_date($end_dt);
        $found = $wpdb->get_var($wpdb->prepare(
            "SELECT 1 FROM %i WHERE type = 'shop_order' AND date_created_gmt BETWEEN %s AND %s LIMIT 1",
            $table,
            $start_gmt,
            $end_gmt
        ));
        return (bool) $found;
    }
    $found = $wpdb->get_var($wpdb->prepare(
        "SELECT 1 FROM {$wpdb->posts} WHERE post_type IN ('shop_order','shop_order_placehold') AND post_date BETWEEN %s AND %s LIMIT 1",
        $start_dt,
        $end_dt
    ));
    return (bool) $found;
}

/**
 * Chart grouping mode, mirroring the legacy dracodesk_get_daily_sales_data().
 *
 * @param string $period
 * @param array  $period_dates
 * @return string hourly|daily|monthly|yearly
 */
function dracodesk_wc_stats_chart_mode($period, $period_dates){
    $start = strtotime($period_dates['start']);
    $end   = strtotime($period_dates['end']);
    $diff_days = ($end - $start) / DAY_IN_SECONDS;
    if ($period === 'today' || $period === 'yesterday') { return 'hourly'; }
    if ($period === 'custom'){
        if ($diff_days <= 1) { return 'hourly'; }
        if ($diff_days <= 60) { return 'daily'; }
        if ($diff_days <= 365) { return 'monthly'; }
        return 'yearly';
    }
    if ($period === 'this_year') { return 'monthly'; }
    if ($period === 'all_time'){
        $global_first = function_exists('dracodesk_get_global_first_activity_date') ? dracodesk_get_global_first_activity_date() : null;
        if ($global_first !== null){
            $diff_months = (current_time('timestamp') - strtotime($global_first)) / (30 * DAY_IN_SECONDS);
            return ($diff_months > 12) ? 'yearly' : 'monthly';
        }
        return 'monthly';
    }
    return 'daily';
}

/**
 * Full orders dashboard payload from WooCommerce's lookup tables.
 *
 * This replaces loading every order object (three times) and walking every line
 * item with meta reads. Everything here is a grouped, index-backed query.
 *
 * @param string     $period
 * @param array      $period_dates
 * @param array|null $compare_dates
 * @param int        $top_limit
 * @param int        $categories_limit
 * @return array|null Null when the lookup tables do not cover the window (caller falls back).
 */
function dracodesk_wc_orders_stats_lookup($period, $period_dates, $compare_dates, $top_limit, $categories_limit){
    global $wpdb;

    $stats_table  = $wpdb->prefix . 'wc_order_stats';
    $lookup_table = $wpdb->prefix . 'wc_order_product_lookup';
    $bounds       = dracodesk_wc_stats_bounds($period_dates);
    $start_dt     = $bounds[0];
    $end_dt       = $bounds[1];

    // -------- Period + comparison totals --------
    $current = dracodesk_wc_stats_period_totals($start_dt, $end_dt);
    if ((int) $current['orders_count'] === 0 && dracodesk_wc_stats_orders_exist($start_dt, $end_dt)){
        // Analytics rows are missing/stale for this window: let the legacy path answer.
        return null;
    }

    $compare = array('orders_count' => 0, 'total_sales' => 0.0, 'net_total' => 0.0);
    $compare_cost = 0.0;
    $compare_bounds = null;
    if (is_array($compare_dates) && !empty($compare_dates['start']) && !empty($compare_dates['end'])){
        $compare_bounds = dracodesk_wc_stats_bounds($compare_dates);
        $compare = dracodesk_wc_stats_period_totals($compare_bounds[0], $compare_bounds[1]);
        $compare_cost = dracodesk_wc_stats_period_cost($compare_bounds[0], $compare_bounds[1]);
    }

    // -------- Chart buckets (sales/orders from stats, cost from the line lookup) --------
    $chart_mode = dracodesk_wc_stats_chart_mode($period, $period_dates);
    $stats_bucket = dracodesk_wc_stats_bucket_sql($chart_mode, 's.date_created');
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Bucket expression is fixed, values go through prepare().
    $sales_rows = $wpdb->get_results($wpdb->prepare(
        "SELECT {$stats_bucket} AS b, SUM(s.total_sales) AS sales, SUM(s.net_total) AS net, SUM(CASE WHEN s.parent_id = 0 THEN 1 ELSE 0 END) AS orders_count
         FROM {$stats_table} s
         WHERE s.status IN ('wc-completed','wc-processing','completed','processing')
           AND s.date_created BETWEEN %s AND %s
         GROUP BY b",
        $start_dt,
        $end_dt
    ), ARRAY_A);

    // Cost per chart bucket: one grouped query + one meta query (no meta JOINs).
    $lookup_bucket = dracodesk_wc_stats_bucket_sql($chart_mode, 'l.date_created');
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Bucket expression is fixed, values go through prepare().
    $chart_lines = $wpdb->get_results($wpdb->prepare(
        "SELECT {$lookup_bucket} AS b, l.product_id AS product_id, l.variation_id AS variation_id, SUM(l.product_qty) AS qty
         FROM {$lookup_table} l
         INNER JOIN {$stats_table} st ON st.order_id = l.order_id
         WHERE l.date_created BETWEEN %s AND %s
           AND st.status IN ('wc-completed','wc-processing','completed','processing')
         GROUP BY b, l.product_id, l.variation_id",
        $start_dt,
        $end_dt
    ), ARRAY_A);
    $chart_line_ids = array();
    foreach ((array) $chart_lines as $line){
        $variation_id = (int) $line['variation_id'];
        $chart_line_ids[] = $variation_id > 0 ? $variation_id : (int) $line['product_id'];
    }
    $chart_cost_map = dracodesk_wc_stats_cost_map($chart_line_ids);

    $sales_by_bucket = array();
    foreach ((array) $sales_rows as $row){
        $sales_by_bucket[(string) $row['b']] = array(
            'sales'  => (float) $row['sales'],
            'net'    => (float) $row['net'],
            'orders' => (int) $row['orders_count'],
        );
    }
    $cost_by_bucket = array();
    $total_cost = 0.0;
    $has_cost_data = false;
    foreach ((array) $chart_lines as $line){
        $bucket_key = (string) $line['b'];
        $variation_id = (int) $line['variation_id'];
        $product_id   = (int) $line['product_id'];
        $cost_id      = $variation_id > 0 ? $variation_id : $product_id;
        $unit_cost    = isset($chart_cost_map[$cost_id]) ? (float) $chart_cost_map[$cost_id] : 0.0;
        if ($unit_cost > 0) { $has_cost_data = true; }
        $line_cost = $unit_cost * (float) $line['qty'];
        if (!isset($cost_by_bucket[$bucket_key])) { $cost_by_bucket[$bucket_key] = 0.0; }
        $cost_by_bucket[$bucket_key] += $line_cost;
        $total_cost += $line_cost;
    }

    // Comparison buckets (only used by the hourly/daily chart line, exactly like the legacy code).
    $compare_by_bucket = array();
    if ($compare_bounds !== null && ($chart_mode === 'hourly' || $chart_mode === 'daily')){
        $compare_bucket = dracodesk_wc_stats_bucket_sql($chart_mode, 's.date_created');
        // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Bucket expression is fixed, values go through prepare().
        $compare_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT {$compare_bucket} AS b, SUM(s.total_sales) AS sales
             FROM {$stats_table} s
             WHERE s.status IN ('wc-completed','wc-processing','completed','processing')
               AND s.date_created BETWEEN %s AND %s
             GROUP BY b",
            $compare_bounds[0],
            $compare_bounds[1]
        ), ARRAY_A);
        foreach ((array) $compare_rows as $row){
            $compare_by_bucket[(string) $row['b']] = (float) $row['sales'];
        }
    }

    // -------- Top products (PHP aggregation over one grouped query) --------
    $product_lines = dracodesk_wc_stats_product_lines($start_dt, $end_dt);
    $product_line_ids = array();
    foreach ($product_lines as $line){
        $variation_id = (int) $line['variation_id'];
        $product_line_ids[] = $variation_id > 0 ? $variation_id : (int) $line['product_id'];
    }
    $product_cost_map = dracodesk_wc_stats_cost_map($product_line_ids);

    $product_agg = array();
    foreach ($product_lines as $line){
        $product_id   = (int) $line['product_id'];
        $variation_id = (int) $line['variation_id'];
        $cost_id      = $variation_id > 0 ? $variation_id : $product_id;
        $unit_cost    = isset($product_cost_map[$cost_id]) ? (float) $product_cost_map[$cost_id] : 0.0;
        if (!isset($product_agg[$product_id])){
            $product_agg[$product_id] = array('qty' => 0.0, 'revenue' => 0.0, 'cost' => 0.0, 'has_cost' => false);
        }
        $product_agg[$product_id]['qty']     += (float) $line['qty'];
        $product_agg[$product_id]['revenue'] += (float) $line['revenue'];
        $product_agg[$product_id]['cost']    += $unit_cost * (float) $line['qty'];
        if ($unit_cost > 0){ $product_agg[$product_id]['has_cost'] = true; }
    }
    uasort($product_agg, function($a, $b){
        if ((float) $a['qty'] === (float) $b['qty']){
            if ((float) $a['revenue'] === (float) $b['revenue']) { return 0; }
            return ((float) $a['revenue'] < (float) $b['revenue']) ? 1 : -1;
        }
        return ((float) $a['qty'] < (float) $b['qty']) ? 1 : -1;
    });
    if ($top_limit > 0){
        $product_agg = array_slice($product_agg, 0, (int) $top_limit, true);
    }

    $top_product_rows = array();
    foreach ($product_agg as $product_id => $agg){
        $top_product_rows[] = array(
            'product_id' => $product_id,
            'qty'        => $agg['qty'],
            'revenue'    => $agg['revenue'],
            'cost'       => $agg['cost'],
            'has_cost'   => $agg['has_cost'],
        );
    }

    $product_ids = array();
    foreach ((array) $top_product_rows as $row){
        $product_ids[] = (int) $row['product_id'];
    }

    // -------- Categories: first term by name (same rule as wp_get_post_terms()[0]) --------
    $product_cat_map = array();
    $term_rows = $wpdb->get_results($wpdb->prepare(
        "SELECT DISTINCT l.product_id AS product_id, t.term_id AS term_id, t.name AS name
         FROM %i l
         INNER JOIN %i st ON st.order_id = l.order_id
         INNER JOIN {$wpdb->term_relationships} tr ON tr.object_id = l.product_id
         INNER JOIN {$wpdb->term_taxonomy} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id AND tt.taxonomy = 'product_cat'
         INNER JOIN {$wpdb->terms} t ON t.term_id = tt.term_id
         WHERE l.date_created BETWEEN %s AND %s
           AND st.status IN ('wc-completed','wc-processing','completed','processing')
         ORDER BY t.name ASC, t.term_id ASC",
        $lookup_table,
        $stats_table,
        $start_dt,
        $end_dt
    ), ARRAY_A);
    foreach ((array) $term_rows as $row){
        $pid = (int) $row['product_id'];
        if (!isset($product_cat_map[$pid])){
            $product_cat_map[$pid] = array('id' => (int) $row['term_id'], 'name' => (string) $row['name']);
        }
    }

    // Order x product rows are needed for distinct orders per category.
    $category_rows = $wpdb->get_results($wpdb->prepare(
        "SELECT l.order_id AS order_id, l.product_id AS product_id, SUM(l.product_qty) AS qty, SUM(l.product_net_revenue) AS revenue
         FROM %i l
         INNER JOIN %i st ON st.order_id = l.order_id
         WHERE l.date_created BETWEEN %s AND %s
           AND st.status IN ('wc-completed','wc-processing','completed','processing')
         GROUP BY l.order_id, l.product_id",
        $lookup_table,
        $stats_table,
        $start_dt,
        $end_dt
    ), ARRAY_A);

    $category_stats = array();
    $seen_order_cat = array();
    foreach ((array) $category_rows as $row){
        $pid = (int) $row['product_id'];
        if (!isset($product_cat_map[$pid])) { continue; }
        $cat_id = (int) $product_cat_map[$pid]['id'];
        if (!isset($category_stats[$cat_id])){
            $category_stats[$cat_id] = array(
                'id'           => $cat_id,
                'name'         => (string) $product_cat_map[$pid]['name'],
                'units_sold'   => 0,
                'orders_count' => 0,
                'revenue'      => 0.0,
            );
        }
        $category_stats[$cat_id]['units_sold'] += (int) $row['qty'];
        $category_stats[$cat_id]['revenue'] += (float) $row['revenue'];
        $pair = (int) $row['order_id'] . ':' . $cat_id;
        if (!isset($seen_order_cat[$pair])){
            $seen_order_cat[$pair] = true;
            $category_stats[$cat_id]['orders_count']++;
        }
    }
    $category_stats = array_values($category_stats);
    usort($category_stats, function($a, $b){
        if ((float) $b['revenue'] === (float) $a['revenue']){
            return (int) $b['units_sold'] - (int) $a['units_sold'];
        }
        return ((float) $b['revenue'] > (float) $a['revenue']) ? 1 : -1;
    });
    if ($categories_limit > 0){
        $category_stats = array_slice($category_stats, 0, (int) $categories_limit);
    }

    // -------- Product payload (name/sku/image) for the returned top products only --------
    $top_products = array();
    if (!empty($product_ids)){
        $products_by_id = array();
        if (function_exists('wc_get_products')){
            $loaded = wc_get_products(array('include' => $product_ids, 'limit' => count($product_ids), 'orderby' => 'include', 'return' => 'objects'));
            if (is_array($loaded)){
                foreach ($loaded as $product){
                    if (is_object($product) && method_exists($product, 'get_id')){
                        $products_by_id[(int) $product->get_id()] = $product;
                    }
                }
            }
        }
        $image_ids = array();
        foreach ($products_by_id as $product){
            $image_id = method_exists($product, 'get_image_id') ? (int) $product->get_image_id() : 0;
            if ($image_id > 0) { $image_ids[] = $image_id; }
        }
        if (!empty($image_ids)){ update_meta_cache('post', array_values(array_unique($image_ids))); }

        foreach ((array) $top_product_rows as $row){
            $pid = (int) $row['product_id'];
            $name = '';
            $sku = '';
            $image = '';
            if (isset($products_by_id[$pid])){
                $product = $products_by_id[$pid];
                $name  = (string) $product->get_name();
                $sku   = (string) $product->get_sku();
                $image_id = (int) $product->get_image_id();
                if ($image_id > 0){
                    $img = wp_get_attachment_image_url($image_id, 'thumbnail');
                    if ($img){ $image = (string) $img; }
                }
            }
            $category_name = isset($product_cat_map[$pid]) ? (string) $product_cat_map[$pid]['name'] : '';
            $row_cost = (float) $row['cost'];
            $revenue  = (float) $row['revenue'];
            $top_products[] = array(
                'id'            => $pid,
                'name'          => $name,
                'sku'           => $sku,
                'category'      => $category_name,
                'total_qty'     => (int) $row['qty'],
                'total_revenue' => $revenue,
                'total_cost'    => round($row_cost, 2),
                'has_cost_data' => !empty($row['has_cost']),
                'image'         => $image,
                'net_profit'    => round($revenue - $row_cost, 2),
            );
        }
    }

    // -------- Top customers --------
    $top_customers = array();
    $customer_limit_sql = ($top_limit > 0) ? ' LIMIT ' . (int) $top_limit : '';
    // wc_order_stats.customer_id is the *report* customer id (wc_customer_lookup),
    // not the WP user id; the lookup row is what carries the user id / e-mail.
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- LIMIT is an int built above, values go through prepare().
    $top_customer_rows = $wpdb->get_results($wpdb->prepare(
        "SELECT s.customer_id AS lookup_id, COUNT(*) AS cnt, SUM(s.total_sales) AS spent
         FROM {$stats_table} s
         WHERE s.parent_id = 0
           AND s.customer_id > 0
           AND s.status IN ('wc-completed','wc-processing','completed','processing')
           AND s.date_created BETWEEN %s AND %s
         GROUP BY s.customer_id
         ORDER BY spent DESC, cnt DESC, s.customer_id ASC" . $customer_limit_sql, // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- LIMIT is an int built above; every value goes through prepare().
        $start_dt,
        $end_dt
    ), ARRAY_A);
    if (!is_array($top_customer_rows)){ $top_customer_rows = array(); }

    $lookup_rows = array();
    $lookup_ids = array();
    foreach ($top_customer_rows as $row){
        $lookup_id = (int) $row['lookup_id'];
        if ($lookup_id > 0){ $lookup_ids[] = $lookup_id; }
    }
    if (!empty($lookup_ids)){
        $lookup_table_name = $wpdb->prefix . 'wc_customer_lookup';
        $has_lookup = ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($lookup_table_name))) === $lookup_table_name);
        if ($has_lookup){
            $in_lookup = implode(',', array_fill(0, count($lookup_ids), '%d'));
            $found_lookup = $wpdb->get_results($wpdb->prepare(
                "SELECT customer_id, user_id, email FROM %i WHERE customer_id IN ({$in_lookup})",
                ...array_merge(array($lookup_table_name), array_map('intval', $lookup_ids))
            ), ARRAY_A);
            foreach ((array) $found_lookup as $lookup_row){
                $lookup_rows[(int) $lookup_row['customer_id']] = $lookup_row;
            }
        }
    }

    $schema = function_exists('dracodesk_admin_customers_schema') ? dracodesk_admin_customers_schema() : array();
    $customers_by_uid = array();
    $customers_by_email = array();
    $resolve_uids = array();
    $resolve_emails = array();
    foreach ($top_customer_rows as $row){
        $lookup_id = (int) $row['lookup_id'];
        $lookup_row = isset($lookup_rows[$lookup_id]) ? $lookup_rows[$lookup_id] : null;
        $uid = $lookup_row ? (int) $lookup_row['user_id'] : $lookup_id;
        $email = $lookup_row ? (string) $lookup_row['email'] : '';
        if ($uid > 0){ $resolve_uids[] = $uid; }
        if ($email !== ''){ $resolve_emails[] = $email; }
    }
    $resolve_uids = array_values(array_unique(array_filter($resolve_uids)));
    $resolve_emails = array_values(array_unique(array_filter($resolve_emails)));
    if (!empty($resolve_uids) && !empty($schema['wp_user_id'])){
        $in_uids = implode(',', array_fill(0, count($resolve_uids), '%d'));
        $customer_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, name, email, phone, YEAR(registered_at) AS registered_year, DATE(registered_at) AS registered_date, wp_user_id
             FROM %i WHERE wp_user_id IN ({$in_uids})",
            ...array_merge(array(dracodesk_table_prefix() . 'customers'), array_map('intval', $resolve_uids))
        ), ARRAY_A);
        foreach ((array) $customer_rows as $customer_row){
            $customers_by_uid[(int) $customer_row['wp_user_id']] = $customer_row;
        }
        update_meta_cache('user', $resolve_uids);
    }
    if (!empty($resolve_emails)){
        $in_emails = implode(',', array_fill(0, count($resolve_emails), '%s'));
        $email_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, name, email, phone, YEAR(registered_at) AS registered_year, DATE(registered_at) AS registered_date, wp_user_id
             FROM %i WHERE email IN ({$in_emails})",
            ...array_merge(array(dracodesk_table_prefix() . 'customers'), $resolve_emails)
        ), ARRAY_A);
        foreach ((array) $email_rows as $customer_row){
            $key = strtolower((string) $customer_row['email']);
            if ($key !== '' && !isset($customers_by_email[$key])){
                $customers_by_email[$key] = $customer_row;
            }
        }
    }

    foreach ($top_customer_rows as $row){
        $lookup_id = (int) $row['lookup_id'];
        $lookup_row = isset($lookup_rows[$lookup_id]) ? $lookup_rows[$lookup_id] : null;
        $uid = $lookup_row ? (int) $lookup_row['user_id'] : $lookup_id;
        $email = $lookup_row ? (string) $lookup_row['email'] : '';

        $customer_row = null;
        if ($uid > 0 && isset($customers_by_uid[$uid])){
            $customer_row = $customers_by_uid[$uid];
        } elseif ($email !== '' && isset($customers_by_email[strtolower($email)])){
            $customer_row = $customers_by_email[strtolower($email)];
            if ($uid <= 0){ $uid = (int) $customer_row['wp_user_id']; }
        }
        if (!$customer_row){ continue; }

        $avatar = null;
        $meta_avatar = $uid > 0 ? get_user_meta($uid, 'dracodesk_avatar', true) : '';
        if (!empty($meta_avatar) && $meta_avatar !== '0'){
            $avatar = (string) $meta_avatar;
        } elseif ($uid > 0 && function_exists('dracodesk_customer_default_avatar_src')){
            $avatar = dracodesk_customer_default_avatar_src();
        }
        $top_customers[] = array(
            'id'              => (int) $customer_row['id'],
            'name'            => $customer_row['name'] ? (string) $customer_row['name'] : __('Customer', 'dracodesk'),
            'avatar'          => $avatar,
            'email'           => $customer_row['email'] ? (string) $customer_row['email'] : '',
            'phone'           => $customer_row['phone'] ? (string) $customer_row['phone'] : '',
            'registered_year' => $customer_row['registered_year'] ? (int) $customer_row['registered_year'] : null,
            'registered_date' => !empty($customer_row['registered_date']) ? (string) $customer_row['registered_date'] : null,
            'orders_count'    => (int) $row['cnt'],
            'total_spent'     => (float) $row['spent'],
        );
    }

    // -------- Chart rows (same shape/labels as the legacy daily_sales) --------
    $daily_sales = dracodesk_wc_stats_build_chart($chart_mode, $period_dates, $sales_by_bucket, $cost_by_bucket, $compare_by_bucket);

    // -------- Global counters (not limited to the period) --------
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL over a $wpdb table name.
    $status_rows = $wpdb->get_results("SELECT status, COUNT(*) AS c FROM {$stats_table} WHERE parent_id = 0 GROUP BY status", ARRAY_A);
    $status_map = array();
    $total_orders = 0;
    foreach ((array) $status_rows as $row){
        $status = (string) $row['status'];
        $status = (strpos($status, 'wc-') === 0) ? substr($status, 3) : $status;
        $count = (int) $row['c'];
        $status_map[$status] = isset($status_map[$status]) ? $status_map[$status] + $count : $count;
        if (!in_array($status, array('trash', 'auto-draft', 'checkout-draft'), true)){
            $total_orders += $count;
        }
    }
    $status_counts = array();
    $available_statuses = function_exists('wc_get_order_statuses') ? wc_get_order_statuses() : array();
    foreach ($available_statuses as $status_key => $status_label){
        $clean_status = str_replace('wc-', '', $status_key);
        $status_counts[$clean_status] = array(
            'label' => $status_label,
            'count' => isset($status_map[$clean_status]) ? (int) $status_map[$clean_status] : 0,
        );
    }

    $today_start = current_time('Y-m-d') . ' 00:00:00';
    $today_end   = current_time('Y-m-d') . ' 23:59:59';
    // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL, values go through prepare().
    $today_orders = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM {$stats_table} WHERE parent_id = 0 AND date_created BETWEEN %s AND %s",
        $today_start,
        $today_end
    ));

    $stage_counts = array();
    $stages = function_exists('dracodesk_wc_get_tracking_stages') ? dracodesk_wc_get_tracking_stages() : array();
    if (dracodesk_orders_use_hpos()){
        $orders_table = $wpdb->prefix . 'wc_orders';
        $orders_meta  = $wpdb->prefix . 'wc_orders_meta';
        // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL over $wpdb table names.
        $stage_rows = $wpdb->get_results(
            "SELECT om.meta_value AS stage, COUNT(*) AS c
             FROM {$orders_meta} om
             INNER JOIN {$orders_table} o ON o.id = om.order_id
             WHERE om.meta_key = '_dracodesk_tracking_stage'
             GROUP BY om.meta_value",
            ARRAY_A
        );
    } else {
        // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL over $wpdb table names.
        $stage_rows = $wpdb->get_results(
            "SELECT pm.meta_value AS stage, COUNT(*) AS c
             FROM {$wpdb->postmeta} pm
             INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
             WHERE pm.meta_key = '_dracodesk_tracking_stage'
               AND p.post_type IN ('shop_order','shop_order_placehold')
             GROUP BY pm.meta_value",
            ARRAY_A
        );
    }
    $stage_map = array();
    foreach ((array) $stage_rows as $row){
        $stage_map[(string) $row['stage']] = (int) $row['c'];
    }
    foreach ($stages as $stage_key => $stage_data){
        $stage_counts[$stage_key] = array(
            'label' => $stage_data['label'],
            'color' => $stage_data['color'],
            'count' => isset($stage_map[$stage_key]) ? (int) $stage_map[$stage_key] : 0,
        );
    }

    $completed = isset($status_map['completed']) ? (int) $status_map['completed'] : 0;
    $cancelled = isset($status_map['cancelled']) ? (int) $status_map['cancelled'] : 0;
    $total_for_ratio = $completed + $cancelled;
    $completion_ratio = $total_for_ratio > 0 ? round(($completed / $total_for_ratio) * 100, 1) : 0;

    // -------- Derived KPIs (same formulas as the legacy path) --------
    $orders_count = (int) $current['orders_count'];
    $total_sales  = (float) $current['total_sales'];
    $net_profit   = (float) $current['net_total'] - $total_cost;
    $aov          = $orders_count > 0 ? round($total_sales / $orders_count, 2) : 0;

    $compare_sales  = (float) $compare['total_sales'];
    $compare_orders = (int) $compare['orders_count'];
    $compare_profit = (float) $compare['net_total'] - $compare_cost;
    $compare_aov    = $compare_orders > 0 ? round($compare_sales / $compare_orders, 2) : 0;

    $sales_growth  = $compare_sales > 0 ? round((($total_sales - $compare_sales) / $compare_sales) * 100, 1) : 0;
    $orders_growth = $compare_orders > 0 ? round((($orders_count - $compare_orders) / $compare_orders) * 100, 1) : 0;
    $profit_growth = $compare_profit > 0 ? round((($net_profit - $compare_profit) / $compare_profit) * 100, 1) : 0;
    $aov_growth    = $compare_aov > 0 ? round((($aov - $compare_aov) / $compare_aov) * 100, 1) : 0;

    $group_by_year  = ($chart_mode === 'yearly');
    $group_by_month = ($chart_mode === 'monthly');

    return array(
        'total_orders'     => $total_orders,
        'today_orders'     => $today_orders,
        'period_orders'    => $orders_count,
        'total_sales'      => round($total_sales, 2),
        'net_profit'       => round($net_profit, 2),
        'aov'              => $aov,
        'has_cost_data'    => $has_cost_data,
        'sales_growth'     => $sales_growth,
        'orders_growth'    => $orders_growth,
        'profit_growth'    => $profit_growth,
        'aov_growth'       => $aov_growth,
        'currency_symbol'  => html_entity_decode(get_woocommerce_currency_symbol()),
        'currency_code'    => function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : '',
        'status_counts'    => $status_counts,
        'stage_counts'     => $stage_counts,
        'daily_sales'      => $daily_sales,
        'group_by_year'    => $group_by_year,
        'group_by_month'   => $group_by_month,
        'chart_interval'   => $group_by_year ? 'yearly' : ($group_by_month ? 'monthly' : 'daily'),
        'top_products'     => $top_products ?: array(),
        'top_customers'    => $top_customers ?: array(),
        'top_categories'   => $category_stats ?: array(),
        'completion_ratio' => $completion_ratio,
        'completed_count'  => $completed,
        'cancelled_count'  => $cancelled,
    );
}

/**
 * Build the chart rows from grouped buckets, keeping the legacy labels/shape.
 *
 * @param string $mode
 * @param array  $period_dates
 * @param array  $sales_by_bucket
 * @param array  $cost_by_bucket
 * @param array  $compare_by_bucket
 * @return array
 */
function dracodesk_wc_stats_build_chart($mode, $period_dates, $sales_by_bucket, $cost_by_bucket, $compare_by_bucket){
    $data = array();
    $start = strtotime($period_dates['start']);
    $end   = strtotime($period_dates['end']);

    if ($mode === 'hourly'){
        for ($hour = 0; $hour < 24; $hour++){
            $data[$hour] = array(
                'name'         => sprintf('%02d:00', $hour),
                'date'         => gmdate('Y-m-d', $start),
                'current'      => 0,
                'previous'     => 0,
                'orders_count' => 0,
                'profit'       => 0,
            );
        }
        foreach ($sales_by_bucket as $bucket => $values){
            $hour = (int) $bucket;
            if (!isset($data[$hour])) { continue; }
            $data[$hour]['current']      = round((float) $values['sales'], 2);
            $data[$hour]['orders_count'] = (int) $values['orders'];
            $bucket_cost = isset($cost_by_bucket[$bucket]) ? (float) $cost_by_bucket[$bucket] : 0.0;
            $data[$hour]['profit'] = round((float) $values['net'] - $bucket_cost, 2);
        }
        foreach ($compare_by_bucket as $bucket => $sales){
            $hour = (int) $bucket;
            if (isset($data[$hour])){ $data[$hour]['previous'] = round((float) $sales, 2); }
        }
        return array_values($data);
    }

    if ($mode === 'monthly'){
        $current_month = gmdate('Y-m', $start);
        $end_month = gmdate('Y-m', $end);
        while ($current_month <= $end_month){
            $month_ts  = strtotime($current_month . '-01');
            $values    = isset($sales_by_bucket[$current_month]) ? $sales_by_bucket[$current_month] : null;
            $bucket_cost = isset($cost_by_bucket[$current_month]) ? (float) $cost_by_bucket[$current_month] : 0.0;
            $data[] = array(
                'name'         => date_i18n('F Y', $month_ts),
                'date'         => $current_month . '-01',
                'current'      => $values ? round((float) $values['sales'], 2) : 0,
                'previous'     => 0,
                'orders_count' => $values ? (int) $values['orders'] : 0,
                'profit'       => $values ? round((float) $values['net'] - $bucket_cost, 2) : 0,
            );
            $current_month = gmdate('Y-m', strtotime($current_month . '-01 +1 month'));
        }
        return $data;
    }

    if ($mode === 'yearly'){
        $start_year = (int) gmdate('Y', $start);
        $end_year   = (int) gmdate('Y', $end);
        for ($year = $start_year; $year <= $end_year; $year++){
            $year_str = (string) $year;
            $values = isset($sales_by_bucket[$year_str]) ? $sales_by_bucket[$year_str] : null;
            $bucket_cost = isset($cost_by_bucket[$year_str]) ? (float) $cost_by_bucket[$year_str] : 0.0;
            $data[] = array(
                'name'         => $year_str,
                'date'         => $year_str . '-01-01',
                'current'      => $values ? round((float) $values['sales'], 2) : 0,
                'previous'     => 0,
                'orders_count' => $values ? (int) $values['orders'] : 0,
                'profit'       => $values ? round((float) $values['net'] - $bucket_cost, 2) : 0,
            );
        }
        return $data;
    }

    // daily
    $compare_start = null;
    if (isset($period_dates['compare_start']) && $period_dates['compare_start']){
        $compare_start = strtotime($period_dates['compare_start']);
    }
    $current_date = $start;
    $day_index = 0;
    while ($current_date <= $end){
        $date_str = gmdate('Y-m-d', $current_date);
        $values = isset($sales_by_bucket[$date_str]) ? $sales_by_bucket[$date_str] : null;
        $bucket_cost = isset($cost_by_bucket[$date_str]) ? (float) $cost_by_bucket[$date_str] : 0.0;
        $previous = 0;
        if ($compare_start){
            $compare_date = gmdate('Y-m-d', strtotime("+{$day_index} days", $compare_start));
            if (isset($compare_by_bucket[$compare_date])){
                $previous = round((float) $compare_by_bucket[$compare_date], 2);
            }
        }
        $data[] = array(
            'name'         => gmdate('j', $current_date),
            'date'         => $date_str,
            'current'      => $values ? round((float) $values['sales'], 2) : 0,
            'previous'     => $previous,
            'orders_count' => $values ? (int) $values['orders'] : 0,
            'profit'       => $values ? round((float) $values['net'] - $bucket_cost, 2) : 0,
        );
        $current_date = strtotime('+1 day', $current_date);
        $day_index++;
    }
    return $data;
}

/**
 * Cache version, bumped whenever an order changes.
 *
 * Transients work with or without a persistent object cache, and the version
 * component makes the invalidation a single option write (no wildcard deletes).
 *
 * @return string
 */
function dracodesk_stats_cache_version(){
    $version = get_option('dracodesk_stats_cache_ver');
    return $version ? (string) $version : '1';
}

/**
 * Invalidate every cached dashboard payload.
 */
function dracodesk_stats_cache_bump(){
    update_option('dracodesk_stats_cache_ver', (string) microtime(true), true);
}
add_action('woocommerce_new_order', 'dracodesk_stats_cache_bump');
add_action('woocommerce_order_status_changed', 'dracodesk_stats_cache_bump');
add_action('woocommerce_order_refunded', 'dracodesk_stats_cache_bump');
add_action('woocommerce_delete_order', 'dracodesk_stats_cache_bump');
add_action('woocommerce_trash_order', 'dracodesk_stats_cache_bump');
add_action('dracodesk_tracking_stage_changed', 'dracodesk_stats_cache_bump');
add_action('dracodesk_customer_created', 'dracodesk_stats_cache_bump');

/**
 * Orders dashboard endpoint.
 *
 * Fast path: one cached payload built from WooCommerce lookup tables.
 * Safety net: if those tables do not cover the period, the legacy order-object
 * walk answers instead (same numbers, slower) so the dashboard is never blank.
 */
function dracodesk_wc_api_get_orders_stats(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }

    $period = $req->get_param('period') ?: 'this_month';
    $custom_start = $req->get_param('start_date');
    $custom_end = $req->get_param('end_date');
    $top_limit_param = $req->get_param('top_limit');
    $top_limit = is_numeric($top_limit_param) ? (int) $top_limit_param : 5;
    $categories_limit_param = $req->get_param('categories_limit');
    $categories_limit = is_numeric($categories_limit_param) ? (int) $categories_limit_param : 5;
    if (!$custom_start) { $custom_start = $req->get_param('from'); }
    if (!$custom_end) { $custom_end = $req->get_param('to'); }

    if ($period === 'custom' && $custom_start && $custom_end) {
        $custom_start_dt = $custom_start;
        $custom_end_dt = $custom_end;
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $custom_start_dt)) { $custom_start_dt .= ' 00:00:00'; }
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $custom_end_dt)) { $custom_end_dt .= ' 23:59:59'; }
        $period_dates = array('start' => $custom_start_dt, 'end' => $custom_end_dt);
        $start_ts = strtotime($custom_start);
        $end_ts = strtotime($custom_end);
        $diff_days = ($end_ts - $start_ts) / DAY_IN_SECONDS;
        $compare_end = gmdate('Y-m-d', strtotime('-1 day', $start_ts));
        $compare_start = gmdate('Y-m-d', strtotime('-' . ($diff_days + 1) . ' days', $start_ts));
        $compare_dates = array('start' => $compare_start . ' 00:00:00', 'end' => $compare_end . ' 23:59:59');
    } else {
        $period_dates = dracodesk_get_period_dates($period);
        $compare_dates = dracodesk_get_compare_period_dates($period);
    }

    $refresh = $req->get_param('refresh');
    $cache_key = 'dracodesk_ostats_' . md5(implode('|', array(
        dracodesk_stats_cache_version(),
        (string) $period,
        (string) $period_dates['start'],
        (string) $period_dates['end'],
        is_array($compare_dates) ? (string) $compare_dates['start'] . '>' . (string) $compare_dates['end'] : 'none',
        (string) $top_limit,
        (string) $categories_limit,
    )));

    if (!$refresh) {
        $cached = get_transient($cache_key);
        if (is_array($cached)) {
            return new WP_REST_Response(array('success' => true, 'data' => $cached, 'cached' => true), 200);
        }
    }

    $data = null;
    if (dracodesk_wc_stats_lookup_available()) {
        $chart_dates = $period_dates;
        if (is_array($compare_dates) && !empty($compare_dates['start'])){
            $chart_dates['compare_start'] = $compare_dates['start'];
        }
        $data = dracodesk_wc_orders_stats_lookup($period, $chart_dates, $compare_dates, $top_limit, $categories_limit);
    }

    if (!is_array($data)) {
        $legacy = dracodesk_wc_orders_stats_legacy($req);
        $payload = ($legacy instanceof WP_REST_Response) ? $legacy->get_data() : null;
        if (is_array($payload) && isset($payload['data']) && is_array($payload['data'])){
            $data = $payload['data'];
        }
    }

    if (!is_array($data)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'stats_unavailable'), 500);
    }

    set_transient($cache_key, $data, 120);
    return new WP_REST_Response(array('success' => true, 'data' => $data), 200);
}


function dracodesk_wc_orders_stats_legacy(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    global $wpdb;
    
    // معالجة الفترة الزمنية
    $period = $req->get_param('period') ?: 'this_month';
    $custom_start = $req->get_param('start_date');
    $custom_end = $req->get_param('end_date');
    $top_limit_param = $req->get_param('top_limit');
    $top_limit = is_numeric($top_limit_param) ? (int) $top_limit_param : 5;
    $categories_limit_param = $req->get_param('categories_limit');
    $categories_limit = is_numeric($categories_limit_param) ? (int) $categories_limit_param : 5;
    // Backwards/alternate compatibility: frontend may send from/to
    if (!$custom_start) { $custom_start = $req->get_param('from'); }
    if (!$custom_end) { $custom_end = $req->get_param('to'); }
    
    // إذا كان هناك نطاق مخصص
    if ($period === 'custom' && $custom_start && $custom_end) {
        $custom_start_dt = $custom_start;
        $custom_end_dt = $custom_end;
        // Make custom range inclusive for the full end day
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $custom_start_dt)) {
            $custom_start_dt .= ' 00:00:00';
        }
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $custom_end_dt)) {
            $custom_end_dt .= ' 23:59:59';
        }

        $period_dates = array('start' => $custom_start_dt, 'end' => $custom_end_dt);
        // حساب فترة المقارنة
        $start_ts = strtotime($custom_start);
        $end_ts = strtotime($custom_end);
        $diff_days = ($end_ts - $start_ts) / (60 * 60 * 24);
        $compare_end = gmdate('Y-m-d', strtotime('-1 day', $start_ts));
        $compare_start = gmdate('Y-m-d', strtotime('-' . ($diff_days + 1) . ' days', $start_ts));
        $compare_dates = array('start' => $compare_start . ' 00:00:00', 'end' => $compare_end . ' 23:59:59');
    } else {
        $period_dates = dracodesk_get_period_dates($period);
        $compare_dates = dracodesk_get_compare_period_dates($period);
    }
    
    // إحصائيات عامة
    $total_orders = (int) $wpdb->get_var(
        $wpdb->prepare("SELECT COUNT(*) FROM %i 
         WHERE post_type IN ('shop_order', 'shop_order_placehold') 
         AND post_status NOT IN ('trash', 'auto-draft')", $wpdb->posts)
    );
    
    $today_orders = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM %i 
         WHERE post_type IN ('shop_order', 'shop_order_placehold') 
         AND post_status NOT IN ('trash', 'auto-draft')
         AND DATE(post_date) = %s", $wpdb->posts,
        gmdate('Y-m-d')
    ));
    
    // إحصائيات حسب الحالة
    $status_counts = array();
    $statuses = wc_get_order_statuses();
    foreach ($statuses as $status_key => $status_label) {
        $clean_status = str_replace('wc-', '', $status_key);
        $count = (int) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM %i 
             WHERE post_type IN ('shop_order', 'shop_order_placehold') 
             AND post_status = %s", $wpdb->posts,
            $status_key
        ));
        $status_counts[$clean_status] = array(
            'label' => $status_label,
            'count' => $count
        );
    }
    
    // إحصائيات حسب مراحل التتبع
    $stages = dracodesk_wc_get_tracking_stages();
    $stage_counts = array();
    foreach ($stages as $stage_key => $stage_data) {
        $count = (int) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM %i pm
             INNER JOIN %i p ON pm.post_id = p.ID
             WHERE p.post_type IN ('shop_order', 'shop_order_placehold')
             AND pm.meta_key = '_dracodesk_tracking_stage'
             AND pm.meta_value = %s", $wpdb->postmeta, $wpdb->posts,
            $stage_key
        ));
        $stage_counts[$stage_key] = array(
            'label' => $stage_data['label'],
            'color' => $stage_data['color'],
            'count' => $count
        );
    }
    
    // جلب الطلبات الناجحة للفترة المحددة
    $period_orders = wc_get_orders(array(
        'type'         => 'shop_order',
        'status'       => array('completed', 'processing'),
        'date_created' => $period_dates['start'] . '...' . $period_dates['end'],
        'limit'        => -1,
        'return'       => 'objects'
    ));
    
    // حساب الإحصائيات للفترة الحالية
    $total_sales = 0.0;
    $total_cost = 0.0;
    $total_tax = 0.0;
    $total_shipping = 0.0;
    $orders_count = count($period_orders);
    $has_cost_data = false;
    
    foreach ($period_orders as $order) {
        $total_sales += (float) $order->get_total();
        
        // حساب التكلفة
        $cost_data = dracodesk_get_order_total_cost($order);
        $total_cost += $cost_data['total_cost'];
        if ($cost_data['has_cost_data']) {
            $has_cost_data = true;
        }
        
        // الضرائب الصافية (بعد المرتجعات) — تتبع منطق WooCommerce القياسي
        $order_tax = (float) $order->get_total_tax();
        if (method_exists($order, 'get_total_tax_refunded')) {
            $order_tax -= (float) $order->get_total_tax_refunded();
        }
        $total_tax += $order_tax;
        
        // الشحن الصافي (بعد المرتجعات)
        $order_shipping = (float) $order->get_shipping_total();
        if (method_exists($order, 'get_total_shipping_refunded')) {
            $order_shipping -= (float) $order->get_total_shipping_refunded();
        }
        $total_shipping += $order_shipping;
    }
    
    // حساب صافي الربح ومتوسط الطلب
    // net_profit = total_sales - total_cost - total_shipping - total_tax
    // (total_sales يحتوي أصلاً على الشحن والضرائب، فنخصمها للحصول على الربح الحقيقي)
    $net_profit = $total_sales - $total_cost - $total_shipping - $total_tax;
    $aov = $orders_count > 0 ? round($total_sales / $orders_count, 2) : 0;
    
    // جلب الطلبات للفترة المقارنة
    $compare_sales = 0.0;
    $compare_orders_count = 0;
    $compare_profit = 0.0;
    $compare_aov = 0.0;
    
    if ($compare_dates) {
        $compare_orders = wc_get_orders(array(
            'type'         => 'shop_order',
            'status'       => array('completed', 'processing'),
            'date_created' => $compare_dates['start'] . '...' . $compare_dates['end'],
            'limit'        => -1,
            'return'       => 'objects'
        ));
        
        $compare_orders_count = count($compare_orders);
        $compare_cost = 0.0;
        $compare_tax = 0.0;
        $compare_shipping = 0.0;
        
        foreach ($compare_orders as $order) {
            $compare_sales += (float) $order->get_total();
            $cost_data = dracodesk_get_order_total_cost($order);
            $compare_cost += $cost_data['total_cost'];
            
            $order_tax = (float) $order->get_total_tax();
            if (method_exists($order, 'get_total_tax_refunded')) {
                $order_tax -= (float) $order->get_total_tax_refunded();
            }
            $compare_tax += $order_tax;
            
            $order_shipping = (float) $order->get_shipping_total();
            if (method_exists($order, 'get_total_shipping_refunded')) {
                $order_shipping -= (float) $order->get_total_shipping_refunded();
            }
            $compare_shipping += $order_shipping;
        }
        
        $compare_profit = $compare_sales - $compare_cost - $compare_shipping - $compare_tax;
        $compare_aov = $compare_orders_count > 0 ? round($compare_sales / $compare_orders_count, 2) : 0;
    }
    
    // حساب نسب التغيير
    $sales_growth = $compare_sales > 0 ? round((($total_sales - $compare_sales) / $compare_sales) * 100, 1) : 0;
    $orders_growth = $compare_orders_count > 0 ? round((($orders_count - $compare_orders_count) / $compare_orders_count) * 100, 1) : 0;
    $profit_growth = $compare_profit > 0 ? round((($net_profit - $compare_profit) / $compare_profit) * 100, 1) : 0;
    $aov_growth = $compare_aov > 0 ? round((($aov - $compare_aov) / $compare_aov) * 100, 1) : 0;
    
    // بيانات الرسم البياني
    $daily_sales = dracodesk_get_daily_sales_data($period, $period_dates, $compare_dates);

    // تحديد وضع التجميع للمبيعات (موحّد مع الولاء/العملاء) لتمكين الواجهة من تنسيق labels
    $sales_group_by_year = false;
    $sales_group_by_month = false;
    $sales_start_ts = strtotime($period_dates['start']);
    $sales_end_ts = strtotime($period_dates['end']);
    $sales_diff_days = ($sales_end_ts - $sales_start_ts) / (60 * 60 * 24);
    if ($period === 'today' || $period === 'yesterday' || ($period === 'custom' && $sales_diff_days <= 1)) {
        // hourly
    } elseif ($period === 'this_year') {
        $sales_group_by_month = true;
    } elseif ($period === 'all_time') {
        $now_ts = current_time('timestamp');
        $diff_months = ($now_ts - $sales_start_ts) / (30 * 24 * 60 * 60);
        if ($diff_months > 12) {
            $sales_group_by_year = true;
        } else {
            $sales_group_by_month = true;
        }
    } elseif ($period === 'custom') {
        if ($sales_diff_days > 365) {
            $sales_group_by_year = true;
        } elseif ($sales_diff_days > 60) {
            $sales_group_by_month = true;
        }
    }
    
    // أكثر 5 منتجات طلباً
    $product_sales = array();
    $successful_orders = $period_orders;
    
    foreach ($successful_orders as $order) {
        foreach ($order->get_items() as $item) {
            $product_id = $item->get_product_id();
            $variation_id = $item->get_variation_id();
            $qty = $item->get_quantity();
            $total = (float) $item->get_total();
            $name = $item->get_name();
            
            if (!isset($product_sales[$product_id])) {
                $product = wc_get_product($product_id);
                $name = '';
                $image = '';
                $category = '';
                $sku = '';
                if ($product) {
                    $name = $product->get_name();
                    $sku = $product->get_sku();
                    $image_id = $product->get_image_id();
                    if ($image_id) {
                        $image = wp_get_attachment_image_url($image_id, 'thumbnail');
                    }
                    $cats = wp_get_post_terms($product_id, 'product_cat', array('fields' => 'names'));
                    $category = !empty($cats) ? $cats[0] : '';
                }
                
                $product_sales[$product_id] = array(
                    'id'            => $product_id,
                    'name'          => $name,
                    'sku'           => $sku,
                    'category'      => $category,
                    'total_qty'     => 0,
                    'total_revenue' => 0,
                    'total_cost'    => 0.0,
                    'has_cost_data' => false,
                    'image'         => $image
                );
            }
            $product_sales[$product_id]['total_qty'] += $qty;
            $product_sales[$product_id]['total_revenue'] += $total;
            
            $unit_cost = dracodesk_get_product_cost($product_id, $variation_id);
            if ($unit_cost > 0) {
                $product_sales[$product_id]['has_cost_data'] = true;
            }
            $product_sales[$product_id]['total_cost'] += $unit_cost * $qty;
        }
    }
    
    foreach ($product_sales as $pid => $pdata) {
        $product_sales[$pid]['net_profit'] = round((float) $pdata['total_revenue'] - (float) $pdata['total_cost'], 2);
        $product_sales[$pid]['total_cost'] = round((float) $pdata['total_cost'], 2);
    }
    
    usort($product_sales, function($a, $b) {
        return $b['total_qty'] - $a['total_qty'];
    });
    $top_products = ($top_limit > 0) ? array_slice($product_sales, 0, $top_limit) : $product_sales;

    // أكثر الفئات مبيعاً
    //
    // قرار تسعير: هذا الجدول مجاني، مثله مثل أفضل المنتجات
    // تماماً — كلاهما تقرير عن الماضي، يبنيه من نفس استعلام الطلبات. وقد
    // نُقل إلى المدفوعة سابقاً لأسباب معمارية ثم أُعيد هنا بقرار المنتج:
    // فالمجاني يبقى صالحاً للحكم على المتجر («أي منتج وأي فئة يملك»)،
    // والمدفوع هو الرؤية والأتمتة: نمو العملاء وتنبيهات المخزون.
    $category_stats = array();
    foreach ($successful_orders as $order) {
        $cats_in_order = array();
        foreach ($order->get_items() as $item) {
            $product_id = $item->get_product_id();
            $qty = (int) $item->get_quantity();
            $total = (float) $item->get_total();
            if (!$product_id) { continue; }

            $terms = wp_get_post_terms($product_id, 'product_cat', array('fields' => 'all'));
            if (empty($terms) || !is_array($terms)) { continue; }
            $term = $terms[0];
            if (!$term || empty($term->term_id)) { continue; }

            $cat_id = (int) $term->term_id;
            if (!isset($category_stats[$cat_id])) {
                $category_stats[$cat_id] = array(
                    'id'          => $cat_id,
                    'name'        => $term->name,
                    'units_sold'  => 0,
                    'orders_count'=> 0,
                    'revenue'     => 0
                );
            }

            $category_stats[$cat_id]['units_sold'] += $qty;
            $category_stats[$cat_id]['revenue'] += $total;
            $cats_in_order[$cat_id] = true;
        }
        foreach (array_keys($cats_in_order) as $cat_id) {
            $category_stats[$cat_id]['orders_count'] += 1;
        }
    }

    $category_stats = array_values($category_stats);
    usort($category_stats, function($a, $b) {
        if ($b['revenue'] == $a['revenue']) {
            return $b['units_sold'] - $a['units_sold'];
        }
        return ($b['revenue'] > $a['revenue']) ? 1 : -1;
    });
    $top_categories = ($categories_limit > 0) ? array_slice($category_stats, 0, $categories_limit) : $category_stats;
    
    // أكثر 5 عملاء طلباً
    $customer_stats = array();
    $p = dracodesk_table_prefix();
    
    foreach ($successful_orders as $order) {
        $total = (float) $order->get_total();
        
        $dracodesk_customer_id = (int) $order->get_meta('_dracodesk_customer_id', true);
        $dracodesk_customer = null;
        
        if ($dracodesk_customer_id > 0) {
            $dracodesk_customer = $wpdb->get_row($wpdb->prepare(
                "SELECT id, name, email, phone, YEAR(registered_at) as registered_year, DATE(registered_at) as registered_date FROM %i WHERE id = %d", $p . 'customers',
                $dracodesk_customer_id
            ), ARRAY_A);
        }
        
        if (!$dracodesk_customer) {
            $billing_email = (is_object($order) && method_exists($order, 'get_billing_email')) ? $order->get_billing_email() : '';
            if ($billing_email) {
                $dracodesk_customer = $wpdb->get_row($wpdb->prepare(
                    "SELECT id, name, email, phone, YEAR(registered_at) as registered_year, DATE(registered_at) as registered_date FROM %i WHERE email = %s LIMIT 1", $p . 'customers',
                    $billing_email
                ), ARRAY_A);
            }
        }
        
        if (!$dracodesk_customer) {
            $billing_phone = (is_object($order) && method_exists($order, 'get_billing_phone')) ? $order->get_billing_phone() : '';
            if ($billing_phone) {
                $dracodesk_customer = $wpdb->get_row($wpdb->prepare(
                    "SELECT id, name, email, phone, YEAR(registered_at) as registered_year, DATE(registered_at) as registered_date FROM %i WHERE phone = %s LIMIT 1", $p . 'customers',
                    $billing_phone
                ), ARRAY_A);
            }
        }
        
        if ($dracodesk_customer) {
            $key = 'dracodesk_' . $dracodesk_customer['id'];
            
            if (!isset($customer_stats[$key])) {
                $avatar = null;
                $cid_for_avatar = (int) $dracodesk_customer['id'];
                $wp_uid_for_avatar = function_exists('dracodesk_wc_get_mirror_user_id') ? (int) dracodesk_wc_get_mirror_user_id($cid_for_avatar) : 0;
                if (function_exists('dracodesk_customer_get_avatar_url_for_customer')){
                    $avatar = dracodesk_customer_get_avatar_url_for_customer($cid_for_avatar, $wp_uid_for_avatar);
                } elseif ($wp_uid_for_avatar > 0) {
                    $meta_avatar = get_user_meta($wp_uid_for_avatar, 'dracodesk_avatar', true);
                    if (!empty($meta_avatar)) { $avatar = (string)$meta_avatar; }
                }

                $customer_stats[$key] = array(
                    'id'              => (int) $dracodesk_customer['id'],
                    'name'            => $dracodesk_customer['name'] ?: __('Customer', 'dracodesk'),
                    'avatar'          => $avatar,
                    'email'           => $dracodesk_customer['email'] ?: '',
                    'phone'           => $dracodesk_customer['phone'] ?: '',
                    'registered_year' => $dracodesk_customer['registered_year'] ? (int) $dracodesk_customer['registered_year'] : null,
                    'registered_date' => !empty($dracodesk_customer['registered_date']) ? $dracodesk_customer['registered_date'] : null,
                    'orders_count'    => 0,
                    'total_spent'     => 0
                );
            }
            $customer_stats[$key]['orders_count']++;
            $customer_stats[$key]['total_spent'] += $total;
        }
    }
    
    usort($customer_stats, function($a, $b) {
        return $b['total_spent'] - $a['total_spent'];
    });
    $top_customers = ($top_limit > 0) ? array_slice($customer_stats, 0, $top_limit) : $customer_stats;
    
    // نسبة الطلبات المكتملة
    $completed_orders = wc_get_orders(array(
        'type'   => 'shop_order',
        'status' => 'completed',
        'limit'  => -1,
        'return' => 'ids'
    ));
    $completed = count($completed_orders);
    
    $cancelled_orders = wc_get_orders(array(
        'type'   => 'shop_order',
        'status' => 'cancelled',
        'limit'  => -1,
        'return' => 'ids'
    ));
    $cancelled = count($cancelled_orders);
    
    $total_for_ratio = $completed + $cancelled;
    $completion_ratio = $total_for_ratio > 0 ? round(($completed / $total_for_ratio) * 100, 1) : 0;
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => array(
            'total_orders'     => $total_orders,
            'today_orders'     => $today_orders,
            'period_orders'    => $orders_count,
            'total_sales'      => round($total_sales, 2),
            'net_profit'       => round($net_profit, 2),
            'aov'              => $aov,
            'has_cost_data'    => $has_cost_data,
            'sales_growth'     => $sales_growth,
            'orders_growth'    => $orders_growth,
            'profit_growth'    => $profit_growth,
            'aov_growth'       => $aov_growth,
            'currency_symbol'  => html_entity_decode(get_woocommerce_currency_symbol()),
            'currency_code'    => function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : '',
            'status_counts'    => $status_counts,
            'stage_counts'     => $stage_counts,
            'daily_sales'      => $daily_sales,
            'group_by_year'    => $sales_group_by_year,
            'group_by_month'   => $sales_group_by_month,
            'chart_interval'   => $sales_group_by_year ? 'yearly' : ($sales_group_by_month ? 'monthly' : 'daily'),
            'top_products'     => $top_products ?: array(),
            'top_customers'    => $top_customers ?: array(),
            'top_categories'   => $top_categories ?: array(),
            'completion_ratio' => $completion_ratio,
            'completed_count'  => $completed,
            'cancelled_count'  => $cancelled
        )
    ), 200);
}

/**
 * الحصول على أقدم نشاط تجاري فعلي في المتجر (نقطة الصفر الموحّدة لكل الرسوم).
 * يُرجِع أقدم تاريخ بين: تاريخ أول طلب (completed/processing) أو تاريخ أول عميل مسجّل في DracoDesk.
 * أيهما أقدم يكون نقطة الصفر. يُرجِع null إذا لم يوجد أي نشاط.
 *
 * تحسينات الأداء:
 * - Memoization: متغير static يمنع تكرار الاستعلامات في نفس تحميل الصفحة.
 * - Transients API: تخزين الناتج في الكاش مع TTL ديناميكي:
 *   • null (متجر جديد): HOUR_IN_SECONDS (تحقق متكرر لاكتشاف أول نشاط).
 *   • قيمة فعليّة: MONTH_IN_SECONDS (القيمة شبه ثابتة تاريخياً).
 * - الإبطال الذكي عبر خطافات منفصلة (woocommerce_new_order و dracodesk_customer_created):
 *   يُمحو الكاش فقط لو كان الطلب/العميل الجديد أقدم من القيمة المخزّنة، أو لو كانت القيمة null.
 *
 * @param bool $force_refresh تجاوز الكاش (للاستخدام الداخلي/الاختبار).
 * @return string|null تاريخ بصيغة Y-m-d أو null.
 */
function dracodesk_get_global_first_activity_date($force_refresh = false) {
    // Memoization: منع تكرار الاستعلامات في نفس تحميل الصفحة (يُحل مشكلة الاستدعاءات الـ3 المتكررة).
    static $memo = null;
    static $memo_resolved = false;
    if ($memo_resolved && !$force_refresh) {
        return $memo;
    }

    $transient_key = 'dracodesk_global_first_activity';

    if (!$force_refresh) {
        $cached = get_transient($transient_key);
        if ($cached !== false) {
            // القيمة المخزّنة: قد تكون '0' (تعني null) أو تاريخ Y-m-d.
            $resolved = ($cached === '0') ? null : (string) $cached;
            $memo = $resolved;
            $memo_resolved = true;
            return $resolved;
        }
    }

    $earliest = null;

    // أول عميل مسجّل في DracoDesk
    global $wpdb;
    $p = dracodesk_table_prefix();
    $first_customer_date = $wpdb->get_var($wpdb->prepare("SELECT MIN(registered_at) FROM %i WHERE registered_at IS NOT NULL", $p . 'customers'));
    if ($first_customer_date) {
        $candidate = gmdate('Y-m-d', strtotime($first_customer_date));
        if ($earliest === null || strcmp($candidate, $earliest) < 0) {
            $earliest = $candidate;
        }
    }

    // أول طلب WooCommerce (completed/processing) — متاح فقط لو WooCommerce نشط
    if (function_exists('dracodesk_wc_is_active') && dracodesk_wc_is_active() && function_exists('wc_get_orders')) {
        $first_order = wc_get_orders(array(
            'type'    => 'shop_order',
            'status'  => array('completed', 'processing'),
            'limit'   => 1,
            'orderby' => 'date',
            'order'   => 'ASC',
            'return'  => 'objects'
        ));
        if (!empty($first_order)) {
            $first_order_date = $first_order[0]->get_date_created();
            if ($first_order_date) {
                $candidate = gmdate('Y-m-d', $first_order_date->getTimestamp());
                if ($earliest === null || strcmp($candidate, $earliest) < 0) {
                    $earliest = $candidate;
                }
            }
        }
    }

    // TTL ديناميكي: null → ساعة (اكتشاف أول نشاط سريعاً)، قيمة → شهر (شبه ثابتة).
    $ttl = ($earliest === null) ? HOUR_IN_SECONDS : MONTH_IN_SECONDS;
    // تخزين null كـ '0' لتمييزه عن false القادم من get_transient عند غياب القيمة.
    set_transient($transient_key, ($earliest === null ? '0' : $earliest), $ttl);

    $memo = $earliest;
    $memo_resolved = true;
    return $earliest;
}

/**
 * إبطال ذكي للكاش عند إنشاء طلب جديد في WooCommerce.
 * يُمحو الـ Transient فقط لو كان الطلب الجديد أقدم من القيمة المخزّنة، أو لو كانت القيمة null.
 * هذا يمنع الإبطال المتكرر غير المبرر (50 طلب/يوم لا يُمحو الكاش لأن الطلبات الجديدة أحدث).
 *
 * @param int $order_id معرّف الطلب الجديد.
 */
function dracodesk_wc_maybe_invalidate_first_activity_on_new_order($order_id) {
    $order = function_exists('wc_get_order') ? wc_get_order($order_id) : null;
    if (!$order) {
        return;
    }
    $order_date = $order->get_date_created();
    if (!$order_date) {
        return;
    }
    $order_date_str = gmdate('Y-m-d', $order_date->getTimestamp());

    $transient_key = 'dracodesk_global_first_activity';
    $cached = get_transient($transient_key);

    // لو لا يوجد كاش بعد، أو الكاش null (متجر جديد): أول طلب يُحدّث نقطة الصفر.
    if ($cached === false || $cached === '0') {
        delete_transient($transient_key);
        return;
    }

    // لو الطلب الجديد أقدم من القيمة المخزّنة (سيناريو نادر: استيراد بيانات قديمة).
    if (strcmp($order_date_str, (string) $cached) < 0) {
        delete_transient($transient_key);
    }
    // لو أحدث أو مساوٍ: لا نفعل شيئاً (القيمة لم تتغيّر).
}

/**
 * إبطال ذكي للكاش عند تسجيل عميل جديد في DracoDesk.
 * يُمحو الـ Transient فقط لو كان العميل الجديد أقدم من القيمة المخزّنة، أو لو كانت القيمة null.
 * هذا يغطّي سيناريو استيراد عملاء قدامى عبر CSV Importer (تاريخ قديم).
 * العملاء الجدد العاديون (registered_at = الآن) أحدث دائماً → لا يُبطل الكاش.
 *
 * @param int $customer_id معرّف العميل الجديد.
 */
function dracodesk_maybe_invalidate_first_activity_on_customer_created($customer_id) {
    $customer_id = (int) $customer_id;
    if ($customer_id <= 0) {
        return;
    }

    $transient_key = 'dracodesk_global_first_activity';
    $cached = get_transient($transient_key);

    // لو لا يوجد كاش أو المتجر جديد (null): أول عميل يُحدّث نقطة الصفر.
    if ($cached === false || $cached === '0') {
        delete_transient($transient_key);
        return;
    }

    // اقرأ تاريخ العميل الجديد من قاعدة البيانات (يدعم CSV Importer الذي يُسجّل تواريخ قديمة).
    global $wpdb;
    $p = dracodesk_table_prefix();
    $registered_at = $wpdb->get_var($wpdb->prepare("SELECT registered_at FROM %i WHERE id = %d LIMIT 1", $p . 'customers', $customer_id));
    if (!$registered_at) {
        return;
    }
    $customer_date_str = gmdate('Y-m-d', strtotime($registered_at));

    // لو العميل الجديد أقدم من القيمة المخزّنة (سيناريو استيراد بيانات قديمة).
    if (strcmp($customer_date_str, (string) $cached) < 0) {
        delete_transient($transient_key);
    }
    // لو أحدث أو مساوٍ: لا نفعل شيئاً (القيمة لم تتغيّر).
}

// تسجيل خطافات الإبطال الذكي
add_action('woocommerce_new_order', 'dracodesk_wc_maybe_invalidate_first_activity_on_new_order', 100, 1);
add_action('dracodesk_customer_created', 'dracodesk_maybe_invalidate_first_activity_on_customer_created', 10, 1);

/**
 * الحصول على تواريخ الفترة الزمنية
 */
function dracodesk_get_period_dates($period) {
    $now = current_time('timestamp');
    $today = gmdate('Y-m-d', $now);
    
    switch ($period) {
        case 'today':
            return array('start' => $today, 'end' => $today);
        case 'yesterday':
            $yesterday = gmdate('Y-m-d', strtotime('-1 day', $now));
            return array('start' => $yesterday, 'end' => $yesterday);
        case 'last_7_days':
            return array('start' => gmdate('Y-m-d', strtotime('-6 days', $now)), 'end' => $today);
        case 'this_month':
            return array('start' => gmdate('Y-m-01', $now), 'end' => $today);
        case 'last_month':
            $first_day_last_month = gmdate('Y-m-01', strtotime('first day of last month', $now));
            $last_day_last_month = gmdate('Y-m-t', strtotime('last month', $now));
            return array('start' => $first_day_last_month, 'end' => $last_day_last_month);
        case 'this_year':
            return array('start' => gmdate('Y-01-01', $now), 'end' => $today);
        case 'all_time':
            $start_date = dracodesk_get_global_first_activity_date();
            if ($start_date !== null) {
                return array('start' => $start_date, 'end' => $today);
            }
            return array('start' => gmdate('Y-m-d', strtotime('-11 months', $now)), 'end' => $today);
        default:
            return array('start' => '2000-01-01', 'end' => $today);
    }
}

/**
 * الحصول على تواريخ فترة المقارنة
 */
function dracodesk_get_compare_period_dates($period) {
    $now = current_time('timestamp');
    
    switch ($period) {
        case 'today':
            $yesterday = gmdate('Y-m-d', strtotime('-1 day', $now));
            return array('start' => $yesterday, 'end' => $yesterday);
        case 'yesterday':
            $day_before = gmdate('Y-m-d', strtotime('-2 days', $now));
            return array('start' => $day_before, 'end' => $day_before);
        case 'last_7_days':
            return array(
                'start' => gmdate('Y-m-d', strtotime('-13 days', $now)),
                'end'   => gmdate('Y-m-d', strtotime('-7 days', $now))
            );
        case 'this_month':
            $first_day_last_month = gmdate('Y-m-01', strtotime('first day of last month', $now));
            $same_day_last_month = gmdate('Y-m-d', strtotime('-1 month', $now));
            return array('start' => $first_day_last_month, 'end' => $same_day_last_month);
        case 'last_month':
            $first_day_2_months_ago = gmdate('Y-m-01', strtotime('first day of -2 months', $now));
            $last_day_2_months_ago = gmdate('Y-m-t', strtotime('-2 months', $now));
            return array('start' => $first_day_2_months_ago, 'end' => $last_day_2_months_ago);
        case 'this_year':
            $last_year_start = gmdate('Y-01-01', strtotime('-1 year', $now));
            $same_day_last_year = gmdate('Y-m-d', strtotime('-1 year', $now));
            return array('start' => $last_year_start, 'end' => $same_day_last_year);
        case 'all_time':
        default:
            return null;
    }
}

/**
 * الحصول على بيانات المبيعات للرسم البياني
 */
function dracodesk_get_daily_sales_data($period, $period_dates, $compare_dates) {
    $data = array();
    
    $start = strtotime($period_dates['start']);
    $end = strtotime($period_dates['end']);
    
    $current_orders = wc_get_orders(array(
        'type'         => 'shop_order',
        'status'       => array('completed', 'processing'),
        'date_created' => $period_dates['start'] . '...' . $period_dates['end'],
        'limit'        => -1,
        'return'       => 'objects'
    ));
    
    $chart_mode = 'daily';
    $diff_days = ($end - $start) / (60 * 60 * 24);
    
    if ($period === 'today' || $period === 'yesterday') {
        $chart_mode = 'hourly';
    } elseif ($period === 'custom') {
        if ($diff_days <= 1) {
            $chart_mode = 'hourly';
        } elseif ($diff_days <= 60) {
            $chart_mode = 'daily';
        } elseif ($diff_days <= 365) {
            $chart_mode = 'monthly';
        } else {
            $chart_mode = 'yearly';
        }
    } elseif ($period === 'this_year') {
        $chart_mode = 'monthly';
    } elseif ($period === 'all_time') {
        $global_first = dracodesk_get_global_first_activity_date();
        if ($global_first !== null) {
            $first_order_timestamp = strtotime($global_first);
            $now = current_time('timestamp');
            $diff_months = ($now - $first_order_timestamp) / (30 * 24 * 60 * 60);
            
            if ($diff_months > 12) {
                $chart_mode = 'yearly';
            } else {
                $chart_mode = 'monthly';
            }
            
            $start = $first_order_timestamp;
        } else {
            $chart_mode = 'monthly';
        }
    }
    
    if ($chart_mode === 'hourly') {
        for ($h = 0; $h < 24; $h++) {
            $hour_label = sprintf('%02d:00', $h);
            $data[] = array(
                'name'          => $hour_label,
                'date'          => gmdate('Y-m-d', $start),
                'current'       => 0,
                'previous'      => 0,
                'orders_count'  => 0,
                'profit'        => 0
            );
        }
        
        foreach ($current_orders as $order) {
            $hour = (int) $order->get_date_created()->format('G');
            $order_total = (float) $order->get_total();
            $data[$hour]['current'] += $order_total;
            $data[$hour]['orders_count'] += 1;
            
            $cost_data = dracodesk_get_order_total_cost($order);
            // صافي الربح = المبيعات - التكلفة - الشحن - الضرائب (متطابق مع كرت KPI)
            $order_shipping = (float) $order->get_shipping_total();
            if (method_exists($order, 'get_total_shipping_refunded')) {
                $order_shipping -= (float) $order->get_total_shipping_refunded();
            }
            $order_tax = (float) $order->get_total_tax();
            if (method_exists($order, 'get_total_tax_refunded')) {
                $order_tax -= (float) $order->get_total_tax_refunded();
            }
            $data[$hour]['profit'] += ($order_total - $cost_data['total_cost'] - $order_shipping - $order_tax);
        }
        
        if ($compare_dates) {
            $compare_orders_hourly = wc_get_orders(array(
                'type'         => 'shop_order',
                'status'       => array('completed', 'processing'),
                'date_created' => $compare_dates['start'] . '...' . $compare_dates['end'],
                'limit'        => -1,
                'return'       => 'objects'
            ));
            foreach ($compare_orders_hourly as $order) {
                $hour = (int) $order->get_date_created()->format('G');
                $data[$hour]['previous'] += (float) $order->get_total();
            }
        }
    } elseif ($chart_mode === 'monthly') {
        $monthly_data = array();
        
        foreach ($current_orders as $order) {
            $month_key = $order->get_date_created()->format('Y-m');
            $order_total = (float) $order->get_total();
            
            if (!isset($monthly_data[$month_key])) {
                $monthly_data[$month_key] = array('sales' => 0, 'orders' => 0, 'profit' => 0);
            }
            $monthly_data[$month_key]['sales'] += $order_total;
            $monthly_data[$month_key]['orders'] += 1;
            
            $cost_data = dracodesk_get_order_total_cost($order);
            // صافي الربح = المبيعات - التكلفة - الشحن - الضرائب (متطابق مع كرت KPI)
            $order_shipping = (float) $order->get_shipping_total();
            if (method_exists($order, 'get_total_shipping_refunded')) {
                $order_shipping -= (float) $order->get_total_shipping_refunded();
            }
            $order_tax = (float) $order->get_total_tax();
            if (method_exists($order, 'get_total_tax_refunded')) {
                $order_tax -= (float) $order->get_total_tax_refunded();
            }
            $monthly_data[$month_key]['profit'] += ($order_total - $cost_data['total_cost'] - $order_shipping - $order_tax);
        }
        
        $current_month = gmdate('Y-m', $start);
        $end_month = gmdate('Y-m', $end);
        
        while ($current_month <= $end_month) {
            $month_label = date_i18n('F Y', strtotime($current_month . '-01'));
            
            $data[] = array(
                'name'          => $month_label,
                'date'          => $current_month . '-01',
                'current'       => isset($monthly_data[$current_month]) ? round($monthly_data[$current_month]['sales'], 2) : 0,
                'previous'      => 0,
                'orders_count'  => isset($monthly_data[$current_month]) ? $monthly_data[$current_month]['orders'] : 0,
                'profit'        => isset($monthly_data[$current_month]) ? round($monthly_data[$current_month]['profit'], 2) : 0
            );
            
            $current_month = gmdate('Y-m', strtotime($current_month . '-01 +1 month'));
        }
    } elseif ($chart_mode === 'yearly') {
        $yearly_data = array();
        
        foreach ($current_orders as $order) {
            $year_key = $order->get_date_created()->format('Y');
            $order_total = (float) $order->get_total();
            
            if (!isset($yearly_data[$year_key])) {
                $yearly_data[$year_key] = array('sales' => 0, 'orders' => 0, 'profit' => 0);
            }
            $yearly_data[$year_key]['sales'] += $order_total;
            $yearly_data[$year_key]['orders'] += 1;
            
            $cost_data = dracodesk_get_order_total_cost($order);
            // صافي الربح = المبيعات - التكلفة - الشحن - الضرائب (متطابق مع كرت KPI)
            $order_shipping = (float) $order->get_shipping_total();
            if (method_exists($order, 'get_total_shipping_refunded')) {
                $order_shipping -= (float) $order->get_total_shipping_refunded();
            }
            $order_tax = (float) $order->get_total_tax();
            if (method_exists($order, 'get_total_tax_refunded')) {
                $order_tax -= (float) $order->get_total_tax_refunded();
            }
            $yearly_data[$year_key]['profit'] += ($order_total - $cost_data['total_cost'] - $order_shipping - $order_tax);
        }
        
        $start_year = (int) gmdate('Y', $start);
        $end_year = (int) gmdate('Y', $end);
        
        for ($year = $start_year; $year <= $end_year; $year++) {
            $year_str = (string) $year;
            $data[] = array(
                'name'          => $year_str,
                'date'          => $year_str . '-01-01',
                'current'       => isset($yearly_data[$year_str]) ? round($yearly_data[$year_str]['sales'], 2) : 0,
                'previous'      => 0,
                'orders_count'  => isset($yearly_data[$year_str]) ? $yearly_data[$year_str]['orders'] : 0,
                'profit'        => isset($yearly_data[$year_str]) ? round($yearly_data[$year_str]['profit'], 2) : 0
            );
        }
    } else {
        $daily_data = array();
        foreach ($current_orders as $order) {
            $date_key = $order->get_date_created()->format('Y-m-d');
            $order_total = (float) $order->get_total();
            
            if (!isset($daily_data[$date_key])) {
                $daily_data[$date_key] = array('sales' => 0, 'orders' => 0, 'profit' => 0);
            }
            $daily_data[$date_key]['sales'] += $order_total;
            $daily_data[$date_key]['orders'] += 1;
            
            $cost_data = dracodesk_get_order_total_cost($order);
            // صافي الربح = المبيعات - التكلفة - الشحن - الضرائب (متطابق مع كرت KPI)
            $order_shipping = (float) $order->get_shipping_total();
            if (method_exists($order, 'get_total_shipping_refunded')) {
                $order_shipping -= (float) $order->get_total_shipping_refunded();
            }
            $order_tax = (float) $order->get_total_tax();
            if (method_exists($order, 'get_total_tax_refunded')) {
                $order_tax -= (float) $order->get_total_tax_refunded();
            }
            $daily_data[$date_key]['profit'] += ($order_total - $cost_data['total_cost'] - $order_shipping - $order_tax);
        }
        
        $compare_sales = array();
        if ($compare_dates) {
            $compare_orders = wc_get_orders(array(
                'type'         => 'shop_order',
                'status'       => array('completed', 'processing'),
                'date_created' => $compare_dates['start'] . '...' . $compare_dates['end'],
                'limit'        => -1,
                'return'       => 'objects'
            ));
            
            foreach ($compare_orders as $order) {
                $date_key = $order->get_date_created()->format('Y-m-d');
                if (!isset($compare_sales[$date_key])) {
                    $compare_sales[$date_key] = 0;
                }
                $compare_sales[$date_key] += (float) $order->get_total();
            }
        }
        
        $current_date = $start;
        $compare_start = $compare_dates ? strtotime($compare_dates['start']) : null;
        $day_index = 0;
        
        while ($current_date <= $end) {
            $date_str = gmdate('Y-m-d', $current_date);
            $day_num = gmdate('j', $current_date);
            
            $current_value = isset($daily_data[$date_str]) ? round($daily_data[$date_str]['sales'], 2) : 0;
            $orders_count = isset($daily_data[$date_str]) ? $daily_data[$date_str]['orders'] : 0;
            $profit = isset($daily_data[$date_str]) ? round($daily_data[$date_str]['profit'], 2) : 0;
            
            $previous_value = 0;
            if ($compare_start) {
                $compare_date_str = gmdate('Y-m-d', strtotime("+{$day_index} days", $compare_start));
                $previous_value = isset($compare_sales[$compare_date_str]) ? round($compare_sales[$compare_date_str], 2) : 0;
            }
            
            $data[] = array(
                'name'          => $day_num,
                'date'          => $date_str,
                'current'       => $current_value,
                'previous'      => $previous_value,
                'orders_count'  => $orders_count,
                'profit'        => $profit
            );
            
            $current_date = strtotime('+1 day', $current_date);
            $day_index++;
        }
    }
    
    return $data;
}

/**
 * الحصول على مراحل التتبع
 */
function dracodesk_wc_api_get_tracking_stages(WP_REST_Request $req) {
    $stages = dracodesk_wc_get_tracking_stages();
    
    $stages_array = array();
    foreach ($stages as $key => $data) {
        $stages_array[] = array(
            'key'   => $key,
            'label' => $data['label'],
            'color' => $data['color'],
            'icon'  => $data['icon']
        );
    }
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => $stages_array
    ), 200);
}

/**
 * ========================================
 * مسارات العميل
 * ========================================
 */

/**
 * الحصول على طلبات العميل
 */
function dracodesk_wc_api_customer_get_orders(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $customer_id = 0;
    $uid = get_current_user_id();
    if ($uid) {
        $customer_id = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
    }
    if (!$customer_id && function_exists('dracodesk_req_customer_id')) {
        $customer_id = (int) dracodesk_req_customer_id();
    }
    if (!$customer_id) {
        return new WP_REST_Response(array('success' => false, 'error' => 'unauthorized'), 401);
    }
    
    $page = max(1, (int) $req->get_param('page'));
    $per_page = (int) $req->get_param('per_page') ?: 10;
    if ($per_page < 1) { $per_page = 10; }
    if ($per_page > 100) { $per_page = 100; }
    $status = $req->get_param('status');
    
    $args = array(
        'limit'  => $per_page,
        'offset' => ($page - 1) * $per_page
    );
    
    if ($status && $status !== 'all') {
        $args['status'] = $status;
    }
    
    $orders = dracodesk_wc_get_customer_orders($customer_id, $args);
    
    // Prime products, thumbnails and the customer row for the whole page. The
    // renderer used to resolve each of them one order/line at a time (N+1).
    if (is_array($orders) && !empty($orders) && function_exists('dracodesk_wc_prime_orders_context')) {
        dracodesk_wc_prime_orders_context($orders);
    }

    $orders_data = array();
    foreach ($orders as $order) {
        $order_data = dracodesk_wc_order_to_array($order);
        unset($order_data['is_new']);
        $orders_data[] = $order_data;
    }
    
    // Count in SQL through paginate instead of loading every matching id with
    // `limit => -1`. The ORDER BY/OFFSET are irrelevant for a count, so they are
    // cleared before the query runs.
    $mirror_user_id = function_exists('dracodesk_wc_get_mirror_user_id') ? dracodesk_wc_get_mirror_user_id($customer_id) : 0;
    $total = 0;
    if ($mirror_user_id) {
        $count_args = array(
            'customer_id' => $mirror_user_id,
            'type'        => 'shop_order',
            'orderby'     => 'date',
            'order'       => 'DESC',
            'return'      => 'objects',
            'limit'       => 1,
            'offset'      => 0,
            'paginate'    => true,
        );
        if ($status && $status !== 'all') {
            $count_args['status'] = $status;
        }
        $count_query = new WC_Order_Query($count_args);
        $count_result = $count_query->get_orders();
        $total = (is_object($count_result) && isset($count_result->total)) ? (int) $count_result->total : 0;
    }
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => array(
            'orders' => $orders_data,
            'total'  => $total,
            'pages'  => (int) ceil(max(1, $total) / $per_page),
            'page'   => $page
        )
    ), 200);
}

/**
 * الحصول على تفاصيل طلب للعميل
 */
function dracodesk_wc_api_customer_get_order(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $customer_id = 0;
    $uid = get_current_user_id();
    if ($uid) {
        $customer_id = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
    }
    if (!$customer_id && function_exists('dracodesk_req_customer_id')) {
        $customer_id = (int) dracodesk_req_customer_id();
    }
    if (!$customer_id) {
        return new WP_REST_Response(array('success' => false, 'error' => 'unauthorized'), 401);
    }
    
    $order_id = (int) $req->get_param('id');
    $order = wc_get_order($order_id);
    
    if (!$order) {
        return new WP_REST_Response(array('success' => false, 'error' => 'order_not_found'), 404);
    }
    
    $order_customer_id = $order->get_meta('_dracodesk_customer_id', true);
    if ((int) $order_customer_id !== $customer_id) {
        return new WP_REST_Response(array('success' => false, 'error' => 'access_denied'), 403);
    }
    
    $order_data = dracodesk_wc_order_to_array($order);
    unset($order_data['is_new']);
    
    return new WP_REST_Response(array(
        'success' => true,
        'data'    => $order_data
    ), 200);
}

/**
 * تحديث كمية المخزون للمنتج
 */
function dracodesk_wc_api_update_stock(WP_REST_Request $req) {
    if (!dracodesk_wc_is_active()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'woocommerce_not_active'), 400);
    }
    
    $body = $req->get_json_params();
    $product_id = isset($body['product_id']) ? (int) $body['product_id'] : 0;
    $quantity = isset($body['quantity']) ? (int) $body['quantity'] : 0;
    
    if (!$product_id || $quantity < 1) {
        return new WP_REST_Response(array('success' => false, 'error' => 'invalid_parameters'), 400);
    }
    
    $product = wc_get_product($product_id);
    
    if (!$product) {
        return new WP_REST_Response(array('success' => false, 'error' => 'product_not_found'), 404);
    }
    
    // التحقق من أن المنتج يدير المخزون
    if (!$product->managing_stock()) {
        return new WP_REST_Response(array('success' => false, 'error' => 'product_not_managing_stock'), 400);
    }
    
    // الحصول على الكمية الحالية
    $current_stock = (int) $product->get_stock_quantity();
    $new_stock = $current_stock + $quantity;
    
    // تحديث الكمية
    $product->set_stock_quantity($new_stock);
    $product->save();
    
    return new WP_REST_Response(array(
        'success'       => true,
        'data'          => array(
            'product_id'    => $product_id,
            'old_stock'     => $current_stock,
            'added'         => $quantity,
            'new_stock'     => $new_stock
        )
    ), 200);
}
