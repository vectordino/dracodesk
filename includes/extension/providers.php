<?php
/**
 * Provider Registry (Feature Provider Protocol)
 *
 * The in-memory registry where DracoDesk Pro (the paid add-on) registers
 * itself as the active feature provider. The free plugin NEVER validates or
 * verifies licensing here: it only asks "is a provider present and active
 * for this feature?" — absent provider = locked (safe default).
 *
 * Contract:
 *   - dracodesk_register_provider($id, $state) : the paid registers on its init
 *   - dracodesk_unregister_provider($id)       : the paid removes itself on
 *                                                    deactivate / license drop
 *   - dracodesk_has_provider($feature)         : the free decides shell vs full tab
 *   - dracodesk_get_providers() / get_provider($id) : read the registry
 *   - do_action('dracodesk_providers_changed', $providers) : state-change event
 *
 * $state = array{ active: 1|0, version: string, features: string[] }.
 * Memory-only by design: nothing is persisted in DB/options of the free plugin.
 */

if (!defined('ABSPATH')) { exit; }

/**
 * Internal holder: the shared per-request static registry (by reference).
 */
function &dracodesk_provider_registry(){
  static $registry = array();
  return $registry;
}

function dracodesk_provider_normalize_features($features){
  if (!is_array($features)){
    return array();
  }
  $out = array();
  foreach ($features as $feature){
    $feature = sanitize_key((string) $feature);
    if ($feature !== '' && !in_array($feature, $out, true)){
      $out[] = $feature;
    }
  }
  return $out;
}

function dracodesk_provider_normalize_state($state){
  $state = is_array($state) ? $state : array();
  return array(
    'active'   => !empty($state['active']) ? 1 : 0,
    'version'  => isset($state['version']) ? (string) $state['version'] : '',
    'features' => dracodesk_provider_normalize_features(isset($state['features']) ? $state['features'] : array()),
  );
}

/**
 * Registers (or re-registers, replacing in place) a provider in memory.
 * Re-registration is idempotent — the paid re-registers itself on every
 * request based on its own current license state.
 */
function dracodesk_register_provider($id, $state = array()){
  $id = sanitize_key((string) $id);
  if ($id === ''){
    return false;
  }
  $registry =& dracodesk_provider_registry();
  $registry[$id] = dracodesk_provider_normalize_state($state);
  do_action('dracodesk_providers_changed', dracodesk_get_providers());
  return true;
}

/**
 * Removes a provider from the registry. Returns false when it was not present.
 */
function dracodesk_unregister_provider($id){
  $id = sanitize_key((string) $id);
  if ($id === ''){
    return false;
  }
  $registry =& dracodesk_provider_registry();
  if (!isset($registry[$id])){
    return false;
  }
  unset($registry[$id]);
  do_action('dracodesk_providers_changed', dracodesk_get_providers());
  return true;
}

/**
 * All registered providers (id => normalized state).
 */
function dracodesk_get_providers(){
  return dracodesk_provider_registry();
}

/**
 * One provider entry by id, or null when absent.
 */
function dracodesk_get_provider($id){
  $id = sanitize_key((string) $id);
  $registry = dracodesk_get_providers();
  if ($id === '' || !isset($registry[$id])){
    return null;
  }
  return $registry[$id];
}

/**
 * Does any active provider serve this feature? This is the ONLY question the
 * free plugin is allowed to ask about paid features. Absent provider = false.
 */
function dracodesk_has_provider($feature){
  $feature = sanitize_key((string) $feature);
  if ($feature === ''){
    return false;
  }
  $providers = dracodesk_get_providers();
  foreach ($providers as $state){
    if (empty($state['active'])){
      continue;
    }
    if (in_array($feature, $state['features'], true)){
      return true;
    }
  }
  return false;
}