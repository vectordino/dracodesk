<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_social_google_locked_response(){
  if (!dracodesk_resolve_google_module_locked()) return null;
  return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'), 403);
}

function dracodesk_social_auth_register_routes(){

  register_rest_route('dracodesk/v1','/social/google/status',array(
    'methods' => 'GET',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      $enabled = dracodesk_social_auth_is_google_enabled();
      $st = dracodesk_social_auth_get_settings();
      $blocking_reason = '';
      if (!$enabled) {
        if (function_exists('dracodesk_social_auth_get_blocking_reason')){
          $blocking_reason = (string)dracodesk_social_auth_get_blocking_reason();
        }
        if ($blocking_reason === ''){
          if (empty($st['google_enabled'])) {
            $blocking_reason = 'google_not_configured';
          } elseif (empty($st['google_client_id'])) {
            $blocking_reason = 'google_missing_client_id';
          }
        }
      }
      $resp = new WP_REST_Response(array(
        'success' => true,
        'enabled' => $enabled ? 1 : 0,
        'client_id' => $enabled ? $st['google_client_id'] : '',
        'blocking_reason' => $blocking_reason,
      ), 200);
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      return $resp;
    }
  ));

  register_rest_route('dracodesk/v1','/social/google/verify-id-token',array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => 'dracodesk_social_google_verify_id_token'
  ));

  register_rest_route('dracodesk/v1','/social/google/complete-profile',array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => 'dracodesk_social_google_complete_profile'
  ));

  // The page renderer lives in the paid add-on as of phase 9.7 follow-up: it
  // belongs to `google_auth` + `phone_auth`. The POST seam below stays free.

  register_rest_route('dracodesk/v1','/admin/social-auth/settings',array(
    'methods' => 'GET',
    'permission_callback' => function(){ return dracodesk_has_permission('settings.edit_auth'); },
    'callback' => function(WP_REST_Request $req){
      $st = dracodesk_social_auth_get_settings();
      $auth_st = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
      $response = $st;
      $response['google_blocked_reason'] = function_exists('dracodesk_social_auth_get_blocking_reason') ? (string)dracodesk_social_auth_get_blocking_reason() : '';
      $response['registration_method'] = isset($auth_st['registration_method']) ? (string)$auth_st['registration_method'] : 'email';
      return new WP_REST_Response(array('success' => true, 'data' => $response), 200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/social-auth/settings',array(
    'methods' => 'POST',
    'permission_callback' => function(){ return dracodesk_has_permission('settings.edit_auth'); },
    'callback' => function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
        }
      }
      $body = $req->get_json_params();
      $next = dracodesk_social_auth_update_settings(is_array($body) ? $body : array());
      $response = $next;
      $response['google_blocked_reason'] = function_exists('dracodesk_social_auth_get_blocking_reason') ? (string)dracodesk_social_auth_get_blocking_reason() : '';
      return new WP_REST_Response(array('success' => true, 'data' => $response), 200);
    }
  ));
}
add_action('rest_api_init', 'dracodesk_social_auth_register_routes');

function dracodesk_social_google_verify_id_token(WP_REST_Request $req){
  $locked = dracodesk_social_google_locked_response();
  if ($locked) return $locked;

  // An auth-only IP ban is an authentication ban: it applies to every sign-in
  // route, including Google.
  if (function_exists('dracodesk_ip_ban_request_auth_blocked') && dracodesk_ip_ban_request_auth_blocked()){
    return new WP_REST_Response(array('success'=>false,'error'=>'ip_banned'),403);
  }

  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'unknown');
  if (function_exists('dracodesk_rl_inc')){
    $rl_key = 'google_gis_' . md5(strtolower((string)$ip));
    $count = dracodesk_rl_inc('google_gis', $rl_key, 60);
    if ($count > 20){
      return new WP_REST_Response(array('success' => false, 'error' => 'rate_limited'), 429);
    }
  }

  if (!dracodesk_social_auth_is_google_enabled()){
    return new WP_REST_Response(array('success' => false, 'error' => 'google_auth_disabled'), 403);
  }

  $body = $req->get_json_params();
  if (!is_array($body)){
    $body = array();
  }
  if (!isset($body['id_token']) || (string)$body['id_token'] === ''){
    return new WP_REST_Response(array('success' => false, 'error' => 'missing_id_token'), 400);
  }

  $answer = apply_filters('dracodesk_social_google_verify', null, $req, $body);

  $response = dracodesk_social_google_answer_response($answer);
  if ($response) return $response;

  return dracodesk_social_google_unavailable_response();
}

