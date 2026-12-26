<?php
/**
 * Uninstall routine — DracoDesk Pro (free core).
 *
 * DATA-RETENTION POLICY
 * ---------------------
 * Deleting the plugin must never destroy merchant data. By default this file
 * therefore keeps every table and option (customers, orders, messages, tickets,
 * coupons, loyalty, settings) and only clears scheduled events and cache
 * transients, which are safe to regenerate.
 *
 * A hard wipe is opt-in, and only when the site owner explicitly asks for it:
 *
 *   // wp-config.php
 *   define('DRACODESK_REMOVE_ALL_DATA', true);
 *
 * or, from an mu-plugin:
 *
 *   add_filter('dracodesk_uninstall_remove_data', '__return_true');
 *
 * With the flag on, every `{prefix}dracodesk_*` table is dropped, the plugin
 * options and user meta are deleted, and the scheduled events are cleared.
 * WordPress users and WooCommerce orders are NEVER touched — the
 * `dracodesk_customers` / `dracodesk_orders` tables are DracoDesk's own mirror,
 * not the WordPress users or the WooCommerce orders themselves.
 *
 * The paid add-on owns its own `uninstall.php`; this file never deletes
 * add-on-only options such as the licence state or its encryption key.
 */

if (!defined('WP_UNINSTALL_PLUGIN')) {
  exit;
}

if (!function_exists('dracodesk_uninstall_should_remove_data')) {
  /**
   * Whether the owner opted into a full data wipe.
   */
  function dracodesk_uninstall_should_remove_data() {
    $remove = defined('DRACODESK_REMOVE_ALL_DATA') && DRACODESK_REMOVE_ALL_DATA;
    return (bool) apply_filters('dracodesk_uninstall_remove_data', $remove);
  }
}

if (!function_exists('dracodesk_uninstall_clear_cron')) {
  /**
   * Every event this product can schedule. Clearing them is always safe and
   * runs even when the data is preserved: a deleted plugin has no callbacks.
   */
  function dracodesk_uninstall_clear_cron() {
    $hooks = array(
      'dracodesk_setup_db',                 // background DB setup
      'dracodesk_coupons_daily',            // coupon expiry
      'dracodesk_link_old_orders_event',    // WooCommerce back-fill
      'dracodesk_process_account_deletions',// scheduled account deletion
      'dracodesk_cleanup_sessions',         // expired customer sessions
      'dracodesk_license_check',            // paid add-on licence check
      'dracodesk_license_expiration_check', // paid add-on expiry check
      'dracodesk_update_run',               // paid add-on update check
    );
    foreach ($hooks as $hook) {
      // wp_unschedule_hook() removes EVERY event for the hook, whatever
      // arguments it was scheduled with. wp_clear_scheduled_hook() would only
      // match the empty argument list and leave e.g. the deferred
      // dracodesk_link_old_orders_event (scheduled with two IDs) behind.
      if (function_exists('wp_unschedule_hook')) {
        wp_unschedule_hook($hook);
      } else {
        wp_clear_scheduled_hook($hook);
      }
    }
  }
}

if (!function_exists('dracodesk_uninstall_clear_transients')) {
  /**
   * Remove cached values only. Nothing here is source data: sessions, rate
   * limits, OAuth state, password-reset tokens and update payloads all rebuild
   * themselves.
   */
  function dracodesk_uninstall_clear_transients() {
    global $wpdb;
    if (!($wpdb instanceof wpdb)) {
      return;
    }

    $value_like = $wpdb->esc_like('_transient_dracodesk_') . '%';
    $timeout_like = $wpdb->esc_like('_transient_timeout_dracodesk_') . '%';

    $names = $wpdb->get_col(
      $wpdb->prepare(
        "SELECT option_name FROM %i WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->options,
        $value_like,
        $timeout_like
      )
    );
    if (!is_array($names)) {
      return;
    }

    foreach ($names as $name) {
      $name = (string) $name;
      if (0 === strpos($name, '_transient_timeout_')) {
        delete_option($name);
        continue;
      }
      $key = substr($name, strlen('_transient_'));
      if ($key !== '') {
        delete_transient($key);
      }
    }
  }
}

