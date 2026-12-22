<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_nonce_action($key){ return 'dracodesk_'.$key; }
function dracodesk_create_nonce($key){ return wp_create_nonce(dracodesk_nonce_action($key)); }
function dracodesk_verify_nonce($nonce,$key){ return wp_verify_nonce($nonce,dracodesk_nonce_action($key)) ? true : false; }
function dracodesk_rest_check_nonce(){
  $nonce = isset($_SERVER['HTTP_X_WP_NONCE']) ? sanitize_text_field(wp_unslash($_SERVER['HTTP_X_WP_NONCE'])) : '';
  return wp_verify_nonce($nonce,'wp_rest');
}

/**
 * Normalize a URL/origin to `scheme://host:port`.
 *
 * Origin headers carry no path; Referer headers do, so both are reduced to the
 * same tuple. Missing ports are filled with the scheme default (80/443), which
 * makes `https://example.com` and `https://example.com:443` compare equal.
 *
 * @param string $url Origin or Referer value.
 * @return string Empty when the value is not a valid absolute URL.
 */
function dracodesk_rest_normalize_origin($url){
  $url = trim((string) $url);
  if ($url === '') return '';
  $parts = wp_parse_url($url);
  if (!is_array($parts) || empty($parts['host'])) return '';
  $scheme = isset($parts['scheme']) ? strtolower((string) $parts['scheme']) : '';
  if ($scheme !== 'http' && $scheme !== 'https') return '';
  $host = strtolower((string) $parts['host']);
  $port = isset($parts['port']) ? (int) $parts['port'] : 0;
  if ($port <= 0) $port = ($scheme === 'https') ? 443 : 80;
  return $scheme . '://' . $host . ':' . $port;
}

/**
 * Origins allowed to read this plugin's REST responses.
 *
 * Defaults to the canonical `home_url()` and `site_url()` origins. A site that
 * is legitimately served from an alias domain (www/non-www, staging mirror)
 * can add it without touching this file:
 *
 *     add_filter('dracodesk_allowed_origins', function($origins){
 *       $origins[] = 'https://www.example.com';
 *       return $origins;
 *     });
 *
 * @return string[] Normalized `scheme://host:port` values.
 */
function dracodesk_rest_allowed_origins(){
  static $cached = null;
  if (is_array($cached)) return $cached;

  $urls = array(home_url('/'));
  if (function_exists('site_url')) $urls[] = site_url('/');

  $origins = array();
  foreach ($urls as $url){
    $norm = dracodesk_rest_normalize_origin($url);
    if ($norm !== '') $origins[$norm] = true;
  }

  $filtered = apply_filters('dracodesk_allowed_origins', array_keys($origins));
  $out = array();
  foreach ((array) $filtered as $url){
    $norm = dracodesk_rest_normalize_origin($url);
    if ($norm !== '') $out[$norm] = true;
  }

  $cached = array_keys($out);
  return $cached;
}

/**
 * Is this Origin/Referer one of the site's own origins?
 *
 * @param string $origin Full origin or referer URL.
 * @return bool
 */
function dracodesk_rest_origin_is_allowed($origin){
  $norm = dracodesk_rest_normalize_origin($origin);
  if ($norm === '') return false;
  return in_array($norm, dracodesk_rest_allowed_origins(), true);
}

/**
 * True when a REST request was not sent by a different origin.
 *
 * V-10: the previous version compared only the host, so a different scheme or
 * port passed, and a request with no Origin at all was accepted. This version:
 *
 * 1. Compares the complete origin (scheme + host + port).
 * 2. Falls back to Referer when the browser did not send Origin.
 * 3. Uses Fetch Metadata (`Sec-Fetch-Site`) when both headers are absent.
 * 4. In strict mode (nonce-minting endpoints) refuses a request that proves no
 *    same-site context at all.
 *
 * A non-browser caller (server-to-server) carries no Origin/Referer/Fetch
 * metadata; strict endpoints are browser-only by design, so they are refused.
 *
 * @param bool $strict Reject when no same-site proof exists.
 * @return bool
 */
function dracodesk_rest_is_same_origin($strict = false){
  $origin = function_exists('get_http_origin') ? (string) get_http_origin() : '';
  if ($origin === 'null') return false;

  if ($origin !== ''){
    return dracodesk_rest_origin_is_allowed($origin);
  }

  $referer = !empty($_SERVER['HTTP_REFERER']) ? wp_unslash((string) $_SERVER['HTTP_REFERER']) : '';
  if ($referer !== ''){
    return dracodesk_rest_origin_is_allowed($referer);
  }

  // No Origin and no Referer. Modern browsers still advertise the relationship
  // between initiator and target; cross-site/same-site values are not ours.
  $fetch_site = !empty($_SERVER['HTTP_SEC_FETCH_SITE']) ? strtolower(sanitize_text_field(wp_unslash((string) $_SERVER['HTTP_SEC_FETCH_SITE']))) : '';
  if ($fetch_site !== ''){
    return ($fetch_site === 'same-origin' || $fetch_site === 'none');
  }

  return !$strict;
}

/**
 * V-09: stop WordPress core from reflecting a foreign Origin on OUR routes.
 *
 * Core hooks `rest_send_cors_headers` on `rest_pre_serve_request` at priority
 * 10 and sends `Access-Control-Allow-Origin: <request Origin>` plus
 * `Access-Control-Allow-Credentials: true`. That is core behaviour and applies
 * to every REST route. Running later lets this plugin remove those headers for
 * `dracodesk/v1` only, so a foreign page cannot read this plugin's responses
 * (or complete a preflight) while every other plugin keeps core's behaviour.
 *
 * @param bool             $served  Whether the request was already served.
 * @param WP_REST_Response $result  Response object.
 * @param WP_REST_Request  $request Request object.
 * @param WP_REST_Server   $server  REST server.
 * @return bool
 */
function dracodesk_rest_cors_guard($served, $result, $request, $server){
  if (!($request instanceof WP_REST_Request)) return $served;
  $route = (string) $request->get_route();
  if (strpos($route, '/dracodesk/v1') !== 0) return $served;

  $origin = function_exists('get_http_origin') ? (string) get_http_origin() : '';
  if ($origin === '') return $served;

  if ($origin === 'null' || !dracodesk_rest_origin_is_allowed($origin)){
    if (!headers_sent()){
      header_remove('Access-Control-Allow-Origin');
      header_remove('Access-Control-Allow-Credentials');
      header_remove('Access-Control-Allow-Methods');
      header_remove('Access-Control-Allow-Headers');
      header_remove('Access-Control-Expose-Headers');
      // Correct caching: the same URL has different CORS answers per Origin.
      header('Vary: Origin', false);
    }
  }
  return $served;
}
add_filter('rest_pre_serve_request', 'dracodesk_rest_cors_guard', 20, 4);