/**
 * Validates what a google_auth provider answered either seam with.
 *
 * A provider owes an HTTP status and a payload, nothing else. Anything else --
 * silence, a bare boolean, a status that is not a real HTTP code -- is treated as
 * no answer at all, so a half-finished provider cannot be read as permission.
 * Returns null rather than throwing: the caller turns that into a refusal.
 *
 * One validator for both seams on purpose. `verify-id-token` and
 * `complete-profile` are two halves of the same promise -- a Google signup may
 * create its account in either -- so they must not be able to disagree about what
 * counts as an answer.
 */
function dracodesk_social_google_answer_response($answer){
  if (!is_array($answer)) return null;
  if (!array_key_exists('status', $answer)) return null;
  if (!isset($answer['data']) || !is_array($answer['data'])) return null;

  $status = $answer['status'];
  if (!is_int($status) && !(is_string($status) && ctype_digit($status))) return null;
  $status = (int)$status;
  if ($status < 100 || $status > 599) return null;

  return new WP_REST_Response($answer['data'], $status);
}

/**
 * Open gate, no brain behind it: the integration is switched on and configured,
 * yet nothing can decide what a Google identity means.
 *
 * This is deliberately not reported as `module_locked` -- that would send the
 * merchant hunting for a licence problem she does not have -- and deliberately
 * not reported as success with an empty result either. Registration stops here.
 */
function dracodesk_social_google_unavailable_response(){
  return new WP_REST_Response(array('success' => false, 'error' => 'google_auth_unavailable'), 503);
}

function dracodesk_social_auth_fetch_google_profile($id_token, $tokeninfo){
  $name = isset($tokeninfo['name']) ? sanitize_text_field((string)$tokeninfo['name']) : '';
  $given = isset($tokeninfo['given_name']) ? sanitize_text_field((string)$tokeninfo['given_name']) : '';
  $family = isset($tokeninfo['family_name']) ? sanitize_text_field((string)$tokeninfo['family_name']) : '';
  $picture = isset($tokeninfo['picture']) ? esc_url_raw((string)$tokeninfo['picture']) : '';

  if ($name !== '' && ($given !== '' || $family !== '')){
    return array(
      'name' => $name,
      'given_name' => $given,
      'family_name' => $family,
      'picture' => $picture,
    );
  }

  $parts = explode('.', $id_token);
  if (count($parts) === 3){
    $payload = $parts[1];
    $padded = strtr($payload, '-_', '+/');
    $padded .= str_repeat('=', (4 - strlen($padded) % 4) % 4);
    $decoded = base64_decode($padded, true);
    if ($decoded !== false){
      $claims = json_decode($decoded, true);
      if (is_array($claims)){
        if ($name === '' && isset($claims['name'])) $name = sanitize_text_field((string)$claims['name']);
        if ($given === '' && isset($claims['given_name'])) $given = sanitize_text_field((string)$claims['given_name']);
        if ($family === '' && isset($claims['family_name'])) $family = sanitize_text_field((string)$claims['family_name']);
        if ($picture === '' && isset($claims['picture'])) $picture = esc_url_raw((string)$claims['picture']);
      }
    }
  }

  return array(
    'name' => $name,
    'given_name' => $given,
    'family_name' => $family,
    'picture' => $picture,
  );
}

function dracodesk_social_auth_get_success_redirect($token, $customer_id, $override_url = ''){
  // A caller-supplied redirect was honoured for any host. That turned the
  // Google endpoint into an open redirect and, worse, appended the freshly
  // minted session token to an attacker-controlled URL (visible in that site's
  // logs and Referer). Only a same-host HTTP(S) URL is accepted; anything else
  // falls back to the configured dashboard.
  $safe_override = '';
  if (is_string($override_url) && $override_url !== ''){
    $target = wp_parse_url($override_url);
    $home = wp_parse_url(home_url('/'));
    $target_host = is_array($target) && !empty($target['host']) ? strtolower((string)$target['host']) : '';
    $home_host = is_array($home) && !empty($home['host']) ? strtolower((string)$home['host']) : '';
    $target_scheme = is_array($target) && !empty($target['scheme']) ? strtolower((string)$target['scheme']) : '';
    $home_scheme = is_array($home) && !empty($home['scheme']) ? strtolower((string)$home['scheme']) : '';
    if ($target_host !== '' && $home_host !== '' && $target_host === $home_host
        && in_array($target_scheme, array('http','https'), true)
        && $target_scheme === $home_scheme){
      $safe_override = $override_url;
    }
  }
  if ($safe_override !== ''){
    return add_query_arg(array(
      'dracodesk_auth' => 'google',
      'token' => urlencode((string)$token),
      'customer_id' => (int)$customer_id,
    ), $safe_override);
  }
  $dashboard_url = dracodesk_social_auth_get_dashboard_url();
  return add_query_arg(array(
    'dracodesk_auth' => 'google',
    'token' => urlencode((string)$token),
    'customer_id' => (int)$customer_id,
  ), $dashboard_url);
}

