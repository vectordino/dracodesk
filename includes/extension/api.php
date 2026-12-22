<?php
/**
 * Extension API in the free plugin.
 *
 * The contract between the free plugin (socket provider) and DracoDesk Pro
 * (injector). The free plugin never talks to a license server here and never
 * knows about licensing internals — it only asks "is a provider present?"
 *
 * Seams:
 *   - dracodesk_settings_tabs (filter)   : the paid add-on registers its tabs
 *   - dracodesk_admin_tabs (filter)      : the paid add-on registers top-level admin tabs
 *   - dracodesk_render_tab_<id> (action) : server-side render slot (free default = paid card)
 *   - dracodesk_render_admin_tab_<id> (action) : same for top-level admin tabs
 * - Option extension filters         : extend option lists for FUTURE options only.
 *     Current options stay visible in the free UI as locked shapes (module gating).
 *
 * Safer default everywhere: absent provider = locked paid-feature card.
 */

if (!defined('ABSPATH')) { exit; }

/**
 * Base settings tabs owned by the free UI.
 * Labels are intentionally empty: the free React app localizes its own tabs via t().
 * The paid add-on APPENDS its tabs through 'dracodesk_settings_tabs'.
 */
function dracodesk_extension_settings_tabs_base(){
  return array(
    array('id'=>'loyalty', 'label'=>'', 'permission'=>'settings.edit_loyalty',  'admin_only'=>0, 'module'=>'loyalty'),
    array('id'=>'auth_security', 'label'=>'', 'permission'=>'settings.edit_auth', 'admin_only'=>0, 'module'=>'auth'),
    array('id'=>'support', 'label'=>'', 'permission'=>'settings.edit_interface', 'admin_only'=>0, 'module'=>'support'),
    array('id'=>'interface_appearance', 'label'=>'', 'permission'=>'settings.edit_interface', 'admin_only'=>0, 'module'=>'interface'),
    array('id'=>'emails_notifications', 'label'=>'', 'permission'=>'settings.edit_smtp', 'admin_only'=>0, 'module'=>''),
    array('id'=>'data_sync', 'label'=>'', 'permission'=>'settings.edit_interface', 'admin_only'=>1, 'module'=>'data_sync'),
    // The `licensing` tab is owned by the paid add-on (registered via the
    // `dracodesk_settings_tabs` filter + injected bundle).
  );
}

/**
 * Sanitizes one tab entry for the JS bridge.
 */
function dracodesk_extension_sanitize_tab($tab, $default_permission = ''){
  $tab = is_array($tab) ? $tab : array();
  return array(
    'id'         => isset($tab['id']) ? sanitize_key((string)$tab['id']) : '',
    'label'      => isset($tab['label']) ? (string) wp_strip_all_tags((string)$tab['label']) : '',
    'permission' => isset($tab['permission']) ? preg_replace('/[^a-z0-9_.]/i', '', (string)$tab['permission']) : (string)$default_permission,
    'admin_only' => (!empty($tab['admin_only']) || !empty($tab['adminOnly'])) ? 1 : 0,
    'module'     => isset($tab['module']) ? sanitize_key((string)$tab['module']) : '',
  );
}

/**
 * Settings tabs for the frontend merge.
 * Free defaults = its own base; the paid add-on appends via filter.
 */
function dracodesk_extension_get_settings_tabs(){
  $tabs = apply_filters('dracodesk_settings_tabs', dracodesk_extension_settings_tabs_base());
  if (!is_array($tabs)){ $tabs = array(); }
  $clean = array();
  foreach ($tabs as $tab){
    $t = dracodesk_extension_sanitize_tab($tab, 'settings.view');
    if ($t['id'] !== ''){ $clean[] = $t; }
  }
  return $clean;
}

/**
 * Additional top-level admin tabs.
 * Default = empty: the free nav already owns its base items; the paid add-on
 * registers the extra ones (license tab, module tabs landing at top level).
 */
function dracodesk_extension_get_admin_tabs(){
  $tabs = apply_filters('dracodesk_admin_tabs', array());
  if (!is_array($tabs)){ $tabs = array(); }
  $clean = array();
  foreach ($tabs as $tab){
    $t = dracodesk_extension_sanitize_tab($tab, 'manage_options');
    if ($t['id'] !== ''){ $clean[] = $t; }
  }
  return $clean;
}

/**
 * Does anything handle this tab's server-side render slot?
 */
