<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_coupon_normalize_code($code){
  $c = strtoupper(trim((string)$code));
  $c = preg_replace('/[^A-Z0-9]/', '', $c);
  return $c;
}

/**
 * Coupon start/expiry values are the merchant's wall-clock values (what the
 * admin date input shows). They are stored as `Y-m-d H:i:s` without conversion,
 * and every comparison must interpret them in the SITE timezone, never as a raw
 * UTC epoch. Doing otherwise makes a coupon in a +03:00 store expire three hours
 * early/late and can shift an edited start date by a whole day.
 */
function dracodesk_coupon_site_timezone(){
  if (function_exists('wp_timezone')){
    return wp_timezone();
  }
  return new DateTimeZone('UTC');
}

/**
 * Validate and normalize a coupon date to the stored wall-clock format.
 *
 * @return string|null|false Null for empty, false for an invalid date, the
 *                           normalized `Y-m-d H:i:s` string otherwise.
 */
function dracodesk_coupon_normalize_local_datetime($value){
  $value = trim((string)$value);
  if ($value === ''){ return null; }
  try {
    $dt = new DateTimeImmutable($value, dracodesk_coupon_site_timezone());
    return $dt->format('Y-m-d H:i:s');
  } catch (Throwable $e){
    return false;
  }
}

/**
 * Absolute Unix timestamp for a stored coupon date, interpreted in site time.
 *
 * @return int|null|false Null for empty, false for an invalid date.
 */
function dracodesk_coupon_local_timestamp($value){
  $normalized = dracodesk_coupon_normalize_local_datetime($value);
  if ($normalized === null || $normalized === false){
    return $normalized;
  }
  try {
    $dt = new DateTimeImmutable($normalized, dracodesk_coupon_site_timezone());
    return $dt->getTimestamp();
  } catch (Throwable $e){
    return false;
  }
}

function dracodesk_coupon_generate_code($length = 10){
  $length = max(6, min(32, (int)$length));
  $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for ($attempt = 0; $attempt < 50; $attempt++){
    $raw = '';
    for ($i = 0; $i < $length; $i++){
      $raw .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    $code = dracodesk_coupon_normalize_code($raw);
    if ($code === '') continue;
    global $wpdb;
    $p = dracodesk_table_prefix();
    $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE code=%s LIMIT 1", $p . 'coupons', $code));
    if (!$exists){
      return $code;
    }
  }
  return null;
}

function dracodesk_coupon_to_array($row){
  if (!is_array($row)) return null;
  
  // تحويل التصنيفات من string إلى array
  $allowed_categories = array();
  if (isset($row['allowed_categories']) && !empty($row['allowed_categories'])) {
    $allowed_categories = array_filter(array_map('intval', explode(',', $row['allowed_categories'])));
  }
  
  $excluded_categories = array();
  if (isset($row['excluded_categories']) && !empty($row['excluded_categories'])) {
    $excluded_categories = array_filter(array_map('intval', explode(',', $row['excluded_categories'])));
  }
  
  return array(
    'id' => isset($row['id']) ? (int)$row['id'] : 0,
    'code' => isset($row['code']) ? (string)$row['code'] : '',
    'description' => isset($row['description']) ? (string)$row['description'] : '',
    'type' => isset($row['type']) ? (string)$row['type'] : '',
    'value' => isset($row['value']) ? (float)$row['value'] : 0.0,
    'usage_mode' => !empty($row['usage_mode']) ? (string)$row['usage_mode'] : 'single',
    'min_amount' => isset($row['min_amount']) ? (float)$row['min_amount'] : 0.0,
    'max_uses' => array_key_exists('max_uses', $row) ? ($row['max_uses'] !== null ? (int)$row['max_uses'] : null) : null,
    'requires_login' => array_key_exists('requires_login', $row) ? (int)$row['requires_login'] : 0,
    'assigned_count' => array_key_exists('assigned_count', $row) ? (int)$row['assigned_count'] : 0,
    'starts_at' => isset($row['starts_at']) ? ($row['starts_at'] ? (string)$row['starts_at'] : null) : null,
    'expires_at' => isset($row['expires_at']) ? ($row['expires_at'] ? (string)$row['expires_at'] : null) : null,
    'status' => isset($row['status']) ? (string)$row['status'] : 'active',
    'status_reason' => isset($row['status_reason']) ? (string)$row['status_reason'] : '',
    'uses' => isset($row['uses']) ? (int)$row['uses'] : 0,
    'customer_id' => isset($row['customer_id']) && $row['customer_id'] !== null ? (int)$row['customer_id'] : null,
    'free_shipping' => isset($row['free_shipping']) ? (int)$row['free_shipping'] : 0,
    'categories_restricted' => isset($row['categories_restricted']) ? (int)$row['categories_restricted'] : 0,
    'allowed_categories' => $allowed_categories,
    'excluded_categories' => $excluded_categories,
  );
}

function dracodesk_coupon_get_by_code($code){
  $code = dracodesk_coupon_normalize_code($code);
  if ($code === '') return null;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM %i WHERE code=%s LIMIT 1", $p . 'coupons', $code), ARRAY_A);
  return $row ? dracodesk_coupon_to_array($row) : null;
}

function dracodesk_coupon_get_by_id($id){
  $id = (int)$id;
  if ($id <= 0) return null;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM %i WHERE id=%d LIMIT 1", $p . 'coupons', $id), ARRAY_A);
  return $row ? dracodesk_coupon_to_array($row) : null;
}

/**
 * عدد الكوبونات النشطة فعلياً، بحكم التعريف.
 *
 * النشط = status='active' وليس تاريخ انتهائه بعد. الكوبون المنتهي الذي لم
 * يمرّ عليه cron بعد (cron كل ساعة) لا يُحتسب، وهو نفس التعريف الذي تعرضه
 * بطاقة «الكوبونات النشطة» في لوحة الإدارة.
 */
function dracodesk_coupon_active_count($exclude_id = 0){
  global $wpdb;
  $p = dracodesk_table_prefix();
  // Compare against the store wall clock, the same frame the stored coupon
  // dates use. CURRENT_TIMESTAMP follows the DB session timezone and can mark
  // coupons expired hours early on non-UTC stores.
  $now_local = current_time('mysql');
  $exclude_id = (int) $exclude_id;
  if ($exclude_id > 0){
    return (int) $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM %i WHERE status='active' AND (expires_at IS NULL OR expires_at > %s) AND id <> %d",
      $p . 'coupons',
      $now_local,
      $exclude_id
    ));
  }
  return (int) $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM %i WHERE status='active' AND (expires_at IS NULL OR expires_at > %s)",
    $p . 'coupons',
    $now_local
  ));
}

