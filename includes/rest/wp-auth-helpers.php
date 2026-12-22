<?php
/**
 * WordPress Authentication Helpers
 *
 * Helper functions for unified WordPress authentication system.
 *
 * EMAIL IS THE ONLY IDENTITY IN THE FREE CORE.
 *
 * A real, deliverable email is required for every customer. The paid `phone_auth`
 * module owns every phone decision: the free core keeps the gate, the routes and
 * the settings-shaped format rule (`dracodesk_interface_phone_ok()`, which is
 * pure and needs no library), and asks the add-on for the canonical number
 * through a filter.
 *
 * The old shadow-address shape (phone_[normalized]@dracodesk.invalid) and the
 * number canonicalizer are gone: registration and password reset are email-only,
 * and the number library is a paid capability.
 */

if (!defined('ABSPATH')) { exit; }

/**
 * Get WordPress user by email address
 *
 * Email-only by design. Phone login is handled by the paid module, which
 * answers `dracodesk_login_by_phone` from rest/login.php.
 *
 * @param string $email Email address
 * @return WP_User|null WordPress user or null
 */
function dracodesk_get_wp_user_by_identity($email){
    if (empty($email) || !is_email($email)) {
        return null;
    }

    $user = get_user_by('email', $email);
    if ($user) {
        return $user;
    }

    return get_user_by('login', $email);
}

/**
 * Get the appropriate customer role based on WooCommerce availability
 * 
 * Returns 'customer' if WooCommerce is active (for full WooCommerce integration)
 * Returns 'subscriber' if WooCommerce is not active (for basic WordPress functionality)
 * 
 * @return string The appropriate role name
 */
function dracodesk_get_customer_role(){
    // Check if WooCommerce is active - use 'customer' role for full integration
    if (class_exists('WooCommerce') || function_exists('wc_get_order')) {
        $role = 'customer';
    } else {
        // Fallback to 'subscriber' if WooCommerce is not available
        $role = 'subscriber';
    }

    /**
     * Filter the role assigned to a NEWLY registered customer.
     *
     * Existing users are never re-roled by the plugin or by the data sync; this
     * filter only affects `wp_insert_user()` during registration. A site that
     * runs a membership plugin can return its own role here without editing the
     * plugin.
     *
     * @param string $role Default role ('customer' with WooCommerce, else 'subscriber').
     */
    return (string) apply_filters('dracodesk_customer_role', $role);
}

/**
 * Existing columns of the customers table, resolved once per request.
 *
 * The auth flows have to tolerate a partially-migrated install (the activation
 * path creates tables progressively), so every optional column is written only
 * when it is actually present.
 */
function dracodesk_customer_table_columns(){
  static $cols = null;
  if (is_array($cols)) return $cols;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $rows = $wpdb->get_col($wpdb->prepare("SHOW COLUMNS FROM %i", $p . 'customers'));
  $cols = is_array($rows) ? array_fill_keys($rows, true) : array();
  return $cols;
}

/**
 * Resolve a customer's email, backfilling an empty `customers.email` from the
 * linked WordPress account.
 *
 * `wp_users.user_email` is the account's own identity (set at registration or
 * by the user/merchant in WordPress), not an order-supplied billing address, so
 * mirroring it into the customer row is safe. This keeps password recovery and
 * the profile screen working for legacy rows that were linked before the email
 * was stored. The write is skipped when another customer row already owns the
 * address (the `uniq_email` key); the address is still returned for display.
 *
 * @param int $customer_id Customer row ID.
 * @param int $wp_user_id  Optional linked WordPress user ID.
 * @return string The resolved email, or '' when none is available.
 */
