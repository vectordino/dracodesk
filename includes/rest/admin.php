<?php
if (!defined('ABSPATH')) { exit; }

/**
 * SQL subquery matching customer rows that belong to a privileged WP account.
 *
 * The Customers tab, its count and the overview/trends use this to hide
 * administrator / shop_manager / dracodesk_staff rows. It is a subquery so the
 * caller can wrap it in `NOT EXISTS (...)`; it deliberately contains no `%`
 * placeholders, so it can be embedded in an already prepared query.
 *
 * @param string $usermeta     Usually $wpdb->usermeta.
 * @param string $user_column  `um.user_id` (joined meta) or `c.wp_user_id`.
 * @return string
 */
function dracodesk_admin_privileged_customer_exclusion($usermeta, $user_column = 'um.user_id'){
  global $wpdb;
  $roles = array('administrator','shop_manager','dracodesk_staff');
  if (function_exists('apply_filters')){
    $roles = (array) apply_filters('dracodesk_privileged_role_names', $roles);
  }
  $locs = array();
  foreach ($roles as $role){
    $role = trim((string)$role);
    if ($role === '') continue;
    $locs[] = "LOCATE(" . $wpdb->prepare('%s', '"' . $role . '"') . ", priv.meta_value) > 0";
  }
  if (empty($locs)) return '';
  $cap_key = $wpdb->get_blog_prefix() . 'capabilities';
  $cap_sql = $wpdb->prepare('%s', $cap_key);
  $column = preg_match('/^[a-zA-Z0-9_.]+$/', (string)$user_column) ? (string)$user_column : 'um.user_id';
  return "SELECT 1 FROM " . $usermeta . " priv WHERE priv.user_id=" . $column . " AND priv.meta_key=" . $cap_sql . " AND (" . implode(' OR ', $locs) . ")";
}

/**
 * IDs of WP users that must never be listed as customers (admin/shop manager/staff).
 *
 * The Customers list used to resolve this with a correlated NOT EXISTS per row.
 * Roles rarely change and there are only a handful of privileged accounts, so we
 * resolve the set once per request and reuse it as a small `NOT IN (...)` list.
 *
 * @return int[]
 */
function dracodesk_admin_privileged_user_ids(){
  static $ids = null;
  if (is_array($ids)) { return $ids; }
  $cache_key = 'dracodesk_priv_uids_' . (function_exists('get_current_blog_id') ? (int) get_current_blog_id() : 0);
  $cached = get_transient($cache_key);
  if (is_array($cached)) {
    $ids = array_map('intval', $cached);
    return $ids;
  }
  global $wpdb;
  $roles = array('administrator','shop_manager','dracodesk_staff');
  if (function_exists('apply_filters')){
    $roles = (array) apply_filters('dracodesk_privileged_role_names', $roles);
  }
  $locs = array();
  $args = array($wpdb->get_blog_prefix() . 'capabilities');
  foreach ($roles as $role){
    $role = trim((string) $role);
    if ($role === '') { continue; }
    $locs[] = 'LOCATE(%s, priv.meta_value) > 0';
    $args[] = '"' . $role . '"';
  }
  $ids = array();
  if (empty($locs)) { return $ids; }
  $sql = "SELECT DISTINCT priv.user_id FROM {$wpdb->usermeta} priv WHERE priv.meta_key = %s AND (" . implode(' OR ', $locs) . ")";
  // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Fixed SQL skeleton; table name comes from $wpdb and every value is passed through prepare().
  $found = $wpdb->get_col($wpdb->prepare($sql, $args));
  foreach ((array) $found as $found_id){
    $found_id = (int) $found_id;
    if ($found_id > 0) { $ids[] = $found_id; }
  }
  // Role changes are rare and every relevant path busts this transient
  // (set/add/remove_user_role, deleted_user). A 5-minute TTL made the first
  // admin request after each expiry pay for a full usermeta scan again.
  set_transient($cache_key, $ids, HOUR_IN_SECONDS);
  return $ids;
}

/**
 * Drop the privileged-user-id cache when a role changes.
 */
function dracodesk_admin_privileged_user_ids_bust(){
  if (function_exists('get_current_blog_id')){
    delete_transient('dracodesk_priv_uids_' . (int) get_current_blog_id());
  }
}
add_action('set_user_role', 'dracodesk_admin_privileged_user_ids_bust');
add_action('add_user_role', 'dracodesk_admin_privileged_user_ids_bust');
add_action('remove_user_role', 'dracodesk_admin_privileged_user_ids_bust');
add_action('deleted_user', 'dracodesk_admin_privileged_user_ids_bust');

/**
 * Cached schema flags for the DracoDesk customers table.
 *
 * `SHOW COLUMNS` used to run twice on every Customers page load. The columns
 * only change when the plugin DB version changes, so the answer is cached in an
 * autoloaded option and invalidated by DRACODESK_DB_VERSION.
 *
 * @return array<string,bool>
 */
function dracodesk_admin_customers_schema(){
  static $schema = null;
  if (is_array($schema)) { return $schema; }
  global $wpdb;
  $p = dracodesk_table_prefix();
  $version = defined('DRACODESK_DB_VERSION') ? (string) DRACODESK_DB_VERSION : '';
  $cached = get_option('dracodesk_customers_schema');
  if (is_array($cached) && isset($cached['v'], $cached['columns']) && is_array($cached['columns']) && (string) $cached['v'] === $version){
    $schema = $cached['columns'];
    return $schema;
  }
  $columns = $wpdb->get_col($wpdb->prepare("SHOW COLUMNS FROM %i", $p . 'customers'));
  $columns = is_array($columns) ? $columns : array();
  $schema = array(
    'name'                  => in_array('name', $columns, true),
    'registration_ip'       => in_array('registration_ip', $columns, true),
    'deletion_scheduled_at' => in_array('deletion_scheduled_at', $columns, true),
    'wp_user_id'            => in_array('wp_user_id', $columns, true),
  );
  update_option('dracodesk_customers_schema', array('v' => $version, 'columns' => $schema), true);
  return $schema;
}

if (!function_exists('dracodesk_coupon_create')){
  $dracodesk_coupon_manager_path = dirname(__FILE__) . '/../coupons/manager.php';
  if (file_exists($dracodesk_coupon_manager_path)){
    require_once $dracodesk_coupon_manager_path;
  }
}

/**
 * Check if current user can access admin API
 * Allows admins (manage_options) or staff with specific permissions
 */
function dracodesk_admin_api_permission_check() {
    // Allow admins
    if (current_user_can('manage_options')) {
        return true;
    }

    // No staff system = no staff access, even for a leftover WP role holder.
    if (function_exists('dracodesk_staff_module_active') && !dracodesk_staff_module_active()) {
        return false;
    }
    
    // Check if user is staff
    $user = wp_get_current_user();
    if (!$user || !$user->ID) {
        return false;
    }
    
    // Must have dracodesk_staff role
    if (!in_array('dracodesk_staff', (array) $user->roles, true)) {
        return false;
    }
    
    // Staff can access - individual action permissions checked in callbacks if needed
    return true;
}

/**
 * Check if staff can perform specific action
 */
function dracodesk_staff_can($action) {
    if (current_user_can('manage_options')) {
        return true;
    }

    if (function_exists('dracodesk_staff_module_active') && !dracodesk_staff_module_active()) {
        return false;
    }
    
    $user = wp_get_current_user();
    if (!$user || !$user->ID) {
        return false;
    }
    
    if (!in_array('dracodesk_staff', (array) $user->roles, true)) {
        return false;
    }
    
    // Get staff role and permissions
    $role = function_exists('dracodesk_get_staff_role') ? dracodesk_get_staff_role($user->ID) : null;
    if (!$role || empty($role->permissions)) {
        return false;
    }
    
    return function_exists('dracodesk_can_settings_action') ? dracodesk_can_settings_action($action) : false;
}