function dracodesk_coupon_create($data){
  global $wpdb;
  $p = dracodesk_table_prefix();

  // Coupons are fully free and unlimited. Every option below is read and
  // stored for all installs; there is no plan gate and no active-coupon cap.
  $description = isset($data['description']) ? sanitize_text_field($data['description']) : '';
  $type = isset($data['type']) ? sanitize_text_field($data['type']) : '';
  $value = isset($data['value']) ? (float)$data['value'] : 0.0;
  $status = isset($data['status']) ? sanitize_text_field($data['status']) : 'active';
  $free_shipping = isset($data['free_shipping']) ? (int)$data['free_shipping'] : 0;

  // تواريخ البدء والانتهاء مجانية دائماً (بديهي لأي كوبون).
  $expires_at = isset($data['expires_at']) ? sanitize_text_field($data['expires_at']) : '';
  $starts_at = isset($data['starts_at']) ? sanitize_text_field($data['starts_at']) : '';

  // All coupon fields are free: usage mode, audience targeting, customer
  // assignment, category restrictions, max uses and minimum order value.
  $max_uses = array_key_exists('max_uses', $data) ? (int)$data['max_uses'] : null;
  $min_amount = array_key_exists('min_amount', $data) ? (float)$data['min_amount'] : 0.0;

  $usage_mode = isset($data['usage_mode']) ? sanitize_text_field($data['usage_mode']) : 'single';
  $requires_login = array_key_exists('requires_login', $data) ? (int)$data['requires_login'] : 0;
  if (!in_array($requires_login, array(-1, 0, 1), true)){ $requires_login = 0; }
  $customer_ids = isset($data['customer_ids']) && is_array($data['customer_ids']) ? $data['customer_ids'] : null;
  $categories_restricted = isset($data['categories_restricted']) ? (int)$data['categories_restricted'] : 0;
  $allowed_categories = isset($data['allowed_categories']) && is_array($data['allowed_categories']) ? implode(',', array_filter(array_map('intval', $data['allowed_categories']))) : '';
  $excluded_categories = isset($data['excluded_categories']) && is_array($data['excluded_categories']) ? implode(',', array_filter(array_map('intval', $data['excluded_categories']))) : '';

  // Single-customer locking is intentionally ignored on create: customer targeting is
  // unified through coupon_customers (customer_ids array). The coupons.customer_id column
  // is kept only for backward compatibility with legacy rows and still enforced in
  // dracodesk_coupon_validate_for_customer().
  $customer_id = 0;

  if ($type === '' || !in_array($type, array('percent','fixed'), true)){
    return array('success'=>false,'error'=>'invalid_type');
  }
  // A negative value is never a discount: with free shipping enabled it would
  // otherwise slip past the `value <= 0` guard and create a negative coupon.
  if ($value < 0){
    return array('success'=>false,'error'=>'invalid_value');
  }
  // السماح بقيمة 0 إذا كان الشحن المجاني مفعّل
  if ($value <= 0 && $free_shipping !== 1){
    return array('success'=>false,'error'=>'invalid_value');
  }
  if ($type === 'percent' && $value > 100){
    return array('success'=>false,'error'=>'invalid_value');
  }
  if (!in_array($status, array('active','inactive','expired'), true)){
    $status = 'active';
  }
  if (!in_array($usage_mode, array('single','multi'), true)){
    $usage_mode = 'single';
  }
  if ($min_amount < 0){
    $min_amount = 0.0;
  }
  if ($max_uses !== null){
    $max_uses = (int)$max_uses;
    if ($max_uses <= 0){
      $max_uses = null;
    }
  }

  $code = isset($data['code']) ? dracodesk_coupon_normalize_code($data['code']) : '';
  if ($code === ''){
    $code = dracodesk_coupon_generate_code(10);
  }
  if ($code === null || $code === ''){
    return array('success'=>false,'error'=>'code_generate_failed');
  }

  $expires_sql = null;
  if ($expires_at !== ''){
    $expires_sql = dracodesk_coupon_normalize_local_datetime($expires_at);
    if ($expires_sql === false){
      return array('success'=>false,'error'=>'invalid_expires_at');
    }
  }

  $starts_sql = null;
  if ($starts_at !== ''){
    $starts_sql = dracodesk_coupon_normalize_local_datetime($starts_at);
    if ($starts_sql === false){
      return array('success'=>false,'error'=>'invalid_starts_at');
    }
  }

  $normalized_customer_ids = array();
  if (is_array($customer_ids)){
    foreach($customer_ids as $cid){
      $cid = (int)$cid;
      if ($cid > 0){ $normalized_customer_ids[] = $cid; }
    }
    $normalized_customer_ids = array_values(array_unique($normalized_customer_ids));
  }

  if ($requires_login === 1 || $requires_login === -1){
    $normalized_customer_ids = array();
  }

  $wpdb->query('START TRANSACTION');
  try {
    // $wpdb->insert() builds the placeholder list itself and maps NULL values
    // to SQL NULL, so the conditional `%d`/`%s`/NULL fragments are unnecessary.
    $coupon_data = array(
      'code'                  => $code,
      'description'           => $description,
      'type'                  => $type,
      'value'                 => $value,
      'usage_mode'            => $usage_mode,
      'min_amount'            => $min_amount,
      'max_uses'              => $max_uses,
      'requires_login'        => (int) $requires_login,
      'starts_at'             => $starts_sql,
      'expires_at'            => $expires_sql,
      'status'                => $status,
      'status_reason'         => '',
      'uses'                  => 0,
      'customer_id'           => $customer_id > 0 ? (int) $customer_id : null,
      'free_shipping'         => (int) $free_shipping,
      'categories_restricted' => (int) $categories_restricted,
      'allowed_categories'    => $allowed_categories,
      'excluded_categories'   => $excluded_categories,
    );
    $coupon_formats = array('%s', '%s', '%s', '%f', '%s', '%f', '%d', '%d', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%s', '%s');

    $ins = $wpdb->insert($p . 'coupons', $coupon_data, $coupon_formats);
    if (!$ins){
      $wpdb->query('ROLLBACK');
      return array('success'=>false,'error'=>'insert_failed');
    }

    $new_id = (int)$wpdb->insert_id;
    if ($new_id <= 0){
      $wpdb->query('ROLLBACK');
      return array('success'=>false,'error'=>'insert_failed');
    }

    if (!empty($normalized_customer_ids)){
      if (!dracodesk_coupon_assign_customers($new_id, $normalized_customer_ids)){
        $wpdb->query('ROLLBACK');
        return array('success'=>false,'error'=>'insert_failed');
      }
    }

    $wpdb->query('COMMIT');
    return array('success'=>true,'data'=>dracodesk_coupon_get_by_id($new_id));
  } catch (Throwable $e){
    $wpdb->query('ROLLBACK');
    return array('success'=>false,'error'=>'insert_failed');
  }
}

/**
 * Assign a list of customers to a coupon in bulk.
 *
 * The create/edit paths used to run one INSERT per selected customer inside the
 * transaction: picking 200 customers meant 200 round-trips and was the slowest
 * part of creating a targeted coupon. A single multi-row INSERT IGNORE per chunk
 * is one statement and the duplicate-key rule stays the same.
 *
 * @param int   $coupon_id
 * @param int[] $customer_ids
 * @return bool False when the write failed (the caller rolls the transaction back).
 */
function dracodesk_coupon_assign_customers($coupon_id, $customer_ids){
  $coupon_id = (int)$coupon_id;
  if ($coupon_id <= 0) return false;
  if (!is_array($customer_ids) || empty($customer_ids)) return true;

  $ids = array();
  foreach ($customer_ids as $cid){
    $cid = (int)$cid;
    if ($cid > 0){ $ids[] = $cid; }
  }
  $ids = array_values(array_unique($ids));
  if (empty($ids)) return true;

  global $wpdb;
  $p = dracodesk_table_prefix();
  foreach (array_chunk($ids, 500) as $chunk){
    $placeholders = array();
    $values = array();
    foreach ($chunk as $cid){
      $placeholders[] = '(%d,%d)';
      $values[] = $coupon_id;
      $values[] = (int)$cid;
    }
    $sql = "INSERT IGNORE INTO %i (coupon_id, customer_id) VALUES " . implode(',', $placeholders);
    $res = $wpdb->query($wpdb->prepare($sql, ...array_merge(array($p . 'coupon_customers'), $values))); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql only contains (%d,%d) placeholder groups built above; every value is passed to prepare().
    if ($res === false) return false;
  }
  return true;
}

function dracodesk_coupon_is_assigned_to_customer($coupon_id, $customer_id){
  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  if ($coupon_id <= 0 || $customer_id <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $exists = $wpdb->get_var($wpdb->prepare(
    "SELECT id FROM %i WHERE coupon_id=%d AND customer_id=%d LIMIT 1", $p . 'coupon_customers',
    $coupon_id,
    $customer_id
  ));
  return !empty($exists);
}

function dracodesk_coupon_has_assignments($coupon_id){
  $coupon_id = (int)$coupon_id;
  if ($coupon_id <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $c = $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE coupon_id=%d", $p . 'coupon_customers', $coupon_id));
  // COUNT(*) always returns a row on success; null means the query failed
  // (missing/corrupt table). Fail closed: treat the coupon as assigned so it
  // cannot silently become public for every customer.
  if ($c === null) return true;
  return (int)$c > 0;
}

function dracodesk_coupon_active_post_statuses(){
  return array('wc-checkout-draft','wc-pending','wc-on-hold','wc-processing','wc-completed');
}

function dracodesk_coupon_count_active_redemptions($coupon_id){
  $coupon_id = (int)$coupon_id;
  if ($coupon_id <= 0) return 0;
  global $wpdb;
  $p = dracodesk_table_prefix();

  $order_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT order_id FROM %i WHERE coupon_id=%d AND order_id IS NOT NULL", $p . 'coupon_redemptions',
    $coupon_id
  ));
  // Null means the query failed. Fail closed for a limited coupon: report more
  // active redemptions than any sane max_uses so the coupon is not handed out.
  if ($order_ids === null) return PHP_INT_MAX;
  if (!is_array($order_ids) || empty($order_ids)) return 0;
  $order_ids = array_values(array_filter(array_map('intval', $order_ids), function($x){ return $x > 0; }));
  if (empty($order_ids)) return 0;

  $wc_statuses = dracodesk_coupon_active_post_statuses();
  $statuses = array_map(function($s){ return strpos($s, 'wc-') === 0 ? substr($s, 3) : $s; }, $wc_statuses);

  // HPOS: wp_posts does not hold the order status, so the classic join below
  // would count zero and let max_uses slip through until mark_used() catches it.
  $use_hpos = false;
  if (class_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil') && method_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil', 'custom_orders_table_usage_is_enabled')){
    $use_hpos = (bool) \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
  }
  if ($use_hpos && function_exists('wc_get_orders')){
    $matching = wc_get_orders(array(
      'type'    => 'shop_order',
      'status'  => $statuses,
      'return'  => 'ids',
      'limit'   => -1,
      'include' => $order_ids,
    ));
    return is_array($matching) ? count($matching) : 0;
  }

  $id_in = implode(',', array_fill(0, count($order_ids), '%d'));
  $status_in = implode(',', array_fill(0, count($wc_statuses), '%s'));
  $sql = "SELECT COUNT(*) FROM %i WHERE ID IN (" . $id_in . ") AND post_status IN (" . $status_in . ")";
  return (int) $wpdb->get_var($wpdb->prepare($sql, $wpdb->posts, ...array_merge($order_ids, $wc_statuses))); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $id_in and $status_in are %d/%s placeholder lists built with array_fill(); every value is passed to prepare().
}

