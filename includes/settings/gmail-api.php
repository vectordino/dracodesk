<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Gmail API — free-side state layer.
 *
 * The engine itself (OAuth token exchange, MIME build and the Gmail send call)
 * is a Pro capability and lives in the paid add-on:
 * dracodesk-pro/includes/features/gmail-api.php.
 *
 * What stays here is only what the free settings screen and the route shell need
 * to READ state, plus the encryption helpers the paid side stores its tokens
 * with. Keeping the brain out of the free package is what makes the lock real:
 * writing `dracodesk_smtp_mail_engine = gmail_api` straight into wp_options can
 * no longer turn sending on, because the code that talks to Google is not here.
 *
 * The one question this file may ask about the licence is the generic
 * `dracodesk_is_feature_unlocked('gmail_api')` — the same provider-registry
 * gate every other paid module uses. No license state is read here.
 */

function dracodesk_gmail_api_get_option($name, $default = ''){
  $opt = get_option('dracodesk_gmail_api_' . $name);
  return $opt !== false && $opt !== null ? $opt : $default;
}

/**
 * True only while a provider serves the `gmail_api` feature. Absent provider =
 * locked (safe default), exactly like every other module gate.
 */
function dracodesk_gmail_api_module_enabled(){
  if (!function_exists('dracodesk_is_feature_unlocked')){
    return false;
  }
  return (bool) dracodesk_is_feature_unlocked('gmail_api');
}

function dracodesk_gmail_api_encrypt($plain){
  if (!function_exists('dracodesk_smtp_encrypt_password')){ return false; }
  return dracodesk_smtp_encrypt_password($plain);
}

function dracodesk_gmail_api_decrypt($cipher){
  if (!function_exists('dracodesk_smtp_decrypt_password')){ return false; }
  return dracodesk_smtp_decrypt_password($cipher);
}

function dracodesk_gmail_api_set_secret($plain){
  $enc = dracodesk_gmail_api_encrypt($plain);
  if ($enc === false){ return false; }
  return update_option('dracodesk_gmail_api_client_secret', $enc, false);
}

function dracodesk_gmail_api_get_secret(){
  $cipher = get_option('dracodesk_gmail_api_client_secret');
  if (!is_string($cipher) || $cipher === ''){ return null; }
  $plain = dracodesk_gmail_api_decrypt($cipher);
  return $plain === false ? null : $plain;
}

function dracodesk_gmail_api_secret_state(){
  $cipher = get_option('dracodesk_gmail_api_client_secret');
  if (!is_string($cipher) || $cipher === ''){
    return array('present' => false, 'needs_reset' => false);
  }
  $plain = dracodesk_gmail_api_decrypt($cipher);
  if ($plain === false){
    delete_option('dracodesk_gmail_api_client_secret');
    return array('present' => false, 'needs_reset' => true);
  }
  return array('present' => true, 'needs_reset' => false);
}

function dracodesk_gmail_api_redirect_uri(){
  return rest_url('dracodesk/v1/admin/gmail/callback');
}

/**
 * A locked install is not configured by definition, so both predicates answer
 * false while the feature is closed. This is also what makes the paid engine
 * fail closed when a licence lapses: it asks the same free helpers and gets
 * "not configured / not connected".
 */
function dracodesk_gmail_api_is_configured(){
  if (!dracodesk_gmail_api_module_enabled()){ return false; }
  $client_id = trim((string) dracodesk_gmail_api_get_option('client_id'));
  if ($client_id === ''){ return false; }
  $secret_state = dracodesk_gmail_api_secret_state();
  if (empty($secret_state['present'])){ return false; }
  return true;
}

function dracodesk_gmail_api_is_connected(){
  if (!dracodesk_gmail_api_module_enabled()){ return false; }
  $refresh = get_option('dracodesk_gmail_api_refresh_token');
  if (!is_string($refresh) || $refresh === ''){ return false; }
  return dracodesk_gmail_api_decrypt($refresh) !== false;
}

/**
 * Never hands paid credentials to a locked admin screen. The stored values are
 * left untouched in the database, so activating a licence later restores them.
 */
function dracodesk_gmail_api_payload_fragment(){
  if (!dracodesk_gmail_api_module_enabled()){
    return array(
      'gmail_client_id' => '',
      'gmail_secret_present' => 0,
      'gmail_secret_needs_reset' => 0,
      'gmail_redirect_uri' => dracodesk_gmail_api_redirect_uri(),
      'gmail_connected' => 0,
      'gmail_account_email' => '',
    );
  }
  $secret_state = dracodesk_gmail_api_secret_state();
  $connected = dracodesk_gmail_api_is_connected();
  return array(
    'gmail_client_id' => (string) dracodesk_gmail_api_get_option('client_id'),
    'gmail_secret_present' => !empty($secret_state['present']) ? 1 : 0,
    'gmail_secret_needs_reset' => !empty($secret_state['needs_reset']) ? 1 : 0,
    'gmail_redirect_uri' => dracodesk_gmail_api_redirect_uri(),
    'gmail_connected' => $connected ? 1 : 0,
    'gmail_account_email' => $connected ? (string) dracodesk_gmail_api_get_option('account_email') : '',
  );
}

/**
 * Disconnecting stays free on purpose: revoking a token and deleting the local
 * copy is cleanup, not capability, and a merchant whose licence lapsed must
 * still be able to remove their Google grant without paying again.
 */
function dracodesk_gmail_api_disconnect(){
  $refresh_cipher = get_option('dracodesk_gmail_api_refresh_token');
  if (is_string($refresh_cipher) && $refresh_cipher !== ''){
    $plain = dracodesk_gmail_api_decrypt($refresh_cipher);
    if ($plain !== false && $plain !== null){
      wp_remote_get('https://accounts.google.com/o/oauth2/revoke?token=' . rawurlencode($plain), array('timeout' => 10));
    }
  }
  delete_option('dracodesk_gmail_api_refresh_token');
  delete_option('dracodesk_gmail_api_access_token');
  delete_option('dracodesk_gmail_api_token_expiry');
  delete_option('dracodesk_gmail_api_account_email');
}
