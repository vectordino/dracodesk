<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_core_modules_index(){
  // The index is exactly the paid set the add-on can actually provide (19 shipped
  // ids) plus the two staff ids held for the post-launch beta. Deliberately absent:
  //   - notifications, abandoned_cart: the engine does not exist.
  //   - support_logs, banned_customers_tab: shipped as free features (their context
  //     checks return true), so they must not be reported as gated.
  //   - coupons_advanced: the whole coupon system is free and unlimited.
  // reorder_tabs stays free and therefore stays out of the index.
  return array(
    'loyalty',
    'staff_roles',
    'staff_shifts',
    'analytics_advanced',
    'chat',
    'registration_templates_extra',
    'dashboard_templates_extra',
    'favorites_button_templates',
    'template_editor',
    'google_auth',
    'phone_auth',
    'advanced_password_policy',
    'recaptcha_v3',
    'manual_ban_temporary',
    'manual_ip_ban',
    'custom_ban_message',
    'export_reports',
    'customer_notes',
    // The Gmail API engine moved to the add-on; SMTP (including the Gmail SMTP
    // preset) stays free. The id is listed here so the gate is closed even when
    // the add-on is absent.
    'gmail_api',
  );
}

function dracodesk_core_module_gated($feature_id){
  $feature_id = (string) $feature_id;
  if ($feature_id === ''){
    return false;
  }
  return in_array($feature_id, dracodesk_core_modules_index(), true);
}

// dracodesk_core_token_validate() and dracodesk_core_sync_status() live in the
// paid add-on (includes/licensing/runtime-license.php). The free core never reads
// license state — the gate below asks the provider only.

function dracodesk_core_sync_clear_cache(){
  do_action('dracodesk_core_sync_cache_invalidated');
}

function dracodesk_is_feature_unlocked($feature_id){
  $feature_id = (string) $feature_id;
  if (!dracodesk_core_module_gated($feature_id)){
    return true;
  }
  if (function_exists('dracodesk_has_provider')){
    return (bool) dracodesk_has_provider($feature_id);
  }
  return false;
}

function dracodesk_core_module_guard($feature_id){
  $feature_id = (string) $feature_id;
  if ($feature_id === ''){
    return true;
  }
  if (!function_exists('dracodesk_is_feature_unlocked')){
    return true;
  }
  return dracodesk_is_feature_unlocked($feature_id);
}

/**
 * Per-request holder for the feature flags cache (cleared via
 * dracodesk_core_feature_flags_clear_cache()).
 */
function &dracodesk_core_feature_flags_store(){
  static $cache = null;
  return $cache;
}

function dracodesk_core_feature_flags_clear_cache(){
  $store =& dracodesk_core_feature_flags_store();
  $store = null;
}

function dracodesk_core_feature_flags(){
  $cache =& dracodesk_core_feature_flags_store();
  if ($cache !== null){
    return $cache;
  }
  $cache = array();
  $modules = dracodesk_core_modules_index();
  if (!is_array($modules)){
    return $cache;
  }
  foreach ($modules as $id){
    $cache[$id] = dracodesk_core_module_guard($id) ? 1 : 0;
  }
  return $cache;
}

// Keep the flags cache in sync with provider state changes (register/unregister).
add_action('dracodesk_providers_changed', 'dracodesk_core_feature_flags_clear_cache');