/**
 * Bulletproof check: Has this customer EVER used this single-use coupon?
 * Checks by customer_id OR customer_email to prevent reuse via different accounts.
 * Returns true if ANY redemption record exists (regardless of order status).
 */
function dracodesk_coupon_customer_has_any_redemption($coupon_id, $customer_id, $customer_email){
  global $wpdb;
  $p = dracodesk_table_prefix();
  
  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  
  if ($coupon_id <= 0) return false;
  
  $email = '';
  if (is_string($customer_email) && $customer_email !== ''){
    $email = function_exists('sanitize_email') ? sanitize_email($customer_email) : trim(strtolower($customer_email));
  }
  
  // Must have at least one identifier
  if ($customer_id <= 0 && $email === '') return false;
  
  // Build query: check by customer_id OR customer_email
  $where_parts = array();
  $params = array($coupon_id);
  
  if ($customer_id > 0){
    $where_parts[] = 'customer_id=%d';
    $params[] = $customer_id;
  }
  
  if ($email !== ''){
    $where_parts[] = 'customer_email=%s';
    $params[] = $email;
  }
  
  $where_clause = implode(' OR ', $where_parts);
  
  // Direct SQL query: check if ANY record exists
  $count = $wpdb->get_var($wpdb->prepare( // phpcs:ignore PluginCheck.Security.DirectDB.UnescapedDBParameter -- $where_clause is built only from %d/%s fragments whose values are accumulated in $params for prepare().
    "SELECT COUNT(*) FROM %i WHERE coupon_id=%d AND (" . $where_clause . ") LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $where_clause is a fixed set of %d/%s predicates with matching values in $params.
    $p . 'coupon_redemptions',
    ...$params
  ));
  // Null means the query failed (missing/corrupt table). For a single-use check
  // the safe answer is "already used", never "free to use".
  if ($count === null) return true;
  return (int)$count > 0;
}

