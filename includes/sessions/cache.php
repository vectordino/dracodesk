<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_sess_key($token){ return 'dracodesk_sess_'.$token; }

/**
 * Session cache.
 *
 * The object cache is the only store used here. The previous implementation
 * also wrote a transient on every cache fill, which meant one extra option-table
 * write per authenticated request on hosts without a persistent object cache —
 * a DB write that bought nothing, because the very next request could not read
 * it back from a non-persistent cache anyway. `wp_cache_*` still helps within a
 * request and becomes a cross-request cache when Redis/Memcached is present.
 *
 * Callers pass the SHA-256 token hash (the value stored in the sessions table),
 * never the raw token. The cache therefore never holds a replayable credential.
 */
function dracodesk_sess_cache_set($token,$data,$ttl=30){
  if (!function_exists('wp_cache_set')) return;
  $ttl = max(1, (int)$ttl);
  wp_cache_set(dracodesk_sess_key($token),$data,'dracodesk_sessions',$ttl);
}

function dracodesk_sess_cache_get($token){
  if (!function_exists('wp_cache_get')) return null;
  $val = wp_cache_get(dracodesk_sess_key($token),'dracodesk_sessions');
  if ($val === false) return null;
  return is_array($val) ? $val : null;
}

function dracodesk_sess_cache_delete($token){
  if (function_exists('wp_cache_delete')){
    wp_cache_delete(dracodesk_sess_key($token),'dracodesk_sessions');
  }
}