function dracodesk_customer_resolve_email($customer_id, $wp_user_id = 0){
  global $wpdb;
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return '';
  $p = dracodesk_table_prefix();

  // SELECT * is schema-tolerant: older installs may lack optional columns.
  $row = $wpdb->get_row($wpdb->prepare(
    "SELECT * FROM %i WHERE id=%d LIMIT 1",
    $p . 'customers',
    $customer_id
  ), ARRAY_A);
  if (!is_array($row)) return '';

  $email = isset($row['email']) ? trim((string)$row['email']) : '';
  if ($email !== '') return $email;

  $wp_user_id = (int)$wp_user_id;
  if ($wp_user_id <= 0 && !empty($row['wp_user_id'])) $wp_user_id = (int)$row['wp_user_id'];
  if ($wp_user_id <= 0 && function_exists('dracodesk_find_wp_user_by_customer')){
    $wp_user_id = (int)dracodesk_find_wp_user_by_customer($customer_id);
  }
  if ($wp_user_id <= 0) return '';

  $user = get_user_by('id', $wp_user_id);
  if (!$user || empty($user->user_email)) return '';
  $wp_email = sanitize_email((string)$user->user_email);
  if ($wp_email === '' || !is_email($wp_email)) return '';

  // Never steal an address already owned by a different customer row: the
  // `uniq_email` key would reject the write and the two records would disagree.
  $owner = (int)$wpdb->get_var($wpdb->prepare(
    "SELECT id FROM %i WHERE email=%s AND id<>%d LIMIT 1",
    $p . 'customers',
    $wp_email,
    $customer_id
  ));
  if ($owner > 0) return $wp_email;

  $wpdb->update(
    $p . 'customers',
    array('email' => $wp_email),
    array('id' => $customer_id),
    array('%s'),
    array('%d')
  );
  return $wp_email;
}

/**
/**
 * Is this WordPress account a privileged store account rather than a customer?
 *
 * Administrators, shop managers and DracoDesk staff must never be mirrored into
 * `dracodesk_customers`: they would appear in the merchant's Customers tab, be
 * counted in customer statistics and could be exposed to customer-only flows.
 * The merchant can still test the portal with a normal customer account or the
 * auth preview page.
 *
 * Filterable so a merchant with a custom admin-like role can extend the list.
 */
function dracodesk_is_privileged_wp_user($user_id){
  $user_id = (int)$user_id;
  if ($user_id <= 0) return false;
  $user = function_exists('get_user_by') ? get_user_by('id', $user_id) : null;
  if (!$user) return false;

  $roles = is_array($user->roles) ? $user->roles : array();
  $default_roles = array('administrator','shop_manager','dracodesk_staff');
  if (function_exists('apply_filters')){
    $default_roles = (array) apply_filters('dracodesk_privileged_role_names', $default_roles);
  }
  $privileged = (bool) array_intersect($roles, $default_roles);
  if (!$privileged && function_exists('user_can')){
    // Custom roles that carry full admin capability are privileged too.
    $privileged = (bool) user_can($user_id, 'manage_options');
  }
  if (function_exists('apply_filters')){
    $privileged = (bool) apply_filters('dracodesk_is_privileged_wp_user', $privileged, $user_id, $user);
  }
  return $privileged;
}

/**
 * Guarantee that a WordPress user has a mirrored DracoDesk customer row.
 *
 * This is what makes the customer app usable for a store that already had
 * WooCommerce accounts before DracoDesk was installed. Registration refuses an
 * existing WP user (`user_exists`) and login used to resolve only an existing
 * customer row, so those accounts received a successful login with an EMPTY
 * token and could never reach the dashboard.
 *
 * The WordPress password hash is copied into `customers.password_hash`; the
 * user's password is never changed here. That keeps password verification,
 * password changes and account deletion consistent across both tables.
 *
 * Privileged store accounts are **not** auto-created (but an existing row is
 * still returned, so an account that was linked before this rule keeps working
 * and stays hidden from the Customers tab by the admin query).
 *
 * @param WP_User $wp_user
 * @param array   $extra  Optional: name, phone (canonical), google_id, registration_ip.
 * @return array{customer_id:int,created:bool,error:string}
 */