function dracodesk_coupon_customer_active_redemption_state($coupon_id, $customer_id, $customer_email, $exclude_order_id = null){
  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  $exclude_order_id = $exclude_order_id !== null ? (int)$exclude_order_id : null;
  if ($coupon_id <= 0) return '';

  $email = '';
  if (is_string($customer_email) && $customer_email !== ''){
    $email = function_exists('sanitize_email') ? sanitize_email($customer_email) : trim(strtolower($customer_email));
  }

  if ($customer_id <= 0 && $email === '') return '';

  global $wpdb;
  $p = dracodesk_table_prefix();
  $statuses = dracodesk_coupon_active_post_statuses();
  $status_in = implode(',', array_fill(0, count($statuses), '%s'));

  $extra = '';
  $extra_params = array();
  if ($customer_id > 0){
    $extra .= ' AND r.customer_id=%d';
    $extra_params[] = $customer_id;
  } else {
    $extra .= ' AND r.customer_email=%s';
    $extra_params[] = $email;
  }
  if ($exclude_order_id !== null && $exclude_order_id > 0){
    $extra .= ' AND (r.order_id IS NULL OR r.order_id<>%d)';
    $extra_params[] = $exclude_order_id;
  }

  $sql = "SELECT o.post_status FROM %i r INNER JOIN %i o ON o.ID=r.order_id WHERE r.coupon_id=%d AND r.order_id IS NOT NULL AND o.post_status IN ({$status_in}) " . $extra . " ORDER BY r.used_at DESC LIMIT 1";
  $ps = $wpdb->get_var($wpdb->prepare(
    $sql,
    ...array_merge(array($p . 'coupon_redemptions', $wpdb->posts, $coupon_id), $statuses, $extra_params)
  ));
  if (!is_string($ps) || $ps === '') return '';
  if (strpos($ps, 'wc-') === 0){
    return substr($ps, 3);
  }
  return $ps;
}