function dracodesk_extension_has_tab_handlers($tab_id){
  $tab_id = sanitize_key((string)$tab_id);
  if ($tab_id === ''){ return false; }
  if (has_action('dracodesk_render_tab_' . $tab_id)){ return true; }
  if (has_action('dracodesk_render_admin_tab_' . $tab_id)){ return true; }
  return (bool) apply_filters('dracodesk_tab_handled_' . $tab_id, 0, array());
}

/**
 * Core dispatcher: 'handled' filter first, then the render action.
 * Returns true when someone handled the render.
 */
function dracodesk_extension_dispatch_tab($tab_id, $args, $action_name){
  $tab_id = sanitize_key((string)$tab_id);
  if ($tab_id === ''){ return false; }
  if ((int) apply_filters('dracodesk_tab_handled_' . $tab_id, 0, $args)){ return true; }
  // Only plugin-prefixed render slots may be dispatched. An unknown prefix is
  // rejected instead of being concatenated into an arbitrary hook name.
  $allowed_prefixes = array('dracodesk_render_tab_', 'dracodesk_render_admin_tab_');
  if (!in_array((string)$action_name, $allowed_prefixes, true)){ return false; }
  $action = $action_name . $tab_id;
  if (has_action($action)){
    // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- $action is a whitelisted dracodesk_ prefix plus a sanitize_key() tab id.
    do_action($action, $args);
    return true;
  }
  return false;
}

/**
 * Server-side settings tab render slot.
 * Free default (no provider/add-on): the paid-feature card.
 */
function dracodesk_extension_render_settings_tab($tab_id, $args = array()){
  $tab_id = sanitize_key((string)$tab_id);
  if ($tab_id === ''){ return false; }
  $handled = dracodesk_extension_dispatch_tab($tab_id, $args, 'dracodesk_render_tab_');
  if (!$handled){
    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML builder escapes its own text.
    echo dracodesk_extension_paid_tab_card_html();
  }
  return $handled;
}

/**
 * Server-side top-level admin tab render slot.
 * Free default (no provider/add-on): the paid-feature card.
 */
function dracodesk_extension_render_admin_tab($tab_id, $args = array()){
  $tab_id = sanitize_key((string)$tab_id);
  if ($tab_id === ''){ return false; }
  $handled = dracodesk_extension_dispatch_tab($tab_id, $args, 'dracodesk_render_admin_tab_');
  if (!$handled){
    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML builder escapes its own text.
    echo dracodesk_extension_paid_tab_card_html();
  }
  return $handled;
}

/**
 * The free default "paid feature" card HTML.
 * Localized server-side from the effective admin UI locale.
 */
function dracodesk_extension_paid_tab_card_html($title = '', $description = ''){
  $lang = 'en';
  if (function_exists('dracodesk_effective_ui_locale') && function_exists('dracodesk_lang_from_locale')){
    $lang = dracodesk_lang_from_locale(dracodesk_effective_ui_locale('admin'));
  }
  if ($title === ''){
    $title = ($lang === 'ar') ? 'ميزة مدفوعة' : 'Premium Feature';
  }
  if ($description === ''){
    $description = ($lang === 'ar')
      ? 'هذه ميزة مدفوعة. قم بتفعيل الترخيص للاستفادة منها.'
      : 'This is a premium feature. Activate your license to use it.';
  }
  return '<div class="dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200 dd-shadow-sm dd-p-10 dd-text-center">'
    . '<div class="dd-w-16 dd-h-16 dd-mx-auto dd-rounded-2xl dd-bg-gradient-to-br dd-from-indigo-50 dd-to-slate-100 dd-flex dd-items-center dd-justify-center dd-mb-4">'
    . '<svg class="dd-w-7 dd-h-7 dd-text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>'
    . '</div>'
    . '<h3 class="dd-text-lg dd-font-black dd-text-slate-800 dd-mb-2">' . esc_html($title) . '</h3>'
    . '<p class="dd-text-sm dd-font-medium dd-text-slate-500 dd-max-w-md dd-mx-auto dd-mb-4">' . esc_html($description) . '</p>'
    . '<span class="dd-inline-flex dd-items-center dd-gap-1 dd-rounded-full dd-bg-gradient-to-r dd-from-amber-400 dd-to-orange-500 dd-text-white dd-font-black dd-shadow-sm dd-px-2.5 dd-py-1 dd-text-xs">Pro</span>'
    . '</div>';
}

/* ------------------------------------------------------------------ *
 * Option extension hooks (FUTURE options only).
 *  Defaults are the FREE capability only. The paid add-on extends these
 *  lists through the same filters; the free UI shows a Pro card instead
 *  of locked controls.
 * ------------------------------------------------------------------ */