if (!function_exists('dracodesk_uninstall_drop_site_data')) {
  /**
   * Hard wipe for the current site only (the multisite loop below calls this).
   */
  function dracodesk_uninstall_drop_site_data() {
    global $wpdb;
    if (!($wpdb instanceof wpdb)) {
      return;
    }

    // 23 tables, matching includes/database/install.php (plus message_reads,
    // which the installer creates separately).
    $tables = array(
      'customers',
      'sessions',
      'messages',
      'message_attachments',
      'message_reads',
      'coupons',
      'coupon_customers',
      'coupon_redemptions',
      'loyalty_points',
      'loyalty_transactions',
      'favorites',
      'settings',
      'options',
      'support_logs',
      'banned_customers',
      'banned_ips',
      'license_domains',
      'customer_notes',
      'password_reset_codes',
      'template_customizations',
      'tickets',
      'ticket_messages',
      'orders',
    );
    $prefix = $wpdb->prefix . 'dracodesk_';
    foreach ($tables as $table) {
      $wpdb->query($wpdb->prepare("DROP TABLE IF EXISTS %i", $prefix . $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Runs only on plugin deletion; dropping the plugin own tables is the intended cleanup.
    }
    // Drop any remaining plugin-prefixed table (for example tables created by
    // earlier builds that the current installer no longer creates).
    $leftover_tables = $wpdb->get_col($wpdb->prepare('SHOW TABLES LIKE %s', $wpdb->esc_like($prefix) . '%'));
    foreach ((array) $leftover_tables as $leftover_table) {
      $wpdb->query($wpdb->prepare("DROP TABLE IF EXISTS %i", $leftover_table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Runs only on plugin deletion; the prefix is owned by the plugin.
    }

    $options = array(
      // Core/versioning + background setup scheduling.
      'dracodesk_db_version',
      'dracodesk_db_setup_complete',
      'dracodesk_db_setup_running',
      'dracodesk_db_setup_started_at',
      'dracodesk_db_setup_last_attempt',
      // Performance caches (schema flags + dashboard cache version).
      'dracodesk_customers_schema',
      'dracodesk_table_columns',
      'dracodesk_stats_cache_ver',
      // Legacy free licensing state.
      'dracodesk_license',
      // Free settings.
      'dracodesk_auth_settings',
      'dracodesk_interface_settings',
      'dracodesk_loyalty_settings',
      'dracodesk_social_auth_settings',
      'dracodesk_google_client_secret',
      'dracodesk_password_reset_template',
      'dracodesk_smtp_password',
      'dracodesk_smtp_mail_service',
      'dracodesk_smtp_mail_engine',
      'dracodesk_smtp_enabled',
      'dracodesk_smtp_host',
      'dracodesk_smtp_port',
      'dracodesk_smtp_user',
      'dracodesk_smtp_from_name',
      'dracodesk_smtp_from_email',
      'dracodesk_smtp_encryption',
      'dracodesk_smtp_auth',
      '_dracodesk_db_enc_key',
      // Legacy option names left by earlier versions (notifications engine was
      // removed earlier; the old SMTP bundle stored one array).
      'dracodesk_notifications_config',
      'dracodesk_notifications_settings',
      'dracodesk_smtp_settings',
      // Gmail API account state (the engine lives in the paid add-on, but the
      // values are written through the free settings screen).
      'dracodesk_gmail_api_client_id',
      'dracodesk_gmail_api_client_secret',
      'dracodesk_gmail_api_access_token',
      'dracodesk_gmail_api_refresh_token',
      'dracodesk_gmail_api_token_expiry',
      'dracodesk_gmail_api_account_email',
    );
    foreach ($options as $option) {
      delete_option($option);
    }

    // Per-user mirror of the customers table. WordPress users are preserved.
    $user_meta = array(
      'dracodesk_customer_id',
      'dracodesk_name',
      'dracodesk_phone',
      'dracodesk_avatar',
      'dracodesk_language',
      'dracodesk_consent',
      'dracodesk_google_picture',
      '_dracodesk_total_orders',
      '_dracodesk_total_spent',
    );
    foreach ($user_meta as $meta_key) {
      delete_metadata('user', 0, $meta_key, '', true);
    }
  }
}

if (!function_exists('dracodesk_uninstall_site')) {
  function dracodesk_uninstall_site($remove_data) {
    dracodesk_uninstall_clear_cron();
    dracodesk_uninstall_clear_transients();
    if ($remove_data) {
      dracodesk_uninstall_drop_site_data();
    }
  }
}

$dracodesk_remove_data = dracodesk_uninstall_should_remove_data();

if (is_multisite() && function_exists('get_sites')) {
  // Network deletion: every site has its own prefix and options row.
  $dracodesk_site_ids = get_sites(array('fields' => 'ids', 'number' => 0));
  foreach ((array) $dracodesk_site_ids as $dracodesk_site_id) {
    switch_to_blog((int) $dracodesk_site_id);
    dracodesk_uninstall_site($dracodesk_remove_data);
    restore_current_blog();
  }
} else {
  dracodesk_uninstall_site($dracodesk_remove_data);
}

unset($dracodesk_remove_data, $dracodesk_site_ids);