function dracodesk_coupon_validate_for_customer($coupon, $customer_id, $customer_email = null){
  $customer_id = (int)$customer_id;
  if (!is_array($coupon)) return array('valid'=>false,'error'=>'not_found');

  if (($coupon['status'] ?? '') !== 'active'){
    return array('valid'=>false,'error'=>'inactive');
  }

  $starts_at = isset($coupon['starts_at']) ? $coupon['starts_at'] : null;
  if (!empty($starts_at)){
    $ts0 = dracodesk_coupon_local_timestamp((string)$starts_at);
    if ($ts0 !== false && $ts0 !== null && $ts0 > time()){
      return array('valid'=>false,'error'=>'not_started');
    }
  }

  $expires_at = isset($coupon['expires_at']) ? $coupon['expires_at'] : null;
  if (!empty($expires_at)){
    $ts = dracodesk_coupon_local_timestamp((string)$expires_at);
    if ($ts !== false && $ts !== null && $ts < time()){
      return array('valid'=>false,'error'=>'expired');
    }
  }

  $locked_customer_id = isset($coupon['customer_id']) ? (int)$coupon['customer_id'] : 0;
  if ($locked_customer_id > 0){
    if ($customer_id <= 0){
      return array('valid'=>false,'error'=>'not_for_customer');
    }
    if ($locked_customer_id !== $customer_id){
      return array('valid'=>false,'error'=>'not_for_customer');
    }
  } else {
    $coupon_id = isset($coupon['id']) ? (int)$coupon['id'] : 0;
    if ($coupon_id > 0 && function_exists('dracodesk_coupon_has_assignments') && dracodesk_coupon_has_assignments($coupon_id)){
      if ($customer_id <= 0){
        return array('valid'=>false,'error'=>'not_for_customer');
      }
      if (!function_exists('dracodesk_coupon_is_assigned_to_customer') || !dracodesk_coupon_is_assigned_to_customer($coupon_id, $customer_id)){
        return array('valid'=>false,'error'=>'not_for_customer');
      }
    }
  }

  $max_uses = isset($coupon['max_uses']) ? $coupon['max_uses'] : null;
  if ($max_uses !== null){
    $mu = (int)$max_uses;
    if ($mu > 0){
      $coupon_id = isset($coupon['id']) ? (int)$coupon['id'] : 0;
      if ($coupon_id > 0 && function_exists('dracodesk_coupon_count_active_redemptions')){
        if (dracodesk_coupon_count_active_redemptions($coupon_id) >= $mu){
          return array('valid'=>false,'error'=>'max_uses_reached');
        }
      } else {
        if ((int)($coupon['uses'] ?? 0) >= $mu){
          return array('valid'=>false,'error'=>'max_uses_reached');
        }
      }
    }
  }

  $coupon_id = isset($coupon['id']) ? (int)$coupon['id'] : 0;
  $usage_mode = isset($coupon['usage_mode']) ? (string)$coupon['usage_mode'] : 'single';
  if ($usage_mode !== 'multi'){ $usage_mode = 'single'; }
  
  // BULLETPROOF: For single-use coupons, check if customer has EVER used it
  if ($usage_mode === 'single' && $coupon_id > 0){
    if (function_exists('dracodesk_coupon_customer_has_any_redemption')){
      // Direct SQL check: has this customer (by ID or email) used this coupon?
      if (dracodesk_coupon_customer_has_any_redemption($coupon_id, $customer_id, (string)$customer_email)){
        return array('valid'=>false,'error'=>'already_used');
      }
    }
  }

  return array('valid'=>true);
}