function dracodesk_ensure_customer_for_wp_user($wp_user, $extra = array()){
  global $wpdb;
  $out = array('customer_id'=>0, 'created'=>false, 'error'=>'');
  if (!is_object($wp_user) || empty($wp_user->ID)){
    $out['error'] = 'invalid_user';
    return $out;
  }
  $extra = is_array($extra) ? $extra : array();
  $uid = (int)$wp_user->ID;
  $p = dracodesk_table_prefix();

  // 1) Registered linkage meta.
  $meta = (int) get_user_meta($uid, 'dracodesk_customer_id', true);
  if ($meta > 0){
    $exists = (int)$wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE id=%d LIMIT 1", $p . 'customers', $meta));
    if ($exists > 0){
      // Backfill a legacy row whose email was never stored. The source is the
      // account's own WordPress email, not an order address.
      dracodesk_customer_resolve_email($exists, $uid);
      $out['customer_id'] = $exists;
      return $out;
    }
    // Stale meta pointing at a deleted row: drop it and continue.
    delete_user_meta($uid, 'dracodesk_customer_id');
  }

  // 2) A row already linked to this WP user.
  $row = $wpdb->get_row($wpdb->prepare("SELECT id FROM %i WHERE wp_user_id=%d LIMIT 1", $p . 'customers', $uid), ARRAY_A);
  if (is_array($row) && !empty($row['id'])){
    $cid = (int)$row['id'];
    // Same backfill for rows linked through the denormalised column.
    dracodesk_customer_resolve_email($cid, $uid);
    update_user_meta($uid, 'dracodesk_customer_id', $cid);
    $out['customer_id'] = $cid;
    return $out;
  }

  $email = isset($wp_user->user_email) ? sanitize_email((string)$wp_user->user_email) : '';
  $email = $email !== '' ? strtolower($email) : '';

  // 3) A row with the same email (legacy/unlinked record).
  if ($email !== '' && is_email($email)){
    $row = $wpdb->get_row($wpdb->prepare("SELECT id FROM %i WHERE email=%s LIMIT 1", $p . 'customers', $email), ARRAY_A);
    if (is_array($row) && !empty($row['id'])){
      $cid = (int)$row['id'];
      $wpdb->update($p.'customers', array('wp_user_id'=>$uid), array('id'=>$cid), array('%d'), array('%d'));
      update_user_meta($uid, 'dracodesk_customer_id', $cid);
      $out['customer_id'] = $cid;
      return $out;
    }
  }

  if ($email === '' || !is_email($email)){
    $out['error'] = 'invalid_email';
    return $out;
  }

  // Privileged store accounts are never mirrored into the customer table.
  // (Existing rows were returned above, so a pre-existing link still works.)
  if (function_exists('dracodesk_is_privileged_wp_user') && dracodesk_is_privileged_wp_user($uid)){
    $out['error'] = 'privileged_account';
    return $out;
  }

  // 4) Create the mirror row.
  $cols = dracodesk_customer_table_columns();
  if (empty($cols)){
    $out['error'] = 'customer_table_unavailable';
    return $out;
  }

  $display_name = isset($wp_user->display_name) ? trim((string)$wp_user->display_name) : '';
  if ($display_name === '' || preg_match('/^dracodesk_\d+$/', $display_name)){
    $display_name = '';
  }
  if ($display_name === '' && isset($extra['name'])){
    $display_name = sanitize_text_field((string)$extra['name']);
  }

  $password_hash = isset($wp_user->user_pass) ? (string)$wp_user->user_pass : '';
  if ($password_hash === ''){
    // The WP account has no usable hash (some imported accounts). Give the
    // DracoDesk row a random one; this never changes the WordPress password.
    $password_hash = wp_hash_password(wp_generate_password(32, true, true));
  }

  $data = array(
    'email' => $email,
    'phone' => null,
    'password_hash' => $password_hash,
    'status' => 'active',
    'language' => function_exists('get_locale') ? get_locale() : 'en',
  );
  $fmt = array('%s','%s','%s','%s','%s');

  if (isset($cols['name'])){
    $data['name'] = $display_name !== '' ? $display_name : null;
    $fmt[] = '%s';
  }
  if (isset($cols['registration_ip'])){
    $ip = function_exists('dracodesk_get_request_ip') ? (string)dracodesk_get_request_ip() : '';
    $data['registration_ip'] = $ip !== '' ? sanitize_text_field($ip) : null;
    $fmt[] = '%s';
  }
  if (isset($cols['wp_user_id'])){
    $data['wp_user_id'] = $uid;
    $fmt[] = '%d';
  }
  if (isset($cols['google_id']) && !empty($extra['google_id'])){
    $data['google_id'] = sanitize_text_field((string)$extra['google_id']);
    $fmt[] = '%s';
  }
  if (isset($cols['phone']) && !empty($extra['phone'])){
    // Callers must pass an already-canonical number (the paid phone seam).
    $data['phone'] = (string)$extra['phone'];
    $fmt[] = '%s';
  }

  $ins = $wpdb->insert($p.'customers', $data, $fmt);
  if (!$ins){
    // A concurrent login may have created the row between our lookup and the
    // insert (uniq_email). Re-read before declaring failure.
    $row = $wpdb->get_row($wpdb->prepare("SELECT id FROM %i WHERE email=%s LIMIT 1", $p . 'customers', $email), ARRAY_A);
    if (is_array($row) && !empty($row['id'])){
      $cid = (int)$row['id'];
      $wpdb->update($p.'customers', array('wp_user_id'=>$uid), array('id'=>$cid), array('%d'), array('%d'));
      update_user_meta($uid, 'dracodesk_customer_id', $cid);
      $out['customer_id'] = $cid;
      return $out;
    }
    $out['error'] = 'insert_failed';
    return $out;
  }

  $cid = (int)$wpdb->insert_id;
  update_user_meta($uid, 'dracodesk_customer_id', $cid);
  do_action('dracodesk_customer_created', $cid);

  $out['customer_id'] = $cid;
  $out['created'] = true;
  return $out;
}