function dracodesk_extension_registration_methods(){
  return (array) apply_filters('dracodesk_registration_methods', array('email', 'both'));
}

function dracodesk_extension_forgot_code_types(){
  return (array) apply_filters('dracodesk_forgot_code_types', array('numeric', 'letters', 'alphanumeric'));
}

function dracodesk_extension_forgot_code_lengths(){
  $ranges = apply_filters('dracodesk_forgot_code_lengths', array('min' => 4, 'max' => 8, 'default' => 6));
  if (!is_array($ranges)){ $ranges = array('min' => 4, 'max' => 8, 'default' => 6); }
  $min = isset($ranges['min']) ? (int)$ranges['min'] : 4;
  $max = isset($ranges['max']) ? (int)$ranges['max'] : 8;
  $default = isset($ranges['default']) ? (int)$ranges['default'] : 6;
  if ($min < 4){ $min = 4; }
  if ($max < $min){ $max = $min; }
  if ($default < $min || $default > $max){ $default = $min; }
  return array('min' => $min, 'max' => $max, 'default' => $default);
}

function dracodesk_extension_consent_types(){
  return (array) apply_filters('dracodesk_consent_types', array('implicit', 'explicit'));
}

/**
 * Which consent BUNDLE a record may be filed under. 'core' is the free tier's own
 * terms and is never dropped.
 *
 * A scope is not a consent type. Types are the ways of asking ('implicit' means
 * the account creation is the acceptance, 'explicit' means a box had to be
 * ticked); a scope is which set of terms the acceptance covers. Keeping them in
 * two lists means a paid add-on that publishes a new *type* gets enforcement for
 * free (the rule is "anything but implicit needs acceptance") without also being
 * handed the free tier's storage.
 */
function dracodesk_extension_consent_scopes(){
  return (array) apply_filters('dracodesk_consent_scopes', array('core'));
}

function dracodesk_extension_password_policies(){
  return (array) apply_filters('dracodesk_password_policies', array('simple', 'medium', 'strong', 'custom'));
}

function dracodesk_extension_recaptcha_types(){
  return (array) apply_filters('dracodesk_recaptcha_types', array('v2', 'v3'));
}

function dracodesk_extension_sync_options(){
  return (array) apply_filters('dracodesk_sync_options', array('customers', 'orders', 'orders_count', 'orders_total', 'loyalty_points'));
}

/**
 * Union a built-in option list with whatever an add-on contributed through a
 * seam. The built-in values are never dropped, so an add-on can only WIDEN the
 * accepted set — it can never remove a shape the free core already ships.
 *
 * Widening is only safe when the matching module lock is an ALLOWLIST: a lock
 * written as a blocklist (deny 'strong', 'custom', 'v3') would let a brand-new
 * paid value straight through. Every seam-driven option in the auth settings
 * therefore pins its free tier explicitly on read and on write.
 *
 * @param array    $builtin Values the free core accepts today.
 * @param callable $seam    Seam reader (dracodesk_extension_*).
 * @return array Flat list of unique non-empty strings.
 */
function dracodesk_extension_option_list($builtin, $seam){
  $out = array();
  $add = function($v) use (&$out){
    if (!is_scalar($v)) return;
    $v = (string)$v;
    // These lists hold enum-like shapes ('email', 'v2', 'simple'). Empty strings
    // and '0' are never one of them, so a sloppy filter cannot inject them.
    if ($v === '' || $v === '0') return;
    if (!in_array($v, $out, true)) $out[] = $v;
  };
  foreach ((array)$builtin as $v){ $add($v); }
  if (is_callable($seam)){
    $extra = call_user_func($seam);
    if (is_array($extra)){
      foreach ($extra as $v){ $add($v); }
    }
  }
  return $out;
}

/**
 * All option extension seams in one map (filters may add new ones).
 * Useful for the paid add-on and future REST consumption.
 */
function dracodesk_extension_all_option_seams(){
  return array(
    'registration_methods' => dracodesk_extension_registration_methods(),
    'forgot_code_types'    => dracodesk_extension_forgot_code_types(),
    'forgot_code_lengths'  => dracodesk_extension_forgot_code_lengths(),
    'consent_types'        => dracodesk_extension_consent_types(),
    'consent_scopes'       => dracodesk_extension_consent_scopes(),
    'password_policies'    => dracodesk_extension_password_policies(),
    'recaptcha_types'      => dracodesk_extension_recaptcha_types(),
    'sync_options'         => dracodesk_extension_sync_options(),
  );
}