function dracodesk_coupon_mark_used($coupon_id, $customer_id, $order_id = null){
  global $wpdb;
  $p = dracodesk_table_prefix();

  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  $order_id = $order_id !== null ? (int)$order_id : null;
  $customer_email = null;
  if (func_num_args() >= 4){
    $ce = func_get_arg(3);
    if (is_string($ce) && $ce !== ''){
      $customer_email = function_exists('sanitize_email') ? sanitize_email($ce) : trim(strtolower($ce));
      if ($customer_email === ''){ $customer_email = null; }
    }
  }

  if ($coupon_id <= 0) return false;

  $wpdb->query('START TRANSACTION');
  try {
    $row = $wpdb->get_row($wpdb->prepare("SELECT id, uses, max_uses, status FROM %i WHERE id=%d LIMIT 1 FOR UPDATE", $p . 'coupons', $coupon_id), ARRAY_A);
    if (!$row || empty($row['id'])){
      $wpdb->query('ROLLBACK');
      return false;
    }

    if (isset($row['status']) && (string)$row['status'] !== 'active'){
      $wpdb->query('ROLLBACK');
      return false;
    }

    $cur_uses = isset($row['uses']) ? (int)$row['uses'] : 0;
    $max_uses = array_key_exists('max_uses', $row) ? ($row['max_uses'] !== null ? (int)$row['max_uses'] : null) : null;
    if ($max_uses !== null && $max_uses > 0 && $cur_uses >= $max_uses){
      $wpdb->query('ROLLBACK');
      return false;
    }

    // Prevent duplicates for the same order to avoid double-counting on status changes.
    if ($order_id !== null){
      $existing = $wpdb->get_var($wpdb->prepare(
        "SELECT id FROM %i WHERE coupon_id=%d AND order_id=%d LIMIT 1", $p . 'coupon_redemptions',
        $coupon_id,
        (int)$order_id
      ));
      if (!empty($existing)){
        $wpdb->query('ROLLBACK');
        return true;
      }
    }

    $redemption_data = array(
      'coupon_id'      => $coupon_id,
      'customer_id'    => $customer_id > 0 ? (int) $customer_id : null,
      'customer_email' => !empty($customer_email) ? $customer_email : null,
      'order_id'       => $order_id !== null ? (int) $order_id : null,
      'used_at'        => current_time('mysql'),
    );
    $redemption_formats = array('%d', '%d', '%s', '%d', '%s');
    $ins = $wpdb->insert($p . 'coupon_redemptions', $redemption_data, $redemption_formats);
    if ($ins === false){
      $wpdb->query('ROLLBACK');
      return false;
    }

    // Atomic increment and optionally expire when limit reached.
    if ($max_uses !== null && $max_uses > 0){
      $new_uses = $cur_uses + 1;
      if ($new_uses >= $max_uses){
        $wpdb->query($wpdb->prepare("UPDATE %i SET uses=%d, status='expired' WHERE id=%d", $p . 'coupons', $new_uses, $coupon_id));
      } else {
        $wpdb->query($wpdb->prepare("UPDATE %i SET uses=%d WHERE id=%d", $p . 'coupons', $new_uses, $coupon_id));
      }
    } else {
      $wpdb->query($wpdb->prepare("UPDATE %i SET uses = uses + 1 WHERE id=%d", $p . 'coupons', $coupon_id));
    }

    $wpdb->query('COMMIT');
    return true;
  } catch (Throwable $e){
    $wpdb->query('ROLLBACK');
    return false;
  }
}

