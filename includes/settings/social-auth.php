<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_social_auth_defaults(){
  return array(
    'google_enabled' => 0,
    'google_client_id' => '',
  );
}

/**
 * google_auth server gate (fail-closed).
 * True when the module is locked, i.e. no add-on provider carries the feature.
 * Same contract as the other module locks: absent helper or closed gate = locked.
 */
function dracodesk_resolve_google_module_locked(){
  if (!function_exists('dracodesk_core_module_guard')) return true;
  return !dracodesk_core_module_guard('google_auth');
}

function dracodesk_social_auth_get_settings(){
  $defaults = dracodesk_social_auth_defaults();
  $opt = get_option('dracodesk_social_auth_settings', array());
  if (!is_array($opt)) $opt = array();

  $st = $defaults;

  $st['google_enabled'] = isset($opt['google_enabled']) ? ((int)$opt['google_enabled'] ? 1 : 0) : 0;
  $st['google_client_id'] = isset($opt['google_client_id']) ? sanitize_text_field((string)$opt['google_client_id']) : '';

  // Locked: the stored integration is never reported back, so no caller can act on it.
  if (dracodesk_resolve_google_module_locked()){
    $st['google_enabled'] = 0;
    $st['google_client_id'] = '';
  }

  return $st;
}

function dracodesk_social_auth_update_settings($settings){
  $settings = is_array($settings) ? $settings : array();
  $cur = dracodesk_social_auth_get_settings();
  $next = $cur;

  // Locked: the integration settings are dropped, never stored. The rest of the
  // social tab still saves normally (admin UI posts the whole payload at once).
  if (!dracodesk_resolve_google_module_locked()){
    if (array_key_exists('google_enabled', $settings)){
      $next['google_enabled'] = (int)$settings['google_enabled'] ? 1 : 0;
    }
    if (array_key_exists('google_client_id', $settings)){
      $next['google_client_id'] = sanitize_text_field((string)$settings['google_client_id']);
    }
  }

  if (array_key_exists('google_client_secret', $settings) || array_key_exists('google_secret_present', $settings)){
    if (function_exists('dracodesk_social_auth_clear_legacy_secret')){
      dracodesk_social_auth_clear_legacy_secret();
    }
  }

  update_option('dracodesk_social_auth_settings', $next, false);

  return dracodesk_social_auth_get_settings();
}

function dracodesk_social_auth_clear_legacy_secret(){
  delete_option('dracodesk_google_client_secret');
}

function dracodesk_social_auth_is_google_enabled(){
  $st = dracodesk_social_auth_get_settings();
  if (empty($st['google_enabled'])) return false;
  if (empty($st['google_client_id'])) return false;
  return true;
}

function dracodesk_social_auth_is_phone_only(){
  return false;
}

function dracodesk_social_auth_is_phone_required(){
  $auth_st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  $rm = isset($auth_st['registration_method']) ? (string)$auth_st['registration_method'] : 'email';
  $req_phone = isset($auth_st['signup_phone_required']) ? ((int)$auth_st['signup_phone_required'] ? 1 : 0) : 0;
  if ($rm === 'email') return false;
  return $req_phone ? true : false;
}

function dracodesk_social_auth_can_auto_register(){
  if (dracodesk_social_auth_is_phone_required()) return false;
  return true;
}

function dracodesk_social_auth_get_blocking_reason(){
  if (dracodesk_resolve_google_module_locked()) return 'module_locked';
  return '';
}

function dracodesk_social_auth_store_pending_profile($data){
  if (!is_array($data)) return false;
  $token = wp_generate_password(48, false);
  $key = 'dracodesk_google_pending_' . md5($token);
  // The token travels in a URL for a few seconds; 20 minutes is plenty for a
  // visitor to enter a phone number and short enough to limit a leaked URL.
  set_transient($key, $data, 1200);
  return $token;
}

function dracodesk_social_auth_get_pending_profile($token){
  $token = (string)$token;
  if ($token === '' || !preg_match('/^[A-Za-z0-9]{20,96}$/', $token)) return false;
  $key = 'dracodesk_google_pending_' . md5($token);
  $data = get_transient($key);
  if ($data === false) return false;
  if (!is_array($data)) return false;
  return $data;
}

function dracodesk_social_auth_delete_pending_profile($token){
  $token = (string)$token;
  if ($token === '') return;
  $key = 'dracodesk_google_pending_' . md5($token);
  delete_transient($key);
}