/**
 * Keep `customers.password_hash` aligned with the WordPress hash.
 *
 * Login authenticates against `wp_users`, while password-change/deletion
 * verification reads `customers.password_hash`. A password changed in wp-admin
 * (or by another plugin through wp_set_password) used to leave the customer
 * copy on the OLD password, so destructive actions rejected the current one.
 */
function dracodesk_sync_customer_password_hash_from_wp($user_id){
  $user_id = (int)$user_id;
  if ($user_id <= 0) return;
  $user = get_user_by('id', $user_id);
  if (!$user || empty($user->user_pass)) return;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $wpdb->update(
    $p.'customers',
    array('password_hash' => (string)$user->user_pass),
    array('wp_user_id' => $user_id),
    array('%s'),
    array('%d')
  );
}

function dracodesk_sync_customer_password_hash_on_profile($user_id, $old_user_data = null){
  dracodesk_sync_customer_password_hash_from_wp($user_id);
}
add_action('profile_update', 'dracodesk_sync_customer_password_hash_on_profile', 10, 2);

function dracodesk_sync_customer_password_hash_on_set($plain_password, $user_id){
  // The plain password is deliberately ignored.
  dracodesk_sync_customer_password_hash_from_wp($user_id);
}
add_action('wp_set_password', 'dracodesk_sync_customer_password_hash_on_set', 10, 2);

/**
 * Delete a WordPress user from a front-end / REST / cron context.
 *
 * `wp_delete_user()` lives in `wp-admin/includes/user.php`, which is NOT loaded
 * on a normal front-end or wp-cron request. Calling it directly there is a
 * fatal "undefined function" error — exactly what happened in the registration
 * rollback and the account-deletion cron. This loads the include first.
 */
function dracodesk_safe_delete_wp_user($wp_user_id, $reassign = 0){
  $wp_user_id = (int)$wp_user_id;
  if ($wp_user_id <= 0) return false;
  if (!function_exists('wp_delete_user')){
    $file = ABSPATH . 'wp-admin/includes/user.php';
    if (is_string($file) && file_exists($file)){
      require_once $file;
    }
  }
  if (!function_exists('wp_delete_user')) return false;
  return (bool) wp_delete_user($wp_user_id, $reassign);
}