/**
 * Check whether any of the given order IDs has one of the target statuses.
 *
 * Replaces the previous N+1 pattern (fetching order_ids then calling wc_get_order()
 * in a loop per ID). This helper issues a single SQL query on wp_posts.post_status
 * for the classic storage, or a single wc_get_orders(return => 'ids') filtered by
 * status when HPOS (custom orders table) is enabled. Either way it is O(1) queries
 * instead of O(N) heavy WC_Order object loads.
 *
 * @param array  $order_ids       List of order IDs (ints).
 * @param array  $target_statuses WooCommerce order statuses WITHOUT the "wc-" prefix (e.g. ['processing','completed']).
 * @return bool True if at least one order has one of the target statuses.
 */
function dracodesk_coupon_orders_have_status($order_ids, $target_statuses){
  if (!is_array($order_ids) || empty($order_ids)) return false;
  if (!is_array($target_statuses) || empty($target_statuses)) return false;

  $order_ids = array_values(array_filter(array_map('intval', $order_ids), function($x){ return $x > 0; }));
  if (empty($order_ids)) return false;

  $target_statuses = array_values(array_filter(array_map('strval', $target_statuses), function($x){ return $x !== ''; }));
  if (empty($target_statuses)) return false;

  // HPOS (Custom Orders Table): delegate to wc_get_orders which handles storage internally.
  $use_hpos = false;
  if (class_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil') && method_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil', 'custom_orders_table_usage_is_enabled')){
    $use_hpos = (bool) \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
  }
  if ($use_hpos && function_exists('wc_get_orders')){
    // Single query returning only IDs (lightweight), filtered by status internally.
    $matching = wc_get_orders(array(
      'type'   => 'shop_order',
      'status' => $target_statuses,
      'return' => 'ids',
      'limit'  => 1,
      'orderby'=> 'none',
      'post__in' => $order_ids,
    ));
    return !empty($matching);
  }

  // Classic storage: single SQL query on wp_posts.post_status (wc- prefixed statuses).
  global $wpdb;
  $wc_statuses = array();
  foreach ($target_statuses as $s){
    $wc_statuses[] = 'wc-' . $s;
  }
  $in = implode(',', array_fill(0, count($wc_statuses), '%s'));
  $id_in = implode(',', array_fill(0, count($order_ids), '%d'));
  $sql = "SELECT 1 FROM %i WHERE ID IN (" . $id_in . ") AND post_type IN ('shop_order','shop_order_placehold') AND post_status IN (" . $in . ") LIMIT 1";
  $params = array_merge(array($wpdb->posts), $order_ids, $wc_statuses);
  $found = $wpdb->get_var($wpdb->prepare($sql, ...$params)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $sql contains only %d/%s placeholder lists built with array_fill(); every value is passed to prepare().
  return !empty($found);
}

