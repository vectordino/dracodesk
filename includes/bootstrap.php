<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Opt-in debug logger. Production stays silent unless WP_DEBUG is enabled.
 *
 * @param string $message Log message.
 * @return void
 */
function dracodesk_debug_log($message){
  if (!defined('WP_DEBUG') || !WP_DEBUG) { return; }
  // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- Opt-in debug logging behind WP_DEBUG.
  error_log('[DracoDesk] ' . (string) $message);
}

// The free core has no Composer dependency and never loads an autoloader.
// The number library (giggsey/libphonenumber-for-php) is a Pro capability that
// lives in the paid add-on's own vendor/ directory. A stray `vendor/autoload.php`
// left behind by an older install would only mask a packaging mistake, so
// nothing here looks for one.

require_once DRACODESK_PATH.'includes/database/install.php';
require_once DRACODESK_PATH.'includes/database/setup-scheduler.php';
// The staff system (roles, assignments, audit, shifts, admin UI) lives in the
// paid add-on. The free core keeps only the small authorization/shift bridge
// its own routes need.
require_once DRACODESK_PATH.'includes/roles/staff-bridge.php';
require_once DRACODESK_PATH.'includes/roles/permission-checker.php';
// The licensing brain lives in the paid add-on. The free core keeps only
// includes/licensing/runtime.php (module index + provider gate).
require_once DRACODESK_PATH.'includes/licensing/runtime.php';
require_once DRACODESK_PATH.'includes/security/nonce.php';
require_once DRACODESK_PATH.'includes/security/input.php';
require_once DRACODESK_PATH.'includes/security/capabilities.php';
require_once DRACODESK_PATH.'includes/security/password.php';
require_once DRACODESK_PATH.'includes/security/password-reset.php';
require_once DRACODESK_PATH.'includes/security/encryption.php';
require_once DRACODESK_PATH.'includes/security/consent.php';
require_once DRACODESK_PATH.'includes/password-reset/template-registry.php';
require_once DRACODESK_PATH.'includes/settings/smtp.php';
require_once DRACODESK_PATH.'includes/extension/api.php';
require_once DRACODESK_PATH.'includes/extension/providers.php';
require_once DRACODESK_PATH.'includes/settings/gmail-api.php';
require_once DRACODESK_PATH.'includes/settings/authentication.php';
require_once DRACODESK_PATH.'includes/settings/interface.php';
require_once DRACODESK_PATH.'includes/security/customer_bans.php';
require_once DRACODESK_PATH.'includes/security/ip_banning.php';
require_once DRACODESK_PATH.'includes/security/rate_limiting.php';
require_once DRACODESK_PATH.'includes/support/support.php';
require_once DRACODESK_PATH.'includes/rest/register.php';
require_once DRACODESK_PATH.'includes/sessions/cache.php';
require_once DRACODESK_PATH.'includes/sessions/manage.php';
require_once DRACODESK_PATH.'includes/rest/login.php';
require_once DRACODESK_PATH.'includes/rest/forgot-password.php';
require_once DRACODESK_PATH.'includes/rest/admin.php';
require_once DRACODESK_PATH.'includes/rest/auth-settings.php';
require_once DRACODESK_PATH.'includes/rest/interface-settings.php';
require_once DRACODESK_PATH.'includes/rest/smtp-settings.php';
require_once DRACODESK_PATH.'includes/rest/gmail-api.php';
require_once DRACODESK_PATH.'includes/rest/features.php';
require_once DRACODESK_PATH.'includes/rest/customer.php';
require_once DRACODESK_PATH.'includes/rest/customer-coupons.php';
require_once DRACODESK_PATH.'includes/rest/tickets.php';
require_once DRACODESK_PATH.'includes/rest/categories.php';
require_once DRACODESK_PATH.'includes/rest/loyalty.php';
require_once DRACODESK_PATH.'includes/coupons/cron.php';
require_once DRACODESK_PATH.'includes/coupons/manager.php';
require_once DRACODESK_PATH.'includes/favorites/manager.php';
require_once DRACODESK_PATH.'includes/favorites/manager.php';
// loyalty/ledger.php and loyalty/hooks.php belong to the add-on: the ledger
// reads/writes, the coupon code generator and the WooCommerce earn/reverse
// engine all live there. Every free call site is function_exists()-guarded and
// every free route is `module_locked`, so a free install without the add-on
// keeps the tables but runs no loyalty engine.
require_once DRACODESK_PATH.'includes/rest/favorites.php';
require_once DRACODESK_PATH.'includes/woocommerce/integration.php';
require_once DRACODESK_PATH.'includes/woocommerce/coupon-validation.php';
require_once DRACODESK_PATH.'includes/woocommerce/coupon-categories-filter.php';
require_once DRACODESK_PATH.'includes/woocommerce/product-cost.php';
require_once DRACODESK_PATH.'includes/woocommerce/rest-orders.php';
require_once DRACODESK_PATH.'includes/templates/registry.php';
require_once DRACODESK_PATH.'includes/templates/customizations.php';
require_once DRACODESK_PATH.'includes/rest/template-customizations.php';
// Only the current-user permissions endpoint stays free; it is the permission
// map the admin shell needs. Every staff CRUD route lives in the add-on.
require_once DRACODESK_PATH.'includes/rest/staff-permissions.php';
require_once DRACODESK_PATH.'includes/settings/social-auth.php';
require_once DRACODESK_PATH.'includes/rest/social-auth.php';
require_once DRACODESK_PATH.'includes/account-deletion.php';