function dracodesk_calc_coupon_stats($period_filter, $from_param = '', $to_param = ''){
  global $wpdb;

  $period_filter = sanitize_text_field((string) $period_filter);
  $from_param = sanitize_text_field((string) $from_param);
  $to_param = sanitize_text_field((string) $to_param);

  $total_discounts = 0.0;
  $coupon_usage_count = 0;

  $now_ts = current_time('timestamp');
  $from_dt = '';
  $to_next_dt = '';

  if ($period_filter === 'today'){
    $from_dt = gmdate('Y-m-d 00:00:00', $now_ts);
    $to_next_dt = gmdate('Y-m-d 00:00:00', strtotime('+1 day', $now_ts));
  } elseif ($period_filter === 'this_week'){
    $week_start_ts = strtotime('monday this week', $now_ts);
    $from_dt = gmdate('Y-m-d 00:00:00', $week_start_ts);
    $to_next_dt = gmdate('Y-m-d 00:00:00', strtotime('+1 day', $now_ts));
  } elseif ($period_filter === 'this_month'){
    $from_dt = gmdate('Y-m-01 00:00:00', $now_ts);
    $to_next_dt = gmdate('Y-m-d 00:00:00', strtotime('+1 day', $now_ts));
  } elseif ($period_filter === 'this_year'){
    $from_dt = gmdate('Y-01-01 00:00:00', $now_ts);
    $to_next_dt = gmdate('Y-m-d 00:00:00', strtotime('+1 day', $now_ts));
  } elseif ($period_filter === 'custom' && $from_param !== '' && $to_param !== ''){
    $from2 = preg_replace('/[^0-9\-]/','', $from_param);
    $to2 = preg_replace('/[^0-9\-]/','', $to_param);
    if ($from2 !== '' && $to2 !== ''){
      $from_dt = $from2.' 00:00:00';
      $to_next_dt = gmdate('Y-m-d 00:00:00', strtotime($to2.' +1 day'));
    }
  }

  // ── total_discounts: from WooCommerce coupon lookup table (only source for discount amount) ──
  // Virtual coupons are recorded by WooCommerce into wc_order_coupon_lookup with the actual
  // discount_amount computed from the cart at checkout time, regardless of the coupon id being 0.
  // This query is lightweight and indexed. No heavy wc_get_orders fallback.
  $coupon_lookup_table = $wpdb->prefix . 'wc_order_coupon_lookup';
  $lookup_exists = (string) $wpdb->get_var($wpdb->prepare("SHOW TABLES LIKE %s", $coupon_lookup_table));
  if ($lookup_exists === $coupon_lookup_table) {
    // The order table differs between HPOS and the legacy post storage; joining
    // wp_posts under HPOS silently returned zero discounts.
    $use_hpos = function_exists('dracodesk_orders_use_hpos') && dracodesk_orders_use_hpos();
    if ($use_hpos) {
      $orders_table = $wpdb->prefix . 'wc_orders';
      if ($from_dt !== '' && $to_next_dt !== ''){
        $sum_val = $wpdb->get_var($wpdb->prepare(
          "SELECT COALESCE(SUM(l.discount_amount),0) FROM %i l INNER JOIN %i o ON o.id=l.order_id WHERE o.type='shop_order' AND o.status IN ('wc-processing','wc-completed','processing','completed') AND l.date_created >= %s AND l.date_created < %s",
          $coupon_lookup_table,
          $orders_table,
          $from_dt,
          $to_next_dt
        ));
      } else {
        $sum_val = $wpdb->get_var($wpdb->prepare(
          "SELECT COALESCE(SUM(l.discount_amount),0) FROM %i l INNER JOIN %i o ON o.id=l.order_id WHERE o.type='shop_order' AND o.status IN ('wc-processing','wc-completed','processing','completed')",
          $coupon_lookup_table,
          $orders_table
        ));
      }
    } else {
      $posts_table = $wpdb->posts;
      if ($from_dt !== '' && $to_next_dt !== ''){
        $sum_val = $wpdb->get_var($wpdb->prepare(
          "SELECT COALESCE(SUM(l.discount_amount),0) FROM %i l INNER JOIN %i p ON p.ID=l.order_id WHERE p.post_type IN ('shop_order','shop_order_placehold') AND p.post_status IN ('wc-processing','wc-completed') AND l.date_created >= %s AND l.date_created < %s",
          $coupon_lookup_table,
          $posts_table,
          $from_dt,
          $to_next_dt
        ));
      } else {
        $sum_val = $wpdb->get_var($wpdb->prepare(
          "SELECT COALESCE(SUM(l.discount_amount),0) FROM %i l INNER JOIN %i p ON p.ID=l.order_id WHERE p.post_type IN ('shop_order','shop_order_placehold') AND p.post_status IN ('wc-processing','wc-completed')",
          $coupon_lookup_table,
          $posts_table
        ));
      }
    }
    if ($wpdb->last_error === ''){
      $total_discounts = (float) $sum_val;
    }
  }

  // ── coupon_usage_count: from our own coupon_redemptions table (authoritative source) ──
  // coupon_redemptions records every use of a virtual coupon via dracodesk_coupon_mark_used(),
  // independent of WooCommerce runtime. Uses the idx_used_at index for fast period filtering.
  $p = dracodesk_table_prefix();
  $redemptions_table = $p . 'coupon_redemptions';
  $redemptions_exists = (string) $wpdb->get_var($wpdb->prepare("SHOW TABLES LIKE %s", $redemptions_table));
  if ($redemptions_exists === $redemptions_table) {
    if ($from_dt !== '' && $to_next_dt !== ''){
      $cnt_val_r = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM %i WHERE used_at >= %s AND used_at < %s",
        $redemptions_table,
        $from_dt,
        $to_next_dt
      ));
    } else {
      $cnt_val_r = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $redemptions_table));
    }
    if ($wpdb->last_error === ''){
      $coupon_usage_count = $cnt_val_r;
    }
  }

  $total_discounts = round((float) $total_discounts, 2);
  return array(
    'total_discounts'=> $total_discounts,
    'coupon_usage_count'=> (int) $coupon_usage_count,
  );
}
function dracodesk_register_admin_overview(){
  register_rest_route('dracodesk/v1','/admin/overview',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('tabs.stats'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p=dracodesk_table_prefix();
      $priv_ids = function_exists('dracodesk_admin_privileged_user_ids') ? array_map('intval', (array) dracodesk_admin_privileged_user_ids()) : array();
      $customers_sql = "SELECT COUNT(*) FROM %i c";
      $customers_args = array($p . 'customers');
      if (!empty($priv_ids)) {
        $priv_ph = implode(',', array_fill(0, count($priv_ids), '%d'));
        $customers_sql .= " WHERE COALESCE(c.wp_user_id,0) NOT IN ({$priv_ph})";
        $customers_args = array_merge($customers_args, $priv_ids);
      }
      $customers = (int) $wpdb->get_var($wpdb->prepare($customers_sql, $customers_args));
      $sessions=(int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE expires_at>UTC_TIMESTAMP()", $p . 'sessions'));
      $sessions_total=(int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $p . 'sessions'));
      $messages_total=(int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $p . 'messages'));
      $loyalty_points_total=(int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(points),0) FROM %i", $p . 'loyalty_transactions'));
      $loyalty_points_available=(int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(balance),0) FROM %i", $p . 'loyalty_points'));
      $loyalty_points_earned_total=(int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(points),0) FROM %i WHERE type='earned'", $p . 'loyalty_transactions'));
      $loyalty_points_spent_total=(int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(SUM(points),0) FROM %i WHERE type='spent'", $p . 'loyalty_transactions'));
      $banned=(int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE expires_at IS NULL OR expires_at='0000-00-00 00:00:00' OR expires_at > UTC_TIMESTAMP()", $p . 'banned_customers'));
      
      // النظام الهجين لحساب إجمالي الخصومات
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $period_filter = isset($_GET['period']) ? sanitize_text_field(wp_unslash($_GET['period'])) : 'this_month';

      $coupon_stats = dracodesk_calc_coupon_stats($period_filter);
      $total_discounts = (float) $coupon_stats['total_discounts'];
      $coupon_usage_count = (int) $coupon_stats['coupon_usage_count'];
      
      $smtp_host = function_exists('dracodesk_get_smtp_option') ? dracodesk_get_smtp_option('host') : null;
      $smtp_user = function_exists('dracodesk_get_smtp_option') ? dracodesk_get_smtp_option('user') : null;
      $smtp_pass = function_exists('dracodesk_get_smtp_password') ? dracodesk_get_smtp_password() : null;
      $smtp_configured = !empty($smtp_host) && !empty($smtp_user) && !empty($smtp_pass);
      // License presence is a paid-add-on concern; this overview stays license-free.
      return new WP_REST_Response(array(
        'success'=> true,
        'data'=> array(
          'customers_count'=> $customers,
          'active_sessions_count'=> $sessions,
          'sessions_total'=> $sessions_total,
          'messages_total'=> $messages_total,
          'loyalty_points_total'=> $loyalty_points_total,
          'loyalty_points_available'=> $loyalty_points_available,
          'loyalty_points_earned_total'=> $loyalty_points_earned_total,
          'loyalty_points_spent_total'=> $loyalty_points_spent_total,
          'banned_customers_count'=> $banned,
          'total_discounts'=> $total_discounts,
          'coupon_usage_count'=> $coupon_usage_count,
          'smtp_configured'=> $smtp_configured,
        )
      ),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_overview');
function dracodesk_register_admin_stats(){
  register_rest_route('dracodesk/v1','/admin/stats',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('tabs.stats'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $period = isset($_GET['period']) ? sanitize_text_field(wp_unslash($_GET['period'])) : '30d';
      $kpi_gate = dracodesk_aggregate_kpi_data($req);
      $advanced_stats = is_array($kpi_gate) && !empty($kpi_gate['allow']);
      if (!$advanced_stats){
        $p = dracodesk_table_prefix();
        // Coupon management is free: its three basic counters are returned even
        // when the advanced analytics module is locked. Only the deep analytics
        // payload below stays paid.
        $coupon_stats = dracodesk_calc_coupon_stats($period);
        $basic = array(
          'is_basic' => true,
          'message' => 'analytics_advanced_locked',
          'metrics' => array('total_sales'=>0,'total_orders'=>0,'avg_order_value'=>0,'net_profit'=>0,'total_customers'=>0),
          'chart' => array(),
          'advanced_locked' => true,
          'total_discounts' => (float)$coupon_stats['total_discounts'],
          'coupon_usage_count' => (int)$coupon_stats['coupon_usage_count'],
          'currency_symbol' => function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol()) : '',
          'currency_code' => function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : '',
        );
        return new WP_REST_Response(array('success'=>true,'data'=>$basic),200);
      }
      // The paid analytics engine (customer series, sessions/messages breakdown
      // and loyalty points) lives in the add-on: includes/features/analytics-stats.php.
      // The free core keeps the route, the permission, the coupon counters and this
      // one hand-over seam. No provider = no data, which is exactly the answer the
      // locked branch above already gives.
      $payload = apply_filters('dracodesk_stats_payload', null, $req, $period);
      if (!is_array($payload)){
        return new WP_REST_Response(array('success'=>false,'error'=>'engine_unavailable'),503);
      }
      return new WP_REST_Response($payload,200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_stats');

function dracodesk_register_admin_customers(){
  register_rest_route('dracodesk/v1','/admin/customers',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('customers.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $schema = dracodesk_admin_customers_schema();
      $has_name = !empty($schema['name']);
      $has_registration_ip = !empty($schema['registration_ip']);
      $has_deletion = !empty($schema['deletion_scheduled_at']);
      $has_wp_user_id = !empty($schema['wp_user_id']);
      // The column is added by the upgrade routine before any REST request, but
      // degrade to NULL instead of a fatal SQL error on a half-migrated install.
      $uid_expr = $has_wp_user_id ? 'c.wp_user_id' : 'NULL';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(50,(int)$_GET['per_page'])) : 10;
      // Reports collect every customer; 500 rows per request keeps the export at
      // a handful of calls instead of one per 50 rows, without making the UI
      // page size unbounded.
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $is_export = !empty($_GET['export']);
      if ($is_export){
        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
        $per_page = isset($_GET['per_page']) ? max(1,min(500,(int)$_GET['per_page'])) : 500;
      }
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $sort = isset($_GET['sort']) ? sanitize_text_field(wp_unslash($_GET['sort'])) : 'newest';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $period = isset($_GET['period']) ? sanitize_text_field(wp_unslash($_GET['period'])) : 'all';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $from = isset($_GET['from']) ? sanitize_text_field(wp_unslash($_GET['from'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $to = isset($_GET['to']) ? sanitize_text_field(wp_unslash($_GET['to'])) : '';
      if (function_exists('dracodesk_cleanup_expired_customer_bans')){
        dracodesk_cleanup_expired_customer_bans();
      }
      $where = "1=1";
      $args = array();
      // Hide customers that belong to administrator / shop_manager / staff
      // accounts. An existing row is kept (so the account can still sign in and
      // its data is not destroyed) but it never appears in this tab.
      //
      // This used to be a correlated NOT EXISTS on usermeta per row. Roles change
      // rarely and there are a handful of privileged accounts, so the ID list is
      // resolved once and reused as a plain NOT IN.
      $priv_ids = function_exists('dracodesk_admin_privileged_user_ids') ? array_values(array_filter(array_map('intval', (array) dracodesk_admin_privileged_user_ids()))) : array();
      if (!empty($priv_ids)){
        $where .= " AND COALESCE({$uid_expr},0) NOT IN (" . implode(',', array_fill(0, count($priv_ids), '%d')) . ")";
        foreach ($priv_ids as $priv_id) { $args[] = $priv_id; }
      }

      // Period filter by customer registration date (registered_at)
      // Supports: all, today, this_week, this_month, this_year, custom (from/to)
      // Comparisons stay on whole days (same results as DATE(col)=x) but use a
      // range so the new registered_at index can be used.
      $today = current_time('Y-m-d');
      if ($period === 'today'){
        $where .= " AND c.registered_at BETWEEN %s AND %s";
        $args[] = $today.' 00:00:00';
        $args[] = $today.' 23:59:59';
      } elseif ($period === 'this_week'){
        $dow = (int) current_time('w');
        $dow = ($dow === 0) ? 7 : $dow;
        $start = gmdate('Y-m-d', strtotime($today.' -'.($dow-1).' days'));
        $end = gmdate('Y-m-d', strtotime($start.' +6 days'));
        $where .= " AND c.registered_at BETWEEN %s AND %s";
        $args[] = $start.' 00:00:00';
        $args[] = $end.' 23:59:59';
      } elseif ($period === 'this_month'){
        $start = current_time('Y-m-01');
        $end = gmdate('Y-m-t', strtotime($start));
        $where .= " AND c.registered_at BETWEEN %s AND %s";
        $args[] = $start.' 00:00:00';
        $args[] = $end.' 23:59:59';
      } elseif ($period === 'this_year'){
        $start = current_time('Y-01-01');
        $end = current_time('Y-12-31');
        $where .= " AND c.registered_at BETWEEN %s AND %s";
        $args[] = $start.' 00:00:00';
        $args[] = $end.' 23:59:59';
      } elseif ($period === 'custom' && $from !== '' && $to !== ''){
        $from2 = preg_replace('/[^0-9\-]/','', $from);
        $to2 = preg_replace('/[^0-9\-]/','', $to);
        if ($from2 !== '' && $to2 !== ''){
          $where .= " AND c.registered_at BETWEEN %s AND %s";
          $args[] = $from2.' 00:00:00';
          $args[] = $to2.' 23:59:59';
        }
      }

      // Search joins (display name + DracoDesk display name) are only needed
      // when a search term is present. They are index lookups on the WP user ID.
      $joins_search = '';
      if ($q !== ''){
        $joins_search .= " LEFT JOIN {$wpdb->users} u ON u.ID = {$uid_expr}";
        $joins_search .= " LEFT JOIN {$wpdb->usermeta} umn ON umn.user_id = {$uid_expr} AND umn.meta_key = 'dracodesk_name'";
      }

      if ($q !== ''){
        $like = '%'.$wpdb->esc_like($q).'%';
        $conds = array();
        // Search by ID if query is numeric
        if (is_numeric($q)){
          $conds[] = 'c.id = %d';
          $args[] = (int)$q;
        }
        if ($has_name){ $conds[] = 'c.name LIKE %s'; $args[] = $like; }
        $conds[] = 'c.email LIKE %s'; $args[] = $like;
        $conds[] = 'c.phone LIKE %s'; $args[] = $like;
        $conds[] = 'u.display_name LIKE %s'; $args[] = $like;
        $conds[] = "umn.meta_value LIKE %s"; $args[] = $like; // dracodesk_name
        $where .= ' AND (' . implode(' OR ', $conds) . ')';
      }

      $offset = ($page-1) * $per_page;
      $sql_count = "SELECT COUNT(*) FROM %i c" . $joins_search . " WHERE " . $where;
      $count_args = array_merge(array($p . 'customers'), $args);
      $count = (int)$wpdb->get_var($wpdb->prepare($sql_count, ...$count_args)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_count combines a fixed SELECT with index-backed JOIN/WHERE clauses; every value is passed to prepare() with matching placeholders.

      $select_name = $has_name ? 'c.name' : "'' AS name";
      $select_reg_ip = $has_registration_ip ? 'c.registration_ip' : "'' AS registration_ip";
      $select_deletion = $has_deletion ? 'c.deletion_scheduled_at' : 'NULL AS deletion_scheduled_at';
      $select_uid = $has_wp_user_id ? 'c.wp_user_id' : 'NULL AS wp_user_id';

      $order = 'c.registered_at DESC';
      $joins_list = $joins_search;
      if ($sort==='oldest'){ $order = 'c.registered_at ASC'; }
      elseif ($sort==='highest_points'){ $order = 'COALESCE(lp.balance,0) DESC, c.registered_at DESC'; }
      elseif ($sort==='most_orders'){
        // Kept on the synced counter (same ordering rule as before) instead of
        // aggregating every order in the store just to sort one page.
        $joins_list .= " LEFT JOIN {$wpdb->usermeta} ocm ON ocm.user_id = {$uid_expr} AND ocm.meta_key = '_dracodesk_total_orders'";
        $order = 'COALESCE(CAST(ocm.meta_value AS UNSIGNED),0) DESC, c.registered_at DESC';
      }

      // loyalty_points has a UNIQUE(customer_id) key, so the join is 1:1 and the
      // old GROUP BY / MAX() wrapper is no longer needed.
      $sql_list = "SELECT c.id," . $select_name . ",c.email,c.phone,c.status,c.registered_at,c.language"
        . "," . $select_reg_ip
        . ",COALESCE(lp.balance,0) AS balance," . $select_uid . "," . $select_deletion
        . " FROM %i c LEFT JOIN %i lp ON lp.customer_id=c.id" . $joins_list
        . " WHERE " . $where
        . " ORDER BY " . $order . " LIMIT %d OFFSET %d";
      $list_args = array_merge(array($p . 'customers', $p . 'loyalty_points'), $args, array($per_page, $offset));
      $rows = $wpdb->get_results($wpdb->prepare($sql_list, ...$list_args), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_list combines fixed SELECT/JOIN clauses with $where; every value is passed to prepare() with matching placeholders.

      $items = array();
      if (is_array($rows) && !empty($rows)){
        $cids = array();
        $uid_by_cid = array();
        foreach ($rows as $r){
          $cid = (int)$r['id'];
          $cids[] = $cid;
          $uid = isset($r['wp_user_id']) ? (int)$r['wp_user_id'] : 0;
          if ($uid <= 0 && function_exists('dracodesk_find_wp_user_by_customer')){
            $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          }
          $uid_by_cid[$cid] = $uid;
        }
        $uids = array_values(array_unique(array_filter($uid_by_cid)));

        // ---- Batch 1: WP users (display name + avatar meta) ----
        $users_by_id = array();
        if (!empty($uids)){
          $found_users = get_users(array('include'=>$uids, 'number'=>count($uids), 'fields'=>'all'));
          if (is_array($found_users)){
            foreach ($found_users as $found_user){
              if (isset($found_user->ID)){ $users_by_id[(int)$found_user->ID] = $found_user; }
            }
          }
          update_meta_cache('user', $uids);
        }

        // ---- Batch 2: avatars ----
        $avatar_meta_by_cid = array();
        $need_avatar_option = array();
        foreach ($cids as $cid){
          $uid = isset($uid_by_cid[$cid]) ? (int)$uid_by_cid[$cid] : 0;
          $meta_avatar = $uid > 0 ? get_user_meta($uid, 'dracodesk_avatar', true) : '';
          if (!empty($meta_avatar) && $meta_avatar !== '0'){
            $avatar_meta_by_cid[$cid] = (string)$meta_avatar;
          } else {
            $need_avatar_option[] = 'customer_profile_avatar_'.$cid;
          }
        }
        $avatar_options = array();
        if (!empty($need_avatar_option)){
          $opt_in = implode(',', array_fill(0, count($need_avatar_option), '%s'));
          $opt_rows = $wpdb->get_results($wpdb->prepare("SELECT name, value FROM %i WHERE name IN ({$opt_in})", array_merge(array($p . 'options'), $need_avatar_option)), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- The IN list is built from int customer IDs; every value goes through prepare().
          if (is_array($opt_rows)){
            foreach ($opt_rows as $opt_row){
              $opt_name = (string)$opt_row['name'];
              if (strpos($opt_name, 'customer_profile_avatar_') === 0 && $opt_row['value'] !== ''){
                $avatar_options[(int)substr($opt_name, strlen('customer_profile_avatar_'))] = (string)$opt_row['value'];
              }
            }
          }
        }

        // ---- Batch 3: customer bans (also primes the request-scoped ban cache) ----
        $cids = array_values(array_filter(array_map('intval', $cids)));
        $in_cids = implode(',', array_fill(0, count($cids), '%d'));
        $has_ban_type = function_exists('dracodesk_banned_customers_has_type_col') ? dracodesk_banned_customers_has_type_col() : false;
        $ban_sql = $has_ban_type
          ? "SELECT id,customer_id,type,reason,expires_at,created_at FROM %i WHERE customer_id IN ({$in_cids})"
          : "SELECT id,customer_id,reason,expires_at,created_at FROM %i WHERE customer_id IN ({$in_cids})";
        $ban_rows = $wpdb->get_results($wpdb->prepare($ban_sql, ...array_merge(array($p . 'banned_customers'), $cids)), ARRAY_A);
        if (function_exists('dracodesk_customer_ban_cache_store')){
          $ban_cache =& dracodesk_customer_ban_cache_store();
          foreach ($cids as $cid){
            if (!array_key_exists($cid, $ban_cache)){ $ban_cache[$cid] = null; }
          }
          if (is_array($ban_rows)){
            foreach ($ban_rows as $ban_row){
              $ban_cid = (int)$ban_row['customer_id'];
              $exp_ts = function_exists('dracodesk_parse_datetime_ts') ? (int) dracodesk_parse_datetime_ts(isset($ban_row['expires_at']) ? $ban_row['expires_at'] : '') : 0;
              if ($exp_ts > 0 && $exp_ts <= time()){ continue; }
              $ban_cache[$ban_cid] = array(
                'id' => isset($ban_row['id']) ? (int)$ban_row['id'] : 0,
                'type' => isset($ban_row['type']) ? (string)$ban_row['type'] : 'manual',
                'reason' => isset($ban_row['reason']) ? (string)$ban_row['reason'] : '',
                'expires_at' => isset($ban_row['expires_at']) ? (string)$ban_row['expires_at'] : null,
                'created_at' => isset($ban_row['created_at']) ? (string)$ban_row['created_at'] : null,
                'expires_ts' => $exp_ts,
              );
            }
          }
        }

        // ---- Batch 4: known IPs (registration + support logs + order IPs) ----
        $ips_by_cid = array();
        foreach ($rows as $r){
          $cid = (int)$r['id'];
          $reg_ip = isset($r['registration_ip']) ? sanitize_text_field((string)$r['registration_ip']) : '';
          if ($reg_ip !== ''){
            $ips_by_cid[$cid][$reg_ip] = true;
          }
        }
        $log_ip_rows = $wpdb->get_results($wpdb->prepare("SELECT customer_id, ip FROM %i WHERE customer_id IN ({$in_cids}) AND ip IS NOT NULL AND ip <> '' ORDER BY created_at DESC LIMIT 500", ...array_merge(array($p . 'support_logs'), $cids)), ARRAY_A);
        if (is_array($log_ip_rows)){
          foreach ($log_ip_rows as $log_ip_row){
            $log_cid = (int)$log_ip_row['customer_id'];
            $cip = function_exists('dracodesk_ip_ban_normalize_ip') ? dracodesk_ip_ban_normalize_ip(isset($log_ip_row['ip']) ? $log_ip_row['ip'] : '') : trim((string)$log_ip_row['ip']);
            if ($cip !== '' && $cip !== 'unknown'){ $ips_by_cid[$log_cid][$cip] = true; }
          }
        }

        if (!empty($uids) && function_exists('wc_get_orders')){
          $uids = array_values(array_unique(array_filter(array_map('intval', $uids))));
          $in_uids = implode(',', array_fill(0, count($uids), '%d'));
          if (dracodesk_orders_use_hpos()){
            $orders_table = $wpdb->prefix . 'wc_orders';
            $order_ip_rows = $wpdb->get_results($wpdb->prepare(
              "SELECT customer_id AS uid, ip_address AS ip FROM %i WHERE customer_id IN ({$in_uids}) AND ip_address IS NOT NULL AND ip_address <> '' ORDER BY date_created_gmt DESC LIMIT 500",
              ...array_merge(array($orders_table), $uids)
            ), ARRAY_A);
          } else {
            $postmeta_table = $wpdb->postmeta;
            $posts_table = $wpdb->posts;
            $in_uids_meta = implode(',', array_fill(0, count($uids), '%s'));
            $order_ip_sql = "SELECT cu.uid AS uid, pm.meta_value AS ip FROM (SELECT post_id, CAST(meta_value AS UNSIGNED) AS uid FROM %i WHERE meta_key = '_customer_user' AND meta_value IN ({$in_uids_meta})) cu INNER JOIN %i p ON p.ID = cu.post_id INNER JOIN %i pm ON pm.post_id = p.ID AND pm.meta_key = '_customer_ip_address' WHERE p.post_type IN ('shop_order','shop_order_placehold') AND pm.meta_value <> '' ORDER BY p.post_date_gmt DESC LIMIT 500";
            $order_ip_args = array_merge(array($postmeta_table), array_map('strval', $uids), array($posts_table, $postmeta_table));
            $order_ip_rows = $wpdb->get_results($wpdb->prepare($order_ip_sql, $order_ip_args), ARRAY_A);
          }
          if (is_array($order_ip_rows) && !empty($order_ip_rows)){
            $cid_by_uid = array();
            foreach ($uid_by_cid as $map_cid => $map_uid){
              if ($map_uid > 0 && !isset($cid_by_uid[$map_uid])){ $cid_by_uid[$map_uid] = $map_cid; }
            }
            foreach ($order_ip_rows as $order_ip_row){
              $map_uid = (int)$order_ip_row['uid'];
              if (!isset($cid_by_uid[$map_uid])){ continue; }
              $cip = function_exists('dracodesk_ip_ban_normalize_ip') ? dracodesk_ip_ban_normalize_ip(isset($order_ip_row['ip']) ? $order_ip_row['ip'] : '') : trim((string)$order_ip_row['ip']);
              if ($cip !== '' && $cip !== 'unknown'){ $ips_by_cid[$cid_by_uid[$map_uid]][$cip] = true; }
            }
          }
        }

        // ---- Batch 5: order counts / totals (one grouped query per lookup key) ----
        $totals_by_uid = array();
        $totals_by_email = array();
        $totals_by_phone = array();
        if (function_exists('wc_get_orders')){
          $totals_by_uid = dracodesk_wc_orders_totals_by_customer($uids);
          $guest_emails = array();
          $guest_phones = array();
          foreach ($rows as $r){
            $cid = (int)$r['id'];
            if ((isset($uid_by_cid[$cid]) ? (int)$uid_by_cid[$cid] : 0) > 0){ continue; }
            $row_email = trim((string)$r['email']);
            if ($row_email !== ''){ $guest_emails[$cid] = $row_email; }
            $row_phone = trim((string)$r['phone']);
            if ($row_phone !== ''){ $guest_phones[$cid] = preg_replace('/[^0-9+]/', '', $row_phone); }
          }
          if (!empty($guest_emails)){
            $totals_by_email = dracodesk_wc_orders_totals_by_billing(array_values($guest_emails), 'email');
          }
          if (!empty($guest_phones)){
            $need_phone = array();
            foreach ($guest_phones as $phone_cid => $phone_value){
              if ($phone_value !== '' && !isset($totals_by_email[$guest_emails[$phone_cid] ?? ''])){
                $need_phone[$phone_cid] = $phone_value;
              }
            }
            if (!empty($need_phone)){
              $totals_by_phone = dracodesk_wc_orders_totals_by_billing(array_values($need_phone), 'phone');
            }
          }
        }

        foreach ($rows as $r){
          $cid = (int)$r['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int)$uid_by_cid[$cid] : 0;

          $name = isset($r['name']) ? (string)$r['name'] : '';
          if ($name === '' && $uid > 0){
            if (isset($users_by_id[$uid]) && !empty($users_by_id[$uid]->display_name)){
              $name = (string)$users_by_id[$uid]->display_name;
            }
            if ($name === '' || preg_match('/^dracodesk_\d+$/', $name)){
              $meta_name = get_user_meta($uid, 'dracodesk_name', true);
              if (!empty($meta_name)){ $name = (string)$meta_name; }
            }
          }
          if ($name === ''){ $name = $r['email'] ?: ($r['phone'] ?: ('#'.$cid)); }

          $orders_count = 0;
          $orders_total = 0.0;
          if ($uid > 0){
            if (isset($totals_by_uid[$uid])){
              $orders_count = (int)$totals_by_uid[$uid]['cnt'];
              $orders_total = (float)$totals_by_uid[$uid]['total'];
            }
          } else {
            $row_email = trim((string)$r['email']);
            $row_phone = trim((string)$r['phone']);
            if ($row_email !== '' && isset($totals_by_email[$row_email])){
              $orders_count = (int)$totals_by_email[$row_email]['cnt'];
              $orders_total = (float)$totals_by_email[$row_email]['total'];
            } elseif ($row_phone !== ''){
              $phone_key = preg_replace('/[^0-9+]/', '', $row_phone);
              if ($phone_key !== '' && isset($totals_by_phone[$phone_key])){
                $orders_count = (int)$totals_by_phone[$phone_key]['cnt'];
                $orders_total = (float)$totals_by_phone[$phone_key]['total'];
              }
            }
          }

          $cust_ban_row = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
          $is_banned = $cust_ban_row ? true : false;
          $ban_type = $cust_ban_row && isset($cust_ban_row['type']) ? (string)$cust_ban_row['type'] : null;

          $hard_ip_banned = false;
          $auth_ip_banned = false;
          if (function_exists('dracodesk_get_ip_ban') && !empty($ips_by_cid[$cid])){
            // The registration IP is only the first address a customer ever
            // used; every known IP must be inspected, exactly like the details
            // modal does. The list is batched above, so this loop is cache-only.
            foreach (array_keys($ips_by_cid[$cid]) as $cip){
              $rb = dracodesk_get_ip_ban($cip);
              if (!$rb) continue;
              $rb_scope = '';
              if (isset($rb['scope'])){
                $rb_scope = strtolower(trim((string)$rb['scope']));
              }
              if ($rb_scope !== 'site_wide' && $rb_scope !== 'auth_only'){
                $rb_scope = (isset($rb['type']) && (string)$rb['type'] === 'manual') ? 'site_wide' : 'auth_only';
              }
              if ($rb_scope === 'site_wide'){
                $hard_ip_banned = true;
                break;
              }
              if ($rb_scope === 'auth_only'){
                $auth_ip_banned = true;
              }
            }
          }

          $avatar = null;
          if (!empty($avatar_meta_by_cid[$cid])){
            $avatar = $avatar_meta_by_cid[$cid];
          } elseif (!empty($avatar_options[$cid])){
            $avatar = $avatar_options[$cid];
            // Same write-through the single-customer helper performs, kept only
            // for the rare legacy rows that never had the user meta.
            if ($uid > 0){ update_user_meta($uid, 'dracodesk_avatar', $avatar); }
          } elseif ($uid > 0 && function_exists('dracodesk_customer_default_avatar_src')){
            $avatar = dracodesk_customer_default_avatar_src();
          }

          $items[] = array(
            'id'=> $cid,
            'name'=> (string)$name,
            'avatar'=> $avatar,
            'email'=> $r['email'] ?: null,
            'phone'=> $r['phone'] ?: null,
            'status'=> (string)$r['status'],
            'registered_at'=> function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($r['registered_at']) ? $r['registered_at'] : '', 'db') : (string)$r['registered_at'],
            'loyalty_balance'=> (int)$r['balance'],
            'orders_count'=> $orders_count,
            'orders_total'=> $orders_total,
            'banned'=> $is_banned,
            'ban_type'=> $is_banned ? $ban_type : null,
            'hard_ip_banned'=> $hard_ip_banned,
            'auth_ip_banned'=> $auth_ip_banned,
            'deletion_scheduled_at'=> (isset($r['deletion_scheduled_at']) && $r['deletion_scheduled_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($r['deletion_scheduled_at'], 'local') : (string)$r['deletion_scheduled_at']) : null,
          );
        }
      }

      return new WP_REST_Response(array(
        'success'=> true,
        'data'=> array(
          'items'=> $items,
          'total'=> $count,
          'page'=> $page,
          'per_page'=> $per_page,
        )
      ),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_customers');

function dracodesk_register_admin_customer_details(){
  // Permission callbacks must return only booleans (or WP_Error). Module locks
  // are checked inside each route callback so WordPress never mistakes a
  // WP_REST_Response for a granted permission.
  $notes_perm = function($perm){
    return function() use ($perm){
      return dracodesk_rest_permission_allows($perm);
    };
  };

  // عقل قرار الإجراء اليدوي انتقل إلى إضافة المدفوعة. المجاني يبقي
  // المسارات والبوابات والصلاحيات وغلاف الجواب، ولم يبقَ له أي وصول إلى جدول الملاحظات
  // ولا كتابة يدوية للحظر. خطّ واحد لكل ميزة: `dracodesk_customer_notes_action`
  // و`dracodesk_temporary_ban_action`.
  //
  // غلاف مشترك يحوّل جواب المدفوعة إلى استجابة REST. لا مزوّد يردّ = لا عقل، فيكون
  // الجواب 403 بدل تنفيذ محلي (السلوك الآمن: قشرة بلا باب).
  $dispatch = function($result){
    if (!is_array($result)){
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
    // المدفوعة ترفع رمز الحالة صراحةً (404/409/500/400) ليبقى الجواب مطابقاً
    // تماماً لما كان يردّه المجاني قبل النقل.
    if (isset($result['status'])){
      $status = (int) $result['status'];
      unset($result['status']);
      return new WP_REST_Response($result, $status);
    }
    return new WP_REST_Response($result, empty($result['success']) ? 400 : 200);
  };

  // مسار واحد لكل فعل من أفعال الملاحظات.
  $notes_dispatch = function($action, $customer_id, $payload = array()) use ($dispatch){
    return $dispatch(apply_filters('dracodesk_customer_notes_action', null, $action, (int) $customer_id, $payload, array(
      'user_id' => get_current_user_id(),
    )));
  };

  $ip_ban_perm = function($perm){
    return function() use ($perm){
      return dracodesk_rest_permission_allows($perm);
    };
  };

  $loyalty_adjust_perm = function($perm){
    return function() use ($perm){
      return dracodesk_rest_permission_allows($perm);
    };
  };

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('customers.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $cid = (int) $req->get_param('id');
      $p = dracodesk_table_prefix();
      // Internal (administrator / shop_manager / staff) customer rows are
      // hidden from the Customers tab; a direct detail request must agree.
      $cid_wp_uid = function_exists('dracodesk_customer_get_wp_user_id_by_customer_id')
        ? (int)dracodesk_customer_get_wp_user_id_by_customer_id($cid)
        : (function_exists('dracodesk_find_wp_user_by_customer') ? (int)dracodesk_find_wp_user_by_customer($cid) : 0);
      if ($cid_wp_uid > 0 && function_exists('dracodesk_is_privileged_wp_user') && dracodesk_is_privileged_wp_user($cid_wp_uid)){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }
      // `SELECT *` is schema-tolerant: legacy installs without `name` or
      // `registration_ip` simply omit those keys, and the consumers below use
      // isset(), exactly as the previous conditional column list intended.
      $row = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM %i WHERE id=%d LIMIT 1",
        $p . 'customers',
        $cid
      ), ARRAY_A);
      if (!$row){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }
      $ban = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
      $sessions_total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE customer_id=%d", $p . 'sessions', $cid));
      $sessions_active = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE customer_id=%d AND expires_at>UTC_TIMESTAMP()", $p . 'sessions', $cid));
      $last_session = $wpdb->get_var($wpdb->prepare("SELECT MAX(created_at) FROM %i WHERE customer_id=%d", $p . 'sessions', $cid));
      $messages_total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE customer_id=%d", $p . 'messages', $cid));
      $last_message = $wpdb->get_var($wpdb->prepare("SELECT MAX(created_at) FROM %i WHERE customer_id=%d", $p . 'messages', $cid));
      $balance = (int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(balance,0) FROM %i WHERE customer_id=%d LIMIT 1", $p . 'loyalty_points', $cid));
      $wp_user_id = function_exists('dracodesk_find_wp_user_by_customer') ? dracodesk_find_wp_user_by_customer($cid) : 0;

      $avatar = null;
      if (function_exists('dracodesk_customer_get_avatar_url_for_customer')){
        $avatar = dracodesk_customer_get_avatar_url_for_customer($cid, $wp_user_id);
      } elseif ($wp_user_id){
        $meta_avatar = get_user_meta($wp_user_id, 'dracodesk_avatar', true);
        if (!empty($meta_avatar)) { $avatar = (string)$meta_avatar; }
      }

      $registration_ip = '';
      if (!empty($row['registration_ip'])){
        $registration_ip = (string)$row['registration_ip'];
      }
      $detected_ips = function_exists('dracodesk_find_customer_ips') ? dracodesk_find_customer_ips($cid) : array();
      if ($registration_ip !== '' && !in_array($registration_ip, $detected_ips, true)){
        array_unshift($detected_ips, $registration_ip);
      }
      $active_ip_ban = null;
      $active_ip_ban_site_wide = null;
      $active_ip_ban_auth_only = null;
      $hard_ip_banned = false;
      if (function_exists('dracodesk_get_ip_ban') && is_array($detected_ips)){
        foreach($detected_ips as $ip2){
          $b2 = dracodesk_get_ip_ban($ip2);
          if (!$b2) continue;
          $b2_scope = '';
          if (isset($b2['scope'])){
            $b2_scope = strtolower(trim((string)$b2['scope']));
          }
          if ($b2_scope !== 'site_wide' && $b2_scope !== 'auth_only'){
            $b2_scope = (isset($b2['type']) && (string)$b2['type'] === 'manual') ? 'site_wide' : 'auth_only';
          }
          $b2['scope'] = $b2_scope;
          if ($b2_scope === 'site_wide'){
            if (!$active_ip_ban_site_wide){
              $active_ip_ban_site_wide = $b2;
            }
            $hard_ip_banned = true;
          } else {
            if (!$active_ip_ban_auth_only){
              $active_ip_ban_auth_only = $b2;
            }
          }
        }
        $active_ip_ban = $active_ip_ban_site_wide ? $active_ip_ban_site_wide : $active_ip_ban_auth_only;
      }

      $orders_total = 0.0;
      $orders_count = 0;
      if (function_exists('wc_get_orders')){
        $order_ids = wc_get_orders(array(
          'type'=> 'shop_order',
          'limit'=> -1,
          'status'=> 'any',
          'return'=> 'objects',
          'meta_key'=> '_dracodesk_customer_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Single-customer order lookup by custom order meta; no native WooCommerce equivalent for this legacy meta key.
          'meta_value'=> $cid, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Single-customer order lookup by custom order meta; no native WooCommerce equivalent for this legacy meta key.
        ));
        if (is_array($order_ids) && !empty($order_ids)){
          foreach($order_ids as $o){
            if (!is_object($o) || !method_exists($o, 'get_status')){ continue; }
            $st = (string) $o->get_status();
            if ($st === 'cancelled' || $st === 'failed'){ continue; }
            $ts = method_exists($o, 'get_meta') ? (string) $o->get_meta('_dracodesk_tracking_stage', true) : '';
            if ($ts === 'cancelled'){ continue; }
            $orders_count++;
            $orders_total += (float) $o->get_total();
          }
        }
        if ($orders_total <= 0 && $orders_count <= 0 && $wp_user_id){
          $fallback_ids = wc_get_orders(array(
            'type'=> 'shop_order',
            'limit'=> -1,
            'status'=> 'any',
            'return'=> 'objects',
            'customer'=> $wp_user_id,
          ));
          if (is_array($fallback_ids) && !empty($fallback_ids)){
            foreach($fallback_ids as $o){
              if (!is_object($o) || !method_exists($o, 'get_status')){ continue; }
              $st = (string) $o->get_status();
              if ($st === 'cancelled' || $st === 'failed'){ continue; }
              $ts = method_exists($o, 'get_meta') ? (string) $o->get_meta('_dracodesk_tracking_stage', true) : '';
              if ($ts === 'cancelled'){ continue; }
              $orders_count++;
              $orders_total += (float) $o->get_total();
            }
          }
        }

        if ($orders_total <= 0 && $orders_count <= 0){
          $email = isset($row['email']) ? (string)$row['email'] : '';
          $phone = isset($row['phone']) ? (string)$row['phone'] : '';
          $by_contact_ids = array();
          if ($email !== ''){
            $by_contact_ids = wc_get_orders(array(
              'type'=> 'shop_order',
              'limit'=> -1,
              'status'=> 'any',
              'return'=> 'objects',
              'billing_email'=> $email,
            ));
          }
          if ((empty($by_contact_ids) || !is_array($by_contact_ids)) && $phone !== ''){
            $phone_clean = preg_replace('/[^0-9+]/', '', $phone);
            $by_contact_ids = wc_get_orders(array(
              'type'=> 'shop_order',
              'limit'=> -1,
              'status'=> 'any',
              'return'=> 'objects',
              'billing_phone'=> $phone_clean,
            ));
          }
          if (is_array($by_contact_ids) && !empty($by_contact_ids)){
            foreach($by_contact_ids as $o){
              if (!is_object($o) || !method_exists($o, 'get_status')){ continue; }
              $st = (string) $o->get_status();
              if ($st === 'cancelled' || $st === 'failed'){ continue; }
              $ts = method_exists($o, 'get_meta') ? (string) $o->get_meta('_dracodesk_tracking_stage', true) : '';
              if ($ts === 'cancelled'){ continue; }
              $orders_count++;
              $orders_total += (float) $o->get_total();
            }
          }
        }

        if ($orders_total <= 0 && $orders_count <= 0){
          $retry_ids = wc_get_orders(array(
            'type'=> 'shop_order',
            'limit'=> -1,
            'status'=> 'any',
            'return'=> 'objects',
            'meta_key'=> '_dracodesk_customer_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Single-customer order lookup by custom order meta; no native WooCommerce equivalent for this legacy meta key.
            'meta_value'=> $cid, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Single-customer order lookup by custom order meta; no native WooCommerce equivalent for this legacy meta key.
          ));
          if (is_array($retry_ids) && !empty($retry_ids)){
            foreach($retry_ids as $o){
              if (!is_object($o) || !method_exists($o, 'get_status')){ continue; }
              $st = (string) $o->get_status();
              if ($st === 'cancelled' || $st === 'failed'){ continue; }
              $ts = method_exists($o, 'get_meta') ? (string) $o->get_meta('_dracodesk_tracking_stage', true) : '';
              if ($ts === 'cancelled'){ continue; }
              $orders_count++;
              $orders_total += (float) $o->get_total();
            }
          }
        }
      }
      $name = isset($row['name']) ? (string)$row['name'] : '';
      if ($name===''){
        if ($wp_user_id){
          $u = get_user_by('id',$wp_user_id);
          if ($u && !empty($u->display_name)) { $name = $u->display_name; }
          if ($name==='' || preg_match('/^dracodesk_\d+$/',$name)){
            $meta_name = get_user_meta($wp_user_id,'dracodesk_name',true);
            if (!empty($meta_name)) { $name = (string)$meta_name; }
          }
        }
      }
      $cl_auth_opt = get_option('dracodesk_auth_settings', array());
      $cl_auth_rm = is_array($cl_auth_opt) && isset($cl_auth_opt['registration_method']) ? (string)$cl_auth_opt['registration_method'] : 'email';
      if (!in_array($cl_auth_rm, array('email','both'), true)) $cl_auth_rm = 'email';
      $cl_feature_flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();
      if (function_exists('dracodesk_resolve_identity_method')){
        $cl_auth_rm = dracodesk_resolve_identity_method($cl_auth_rm, $cl_feature_flags);
      }
      $resolved_email = function_exists('dracodesk_customer_resolve_email')
        ? dracodesk_customer_resolve_email($cid, $wp_user_id)
        : (string)($row['email'] ?: '');
      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id'=> (int)$row['id'],
        'name'=> (string)$name,
        'avatar'=> $avatar,
        'email'=> $resolved_email !== '' ? $resolved_email : null,
        'phone'=> $row['phone'] ?: null,
        'status'=> (string)$row['status'],
        'registered_at'=> function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($row['registered_at']) ? $row['registered_at'] : '', 'db') : (string)$row['registered_at'],
        'language'=> (string)$row['language'],
        'registration_method'=> (string)$cl_auth_rm,
        'banned'=> $ban ? true : false,
        'ban_type'=> $ban && isset($ban['type']) ? (string)$ban['type'] : null,
        'ban_reason'=> $ban ? (string)$ban['reason'] : null,
        'ban_expires_at'=> $ban ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($ban['expires_at']) ? $ban['expires_at'] : '') : (string)$ban['expires_at']) : null,
        'ban_created_at'=> $ban ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso(isset($ban['created_at']) ? $ban['created_at'] : '', 'db') : (string)$ban['created_at']) : null,
        'deletion_scheduled_at'=> (isset($row['deletion_scheduled_at']) && $row['deletion_scheduled_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($row['deletion_scheduled_at'], 'local') : (string)$row['deletion_scheduled_at']) : null,
        'sessions_total'=> $sessions_total,
        'sessions_active'=> $sessions_active,
        'last_session_at'=> $last_session ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($last_session, 'db') : (string)$last_session) : null,
        'messages_total'=> $messages_total,
        'last_message_at'=> $last_message ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($last_message, 'db') : (string)$last_message) : null,
        'loyalty_balance'=> $balance,
        'wp_user_id'=> (int)$wp_user_id,
        'orders_total'=> $orders_total,
        'orders_count'=> $orders_count,
        'registration_ip'=> $registration_ip !== '' ? $registration_ip : null,
        'detected_ips'=> $detected_ips,
        'hard_ip_banned'=> $hard_ip_banned,
        'ip_ban_site_wide'=> $active_ip_ban_site_wide ? array(
          'ip'=> isset($active_ip_ban_site_wide['ip']) ? (string)$active_ip_ban_site_wide['ip'] : null,
          'type'=> isset($active_ip_ban_site_wide['type']) ? (string)$active_ip_ban_site_wide['type'] : null,
          'scope'=> isset($active_ip_ban_site_wide['scope']) ? (string)$active_ip_ban_site_wide['scope'] : 'site_wide',
          'reason'=> isset($active_ip_ban_site_wide['reason']) ? (string)$active_ip_ban_site_wide['reason'] : null,
          'expires_at'=> isset($active_ip_ban_site_wide['expires_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($active_ip_ban_site_wide['expires_at']) : (string)$active_ip_ban_site_wide['expires_at']) : null,
        ) : null,
        'ip_ban_auth_only'=> $active_ip_ban_auth_only ? array(
          'ip'=> isset($active_ip_ban_auth_only['ip']) ? (string)$active_ip_ban_auth_only['ip'] : null,
          'type'=> isset($active_ip_ban_auth_only['type']) ? (string)$active_ip_ban_auth_only['type'] : null,
          'scope'=> isset($active_ip_ban_auth_only['scope']) ? (string)$active_ip_ban_auth_only['scope'] : 'auth_only',
          'reason'=> isset($active_ip_ban_auth_only['reason']) ? (string)$active_ip_ban_auth_only['reason'] : null,
          'expires_at'=> isset($active_ip_ban_auth_only['expires_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($active_ip_ban_auth_only['expires_at']) : (string)$active_ip_ban_auth_only['expires_at']) : null,
        ) : null,
        'ip_ban'=> $active_ip_ban ? array(
          'ip'=> isset($active_ip_ban['ip']) ? (string)$active_ip_ban['ip'] : null,
          'type'=> isset($active_ip_ban['type']) ? (string)$active_ip_ban['type'] : null,
          'scope'=> isset($active_ip_ban['scope']) ? (string)$active_ip_ban['scope'] : ((isset($active_ip_ban['type']) && (string)$active_ip_ban['type'] === 'manual') ? 'site_wide' : 'auth_only'),
          'reason'=> isset($active_ip_ban['reason']) ? (string)$active_ip_ban['reason'] : null,
          'expires_at'=> isset($active_ip_ban['expires_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($active_ip_ban['expires_at']) : (string)$active_ip_ban['expires_at']) : null,
        ) : null
      )),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/ban',array(
    'methods'=> 'POST',
    'permission_callback'=> dracodesk_rest_permission_check('customers.ban'),
    'callback'=> function(WP_REST_Request $req) use ($dispatch){
      global $wpdb;
      $cid = (int) $req->get_param('id');
      $p = dracodesk_table_prefix();
      $row = $wpdb->get_row($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'customers',$cid), ARRAY_A);
      if (!$row){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();

      // تشخيص الفعل فقط، لا قراره: تاريخ انتهاء موجود = حظر مؤقت، وغيابه = حظر دائم.
      // الحظر المؤقت عقله في المدفوعة (حساب المدة + التحقق + البناء)، والدائم
      // قرار حرّ ينفَّذ هنا مع فكّه الحرّ في `/unban` أدناه.
      // A non-text expires_at (array/object) must never fall through to the
      // permanent branch: sanitize_text_field() turns an array into '' and the
      // customer would be banned forever. Reject it explicitly.
      if (isset($body['expires_at']) && !is_string($body['expires_at']) && !is_numeric($body['expires_at'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_duration'),400);
      }
      $expires_raw = isset($body['expires_at']) ? sanitize_text_field($body['expires_at']) : '';
      if ($expires_raw !== ''){
        return $dispatch(apply_filters('dracodesk_temporary_ban_action', null, $cid, $body, array(
          'user_id' => get_current_user_id(),
        )));
      }

      $reason = isset($body['reason']) ? sanitize_text_field($body['reason']) : '';
      $exists = function_exists('dracodesk_get_customer_ban') ? dracodesk_get_customer_ban($cid) : null;
      if ($exists){ return new WP_REST_Response(array('success'=>false,'error'=>'already_banned'),409); }
      $ok = function_exists('dracodesk_ban_customer') ? dracodesk_ban_customer($cid, $reason, null) : false;
      if (!$ok){ return new WP_REST_Response(array('success'=>false,'error'=>'insert_failed'),500); }
      return new WP_REST_Response(array('success'=>true),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/unban',array(
    'methods'=> 'POST',
    'permission_callback'=> dracodesk_rest_permission_check('customers.unban'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $cid = (int) $req->get_param('id');
      if (function_exists('dracodesk_unban_customer')){
        dracodesk_unban_customer($cid);
      } else {
        $p = dracodesk_table_prefix();
        $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE customer_id=%d", $p . 'banned_customers', $cid));
      }
      return new WP_REST_Response(array('success'=>true),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/ip-ban',array(
    'methods'=> 'POST',
    'permission_callback'=> $ip_ban_perm('support.ban_ip'),
    'callback'=> function(WP_REST_Request $req) use ($dispatch){
      if (!dracodesk_rest_module_allows('manual_ip_ban')){
        return dracodesk_rest_module_locked_response();
      }
      // قرار الحظر انتقل إلى المدفوعة، فلم يبقَ في هذا المسار إلا أخذ
      // الطلب. المجاني يبقي المسار وبوابة `manual_ip_ban` (403 `module_locked`)
      // والمحرّك نفسه — محرّك الحظر ومقيّد المعدّل والقرص كله في المجانية.
      $cid = (int) $req->get_param('id');
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $result = apply_filters('dracodesk_ip_ban_action', null, $cid, $body, array(
        'user_id' => get_current_user_id(),
      ));
      // An IP ban is an authentication ban for the targeted customer too:
      // revoke their sessions immediately so an unban before their next
      // request cannot leave a pre-ban token alive.
      if (is_array($result) && !empty($result['success']) && function_exists('dracodesk_destroy_all_sessions')){
        dracodesk_destroy_all_sessions($cid);
      }
      return $dispatch($result);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/ip-unban',array(
    'methods'=> 'POST',
    'permission_callback'=> $ip_ban_perm('support.unban_ip'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('manual_ip_ban')){
        return dracodesk_rest_module_locked_response();
      }
      $cid = (int) $req->get_param('id');
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $ip = isset($body['ip']) ? sanitize_text_field((string)$body['ip']) : '';

      $targets = array();
      if ($ip !== ''){
        $targets[] = $ip;
      } elseif (function_exists('dracodesk_find_customer_ips')){
        $targets = dracodesk_find_customer_ips($cid);
      }
      if (empty($targets)){
        return new WP_REST_Response(array('success'=>false,'error'=>'no_ip_found'),400);
      }

      $unbanned = array();
      foreach($targets as $tip){
        if (function_exists('dracodesk_ip_unban') && dracodesk_ip_unban($tip)){
          $unbanned[] = (string)$tip;
        }
      }
      return new WP_REST_Response(array('success'=>true,'data'=>array('unbanned_ips'=>$unbanned)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/loyalty/adjust',array(
    'methods'=> 'POST',
    'permission_callback'=> $loyalty_adjust_perm('customers.adjust_loyalty'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('loyalty')){
        return dracodesk_rest_module_locked_response();
      }
      $cid = (int) $req->get_param('id');
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $points = (isset($body['points']) && is_numeric($body['points'])) ? (int)$body['points'] : 0;
      $note = isset($body['note']) && is_scalar($body['note']) ? sanitize_text_field((string)$body['note']) : '';
      if ($points === 0){ return new WP_REST_Response(array('success'=>false,'error'=>'zero_points'),400); }

      $check = function_exists('dracodesk_loyalty_adjust_validate') ? dracodesk_loyalty_adjust_validate($points, $body) : array('ok'=>true);
      if (empty($check['ok'])){
        $out = array('success'=>false,'error'=>$check['error']);
        if (isset($check['max'])) $out['max'] = (int)$check['max'];
        if (isset($check['threshold'])) $out['threshold'] = (int)$check['threshold'];
        return new WP_REST_Response($out, (int)$check['status']);
      }

      global $wpdb;
      $p = function_exists('dracodesk_table_prefix') ? dracodesk_table_prefix() : $wpdb->prefix.'dracodesk_';
      $exists = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid));
      if ($exists <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }

      if (!function_exists('dracodesk_loyalty_add_transaction')){
        return new WP_REST_Response(array('success'=>false,'error'=>'engine_unavailable'),503);
      }

      // One writer for the whole ledger. The previous version of this route wrote
      // loyalty_transactions and loyalty_points itself, which meant: the insert result
      // was never checked (so a balance could move with no ledger entry at all),
      // total_earned/total_redeemed were never maintained (permanent drift against the
      // ledger the statistics read — admin.php:162-165,316-467 and ledger.php:352), a
      // manual deduction was silently clamped to zero instead of refused, and no audit
      // fields separated a manual adjustment from an order award.
      //
      // ref_type is deliberately NULL. uniq_sync (customer_id, ref_type(10)) used to make
      // the first 10 characters of ref_type unique per customer, so any non-null ref_type
      // here collided on the second adjustment; it has now been dropped by
      // dracodesk_remove_loyalty_sync_unique_constraint(), and uniq_ref_key stays
      // because that is what makes add_transaction() idempotent. NULL keeps this writer
      // collision-proof regardless, and the provenance goes into meta instead, which the
      // ledger writes schema-gated (ledger.php:525-529).
      //
      // The last argument is false: the earn rate scales what an ORDER is worth, so a
      // merchant typing "100" must get 100 and not 100 × earn_rate.
      $type = $points>0 ? 'earned' : 'spent';
      $res = dracodesk_loyalty_add_transaction(
        $cid,
        abs($points),
        $type,
        $note,
        null,
        null,
        null,
        array('source'=>'manual_adjust','user_id'=>get_current_user_id(),'signed_delta'=>$points),
        false
      );

      if (!is_array($res) || empty($res['success'])){
        $err = (is_array($res) && isset($res['error'])) ? (string)$res['error'] : 'unknown_error';
        $status = ($err === 'insufficient_balance') ? 409 : 400;
        return new WP_REST_Response(array('success'=>false,'error'=>$err), $status);
      }

      $balance = function_exists('dracodesk_loyalty_get_balance') ? (int)dracodesk_loyalty_get_balance($cid) : 0;
      return new WP_REST_Response(array('success'=>true,'balance'=>$balance),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/notes',array(
    'methods'=> 'GET',
    'permission_callback'=> $notes_perm('customers.view'),
    'callback'=> function(WP_REST_Request $req) use ($notes_dispatch){
      if (!dracodesk_rest_module_allows('customer_notes')){
        return dracodesk_rest_module_locked_response();
      }
      return $notes_dispatch('list', $req->get_param('id'), array());
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/notes',array(
    'methods'=> 'POST',
    'permission_callback'=> $notes_perm('customers.add_note'),
    'callback'=> function(WP_REST_Request $req) use ($notes_dispatch){
      if (!dracodesk_rest_module_allows('customer_notes')){
        return dracodesk_rest_module_locked_response();
      }
      $body = $req->get_json_params();
      return $notes_dispatch('create', $req->get_param('id'), is_array($body) ? $body : array());
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/notes/(?P<nid>\d+)',array(
    'methods'=> 'DELETE',
    'permission_callback'=> $notes_perm('customers.add_note'),
    'callback'=> function(WP_REST_Request $req) use ($notes_dispatch){
      if (!dracodesk_rest_module_allows('customer_notes')){
        return dracodesk_rest_module_locked_response();
      }
      return $notes_dispatch('delete', $req->get_param('id'), array('note_id'=> (int) $req->get_param('nid')));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_customer_details');

function dracodesk_register_admin_customer_last_order(){
  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/last_order',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('customers.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $cid = (int) $req->get_param('id');
      $wp_user_id = function_exists('dracodesk_find_wp_user_by_customer') ? dracodesk_find_wp_user_by_customer($cid) : 0;
      $posts = $wpdb->posts; $meta = $wpdb->postmeta;
      $o = null;
      $p = function_exists('dracodesk_table_prefix') ? dracodesk_table_prefix() : $wpdb->prefix.'dracodesk_';

      // HPOS-safe path: use WooCommerce API when available.
      if (function_exists('wc_get_orders')){
        if ($wp_user_id){
          $orders_by_user = wc_get_orders(array(
            'type'=> 'shop_order',
            'limit'=> 1,
            'orderby'=> 'date',
            'order'=> 'DESC',
            'status'=> 'any',
            'return'=> 'objects',
            'customer'=> $wp_user_id,
          ));
          if (is_array($orders_by_user) && !empty($orders_by_user)){
            $o = $orders_by_user[0];
          }
        }

        // fallback: آخر طلب مرتبط بـ DracoDesk عبر meta _dracodesk_customer_id
        if (!$o){
          $orders_by_meta = wc_get_orders(array(
            'type'=> 'shop_order',
            'limit'=> 1,
            'orderby'=> 'date',
            'order'=> 'DESC',
            'status'=> 'any',
            'return'=> 'objects',
            'meta_query'=> array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- LIMIT 1 single-customer existence check; custom order meta has no native WooCommerce query arg.
              array(
                'key'=> '_dracodesk_customer_id',
                'value'=> $cid,
                'compare'=> '=',
                'type'=> 'NUMERIC',
              )
            ),
          ));
          if (is_array($orders_by_meta) && !empty($orders_by_meta)){
            $o = $orders_by_meta[0];
          }
        }

        // fallback: آخر طلب حسب البريد/الهاتف المسجل في DracoDesk (للطلبات القديمة التي لا تحتوي meta link)
        if (!$o){
          $crow = $wpdb->get_row($wpdb->prepare("SELECT email, phone FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
          $c_email = $crow && isset($crow['email']) ? trim((string)$crow['email']) : '';
          $c_phone = $crow && isset($crow['phone']) ? trim((string)$crow['phone']) : '';

          if ($c_email !== ''){
            $orders_by_email = wc_get_orders(array(
              'type'=> 'shop_order',
              'limit'=> 1,
              'orderby'=> 'date',
              'order'=> 'DESC',
              'status'=> 'any',
              'return'=> 'objects',
              'billing_email'=> $c_email,
            ));
            if (is_array($orders_by_email) && !empty($orders_by_email)){
              $o = $orders_by_email[0];
            }
          }

          if (!$o && $c_phone !== ''){
            $phone_clean = preg_replace('/[^0-9+]/', '', $c_phone);
            $orders_by_phone = wc_get_orders(array(
              'type'=> 'shop_order',
              'limit'=> 1,
              'orderby'=> 'date',
              'order'=> 'DESC',
              'status'=> 'any',
              'return'=> 'objects',
              'billing_phone'=> $phone_clean,
            ));
            if (is_array($orders_by_phone) && !empty($orders_by_phone)){
              $o = $orders_by_phone[0];
            }
          }
        }
      }

      // Fallback SQL path (legacy / when WooCommerce API is unavailable)
      $row = null;
      if (!$o){
        if ($wp_user_id){
          $row = $wpdb->get_row($wpdb->prepare(
            "SELECT p.ID,p.post_date,p.post_status FROM %i p JOIN %i c ON c.post_id=p.ID AND c.meta_key='_customer_user' WHERE p.post_type IN ('shop_order','shop_order_placehold') AND c.meta_value=%d ORDER BY p.post_date DESC LIMIT 1", $posts, $meta,
            $wp_user_id
          ), ARRAY_A);
        }

        if (!$row){
          $row = $wpdb->get_row($wpdb->prepare(
            "SELECT p.ID,p.post_date,p.post_status FROM %i p JOIN %i m ON m.post_id=p.ID AND m.meta_key='_dracodesk_customer_id' WHERE p.post_type IN ('shop_order','shop_order_placehold') AND m.meta_value=%d ORDER BY p.post_date DESC LIMIT 1", $posts, $meta,
            $cid
          ), ARRAY_A);
        }

        if ($row && function_exists('wc_get_order')){
          $o = wc_get_order((int)$row['ID']);
        }
      }

      if (!$o || !is_object($o) || !method_exists($o, 'get_id')){
        return new WP_REST_Response(array('success'=>true,'data'=>null),200);
      }

      $order_id = (int) $o->get_id();
      $dt = method_exists($o, 'get_date_created') ? $o->get_date_created() : null;
      $date = $dt ? $dt->date('Y-m-d H:i:s') : '';
      $order_number = method_exists($o, 'get_order_number') ? (string) $o->get_order_number() : (string)$order_id;

      $tracking_stage = $o && method_exists($o, 'get_meta') ? (string) $o->get_meta('_dracodesk_tracking_stage', true) : '';
      if ($tracking_stage==='' && function_exists('dracodesk_wc_resolve_order_tracking_stage')){
        $tracking_stage = (string) dracodesk_wc_resolve_order_tracking_stage($o);
      }
      $tracking_stage_label = '';
      if ($tracking_stage !== '' && function_exists('dracodesk_wc_get_tracking_stages')){
        $stages = dracodesk_wc_get_tracking_stages();
        if (isset($stages[$tracking_stage]) && isset($stages[$tracking_stage]['label'])){
          $tracking_stage_label = (string) $stages[$tracking_stage]['label'];
        }
      }
      $woo_status = $o && method_exists($o, 'get_status') ? (string) $o->get_status() : '';
      $status_label = $tracking_stage_label !== '' ? $tracking_stage_label : ($woo_status !== '' ? wc_get_order_status_name($woo_status) : '');

      $total = method_exists($o, 'get_total') ? (float) $o->get_total() : 0.0;
      $items = array();
      if (method_exists($o, 'get_items')){
        $line_items = $o->get_items('line_item');
        if (is_array($line_items)){
          foreach($line_items as $item){
            if (!is_object($item) || !method_exists($item, 'get_name')){ continue; }
            $name = (string) $item->get_name();
            $qty = method_exists($item, 'get_quantity') ? (int) $item->get_quantity() : 0;
            $price = method_exists($item, 'get_total') ? (float) $item->get_total() : 0.0;
            $items[] = array('name'=>$name,'quantity'=>$qty,'price'=>$price);
          }
        }
      }
      $data = array('id'=>$order_id,'number'=>$order_number,'date'=>$date,'status'=>$status_label,'total'=>$total,'items'=>$items,'woo_status'=>$woo_status,'tracking_stage'=>$tracking_stage);
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_customer_last_order');

function dracodesk_register_admin_banned_customers(){
  $banned_tab_context_check = function(){
      // قائمة المحظورين عرضٌ حرّ — لا بوابة وحدة هنا.
      // تبقى صلاحية customers.view أدناه، وفكّ الحظر المؤقت حرّ.
    return true;
  };

  register_rest_route('dracodesk/v1','/admin/customers/banned',array(
    'methods'=> 'GET',
    'permission_callback'=> function() use ($banned_tab_context_check){
      $gate = $banned_tab_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      return dracodesk_rest_permission_allows('customers.view');
    },
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $schema = dracodesk_admin_customers_schema();
      $has_name = !empty($schema['name']);
      $has_wp_user_id = !empty($schema['wp_user_id']);
      $uid_expr = $has_wp_user_id ? 'c.wp_user_id' : 'NULL';
      if (function_exists('dracodesk_cleanup_expired_customer_bans')){
        dracodesk_cleanup_expired_customer_bans();
      }
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(50,(int)$_GET['per_page'])) : 10;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $sort = isset($_GET['sort']) ? sanitize_text_field(wp_unslash($_GET['sort'])) : 'newest';
      $where = "(b.expires_at IS NULL OR b.expires_at='0000-00-00 00:00:00' OR b.expires_at > UTC_TIMESTAMP())";
      $args = array();
      // Same privileged-account exclusion as the main list: a handful of user
      // IDs resolved once, instead of a correlated NOT EXISTS on usermeta.
      $priv_ids = function_exists('dracodesk_admin_privileged_user_ids') ? array_values(array_filter(array_map('intval', (array) dracodesk_admin_privileged_user_ids()))) : array();
      if (!empty($priv_ids)){
        $where .= " AND COALESCE({$uid_expr},0) NOT IN (" . implode(',', array_fill(0, count($priv_ids), '%d')) . ")";
        foreach ($priv_ids as $priv_id) { $args[] = $priv_id; }
      }
      $joins_search = '';
      if ($q !== ''){
        $joins_search .= " LEFT JOIN {$wpdb->users} u ON u.ID = {$uid_expr}";
        $joins_search .= " LEFT JOIN {$wpdb->usermeta} umn ON umn.user_id = {$uid_expr} AND umn.meta_key = 'dracodesk_name'";
      }
      if ($q !== ''){
        $like = '%'.$wpdb->esc_like($q).'%';
        $conds = array();
        if ($has_name){ $conds[] = 'c.name LIKE %s'; $args[] = $like; }
        $conds[] = 'c.email LIKE %s'; $args[] = $like;
        $conds[] = 'c.phone LIKE %s'; $args[] = $like;
        $conds[] = 'u.display_name LIKE %s'; $args[] = $like;
        $conds[] = "umn.meta_value LIKE %s"; $args[] = $like;
        $conds[] = 'b.reason LIKE %s'; $args[] = $like;
        $where .= ' AND (' . implode(' OR ', $conds) . ')';
      }
      $offset = ($page-1) * $per_page;
      $select_name = $has_name ? 'c.name' : "'' AS name";
      $select_uid = $has_wp_user_id ? 'c.wp_user_id' : 'NULL';
      $sql_count = "SELECT COUNT(*) FROM %i b INNER JOIN %i c ON c.id=b.customer_id" . $joins_search . " WHERE " . $where;
      $count_args = array_merge(array($p . 'banned_customers', $p . 'customers'), $args);
      $count = (int)$wpdb->get_var($wpdb->prepare($sql_count, ...$count_args)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_count combines a fixed SELECT with index-backed JOIN/WHERE clauses; every value is passed to prepare() with matching placeholders.
      $order = 'b.created_at DESC';
      if ($sort==='oldest'){ $order = 'b.created_at ASC'; }
      $sql_list = "SELECT c.id AS id," . $select_name . ",c.email,c.phone,b.reason,b.created_at,b.expires_at," . $select_uid . " AS wp_user_id"
        . " FROM %i b INNER JOIN %i c ON c.id=b.customer_id" . $joins_search
        . " WHERE " . $where . " ORDER BY " . $order . " LIMIT %d OFFSET %d";
      $list_args = array_merge(array($p . 'banned_customers', $p . 'customers'), $args, array($per_page, $offset));
      $rows = $wpdb->get_results($wpdb->prepare($sql_list, ...$list_args), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_list combines fixed SELECT/JOIN clauses with $where; every value is passed to prepare() with matching placeholders.

      $items = array();
      if (is_array($rows) && !empty($rows)){
        $cids = array();
        $uid_by_cid = array();
        foreach ($rows as $r){
          $cid = (int)$r['id'];
          $cids[] = $cid;
          $uid = isset($r['wp_user_id']) ? (int)$r['wp_user_id'] : 0;
          if ($uid <= 0 && function_exists('dracodesk_find_wp_user_by_customer')){
            $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          }
          $uid_by_cid[$cid] = $uid;
        }
        $uids = array_values(array_unique(array_filter($uid_by_cid)));

        $users_by_id = array();
        if (!empty($uids)){
          $found_users = get_users(array('include'=>$uids, 'number'=>count($uids), 'fields'=>'all'));
          if (is_array($found_users)){
            foreach ($found_users as $found_user){
              if (isset($found_user->ID)){ $users_by_id[(int)$found_user->ID] = $found_user; }
            }
          }
          update_meta_cache('user', $uids);
        }

        $avatar_meta_by_cid = array();
        $need_avatar_option = array();
        foreach ($cids as $cid){
          $uid = isset($uid_by_cid[$cid]) ? (int)$uid_by_cid[$cid] : 0;
          $meta_avatar = $uid > 0 ? get_user_meta($uid, 'dracodesk_avatar', true) : '';
          if (!empty($meta_avatar) && $meta_avatar !== '0'){
            $avatar_meta_by_cid[$cid] = (string)$meta_avatar;
          } else {
            $need_avatar_option[] = 'customer_profile_avatar_'.$cid;
          }
        }
        $avatar_options = array();
        if (!empty($need_avatar_option)){
          $opt_in = implode(',', array_fill(0, count($need_avatar_option), '%s'));
          $opt_rows = $wpdb->get_results($wpdb->prepare("SELECT name, value FROM %i WHERE name IN ({$opt_in})", array_merge(array($p . 'options'), $need_avatar_option)), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- The IN list is built from int customer IDs; every value goes through prepare().
          if (is_array($opt_rows)){
            foreach ($opt_rows as $opt_row){
              $opt_name = (string)$opt_row['name'];
              if (strpos($opt_name, 'customer_profile_avatar_') === 0 && $opt_row['value'] !== ''){
                $avatar_options[(int)substr($opt_name, strlen('customer_profile_avatar_'))] = (string)$opt_row['value'];
              }
            }
          }
        }

        foreach ($rows as $r){
          $cid = (int)$r['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int)$uid_by_cid[$cid] : 0;

          $name = isset($r['name']) ? (string)$r['name'] : '';
          if ($name === '' && $uid > 0){
            if (isset($users_by_id[$uid]) && !empty($users_by_id[$uid]->display_name)){
              $name = (string)$users_by_id[$uid]->display_name;
            }
            if ($name === '' || preg_match('/^dracodesk_\d+$/', $name)){
              $meta_name = get_user_meta($uid, 'dracodesk_name', true);
              if (!empty($meta_name)){ $name = (string)$meta_name; }
            }
          }
          if ($name === ''){ $name = $r['email'] ?: ($r['phone'] ?: ('#'.$cid)); }

          $avatar = null;
          if (!empty($avatar_meta_by_cid[$cid])){
            $avatar = $avatar_meta_by_cid[$cid];
          } elseif (!empty($avatar_options[$cid])){
            $avatar = $avatar_options[$cid];
            if ($uid > 0){ update_user_meta($uid, 'dracodesk_avatar', $avatar); }
          } elseif ($uid > 0 && function_exists('dracodesk_customer_default_avatar_src')){
            $avatar = dracodesk_customer_default_avatar_src();
          }

          $items[] = array(
            'id'=> $cid,
            'name'=> (string)$name,
            'avatar'=> $avatar,
            'email'=> $r['email'] ?: null,
            'phone'=> $r['phone'] ?: null,
            'reason'=> isset($r['reason']) ? (string)$r['reason'] : null,
            'banned_at'=> isset($r['created_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($r['created_at'], 'db') : (string)$r['created_at']) : null,
            'expires_at'=> isset($r['expires_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($r['expires_at']) : (string)$r['expires_at']) : null,
          );
        }
      }
      return new WP_REST_Response(array('success'=> true, 'data'=> array('items'=>$items,'total'=>$count,'page'=>$page,'per_page'=>$per_page)),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_banned_customers');

function dracodesk_register_admin_support_logs(){
  $support_logs_context_check = function(){
      // عرض السجل حرّ (قائمة/عدّاد/تعليم كمقروء) — لا بوابة وحدة هنا.
    // تبقى صلاحيات support.* أدناه، وحارس الدوام داخل unban-ip (manual_ip_ban للدائم) كما هو.
    return true;
  };

  $support_logs_perm = function($perm) use ($support_logs_context_check){
    return function() use ($support_logs_context_check, $perm){
      $gate = $support_logs_context_check();
      if ($gate instanceof WP_REST_Response){ return $gate; }
      return dracodesk_rest_permission_allows($perm);
    };
  };

  register_rest_route('dracodesk/v1','/admin/support/logs',array(
    'methods'=> 'GET',
    'permission_callback'=> $support_logs_perm('support.view_logs'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash((string)$_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(50,(int)$_GET['per_page'])) : 20;
      $offset = ($page-1) * $per_page;

      $where = '1=1';
      $args = array();
      $support_logs_table = $p . 'support_logs';
      $has_sender_name = function_exists('dracodesk_table_has_column')
        ? dracodesk_table_has_column($support_logs_table, 'sender_name')
        : (bool) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
            DB_NAME,
            $support_logs_table,
            'sender_name'
          ));
      $has_is_read = function_exists('dracodesk_table_has_column')
        ? dracodesk_table_has_column($support_logs_table, 'is_read')
        : (bool) $wpdb->get_var($wpdb->prepare(
            "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
            DB_NAME,
            $support_logs_table,
            'is_read'
          ));
      $is_read_select = $has_is_read ? 'sl.is_read,sl.read_at' : "0 AS is_read, NULL AS read_at";
      if ($q !== ''){
        $like = '%'.$wpdb->esc_like($q).'%';
        if ($has_sender_name){
          $where .= " AND (sl.sender_name LIKE %s OR sl.email LIKE %s OR sl.subject LIKE %s OR sl.ip LIKE %s OR sl.message LIKE %s)";
          $args[] = $like; $args[] = $like; $args[] = $like; $args[] = $like; $args[] = $like;
        } else {
          $where .= " AND (sl.email LIKE %s OR sl.subject LIKE %s OR sl.ip LIKE %s OR sl.message LIKE %s)";
          $args[] = $like; $args[] = $like; $args[] = $like; $args[] = $like;
        }
      }

      $sql_count = "SELECT COUNT(*) FROM %i sl WHERE " . $where;
      $sender_name_select = $has_sender_name ? 'sl.sender_name' : "NULL AS sender_name";
      $sql_list = "SELECT sl.id," . $sender_name_select . ",sl.customer_id,sl.email,sl.ip,sl.subject,sl.message," . $is_read_select . ",sl.created_at,c.name AS customer_name,c.phone AS customer_phone
                   FROM %i sl
                   LEFT JOIN %i c ON c.id=sl.customer_id
                   WHERE " . $where . "
                   ORDER BY sl.created_at DESC
                   LIMIT %d OFFSET %d";
      $count = (int)$wpdb->get_var($wpdb->prepare($sql_count, $support_logs_table, ...$args)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_count combines a fixed FROM/WHERE with $where; every value is passed to prepare() with matching placeholders.
      $list_args = array_merge(array($support_logs_table, $p . 'customers'), $args, array($per_page, $offset));
      $rows = $wpdb->get_results($wpdb->prepare($sql_list, ...$list_args), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql_list combines fixed SELECT/JOIN clauses with $where; every value is passed to prepare() with matching placeholders.

      $items = array();
      if (is_array($rows)){
        // Batch the customer-ban lookups for the page (one query instead of one
        // per row) and prime the request-scoped ban cache.
        $page_customer_ids = array();
        foreach ($rows as $r){
          $cid = isset($r['customer_id']) ? (int) $r['customer_id'] : 0;
          if ($cid > 0){ $page_customer_ids[$cid] = true; }
        }
        if (!empty($page_customer_ids) && function_exists('dracodesk_customer_ban_cache_store')){
          $ban_ids = array_values(array_map('intval', array_keys($page_customer_ids)));
          $ban_in = implode(',', array_fill(0, count($ban_ids), '%d'));
          $has_ban_type = function_exists('dracodesk_banned_customers_has_type_col') ? dracodesk_banned_customers_has_type_col() : false;
          $ban_sql = $has_ban_type
            ? "SELECT id,customer_id,type,reason,expires_at,created_at FROM %i WHERE customer_id IN ({$ban_in})"
            : "SELECT id,customer_id,reason,expires_at,created_at FROM %i WHERE customer_id IN ({$ban_in})";
          $ban_rows = $wpdb->get_results($wpdb->prepare($ban_sql, ...array_merge(array($p . 'banned_customers'), $ban_ids)), ARRAY_A);
          $ban_cache =& dracodesk_customer_ban_cache_store();
          foreach (array_keys($page_customer_ids) as $ban_cid){
            if (!array_key_exists($ban_cid, $ban_cache)){ $ban_cache[$ban_cid] = null; }
          }
          foreach ((array) $ban_rows as $ban_row){
            $ban_cid = (int) $ban_row['customer_id'];
            $exp_ts = function_exists('dracodesk_parse_datetime_ts') ? (int) dracodesk_parse_datetime_ts(isset($ban_row['expires_at']) ? $ban_row['expires_at'] : '') : 0;
            if ($exp_ts > 0 && $exp_ts <= time()){ continue; }
            $ban_cache[$ban_cid] = array(
              'id' => isset($ban_row['id']) ? (int) $ban_row['id'] : 0,
              'type' => isset($ban_row['type']) ? (string) $ban_row['type'] : 'manual',
              'reason' => isset($ban_row['reason']) ? (string) $ban_row['reason'] : '',
              'expires_at' => isset($ban_row['expires_at']) ? (string) $ban_row['expires_at'] : null,
              'created_at' => isset($ban_row['created_at']) ? (string) $ban_row['created_at'] : null,
              'expires_ts' => $exp_ts,
            );
          }
        }

        foreach($rows as $r){
          $ip = isset($r['ip']) ? (string)$r['ip'] : '';
          $ip_ban = function_exists('dracodesk_get_ip_ban') ? dracodesk_get_ip_ban($ip) : null;
          $cust_id = isset($r['customer_id']) ? (int)$r['customer_id'] : 0;
          $acct_ban = ($cust_id > 0 && function_exists('dracodesk_get_customer_ban')) ? dracodesk_get_customer_ban($cust_id) : null;
          $items[] = array(
            'id' => (int)$r['id'],
            'sender_name' => isset($r['sender_name']) ? (string)$r['sender_name'] : null,
            'customer_id' => $cust_id,
            'customer_name' => isset($r['customer_name']) ? (string)$r['customer_name'] : null,
            'customer_phone' => isset($r['customer_phone']) ? (string)$r['customer_phone'] : null,
            'email' => isset($r['email']) ? (string)$r['email'] : null,
            'ip' => $ip !== '' ? $ip : null,
            'subject' => isset($r['subject']) ? (string)$r['subject'] : null,
            'message' => isset($r['message']) ? (string)$r['message'] : null,
            'is_read' => !empty($r['is_read']) ? true : false,
            'read_at' => isset($r['read_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($r['read_at'], 'local') : (string)$r['read_at']) : null,
            'created_at' => isset($r['created_at']) ? (function_exists('dracodesk_api_datetime_iso') ? dracodesk_api_datetime_iso($r['created_at'], 'db') : (string)$r['created_at']) : null,
            'ip_banned' => $ip_ban ? true : false,
            'ip_ban_type' => $ip_ban && isset($ip_ban['type']) ? (string)$ip_ban['type'] : null,
            'ip_ban_scope' => $ip_ban && isset($ip_ban['scope']) ? (string)$ip_ban['scope'] : null,
            'ip_ban_permanent' => $ip_ban ? (empty($ip_ban['expires_at']) ? true : false) : false,
            'account_banned' => $acct_ban ? true : false,
            'account_ban_type' => $acct_ban && isset($acct_ban['type']) ? (string)$acct_ban['type'] : null,
          );
        }
      }

      return new WP_REST_Response(array(
        'success'=>true,
        'data'=>array(
          'items'=>$items,
          'total'=>$count,
          'page'=>$page,
          'per_page'=>$per_page,
        )
      ),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/support/logs/(?P<id>\d+)/unban-ip',array(
    'methods'=> 'POST',
    'permission_callback'=> $support_logs_perm('support.unban_ip'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int)$req->get_param('id');
      $row = $wpdb->get_row($wpdb->prepare("SELECT ip FROM %i WHERE id=%d LIMIT 1", $p . 'support_logs', $id), ARRAY_A);
      if (!$row || empty($row['ip'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'ip_not_found'),404);
      }
      $ip = (string)$row['ip'];
      if (!function_exists('dracodesk_ip_unban')){
        return new WP_REST_Response(array('success'=>false,'error'=>'ip_ban_not_available'),500);
      }
      // فكّ الحظر المؤقّت مجاني دائماً (إنقاذ تشغيلي)،
      // أمّا الحظر الدائم اليدوي فيُقفل بشارة Pro لأنه نظير الحظر الدائم المدفوع.
      $existing_ban = function_exists('dracodesk_get_ip_ban') ? dracodesk_get_ip_ban($ip) : null;
      if ($existing_ban && empty($existing_ban['expires_at'])){
        if (function_exists('dracodesk_core_module_guard') && !dracodesk_core_module_guard('manual_ip_ban')){
          return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
        }
      }
      dracodesk_ip_unban($ip);
      return new WP_REST_Response(array('success'=>true,'data'=>array('ip'=>$ip)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/support/logs/(?P<id>\d+)/unban-account',array(
    'methods'=> 'POST',
    'permission_callback'=> $support_logs_perm('customers.unban'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int)$req->get_param('id');
      $row = $wpdb->get_row($wpdb->prepare("SELECT customer_id FROM %i WHERE id=%d LIMIT 1", $p . 'support_logs', $id), ARRAY_A);
      if (!$row || empty($row['customer_id'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'customer_not_found'),404);
      }
      $cid = (int)$row['customer_id'];
      if (!function_exists('dracodesk_unban_customer')){
        return new WP_REST_Response(array('success'=>false,'error'=>'customer_ban_not_available'),500);
      }
      dracodesk_unban_customer($cid);
      return new WP_REST_Response(array('success'=>true,'data'=>array('customer_id'=>$cid)),200);
    }
  ));

  // Unread count for the support_logs tab badge.
  // Lightweight: a single COUNT(*) on an indexed column (idx_is_read).
  register_rest_route('dracodesk/v1','/admin/support/logs/unread-count',array(
    'methods'=> 'GET',
    'permission_callback'=> $support_logs_perm('support.view_logs'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $support_logs_table = $p . 'support_logs';
      $has_is_read = $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
        DB_NAME,
        $support_logs_table,
        'is_read'
      ));
      $count = 0;
      if ($has_is_read){
        $count = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE is_read=0", $support_logs_table));
      }
      return new WP_REST_Response(array('success'=>true,'data'=>array('count'=>$count)),200);
    }
  ));

  // Mark a single support log as read (called when admin opens the detail modal).
  register_rest_route('dracodesk/v1','/admin/support/logs/(?P<id>\d+)/mark-read',array(
    'methods'=> 'POST',
    'permission_callback'=> $support_logs_perm('support.view_logs'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int)$req->get_param('id');
      if ($id <= 0){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400);
      }
      $support_logs_table = $p . 'support_logs';
      $has_is_read = $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
        DB_NAME,
        $support_logs_table,
        'is_read'
      ));
      if (!$has_is_read){
        return new WP_REST_Response(array('success'=>true,'data'=>array('id'=>$id,'skipped'=>true)),200);
      }
      $wpdb->query($wpdb->prepare(
        "UPDATE %i SET is_read=1, read_at=%s WHERE id=%d AND is_read=0", $support_logs_table,
        current_time('mysql'),
        $id
      ));
      return new WP_REST_Response(array('success'=>true,'data'=>array('id'=>$id)),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_support_logs');

/**
 * غلاف مشترك يحوّل جواب عقل الشات (المدفوعة) إلى استجابة REST.
 * لا مزوّد يردّ = لا عقل، فيكون الجواب 403 بدل تنفيذ محلي (قشرة بلا باب).
 * نفس اتفاقية الملاحظات: مفتاح `status` الصريح يُنزع ويُستعمل كرمز الحالة.
 * مُعرَّفة في نطاق الملف.
 */
function dracodesk_chat_dispatch($result){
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

function dracodesk_register_admin_messages(){
  $chat_perm = function($perm){
    return function() use ($perm){
      return dracodesk_rest_permission_allows($perm);
    };
  };

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/messages',array(
    'methods'=> 'GET',
    'permission_callback'=> $chat_perm('messages.view'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`dracodesk_chat_action` ← `admin_messages_list`).
      $cid = (int) $req->get_param('id');
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $since_id = isset($_GET['since_id']) ? (int)$_GET['since_id'] : 0;
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_messages_list', array(
        'customer_id' => $cid, 'page' => $page, 'per_page' => $per_page, 'since_id' => $since_id,
      ), array('user_id' => get_current_user_id())));
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/messages',array(
    'methods'=> 'POST',
    'permission_callback'=> $chat_perm('messages.send'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // حارس المناوبة هنا (حماية تشغيلية) — وقرار التعيين/الكتابة في المدفوعة.
      $cid = (int) $req->get_param('id');
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $text = isset($body['body']) ? $body['body'] : '';
      $attachments = isset($body['attachments']) ? $body['attachments'] : array();

      $current_user_id = get_current_user_id();
      $is_admin = current_user_can('manage_options');

      // Check for active shift (staff only - admin bypass)
      if (function_exists('dracodesk_staff_has_active_shift')) {
        if (!dracodesk_staff_has_active_shift()) {
          return new WP_REST_Response(array('success'=>false,'error'=>'shift_required','message'=>'يجب تفعيل المناوبة أولاً للتفاعل مع المحادثات'), 403);
        }
      }

      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_messages_send', array(
        'customer_id' => $cid, 'body' => $text, 'attachments' => $attachments,
      ), array('user_id' => $current_user_id, 'is_admin' => $is_admin)));
    }
  ));

  register_rest_route('dracodesk/v1','/admin/messages/unread_count',array(
    'methods'=> 'GET',
    'permission_callback'=> $chat_perm('messages.view'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`admin_unread_count`).
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_unread_count', array(), array('user_id' => get_current_user_id())));
    }
  ));

  register_rest_route('dracodesk/v1','/admin/messages/mark_seen',array(
    'methods'=> 'POST',
    'permission_callback'=> $chat_perm('messages.view'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`admin_mark_seen`).
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_mark_seen', array(), array('user_id' => get_current_user_id())));
    }
  ));

  register_rest_route('dracodesk/v1','/admin/customers/(?P<id>\d+)/mark_read',array(
    'methods'=> 'POST',
    'permission_callback'=> $chat_perm('messages.view'),
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`admin_customer_mark_read`).
      $cid = (int) $req->get_param('id');
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_customer_mark_read', array('customer_id' => $cid), array('user_id' => get_current_user_id())));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_messages');

/**
 * V-16 — one shared badge feed for the admin shell.
 *
 * The shell used to open four independent polls every 5 seconds (messages,
 * tickets, orders, support logs) = up to 48 requests per minute per open admin
 * tab, only to repaint small counters. This endpoint answers them together, so
 * the client can poll once a minute, pause in hidden tabs, and back off on
 * errors while keeping exactly the same permission boundaries: a user without
 * a section permission receives 0 for it, never another section's data.
 */
function dracodesk_register_admin_badges(){
  register_rest_route('dracodesk/v1','/admin/badges',array(
    'methods'=> 'GET',
    'permission_callback'=> 'dracodesk_admin_permission_check',
    'callback'=> function(WP_REST_Request $req){
      $counts = array(
        'messages'=> 0,
        'tickets'=> 0,
        'orders'=> 0,
        'support_logs'=> 0,
      );

      // Live chat counter (paid engine) — only when the module is open.
      if (function_exists('dracodesk_core_module_guard') && dracodesk_core_module_guard('chat')
        && function_exists('dracodesk_chat_dispatch') && dracodesk_rest_permission_allows('messages.view')){
        $chat = dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'admin_unread_count', array(), array('user_id'=> get_current_user_id())));
        if ($chat instanceof WP_REST_Response){
          $payload = $chat->get_data();
          if (is_array($payload) && !empty($payload['success']) && isset($payload['data']['count'])){
            $counts['messages'] = (int) $payload['data']['count'];
          }
        }
      }

      // Unread tickets: same expression as /admin/tickets/unread.
      if (dracodesk_rest_permission_allows('tickets.view')){
        global $wpdb;
        $p = dracodesk_table_prefix();
        $counts['tickets'] = (int) $wpdb->get_var(
          $wpdb->prepare("SELECT COUNT(DISTINCT t.id) FROM %i t
           INNER JOIN %i tm ON tm.ticket_id = t.id AND tm.sender_type = 'customer'
           WHERE t.status NOT IN ('closed')
           AND tm.created_at > COALESCE(t.admin_last_seen_at, '1970-01-01')", $p . 'tickets', $p . 'ticket_messages')
        );
      }

      // New WooCommerce orders.
      if (dracodesk_rest_permission_allows('orders.view') && function_exists('dracodesk_wc_get_new_orders_count')){
        $counts['orders'] = (int) dracodesk_wc_get_new_orders_count();
      }

      // Unread support/complaint logs.
      if (dracodesk_rest_permission_allows('support.view_logs')){
        global $wpdb;
        $p = dracodesk_table_prefix();
        $table = $p . 'support_logs';
        $has_is_read = $wpdb->get_var($wpdb->prepare(
          "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
          DB_NAME,
          $table,
          'is_read'
        ));
        if ($has_is_read){
          $counts['support_logs'] = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE is_read=0", $table));
        }
      }

      return new WP_REST_Response(array(
        'success'=> true,
        'data'=> array(
          'counts'=> $counts,
          'generated_at'=> time(),
        ),
      ),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_badges');

function dracodesk_register_admin_conversations(){
  register_rest_route('dracodesk/v1','/admin/messages/conversations',array(
    'methods'=> 'GET',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.view');
    },
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`conv_list`).
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(50,(int)$_GET['per_page'])) : 10;
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'conv_list', array(
        'q' => $q, 'page' => $page, 'per_page' => $per_page,
      ), array('user_id' => get_current_user_id())));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_conversations');

function dracodesk_register_admin_quick_replies(){
  register_rest_route('dracodesk/v1','/admin/quick_replies',array(
    'methods'=> 'GET',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.view');
    },
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`quick_replies_list`).
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'quick_replies_list', array(), array('user_id' => get_current_user_id())));
    }
  ));

  register_rest_route('dracodesk/v1','/admin/quick_replies',array(
    'methods'=> 'POST',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.send');
    },
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // فحص nonce حارسٌ فيبقى — والكتابة في المدفوعة (`quick_replies_save`).
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();
      $items = isset($body['items']) ? $body['items'] : array();
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'quick_replies_save', array('items' => $items), array('user_id' => get_current_user_id())));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_quick_replies');

function dracodesk_register_admin_upload(){
  register_rest_route('dracodesk/v1','/admin/upload_attachment',array(
    'methods'=> 'POST',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.send');
    },
    'callback'=> function(WP_REST_Request $req){
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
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
        $attachment = array('post_mime_type'=>$filetype['type'],'post_title'=>preg_replace('/\.[^.]+$/','',basename($upload['file'])),'post_status'=>'inherit');
        $attach_id = wp_insert_attachment($attachment, $upload['file']);
        if (!$attach_id){ continue; }
        $attach_data = wp_generate_attachment_metadata($attach_id, $upload['file']);
        if ($attach_data){ wp_update_attachment_metadata($attach_id, $attach_data); }
        $url = wp_get_attachment_url($attach_id);
        if ($url){ $result[] = array('id'=>$attach_id,'url'=>$url); }
      }
      if (empty($result)){ return new WP_REST_Response(array('success'=>false,'error'=>'upload_failed'),400); }
      return new WP_REST_Response(array('success'=>true,'attachments'=>$result),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_upload');

function dracodesk_register_admin_coupons(){
  register_rest_route('dracodesk/v1','/admin/coupons',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $status = isset($_GET['status']) ? sanitize_text_field(wp_unslash($_GET['status'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $customer_id = isset($_GET['customer_id']) ? (int)$_GET['customer_id'] : 0;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $target_audience = isset($_GET['target_audience']) ? sanitize_text_field(wp_unslash($_GET['target_audience'])) : '';
      $offset = ($page-1) * $per_page;

      // Validate target_audience whitelist
      $allowed_audiences = array('everyone','members','specific','hidden');
      if ($target_audience !== '' && !in_array($target_audience, $allowed_audiences, true)){
        $target_audience = '';
      }

      // Build WHERE using alias "c" so EXISTS subqueries on coupon_customers resolve correctly.
      $where = '1=1';
      $args = array();
      if ($q !== ''){
        $where .= ' AND c.code LIKE %s';
        $args[] = '%'.$wpdb->esc_like(strtoupper($q)).'%';
      }
      if ($status !== ''){
        $where .= ' AND c.status=%s';
        $args[] = $status;
      }
      if ($customer_id > 0){
        $where .= " AND (c.customer_id=%d OR c.id IN (SELECT coupon_id FROM " . $p . "coupon_customers WHERE customer_id=%d))";
        $args[] = $customer_id;
        $args[] = $customer_id;
      }
      if ($target_audience === 'hidden'){
        $where .= ' AND c.requires_login=-1';
      } elseif ($target_audience === 'members'){
        $where .= ' AND c.requires_login=1';
      } elseif ($target_audience === 'specific'){
        $where .= ' AND c.requires_login=0 AND EXISTS (SELECT 1 FROM '.$p.'coupon_customers cc WHERE cc.coupon_id=c.id)';
      } elseif ($target_audience === 'everyone'){
        $where .= ' AND c.requires_login=0 AND NOT EXISTS (SELECT 1 FROM '.$p.'coupon_customers cc WHERE cc.coupon_id=c.id)';
      }

      $count_sql = "SELECT COUNT(*) FROM %i c WHERE " . $where;
      $total = (int)$wpdb->get_var($wpdb->prepare($count_sql, $p . 'coupons', ...$args)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $count_sql combines a fixed FROM with $where; every value is passed to prepare() with matching placeholders.

      // LEFT JOIN + GROUP BY computes assigned_count for all coupons in one pass
      // (previously a correlated subquery ran once per row).
      $list_sql = "SELECT c.*, COUNT(cc.coupon_id) AS assigned_count FROM %i c LEFT JOIN %i cc ON cc.coupon_id=c.id WHERE " . $where . " GROUP BY c.id ORDER BY c.id DESC LIMIT %d OFFSET %d";
      $list_args = array_merge(array($p . 'coupons', $p . 'coupon_customers'), $args, array($per_page, $offset));
      $rows = $wpdb->get_results($wpdb->prepare($list_sql, ...$list_args), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $list_sql combines a fixed SELECT/JOIN with $where; every value is passed to prepare() with matching placeholders.
      $items = array();
      if (is_array($rows)){
        foreach($rows as $r){
          $coupon = function_exists('dracodesk_coupon_to_array') ? dracodesk_coupon_to_array($r) : $r;
          
          // Check expiry date dynamically (override DB status if expired)
          if (!empty($coupon['expires_at'])){
            $expiry_time = function_exists('dracodesk_coupon_local_timestamp')
              ? dracodesk_coupon_local_timestamp($coupon['expires_at'])
              : strtotime($coupon['expires_at']);
            if ($expiry_time !== false && $expiry_time !== null && time() >= $expiry_time){
              $coupon['status'] = 'expired';
            }
          }
          
          $items[] = $coupon;
        }
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'items'=> $items,
        'total'=> $total,
        'page'=> $page,
        'per_page'=> $per_page,
        'pages'=> $per_page ? (int) ceil($total / $per_page) : 1,
        // Basic coupon counter: always available, independent of any paid module.
        'active_count'=> function_exists('dracodesk_coupon_active_count') ? (int) dracodesk_coupon_active_count() : 0,
      )),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons',array(
    'methods'=> 'POST',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.create'),
    'callback'=> function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      if (!function_exists('dracodesk_coupon_create')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),400);
      }
      $body = $req->get_json_params();
      $result = dracodesk_coupon_create(is_array($body) ? $body : array());
      if (!is_array($result) || empty($result['success'])){
        $err = is_array($result) && isset($result['error']) ? (string)$result['error'] : 'create_failed';
        return new WP_REST_Response(array('success'=>false,'error'=>$err),400);
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$result['data']),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons/(?P<id>\d+)',array(
    'methods'=> 'POST',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.edit'),
    'callback'=> function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int) $req->get_param('id');
      if ($id <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400); }
      $exists = $wpdb->get_row($wpdb->prepare("SELECT id, status FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id), ARRAY_A);
      if (!$exists){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }

      $body = $req->get_json_params();
      if (!is_array($body)) $body = array();

      // Every coupon field is free; no field is dropped on update.
      $set = array();
      $params = array();

      if (array_key_exists('description', $body)){
        $set[] = 'description=%s';
        $params[] = sanitize_text_field((string)$body['description']);
      }

      if (array_key_exists('type', $body)){
        $t = sanitize_text_field((string)$body['type']);
        if (!in_array($t, array('percent','fixed'), true)){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_type'),400);
        }
        $set[] = 'type=%s';
        $params[] = $t;
      }

      if (array_key_exists('value', $body)){
        $v = (float)$body['value'];
        // A negative discount is never valid, even with free shipping on.
        if ($v < 0){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_value'),400);
        }
        // السماح بقيمة 0 إذا كان الشحن المجاني مفعّل
        $free_shipping = array_key_exists('free_shipping', $body) ? (int)$body['free_shipping'] : 0;
        if ($v <= 0 && $free_shipping !== 1){ 
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_value'),400); 
        }
        $t2 = array_key_exists('type', $body) ? sanitize_text_field((string)$body['type']) : null;
        $t2 = $t2 !== null ? $t2 : (string)$wpdb->get_var($wpdb->prepare("SELECT type FROM %i WHERE id=%d", $p . 'coupons', $id));
        if ($t2 === 'percent' && $v > 100){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_value'),400); }
        $set[] = 'value=%f';
        $params[] = $v;
      }

      if (array_key_exists('status', $body)){
        $st = sanitize_text_field((string)$body['status']);
        if (!in_array($st, array('active','inactive','expired'), true)){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_status'),400);
        }
      // expired→active مرفوض دائماً (قاعدة عمل، وليست حداً على العدد).
        $current_status = isset($exists['status']) ? (string)$exists['status'] : '';
        if ($st === 'active' && $current_status === 'expired'){
          return new WP_REST_Response(array('success'=>false,'error'=>'expired_cannot_reactivate'),400);
        }
        $set[] = 'status=%s';
        $params[] = $st;
        // التفعيل اليدوي يمسح أي سبب إيقاف قديم.
        if ($st === 'active'){ $set[] = "status_reason=''"; }
      }

      if (array_key_exists('usage_mode', $body)){
        $um = sanitize_text_field((string)$body['usage_mode']);
        if (!in_array($um, array('single','multi'), true)){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_usage_mode'),400);
        }
        $set[] = 'usage_mode=%s';
        $params[] = $um;
      }

      if (array_key_exists('min_amount', $body)){
        $m = (float)$body['min_amount'];
        if ($m < 0){ $m = 0.0; }
        $set[] = 'min_amount=%f';
        $params[] = $m;
      }

      if (array_key_exists('max_uses', $body)){
        $mu = (int)$body['max_uses'];
        if ($mu <= 0){
          $set[] = 'max_uses=NULL';
        } else {
          $set[] = 'max_uses=%d';
          $params[] = $mu;
        }
      }

      if (array_key_exists('requires_login', $body)){
        $rl = (int)$body['requires_login'];
        if (!in_array($rl, array(-1, 0, 1), true)){ $rl = 0; }
        $body['requires_login'] = $rl;
        $set[] = 'requires_login=%d';
        $params[] = $rl;
      }

      if (array_key_exists('starts_at', $body)){
        $sa = sanitize_text_field((string)$body['starts_at']);
        if ($sa === ''){
          $set[] = 'starts_at=NULL';
        } else {
          $norm = function_exists('dracodesk_coupon_normalize_local_datetime') ? dracodesk_coupon_normalize_local_datetime($sa) : false;
          if ($norm === false){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_starts_at'),400); }
          $set[] = 'starts_at=%s';
          $params[] = $norm;
        }
      }

      if (array_key_exists('expires_at', $body)){
        $ea = sanitize_text_field((string)$body['expires_at']);
        if ($ea === ''){
          $set[] = 'expires_at=NULL';
        } else {
          $norm = function_exists('dracodesk_coupon_normalize_local_datetime') ? dracodesk_coupon_normalize_local_datetime($ea) : false;
          if ($norm === false){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_expires_at'),400); }
          $set[] = 'expires_at=%s';
          $params[] = $norm;
        }
      }

      // معالجة الشحن المجاني
      if (array_key_exists('free_shipping', $body)){
        $fs = (int)$body['free_shipping'];
        $set[] = 'free_shipping=%d';
        $params[] = $fs;
      }

      // معالجة قيود التصنيفات
      if (array_key_exists('categories_restricted', $body)){
        $cr = (int)$body['categories_restricted'];
        $set[] = 'categories_restricted=%d';
        $params[] = $cr;
      }

      // معالجة التصنيفات المسموح بها - حتى لو كانت فارغة
      if (array_key_exists('allowed_categories', $body)){
        if (is_array($body['allowed_categories'])){
          $ac = implode(',', array_filter(array_map('intval', $body['allowed_categories'])));
        } else {
          $ac = '';
        }
        $set[] = 'allowed_categories=%s';
        $params[] = $ac;
      }

      // معالجة التصنيفات المستبعدة - حتى لو كانت فارغة
      if (array_key_exists('excluded_categories', $body)){
        if (is_array($body['excluded_categories'])){
          $ec = implode(',', array_filter(array_map('intval', $body['excluded_categories'])));
        } else {
          $ec = '';
        }
        $set[] = 'excluded_categories=%s';
        $params[] = $ec;
      }

      $customer_ids = null;
      if (array_key_exists('customer_ids', $body) && is_array($body['customer_ids'])){
        $customer_ids = array_values(array_unique(array_filter(array_map(function($x){ return (int)$x; }, $body['customer_ids']), function($x){ return $x > 0; })));
      }
      // Members-only and hidden audiences never keep a customer assignment list.
      // The create path already clears it; the update path must do the same even
      // when a caller omits customer_ids.
      $requires_login_value = array_key_exists('requires_login', $body) ? (int)$body['requires_login'] : null;
      if (($requires_login_value === 1 || $requires_login_value === -1) && $customer_ids === null){
        $customer_ids = array();
      }

      $wpdb->query('START TRANSACTION');
      try {
        if (!empty($set)){
          $sql = "UPDATE %i SET " . implode(',', $set) . " WHERE id=%d";
          $update_params = array_merge(array($p . 'coupons'), $params, array($id));
          $updated = $wpdb->query($wpdb->prepare($sql, ...$update_params)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql is "UPDATE %i SET" plus a whitelist of column=%s/%d fragments; every value is passed to prepare().
          if ($updated === false){ throw new RuntimeException('coupon_update_failed'); }
        }

        if ($customer_ids !== null){
          $deleted = $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE coupon_id=%d", $p . 'coupon_customers', $id));
          if ($deleted === false){ throw new RuntimeException('assignment_clear_failed'); }
          if (!function_exists('dracodesk_coupon_assign_customers') || !dracodesk_coupon_assign_customers($id, $customer_ids)){
            throw new RuntimeException('assignment_insert_failed');
          }
        }
        $wpdb->query('COMMIT');
      } catch (Throwable $e){
        $wpdb->query('ROLLBACK');
        return new WP_REST_Response(array('success'=>false,'error'=>'update_failed'),400);
      }

      $row = $wpdb->get_row($wpdb->prepare("SELECT c.*, (SELECT COUNT(*) FROM %i cc WHERE cc.coupon_id=c.id) AS assigned_count FROM %i c WHERE c.id=%d LIMIT 1", $p . 'coupon_customers', $p . 'coupons', $id), ARRAY_A);
      $data = $row ? (function_exists('dracodesk_coupon_to_array') ? dracodesk_coupon_to_array($row) : $row) : null;
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons/(?P<id>\d+)',array(
    'methods'=> 'DELETE',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.delete'),
    'callback'=> function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int) $req->get_param('id');
      if ($id <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400); }
      $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id));
      if (!$exists){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }

      $wpdb->query('START TRANSACTION');
      try {
        $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE coupon_id=%d", $p . 'coupon_customers', $id));
        $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE coupon_id=%d", $p . 'coupon_redemptions', $id));
        $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE id=%d", $p . 'coupons', $id));
        $wpdb->query('COMMIT');
        return new WP_REST_Response(array('success'=>true),200);
      } catch (Throwable $e){
        $wpdb->query('ROLLBACK');
        return new WP_REST_Response(array('success'=>false,'error'=>'delete_failed'),400);
      }
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons/(?P<id>\d+)/customers',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int) $req->get_param('id');
      if ($id <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400); }
      $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id));
      if (!$exists){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }

      // `c.*` tolerates legacy installs without the `name` column; the consumer
      // below already falls back to `#<id>` when the key is absent.
      $rows = $wpdb->get_results($wpdb->prepare(
        "SELECT c.* FROM %i cc INNER JOIN %i c ON c.id=cc.customer_id WHERE cc.coupon_id=%d ORDER BY c.id ASC",
        $p . 'coupon_customers',
        $p . 'customers',
        $id
      ), ARRAY_A);
      $items = array();
      if (is_array($rows)){
        foreach($rows as $r){
          $name = isset($r['name']) ? (string)$r['name'] : '';
          if ($name === ''){ $name = '#'.(int)$r['id']; }
          $items[] = array('id'=>(int)$r['id'], 'name'=>$name);
        }
      }
      return new WP_REST_Response(array('success'=>true,'data'=>array('items'=>$items)),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons/(?P<id>\d+)/status',array(
    'methods'=> 'POST',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.edit'),
    'callback'=> function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int) $req->get_param('id');
      $body = $req->get_json_params();
      $status = isset($body['status']) ? sanitize_text_field($body['status']) : '';
      if ($id <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400); }
      if (!in_array($status, array('active','inactive','expired'), true)){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_status'),400);
      }
      $exists = $wpdb->get_row($wpdb->prepare("SELECT id, status FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id), ARRAY_A);
      if (!$exists){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }

      // expired→active مرفوض دائماً (قاعدة عمل، وليست حداً على العدد).
      $current_status = isset($exists['status']) ? (string)$exists['status'] : '';
      if ($status === 'active' && $current_status === 'expired'){
        return new WP_REST_Response(array('success'=>false,'error'=>'expired_cannot_reactivate'),400);
      }

      // التفعيل اليدوي الناجح يمسح أي سبب إيقاف قديم.
      $set = array('status'=>$status);
      if ($status === 'active'){ $set['status_reason'] = ''; }
      $wpdb->update($p.'coupons', $set, array('id'=>$id), array('%s', '%s'), array('%d'));
      $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id), ARRAY_A);
      $data = $row ? (function_exists('dracodesk_coupon_to_array') ? dracodesk_coupon_to_array($row) : $row) : null;
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/coupons/(?P<id>\d+)/redemptions',array(
    'methods'=> 'GET',
    'permission_callback'=> dracodesk_rest_permission_check('coupons.view'),
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = dracodesk_table_prefix();
      $id = (int) $req->get_param('id');
      if ($id <= 0){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_id'),400); }
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(100,(int)$_GET['per_page'])) : 20;
      $offset = ($page-1) * $per_page;
      $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id));
      if (!$exists){ return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404); }
      $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE coupon_id=%d", $p . 'coupon_redemptions', $id));
      $rows = $wpdb->get_results($wpdb->prepare("SELECT id,coupon_id,customer_id,order_id,used_at FROM %i WHERE coupon_id=%d ORDER BY used_at DESC, id DESC LIMIT %d OFFSET %d", $p . 'coupon_redemptions', $id, $per_page, $offset), ARRAY_A);
      $items = array();
      if (is_array($rows)){
        foreach($rows as $r){
          $items[] = array(
            'id' => (int)$r['id'],
            'coupon_id' => (int)$r['coupon_id'],
            'customer_id' => isset($r['customer_id']) && $r['customer_id'] !== null ? (int)$r['customer_id'] : null,
            'order_id' => isset($r['order_id']) && $r['order_id'] !== null ? (int)$r['order_id'] : null,
            'used_at' => (string)$r['used_at'],
          );
        }
      }
      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'items'=> $items,
        'total'=> $total,
        'page'=> $page,
        'per_page'=> $per_page,
        'pages'=> $per_page ? (int) ceil($total / $per_page) : 1,
      )),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_coupons');

/**
 * Chat conversation assignment endpoints for staff management
 */
function dracodesk_register_chat_assignment(){
  // Get conversations with assignment status (enhanced version of /admin/messages/conversations)
  register_rest_route('dracodesk/v1','/admin/messages/conversations/assigned',array(
    'methods'=> 'GET',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.view');
    },
    'callback'=> function(WP_REST_Request $req) {
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`conv_assigned`).
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $tab = isset($_GET['tab']) ? sanitize_text_field(wp_unslash($_GET['tab'])) : 'new'; // 'new', 'my', 'all'
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $q = isset($_GET['q']) ? sanitize_text_field(wp_unslash($_GET['q'])) : '';
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $page = isset($_GET['page']) ? max(1,(int)$_GET['page']) : 1;
      // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
      $per_page = isset($_GET['per_page']) ? max(1,min(50,(int)$_GET['per_page'])) : 20;
      $uid = get_current_user_id();
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'conv_assigned', array(
        'tab' => $tab, 'q' => $q, 'page' => $page, 'per_page' => $per_page,
      ), array('user_id' => $uid, 'is_admin' => current_user_can('manage_options'))));
    }
  ));
  
  // Get single conversation details (for updating assignment status in real-time)
  register_rest_route('dracodesk/v1','/admin/messages/conversations/(?P<customer_id>\d+)',array(
    'methods'=> 'GET',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.view');
    },
    'callback'=> function(WP_REST_Request $req) {
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // العقل في المدفوعة (`conv_get`).
      $customer_id = (int)$req->get_param('customer_id');
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'conv_get', array('customer_id' => $customer_id), array('user_id' => get_current_user_id())));
    }
  ));
  
  // Assign conversation to current user
  register_rest_route('dracodesk/v1','/admin/messages/conversations/(?P<customer_id>\d+)/assign',array(
    'methods'=> 'POST',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.send');
    },
    'callback'=> function(WP_REST_Request $req) {
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // حارسا nonce والمناوبة هنا — والقرار/الكتابة في المدفوعة (`conv_assign`).
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }

      // Check for active shift (staff only - admin bypass)
      if (function_exists('dracodesk_staff_has_active_shift')) {
        if (!dracodesk_staff_has_active_shift()) {
          return new WP_REST_Response(dracodesk_get_shift_required_error(), 403);
        }
      }

      $customer_id = (int)$req->get_param('customer_id');
      $uid = get_current_user_id();
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'conv_assign', array('customer_id' => $customer_id), array('user_id' => $uid, 'is_admin' => current_user_can('manage_options'))));
    }
  ));
  
  // Close/Release conversation (mark as completed)
  register_rest_route('dracodesk/v1','/admin/messages/conversations/(?P<customer_id>\d+)/close',array(
    'methods'=> 'POST',
    'permission_callback'=> function(){
      return dracodesk_rest_permission_allows('messages.send');
    },
    'callback'=> function(WP_REST_Request $req) {
      if (!dracodesk_rest_module_allows('chat')){
        return dracodesk_rest_module_locked_response();
      }
      // حارس nonce هنا — والقرار/الكتابة في المدفوعة (`conv_close`).
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }

      $customer_id = (int)$req->get_param('customer_id');
      $uid = get_current_user_id();
      return dracodesk_chat_dispatch(apply_filters('dracodesk_chat_action', null, 'conv_close', array('customer_id' => $customer_id), array('user_id' => $uid, 'is_admin' => current_user_can('manage_options'))));
    }
  ));
}
add_action('rest_api_init','dracodesk_register_chat_assignment');

/**
 * Data Sync REST API Endpoints
 * For syncing existing WordPress/WooCommerce data with DracoDesk
 */
function dracodesk_register_admin_data_sync(){
  $permission_callback = function(){
    return current_user_can('manage_options');
  };

  // Sync WordPress users to DracoDesk customers (batched + resumable)
  register_rest_route('dracodesk/v1','/admin/sync/customers',array(
    'methods'=> 'POST',
    'permission_callback'=> $permission_callback,
    'callback'=> function(WP_REST_Request $req){
      global $wpdb;
      $p = $wpdb->prefix . 'dracodesk_';
      $batch = 200;
      $offset = max(0, (int) $req->get_param('offset'));

      // Only the first batch pays for the (cached) role count; the UI keeps it
      // to render progress and never blocks on it for the following batches.
      $total = 0;
      if ($offset === 0){
        $role_counts = count_users();
        $available_roles = isset($role_counts['avail_roles']) && is_array($role_counts['avail_roles']) ? $role_counts['avail_roles'] : array();
        $total = (int) (isset($available_roles['subscriber']) ? $available_roles['subscriber'] : 0)
               + (int) (isset($available_roles['customer']) ? $available_roles['customer'] : 0);
      }

      $users = get_users(array(
        'role__in' => array('subscriber', 'customer'),
        'fields'   => array('ID', 'user_email', 'display_name', 'user_registered'),
        'orderby'  => 'ID',
        'order'    => 'ASC',
        'number'   => $batch,
        'offset'   => $offset,
      ));
      $users = is_array($users) ? $users : array();

      $processed = 0;
      $created = 0;
      $updated = 0;
      $unchanged = 0;
      $errors = 0;

      if (!empty($users)){
        $uids = array();
        $emails = array();
        foreach ($users as $user){
          $uids[] = (int) $user->ID;
          if (!empty($user->user_email)){ $emails[] = (string) $user->user_email; }
        }
        if (!empty($uids)){
          if (function_exists('cache_users')){ cache_users($uids); }
          update_meta_cache('user', $uids);
        }

        // One lookup for the whole batch instead of one per user.
        $existing_by_email = array();
        if (!empty($emails)){
          $in = implode(',', array_fill(0, count($emails), '%s'));
          // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Values go through prepare().
          $rows = $wpdb->get_results($wpdb->prepare("SELECT id, email, wp_user_id FROM %i WHERE email IN ({$in})", array_merge(array($p . 'customers'), $emails)), ARRAY_A);
          foreach ((array) $rows as $row){
            $existing_by_email[strtolower((string) $row['email'])] = $row;
          }
        }

        foreach ($users as $user){
          $processed++;
          $user_id = (int) $user->ID;
          $email = (string) $user->user_email;
          $key = strtolower($email);

          if (isset($existing_by_email[$key])){
            $row = $existing_by_email[$key];
            $customer_id = (int) $row['id'];
            $changed = false;
            if ((int) $row['wp_user_id'] !== $user_id){
              $wpdb->update(
                $p . 'customers',
                array('wp_user_id' => $user_id),
                array('id' => $customer_id),
                array('%d'),
                array('%d')
              );
              $changed = true;
            }
            $linked = get_user_meta($user_id, 'dracodesk_customer_id', true);
            if ((int) $linked !== $customer_id){
              update_user_meta($user_id, 'dracodesk_customer_id', $customer_id);
              $changed = true;
            }
            if ($changed){ $updated++; } else { $unchanged++; }
            continue;
          }

          $phone = get_user_meta($user_id, 'billing_phone', true);
          $language = get_user_meta($user_id, 'dracodesk_language', true);
          $result = $wpdb->insert(
            $p . 'customers',
            array(
              'name' => (string) $user->display_name,
              'email' => $email,
              'phone' => $phone ? sanitize_text_field((string) $phone) : null,
              'wp_user_id' => $user_id,
              'status' => 'active',
              'registered_at' => (string) $user->user_registered,
              'language' => $language ? (string) $language : 'ar',
            ),
            array('%s', '%s', '%s', '%d', '%s', '%s', '%s')
          );
          if ($result){
            update_user_meta($user_id, 'dracodesk_customer_id', (int) $wpdb->insert_id);
            $created++;
          } else {
            $errors++;
          }
        }
      }

      $done = (count($users) < $batch);
      return new WP_REST_Response(array(
        'success' => true,
        'processed' => $processed,
        'created' => $created,
        'updated' => $updated,
        'unchanged' => $unchanged,
        'errors' => $errors,
        'done' => $done,
        'next_offset' => $offset + count($users),
        'total' => $total,
        /* translators: 1: processed users, 2: created, 3: updated, 4: errors */
        'message' => sprintf(__('Synced %1$d users: %2$d created, %3$d updated, %4$d errors', 'dracodesk'), $processed, $created, $updated, $errors),
      ), 200);
    }
  ));

  // Sync order counts from WooCommerce (batched; grouped SQL instead of one
  // wc_get_orders() per customer)
  register_rest_route('dracodesk/v1','/admin/sync/orders_count',array(
    'methods'=> 'POST',
    'permission_callback'=> $permission_callback,
    'callback'=> function(WP_REST_Request $req){
      if (!function_exists('wc_get_orders')) {
        return new WP_REST_Response(array(
          'success' => false,
          'message' => __('WooCommerce is not active', 'dracodesk'),
          'processed' => 0,
          'created' => 0,
          'updated' => 0,
          'unchanged' => 0,
          'errors' => 1,
        ), 200);
      }

      global $wpdb;
      $p = $wpdb->prefix . 'dracodesk_';
      $batch = 200;
      $offset = max(0, (int) $req->get_param('offset'));

      $total = 0;
      if ($offset === 0){
        $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $p . 'customers'));
      }

      $rows = $wpdb->get_results(
        $wpdb->prepare("SELECT id, email, phone, wp_user_id FROM %i ORDER BY id ASC LIMIT %d OFFSET %d", $p . 'customers', $batch, $offset),
        ARRAY_A
      );
      $rows = is_array($rows) ? $rows : array();

      $processed = count($rows);
      $created = 0;
      $updated = 0;
      $unchanged = 0;
      $errors = 0;

      if (!empty($rows)){
        $uid_by_cid = array();
        $uids = array();
        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($row['wp_user_id']) ? (int) $row['wp_user_id'] : 0;
          if ($uid <= 0 && function_exists('dracodesk_find_wp_user_by_customer')){
            $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          }
          $uid_by_cid[$cid] = $uid;
          if ($uid > 0){ $uids[] = $uid; }
        }
        $uids = array_values(array_unique($uids));
        if (!empty($uids)){
          if (function_exists('cache_users')){ cache_users($uids); }
          update_meta_cache('user', $uids);
        }

        $totals_by_uid = dracodesk_wc_orders_totals_by_customer($uids, false);

        // Same fallback as before: when the linked user has no orders, look the
        // customer up by billing e-mail (one grouped query for the whole batch).
        $need_email = array();
        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int) $uid_by_cid[$cid] : 0;
          $count = ($uid > 0 && isset($totals_by_uid[$uid])) ? (int) $totals_by_uid[$uid]['cnt'] : 0;
          $email = trim((string) $row['email']);
          if ($count === 0 && $email !== ''){ $need_email[$cid] = $email; }
        }
        $totals_by_email = !empty($need_email)
          ? dracodesk_wc_orders_totals_by_billing(array_values($need_email), 'email', false)
          : array();

        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int) $uid_by_cid[$cid] : 0;
          if ($uid <= 0){ continue; }

          $count = isset($totals_by_uid[$uid]) ? (int) $totals_by_uid[$uid]['cnt'] : 0;
          if ($count === 0){
            $email = trim((string) $row['email']);
            if ($email !== '' && isset($totals_by_email[$email])){
              $count = (int) $totals_by_email[$email]['cnt'];
            }
          }

          $current = get_user_meta($uid, '_dracodesk_total_orders', true);
          if ((string) $current !== (string) $count){
            $saved = update_user_meta($uid, '_dracodesk_total_orders', $count);
            if ($saved !== false){ $updated++; } else { $errors++; }
          } else {
            $unchanged++;
          }
        }
      }

      $done = (count($rows) < $batch);
      return new WP_REST_Response(array(
        'success' => true,
        'processed' => $processed,
        'created' => $created,
        'updated' => $updated,
        'unchanged' => $unchanged,
        'errors' => $errors,
        'done' => $done,
        'next_offset' => $offset + count($rows),
        'total' => $total,
        /* translators: %d: number of customers */
        'message' => sprintf(__('Synced order counts for %d customers', 'dracodesk'), $processed),
      ), 200);
    }
  ));

  // Sync orders from WooCommerce to DracoDesk orders table (batched, order-driven)
  register_rest_route('dracodesk/v1','/admin/sync/orders',array(
    'methods'=> 'POST',
    'permission_callback'=> $permission_callback,
    'callback'=> function(WP_REST_Request $req){
      if (!function_exists('wc_get_orders')) {
        return new WP_REST_Response(array(
          'success' => false,
          'message' => __('WooCommerce is not active', 'dracodesk'),
          'processed' => 0,
          'created' => 0,
          'updated' => 0,
          'unchanged' => 0,
          'errors' => 1,
          'debug_errors' => array('WooCommerce not active'),
        ), 200);
      }

      global $wpdb;
      $p = $wpdb->prefix . 'dracodesk_';
      $batch = 200;
      $offset = max(0, (int) $req->get_param('offset'));

      // Check if orders table exists
      $table_exists = $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
        DB_NAME,
        $p . 'orders'
      ));
      if (!$table_exists) {
        return new WP_REST_Response(array(
          'success' => false,
          'message' => __('Orders table does not exist. Please reactivate the plugin.', 'dracodesk'),
          'processed' => 0,
          'created' => 0,
          'updated' => 0,
          'unchanged' => 0,
          'errors' => 1,
          'debug_errors' => array('Table ' . $p . 'orders does not exist'),
        ), 200);
      }

      $total = 0;
      if ($offset === 0){
        $count_query = new WC_Order_Query(array('type' => 'shop_order', 'limit' => 1, 'paginate' => true, 'return' => 'objects'));
        $count_result = $count_query->get_orders();
        $total = (is_object($count_result) && isset($count_result->total)) ? (int) $count_result->total : 0;
      }

      // Iterate orders (stable by ID), not customers: one query per batch
      // instead of one wc_get_orders() per customer.
      $orders = wc_get_orders(array(
        'type'    => 'shop_order',
        'limit'   => $batch,
        'offset'  => $offset,
        'orderby' => 'ID',
        'order'   => 'ASC',
        'return'  => 'objects',
      ));
      $orders = is_array($orders) ? $orders : array();

      $processed = 0;
      $created = 0;
      $updated = 0;
      $unchanged = 0;
      $errors = 0;
      $linked = 0;
      $skipped = 0;
      $debug_errors = array();
      $cid_by_order = array();
      $meta_updates = array();

      if (!empty($orders)){
        // ---- Batch 1: resolve the DracoDesk customer for each order ----
        $uids = array();
        $emails = array();
        $phones = array();
        $linked_ids = array();
        foreach ($orders as $order){
          $uid = (int) $order->get_customer_id();
          if ($uid > 0){ $uids[] = $uid; }
          $email = strtolower(trim((string) $order->get_billing_email()));
          if ($email !== ''){ $emails[] = $email; }
          $phone = preg_replace('/[^0-9+]/', '', (string) $order->get_billing_phone());
          if ($phone !== ''){ $phones[] = $phone; }
          $meta_id = (int) $order->get_meta('_dracodesk_customer_id', true);
          if ($meta_id > 0){ $linked_ids[] = $meta_id; }
        }
        $uids = array_values(array_unique(array_filter($uids)));
        if (!empty($uids)){
          if (function_exists('cache_users')){ cache_users($uids); }
          update_meta_cache('user', $uids);
          foreach ($uids as $uid){
            $meta_id = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
            if ($meta_id > 0){ $linked_ids[] = $meta_id; }
          }
        }

        $customers_by_id = array();
        $customers_by_email = array();
        $customers_by_phone = array();
        $linked_ids = array_values(array_unique(array_filter(array_map('intval', $linked_ids))));
        if (!empty($linked_ids)){
          $in = implode(',', array_fill(0, count($linked_ids), '%d'));
          $customer_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, email, phone FROM %i WHERE id IN ({$in})",
            ...array_merge(array($p . 'customers'), $linked_ids)
          ), ARRAY_A);
          foreach ((array) $customer_rows as $customer_row){ $customers_by_id[(int) $customer_row['id']] = $customer_row; }
        }
        $emails = array_values(array_unique(array_filter($emails)));
        if (!empty($emails)){
          $in = implode(',', array_fill(0, count($emails), '%s'));
          $customer_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, email, phone FROM %i WHERE email IN ({$in})",
            ...array_merge(array($p . 'customers'), $emails)
          ), ARRAY_A);
          foreach ((array) $customer_rows as $customer_row){ $customers_by_email[strtolower((string) $customer_row['email'])] = $customer_row; }
        }
        $phones = array_values(array_unique(array_filter($phones)));
        if (!empty($phones)){
          $in = implode(',', array_fill(0, count($phones), '%s'));
          $customer_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT id, email, phone FROM %i WHERE phone IN ({$in})",
            ...array_merge(array($p . 'customers'), $phones)
          ), ARRAY_A);
          foreach ((array) $customer_rows as $customer_row){ $customers_by_phone[(string) $customer_row['phone']] = $customer_row; }
        }

        foreach ($orders as $order){
          $processed++;
          $order_id = (int) $order->get_id();
          $cid = (int) $order->get_meta('_dracodesk_customer_id', true);
          if ($cid <= 0){
            $uid = (int) $order->get_customer_id();
            if ($uid > 0){ $cid = (int) get_user_meta($uid, 'dracodesk_customer_id', true); }
          }
          if ($cid <= 0){
            $email = strtolower(trim((string) $order->get_billing_email()));
            if ($email !== '' && isset($customers_by_email[$email])){ $cid = (int) $customers_by_email[$email]['id']; }
          }
          if ($cid <= 0){
            $phone = preg_replace('/[^0-9+]/', '', (string) $order->get_billing_phone());
            if ($phone !== '' && isset($customers_by_phone[$phone])){ $cid = (int) $customers_by_phone[$phone]['id']; }
          }
          if ($cid <= 0){
            $skipped++;
            continue;
          }

          $cid_by_order[$order_id] = $cid;

          // The link is written in bulk after the loop. Saving meta through the
          // order object costs ~45ms per order on HPOS (it rewrites the whole
          // meta collection), which turned a 200-order batch into 8 seconds.
          $existing_meta = (int) $order->get_meta('_dracodesk_customer_id', true);
          if ($existing_meta !== $cid){
            $meta_updates[$order_id] = $cid;
            $linked++;
          }
        }

        if (!empty($meta_updates)){
          if (dracodesk_orders_use_hpos()){
            $meta_table = $wpdb->prefix . 'wc_orders_meta';
            $meta_order_ids = array_values(array_filter(array_map('intval', array_keys($meta_updates))));
            $in_meta = implode(',', array_fill(0, count($meta_order_ids), '%d'));
            $wpdb->query($wpdb->prepare(
              "DELETE FROM %i WHERE order_id IN ({$in_meta}) AND meta_key = '_dracodesk_customer_id'",
              ...array_merge(array($meta_table), $meta_order_ids)
            ));
            $meta_values = array();
            $meta_args = array();
            foreach ($meta_updates as $meta_order_id => $meta_cid){
              $meta_values[] = '(%d, %s, %s)';
              array_push($meta_args, $meta_order_id, '_dracodesk_customer_id', (string) $meta_cid);
            }
            if (!empty($meta_values)){
              $wpdb->query($wpdb->prepare(
                "INSERT INTO %i (order_id, meta_key, meta_value) VALUES " . implode(', ', $meta_values),
                ...array_merge(array($meta_table), $meta_args)
              ));
            }
            // Raw writes bypass WooCommerce's object cache; drop the cached order
            // objects so the next reader sees the new meta.
            foreach ($meta_order_ids as $meta_order_id){
              wp_cache_delete($meta_order_id, 'orders');
            }
          } else {
            foreach ($meta_updates as $meta_order_id => $meta_cid){
              update_post_meta($meta_order_id, '_dracodesk_customer_id', $meta_cid);
            }
          }
        }

        // ---- Batch 2: upsert the resolved orders in one statement ----
        if (!empty($cid_by_order)){
          $order_ids = array_values(array_filter(array_map('intval', array_keys($cid_by_order))));
          $in = implode(',', array_fill(0, count($order_ids), '%d'));
          $existing_rows = $wpdb->get_results($wpdb->prepare(
            "SELECT woo_order_id, customer_id, total, status FROM %i WHERE woo_order_id IN ({$in})",
            ...array_merge(array($p . 'orders'), $order_ids)
          ), ARRAY_A);
          $existing_map = array();
          foreach ((array) $existing_rows as $existing_row){ $existing_map[(int) $existing_row['woo_order_id']] = $existing_row; }

          $value_sql = array();
          $value_args = array();
          foreach ($orders as $order){
            $order_id = (int) $order->get_id();
            if (!isset($cid_by_order[$order_id])){ continue; }
            $value_sql[] = '(%d, %d, %f, %s, %s, %s, %s)';
            $order_date = $order->get_date_created() ? $order->get_date_created()->format('Y-m-d H:i:s') : current_time('mysql');
            $cid = (int) $cid_by_order[$order_id];
            $value_args[] = $order_id;
            $value_args[] = $cid;
            $value_args[] = (float) $order->get_total();
            $value_args[] = (string) $order->get_status();
            $value_args[] = $order_date;
            $value_args[] = current_time('mysql');
            $value_args[] = current_time('mysql');

            // Truthful counters: only rows whose stored values actually differ.
            if (isset($existing_map[$order_id])){
              $old = $existing_map[$order_id];
              $changed = ((int) $old['customer_id'] !== $cid)
                || ((string) $old['status'] !== (string) $order->get_status())
                || (abs((float) $old['total'] - (float) $order->get_total()) > 0.005);
              if ($changed){ $updated++; } else { $unchanged++; }
            } else {
              $created++;
            }
          }

          if (!empty($value_sql)){
            $sql = "INSERT INTO %i (woo_order_id, customer_id, total, status, order_date, created_at, updated_at) VALUES "
              . implode(', ', $value_sql)
              . " ON DUPLICATE KEY UPDATE customer_id = VALUES(customer_id), total = VALUES(total), status = VALUES(status), order_date = VALUES(order_date), updated_at = VALUES(updated_at)";
            $result = $wpdb->query($wpdb->prepare($sql, array_merge(array($p . 'orders'), $value_args)));
            if ($result === false){
              $errors += count($value_sql);
              $debug_errors[] = 'Bulk upsert failed: ' . $wpdb->last_error;
            }
          }
        }
      }

      $done = (count($orders) < $batch);
      return new WP_REST_Response(array(
        'success' => $errors === 0,
        'processed' => $processed,
        'created' => $created,
        'updated' => $updated,
        'unchanged' => $unchanged,
        'linked' => $linked,
        'skipped' => $skipped,
        'errors' => $errors,
        'done' => $done,
        'next_offset' => $offset + count($orders),
        'total' => $total,
        /* translators: 1: processed orders, 2: created, 3: updated, 4: errors */
        'message' => sprintf(__('Synced %1$d orders: %2$d created, %3$d updated, %4$d errors', 'dracodesk'), $processed, $created, $updated, $errors),
        'debug_errors' => array_slice($debug_errors, 0, 10),
      ), 200);
    }
  ));

  // Sync order totals from WooCommerce (batched; grouped SQL)
  register_rest_route('dracodesk/v1','/admin/sync/orders_total',array(
    'methods'=> 'POST',
    'permission_callback'=> $permission_callback,
    'callback'=> function(WP_REST_Request $req){
      if (!function_exists('wc_get_orders')) {
        return new WP_REST_Response(array(
          'success' => false,
          'message' => __('WooCommerce is not active', 'dracodesk'),
          'processed' => 0,
          'created' => 0,
          'updated' => 0,
          'unchanged' => 0,
          'errors' => 1,
        ), 200);
      }

      global $wpdb;
      $p = $wpdb->prefix . 'dracodesk_';
      $batch = 200;
      $offset = max(0, (int) $req->get_param('offset'));

      $total = 0;
      if ($offset === 0){
        $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $p . 'customers'));
      }

      $rows = $wpdb->get_results(
        $wpdb->prepare("SELECT id, email, phone, wp_user_id FROM %i ORDER BY id ASC LIMIT %d OFFSET %d", $p . 'customers', $batch, $offset),
        ARRAY_A
      );
      $rows = is_array($rows) ? $rows : array();

      $processed = count($rows);
      $created = 0;
      $updated = 0;
      $unchanged = 0;
      $errors = 0;

      if (!empty($rows)){
        $uid_by_cid = array();
        $uids = array();
        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($row['wp_user_id']) ? (int) $row['wp_user_id'] : 0;
          if ($uid <= 0 && function_exists('dracodesk_find_wp_user_by_customer')){
            $uid = (int) dracodesk_find_wp_user_by_customer($cid);
          }
          $uid_by_cid[$cid] = $uid;
          if ($uid > 0){ $uids[] = $uid; }
        }
        $uids = array_values(array_unique($uids));
        if (!empty($uids)){
          if (function_exists('cache_users')){ cache_users($uids); }
          update_meta_cache('user', $uids);
        }

        $totals_by_uid = dracodesk_wc_orders_totals_by_customer($uids, false);

        $need_email = array();
        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int) $uid_by_cid[$cid] : 0;
          $sum = ($uid > 0 && isset($totals_by_uid[$uid])) ? (float) $totals_by_uid[$uid]['total'] : 0.0;
          $email = trim((string) $row['email']);
          if (abs($sum) < 0.005 && $email !== ''){ $need_email[$cid] = $email; }
        }
        $totals_by_email = !empty($need_email)
          ? dracodesk_wc_orders_totals_by_billing(array_values($need_email), 'email', false)
          : array();

        foreach ($rows as $row){
          $cid = (int) $row['id'];
          $uid = isset($uid_by_cid[$cid]) ? (int) $uid_by_cid[$cid] : 0;
          if ($uid <= 0){ continue; }

          $sum = isset($totals_by_uid[$uid]) ? (float) $totals_by_uid[$uid]['total'] : 0.0;
          if (abs($sum) < 0.005){
            $email = trim((string) $row['email']);
            if ($email !== '' && isset($totals_by_email[$email])){
              $sum = (float) $totals_by_email[$email]['total'];
            }
          }

          $current = get_user_meta($uid, '_dracodesk_total_spent', true);
          if (abs((float) $current - $sum) > 0.005){
            $saved = update_user_meta($uid, '_dracodesk_total_spent', $sum);
            if ($saved !== false){ $updated++; } else { $errors++; }
          } else {
            $unchanged++;
          }
        }
      }

      $done = (count($rows) < $batch);
      return new WP_REST_Response(array(
        'success' => true,
        'processed' => $processed,
        'created' => $created,
        'updated' => $updated,
        'unchanged' => $unchanged,
        'errors' => $errors,
        'done' => $done,
        'next_offset' => $offset + count($rows),
        'total' => $total,
        /* translators: %d: number of customers */
        'message' => sprintf(__('Synced order totals for %d customers', 'dracodesk'), $processed),
      ), 200);
    }
  ));

  // Calculate loyalty points
  register_rest_route('dracodesk/v1','/admin/sync/loyalty_points',array(
    'methods'=> 'POST',
    'permission_callback'=> function(){
      if (function_exists('dracodesk_core_module_guard') && !dracodesk_core_module_guard('loyalty')){
        return new WP_Error('module_locked', __('Module is locked.', 'dracodesk'), array('status' => 403));
      }
      return current_user_can('manage_options');
    },
    'callback'=> function(WP_REST_Request $req){
      // The reconcile moved to the add-on — includes/features/loyalty-sync.php.
      // The route, its registration and its module_locked gate all stay free; only the
      // decision behind them moved. The long note explaining WHY this step is a reconcile
      // of the summary row rather than a re-derivation from the orders table moved with
      // the code — read it there before changing anything here.
      //
      // A filter, not a direct call: this route must be able to ask "is there an engine?"
      // without knowing the add-on's function names. A null result IS that answer, and it
      // becomes 503 engine_unavailable — the same response rest/loyalty.php:191 already
      // returns for the moved add_transaction(). No engine, no write.
      //
      // The response contract is unchanged and still produced by the engine:
      // {success, processed, created, updated, errors, message}. DataSyncSettings.tsx
      // consumes those keys and was not touched by this move.
      $result = apply_filters('dracodesk_loyalty_sync_reconcile', null);

      if (!is_array($result) || empty($result['success'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'engine_unavailable'),503);
      }

      return new WP_REST_Response($result, 200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_data_sync');

function dracodesk_aggregate_kpi_data($req){
  $allow = true;
  if (function_exists('dracodesk_is_feature_unlocked')){
    $allow = dracodesk_is_feature_unlocked('analytics_advanced');
  }

  $dimensions = array('sales','orders','customers','products','revenue','profit','coupons','loyalty');
  $core_dimensions = 1;
  $aggregation_depth = count($dimensions) - $core_dimensions;

  return array(
    'allow' => $allow,
    'dimension_count' => count($dimensions),
    'aggregation_depth' => $aggregation_depth,
  );
}