/**
 * Link existing WordPress user with DracoDesk customer
 * 
 * @param int $wp_user_id WordPress user ID
 * @param int $customer_id DracoDesk customer ID
 * @return bool Success
 */
function dracodesk_link_wp_user_to_customer($wp_user_id, $customer_id){
    global $wpdb;
    $p = dracodesk_table_prefix();
    
    $result = $wpdb->update(
        $p . 'customers',
        array('wp_user_id' => $wp_user_id),
        array('id' => $customer_id),
        array('%d'),
        array('%d')
    );
    
    if ($result !== false) {
        update_user_meta($wp_user_id, 'dracodesk_customer_id', $customer_id);
        return true;
    }
    
    return false;
}

// ============================================================================
// WordPress Hooks for Email Synchronization
// ============================================================================

/**
 * Hook: When WordPress user email is updated, sync to DracoDesk customer
 */
function dracodesk_sync_email_to_customer($user_id, $old_user_data){
    global $wpdb;
    $p = dracodesk_table_prefix();

    $user = get_user_by('id', $user_id);
    if (!$user) return;

    // Find linked customer
    $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id, email FROM %i WHERE wp_user_id = %d LIMIT 1", $p . 'customers',
        $user_id
    ));

    if ($customer) {
        // Update customer email to match WordPress, unless another customer row
        // already owns the address (the uniq_email key would reject the write).
        $new_email = sanitize_email((string)$user->user_email);
        if ($new_email !== '' && is_email($new_email) && $customer->email !== $new_email) {
            $owner = (int)$wpdb->get_var($wpdb->prepare(
                "SELECT id FROM %i WHERE email=%s AND id<>%d LIMIT 1",
                $p . 'customers',
                $new_email,
                (int)$customer->id
            ));
            if ($owner <= 0) {
                $wpdb->update(
                    $p . 'customers',
                    array('email' => $new_email),
                    array('id' => $customer->id),
                    array('%s'),
                    array('%d')
                );
            }
        }
    }
}
add_action('profile_update', 'dracodesk_sync_email_to_customer', 10, 2);

/**
 * Hook: When WooCommerce customer email is updated, sync to DracoDesk
 */
function dracodesk_sync_wc_email_to_customer($user_id, $old_user_data){
    global $wpdb;
    $p = dracodesk_table_prefix();

    $user = get_user_by('id', $user_id);
    if (!$user) return;

    // Check if WooCommerce is active
    if (!function_exists('wc_get_customer_id_from_user_id')) return;

    // Find linked customer
    $customer = $wpdb->get_row($wpdb->prepare(
        "SELECT id, email FROM %i WHERE wp_user_id = %d LIMIT 1", $p . 'customers',
        $user_id
    ));

    if ($customer) {
        // Update customer email to match WordPress/WooCommerce, unless another
        // customer row already owns the address.
        $new_email = sanitize_email((string)$user->user_email);
        if ($new_email !== '' && is_email($new_email) && $customer->email !== $new_email) {
            $owner = (int)$wpdb->get_var($wpdb->prepare(
                "SELECT id FROM %i WHERE email=%s AND id<>%d LIMIT 1",
                $p . 'customers',
                $new_email,
                (int)$customer->id
            ));
            if ($owner <= 0) {
                $wpdb->update(
                    $p . 'customers',
                    array('email' => $new_email),
                    array('id' => $customer->id),
                    array('%s'),
                    array('%d')
                );
            }
        }
    }
}
add_action('woocommerce_customer_save_address', 'dracodesk_sync_wc_email_to_customer', 10, 2);

/**
 * Helper: Check if a user has a real, deliverable email address
 *
 * Every customer has a real email, so the question reduces to whether WordPress
 * is holding one at all.
 *
 * @param int $user_id WordPress user ID
 * @return bool True if user has a real email
 */
function dracodesk_user_has_real_email($user_id){
    $user = get_user_by('id', $user_id);
    if (!$user) return false;

    return (bool) is_email($user->user_email);
}