function dracodesk_social_auth_get_dashboard_url(){
  $interface_st = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
  $dashboard_page = '';
  if (function_exists('dracodesk_interface_db_get')){
    $dashboard_page = (string)dracodesk_interface_db_get('dashboard_page_url');
  }
  if (empty($dashboard_page)){
    global $wpdb;
    $p = dracodesk_table_prefix();
    $page_id = $wpdb->get_var(
      $wpdb->prepare(
        "SELECT ID FROM %i WHERE post_type='page' AND post_status='publish' AND post_content LIKE %s LIMIT 1",
        $wpdb->posts,
        '%' . $wpdb->esc_like('dracodesk_customer_dashboard') . '%'
      )
    );
    if ($page_id){
      $dashboard_page = get_permalink((int)$page_id);
    }
  }
  if (empty($dashboard_page)){
    $dashboard_page = home_url('/');
  }
  return $dashboard_page;
}

/**
 * URL of the paid complete-profile page.
 *
 * The route itself is registered by the add-on
 * (`dracodesk-pro/includes/features/complete-profile-page.php`); the free
 * core only needs the shape so the add-on's Google brain can redirect to it.
 * If the add-on is absent the URL is never produced, because the Google gate is
 * closed before this helper is reached.
 */
function dracodesk_social_auth_get_complete_profile_url($pending_token){
  $rest_url = rest_url('dracodesk/v1/social/google/complete-profile-page');
  return add_query_arg(array(
    'pending_token' => urlencode((string)$pending_token),
  ), $rest_url);
}

function dracodesk_social_google_complete_profile(WP_REST_Request $req){
  $locked = dracodesk_social_google_locked_response();
  if ($locked) return $locked;

  if (function_exists('dracodesk_ip_ban_request_auth_blocked') && dracodesk_ip_ban_request_auth_blocked()){
    return new WP_REST_Response(array('success'=>false,'error'=>'ip_banned'),403);
  }

  // This endpoint is unauthenticated by design (it carries a pending token),
  // so it gets the same per-IP ceiling as the verify route. It resolves one
  // random 48-character token; the cap is only there to keep a scanner from
  // making the transient lookup a free amplification endpoint.
  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : (isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash((string)$_SERVER['REMOTE_ADDR'])) : 'unknown');
  if (function_exists('dracodesk_rl_inc')){
    $rl_key = 'google_cp_' . md5(strtolower((string)$ip));
    if (dracodesk_rl_inc('google_cp', $rl_key, 600) > 60){
      return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited'), 429);
    }
  }

  $body = $req->get_json_params();
  if (!is_array($body)){
    return new WP_REST_Response(array('success' => false, 'error' => 'invalid_request'), 400);
  }

  $pending_token = isset($body['pending_token']) ? sanitize_text_field((string)$body['pending_token']) : '';
  $phone = isset($body['phone']) ? sanitize_text_field((string)$body['phone']) : '';

  if (empty($pending_token)){
    return new WP_REST_Response(array('success' => false, 'error' => 'missing_pending_token'), 400);
  }
  if (empty($phone)){
    return new WP_REST_Response(array('success' => false, 'error' => 'missing_phone'), 400);
  }

  // the second account-creating half of the same promise. It asks its own
  // seam rather than the verify one on purpose — a signup that pauses for a phone
  // number and resumes here must be decided by the same brain, but a provider that
  // only implemented half of google_auth must be visible as half-implemented
  // (503) instead of silently inheriting a decision it never made.
  $answer = apply_filters('dracodesk_social_google_complete_profile', null, $req, $body);

  $response = dracodesk_social_google_answer_response($answer);
  if ($response) return $response;

  return dracodesk_social_google_unavailable_response();
}