function dracodesk_maybe_upgrade_db(){
  $current = defined('DRACODESK_DB_VERSION') ? (string) DRACODESK_DB_VERSION : (defined('DRACODESK_VERSION') ? (string) DRACODESK_VERSION : '');
  if ($current === ''){ return; }
  $installed = (string) get_option('dracodesk_db_version','');
  if ($installed !== $current){
    // Upgrade path: run essential tables synchronously (fast, prevents crash),
    // then schedule the heavier background migration.
    if (function_exists('dracodesk_install_db_essential')){
      dracodesk_install_db_essential();
    } else {
      dracodesk_install_db();
    }
    // Performance indexes are a one-time, versioned upgrade step. The background
    // setup below also runs them (idempotently), but cron/admin_init are not
    // guaranteed on every host, so the upgrade path must not depend on it.
    if (function_exists('dracodesk_add_performance_indexes')){
      dracodesk_add_performance_indexes();
    }
    update_option('dracodesk_db_version', $current);
    // Mark setup as pending and schedule the background completion.
    update_option('dracodesk_db_setup_complete', 'no');
    update_option('dracodesk_db_setup_started_at', time(), false);
    if (function_exists('dracodesk_schedule_background_setup')){
      dracodesk_schedule_background_setup();
    }
  }
}
add_action('plugins_loaded','dracodesk_maybe_upgrade_db');

add_action('plugins_loaded', function(){ if (function_exists('dracodesk_schedule_coupons_cron')){ dracodesk_schedule_coupons_cron(); } });
add_action('plugins_loaded', function(){ if (function_exists('dracodesk_loyalty_register_wc_hooks')){ dracodesk_loyalty_register_wc_hooks(); } });
function dracodesk_activate(){
  // Layer 1 (instant): create only the essential tables so activation never
  // times out on shared hosting. The remaining tables are built in the
  // background (Layer 2) with a synchronous admin fallback (Layer 3).
  if (function_exists('dracodesk_install_db_essential')){
    dracodesk_install_db_essential();
  } else {
    dracodesk_install_db();
  }
  if (defined('DRACODESK_DB_VERSION')){ update_option('dracodesk_db_version', (string) DRACODESK_DB_VERSION); }
  elseif (defined('DRACODESK_VERSION')){ update_option('dracodesk_db_version', (string) DRACODESK_VERSION); }
  // Mark setup as pending until the background task completes.
  update_option('dracodesk_db_setup_complete', 'no');
  update_option('dracodesk_db_setup_started_at', time(), false);
  // Layer 2: schedule the background completion.
  if (function_exists('dracodesk_schedule_background_setup')){
    dracodesk_schedule_background_setup();
  } else {
    // Safety: if the scheduler is unavailable, run full install synchronously.
    dracodesk_install_db();
    update_option('dracodesk_db_setup_complete', 'yes');
  }
  // The staff role setup belongs to the paid add-on and runs lazily when the
  // first staff user is created there. A free install has no staff role.
  // License scheduling belongs to the paid add-on (its own activation hook).
  if (function_exists('dracodesk_schedule_coupons_cron')){ dracodesk_schedule_coupons_cron(); }
  if (function_exists('dracodesk_loyalty_register_wc_hooks')){ dracodesk_loyalty_register_wc_hooks(); }
  // Flush rewrite rules for REST API endpoints
  flush_rewrite_rules();
}
function dracodesk_deactivate(){
  // Cancel any pending background setup task.
  if (function_exists('dracodesk_unschedule_background_setup')){
    dracodesk_unschedule_background_setup();
  }
  if (function_exists('dracodesk_unschedule_coupons_cron')){ dracodesk_unschedule_coupons_cron(); }
  if (function_exists('dracodesk_unschedule_session_cleanup')){ dracodesk_unschedule_session_cleanup(); }
  // License state (operation key, grace session, cron) is owned by the paid
  // add-on and cleaned by its own deactivation hook. The free core touches
  // nothing license-related here.
}