function dracodesk_coupon_customer_has_non_released_redemption($coupon_id, $customer_id){
  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  if ($coupon_id <= 0 || $customer_id <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();

  $order_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT order_id FROM %i WHERE coupon_id=%d AND customer_id=%d AND order_id IS NOT NULL ORDER BY used_at DESC LIMIT 30", $p . 'coupon_redemptions',
    $coupon_id,
    $customer_id
  ));

  if (!is_array($order_ids) || empty($order_ids)) return false;

  // Single lightweight status check instead of looping wc_get_order() per ID.
  return dracodesk_coupon_orders_have_status($order_ids, array('pending','on-hold','processing','completed'));
}

function dracodesk_coupon_email_has_confirmed_redemption($coupon_id, $customer_email){
  $coupon_id = (int)$coupon_id;
  $email = is_string($customer_email) ? (string)$customer_email : '';
  $email = $email !== '' ? (function_exists('sanitize_email') ? sanitize_email($email) : trim(strtolower($email))) : '';
  if ($coupon_id <= 0 || $email === '') return false;
  global $wpdb;
  $p = dracodesk_table_prefix();

  $order_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT order_id FROM %i WHERE coupon_id=%d AND customer_email=%s AND order_id IS NOT NULL ORDER BY used_at DESC LIMIT 60", $p . 'coupon_redemptions',
    $coupon_id,
    $email
  ));

  if (!is_array($order_ids) || empty($order_ids)) return false;

  return dracodesk_coupon_orders_have_status($order_ids, array('processing','completed'));
}

function dracodesk_coupon_customer_has_confirmed_redemption($coupon_id, $customer_id){
  $coupon_id = (int)$coupon_id;
  $customer_id = (int)$customer_id;
  if ($coupon_id <= 0 || $customer_id <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();

  $order_ids = $wpdb->get_col($wpdb->prepare(
    "SELECT order_id FROM %i WHERE coupon_id=%d AND customer_id=%d AND order_id IS NOT NULL ORDER BY used_at DESC LIMIT 60", $p . 'coupon_redemptions',
    $coupon_id,
    $customer_id
  ));

  if (!is_array($order_ids) || empty($order_ids)) return false;

  return dracodesk_coupon_orders_have_status($order_ids, array('processing','completed'));
}

function dracodesk_coupon_release_redemptions_by_order($order_id){
  $order_id = (int)$order_id;
  if ($order_id <= 0) return false;
  global $wpdb;
  $p = dracodesk_table_prefix();

  $wpdb->query('START TRANSACTION');
  try {
    $counts = $wpdb->get_results($wpdb->prepare(
      "SELECT coupon_id, COUNT(*) AS c FROM %i WHERE order_id=%d GROUP BY coupon_id", $p . 'coupon_redemptions',
      $order_id
    ), ARRAY_A);

    $del = $wpdb->query($wpdb->prepare("DELETE FROM %i WHERE order_id=%d", $p . 'coupon_redemptions', $order_id));

    if (is_array($counts)){
      foreach($counts as $row){
        $cid = isset($row['coupon_id']) ? (int)$row['coupon_id'] : 0;
        $c = isset($row['c']) ? (int)$row['c'] : 0;
        if ($cid > 0 && $c > 0){
          $wpdb->query($wpdb->prepare("UPDATE %i SET uses = GREATEST(uses - %d, 0) WHERE id=%d", $p . 'coupons', $c, $cid));
          // لا إعادة تنشيط هنا.
          // الكود القديم هنا كان يعيد expired→active تلقائياً (تسريب مقاعد صامت
          // يتجاوز حارس التاجر وقراره). الاسترجاع يحرّر الاستخدام فقط، والتنشيط
          // قرار التاجر وحده عبر الحارس.
        }
      }
    }

    $wpdb->query('COMMIT');
    return $del !== false;
  } catch (Throwable $e){
    $wpdb->query('ROLLBACK');
    return false;
  }
}

function dracodesk_coupon_expire_overdue(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  // Stored coupon dates are site wall-clock values, so compare with the same
  // frame instead of the DB session's CURRENT_TIMESTAMP.
  $now_local = current_time('mysql');
  $affected = $wpdb->query($wpdb->prepare(
    "UPDATE %i SET status='expired' WHERE status='active' AND expires_at IS NOT NULL AND expires_at <= %s", $p . 'coupons',
    $now_local
  ));
  return $affected;
}


