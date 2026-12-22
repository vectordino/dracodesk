<?php
/*
Plugin Name: DracoDesk
Description: Customer dashboard and portal for WooCommerce: front-end registration, wishlist, support tickets, coupons, and reports.
Version: 1.0.3
Author: Vector Dino
Text Domain: dracodesk
Domain Path: /languages
Requires at least: 6.2
Requires PHP: 7.4
WC requires at least: 7.1
WC tested up to: 11.3
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
*/
if (!defined('ABSPATH')) { exit; }

/**
 * Declare compatibility with WooCommerce High-Performance Order Storage (HPOS).
 *
 * WooCommerce reads this declaration on `before_woocommerce_init`. It keeps the
 * plugin out of the "incompatible plugins" list when HPOS is enabled.
 */
function dracodesk_declare_woocommerce_compatibility(){
  if (!class_exists('\Automattic\WooCommerce\Utilities\FeaturesUtil')) { return; }
  \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
}
add_action('before_woocommerce_init', 'dracodesk_declare_woocommerce_compatibility');

define('DRACODESK_VERSION','1.0.3');
define('DRACODESK_DB_VERSION','2026-11-25-1');
define('DRACODESK_PATH',plugin_dir_path(__FILE__));
define('DRACODESK_URL',plugins_url('/',__FILE__));
define('DRACODESK_ASSETS',DRACODESK_PATH.'assets/dist/');
define('DRACODESK_FILE',__FILE__);
require_once DRACODESK_PATH.'includes/bootstrap.php';
// Licensing storage lives in the paid add-on, so nothing license-related is loaded
// here. The notifications engine is not part of this build: bootstrap.php is the
// only file loader now.

// Translations are loaded by WordPress itself (4.6+) from the official language
// packs. The directory package ships only the .pot template, so there is no
// local .mo file to load manually here.

register_activation_hook(__FILE__,'dracodesk_activate');
register_deactivation_hook(__FILE__,'dracodesk_deactivate');

/**
 * Read a scalar string from untrusted input.
 *
 * JSON bodies can carry arrays/objects where the UI sends text. Casting those
 * to string yields the literal "Array" (plus a PHP warning), and handing them
 * to sanitize_email()/strlen() throws a TypeError on PHP 8. Auth, profile and
 * ticket fields go through this helper so non-text input is treated as empty
 * and the endpoint answers a normal 400 instead of a 500.
 *
 * @param mixed $value
 * @param bool  $trim  Keep passwords untrimmed by passing false.
 * @return string
 */
function dracodesk_input_string($value, $trim = true){
  if (is_string($value)){
    $out = $value;
  } elseif (is_int($value) || is_float($value)){
    $out = (string) $value;
  } else {
    return '';
  }
  return $trim ? trim($out) : $out;
}

/**
 * Does the database write bare datetimes in the site's local time?
 *
 * Legacy tables mix three writers: `CURRENT_TIMESTAMP` (MySQL session zone),
 * `current_time('mysql')` (site-local) and `gmdate()` (UTC). Before trusting
 * `get_gmt_from_date()` on a "local" column we ask MySQL once per request
 * whether its clock matches the WordPress offset. That keeps the conversion
 * correct on a UTC database and on a local-time database alike.
 *
 * @return bool
 */
function dracodesk_db_datetime_is_local(){
  static $is_local = null;
  if ($is_local !== null){
    return $is_local;
  }
  global $wpdb;
  $is_local = true; // Legacy default: older code wrote site-local values.
  if (is_object($wpdb)){
    // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Constant SQL, no user input; one probe per request.
    $diff = $wpdb->get_var("SELECT TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW())");
    if ($diff !== null){
      $offset = 0;
      if (function_exists('wp_timezone')){
        $tz = wp_timezone();
        if ($tz instanceof DateTimeZone){
          $offset = (int) $tz->getOffset(new DateTime('now', new DateTimeZone('UTC')));
        }
      } else {
        $offset = (int) round(((float) get_option('gmt_offset', 0)) * 3600);
      }
      $is_local = (abs(((int) $diff) - $offset) < 60);
    }
  }
  return $is_local;
}

/**
 * Return a WordPress-managed inline <style> tag for a standalone HTML response.
 *
 * Some surfaces (favorites button previews, the IP-ban page) are complete HTML
 * documents that never reach `wp_head()`. They still must not echo a raw
 * `<style>` tag: WordPress's style registry gives us one tag with the same
 * dependency/escaping rules used everywhere else, and Plugin Check can see the
 * sanctioned `wp_add_inline_style()` call instead of a hand-built tag.
 *
 * @param string $css    CSS text (trusted template CSS).
 * @param string $prefix Optional handle prefix.
 * @return string Style tag HTML.
 */
function dracodesk_get_inline_style_tag($css, $prefix = 'inline'){
  $css = (string) $css;
  if ($css === '' || !function_exists('wp_register_style') || !function_exists('wp_print_styles')){
    return '';
  }
  static $counter = 0;
  $counter++;
  $handle = 'dracodesk-' . sanitize_key((string) $prefix) . '-' . $counter;
  wp_register_style($handle, false, array(), null);
  wp_add_inline_style($handle, $css);
  ob_start();
  wp_print_styles($handle);
  return (string) ob_get_clean();
}

/**
 * V-13 — one canonical API timestamp format.
 *
 * Storage convention: UTC. Output convention: ISO-8601 with an explicit `Z`,
 * so JavaScript parses the instant as UTC and the browser never guesses a
 * local zone. A DB datetime that old code wrote with `current_time('mysql')`
 * (site-local) is passed with $source = 'local' and converted with
 * get_gmt_from_date() before it leaves the API.
 *
 * @param mixed  $value  Datetime string, unix timestamp, or null.
 * @param string $source 'utc' (default) or 'local'.
 * @return string|null
 */
function dracodesk_api_datetime_iso($value, $source = 'utc'){
  if ($value === null || $value === '' || $value === false){
    return null;
  }
  if (is_numeric($value)){
    $ts = (int) $value;
    return $ts > 0 ? gmdate('Y-m-d\TH:i:s\Z', $ts) : null;
  }
  $raw = trim((string) $value);
  if ($raw === '' || $raw === '0000-00-00 00:00:00'){
    return null;
  }
  if ($source === 'local' && function_exists('get_gmt_from_date')){
    // Explicit site-local value (current_time('mysql')).
    $gmt = get_gmt_from_date($raw);
    if (is_string($gmt) && $gmt !== ''){
      $raw = $gmt;
    }
  } elseif ($source === 'db' && function_exists('dracodesk_db_datetime_is_local') && dracodesk_db_datetime_is_local() && function_exists('get_gmt_from_date')){
    // Column filled by CURRENT_TIMESTAMP: convert only when MySQL's clock is
    // the same site-local clock, otherwise the stored value is already UTC.
    $gmt = get_gmt_from_date($raw);
    if (is_string($gmt) && $gmt !== ''){
      $raw = $gmt;
    }
  }
  $normalized = str_replace('T', ' ', $raw);
  $ts = strtotime($normalized . ' UTC');
  if (!$ts){
    return null;
  }
  return gmdate('Y-m-d\TH:i:s\Z', $ts);
}

/**
 * Limits for a single manual loyalty adjustment.
 *
 * `max` is a hard ceiling for one operation (a typo must never mint a
 * million-point coupon). Anything above `confirm_above` needs an explicit
 * `confirm` flag from the caller, which the admin UI turns into a confirmation
 * dialog. Both values are filterable so a merchant can tune them.
 *
 * @return array{max:int,confirm_above:int}
 */
function dracodesk_loyalty_adjust_limits(){
  $max = (int) apply_filters('dracodesk_loyalty_adjust_max', 100000);
  $confirm = (int) apply_filters('dracodesk_loyalty_adjust_confirm_above', 1000);
  if ($max < 1){
    $max = 100000;
  }
  if ($confirm < 0){
    $confirm = 0;
  }
  if ($confirm > $max){
    $confirm = $max;
  }
  return array('max' => $max, 'confirm_above' => $confirm);
}

/**
 * Validate one manual loyalty adjustment against the limits above.
 *
 * @param int   $points Signed delta.
 * @param array $body   Request body (for the `confirm` flag).
 * @return array{ok:bool,error?:string,status?:int,max?:int,threshold?:int}
 */
function dracodesk_loyalty_adjust_validate($points, $body){
  $limits = dracodesk_loyalty_adjust_limits();
  $abs = abs((int) $points);
  if ($abs > $limits['max']){
    return array('ok' => false, 'error' => 'amount_too_large', 'status' => 400, 'max' => $limits['max']);
  }
  if ($abs > $limits['confirm_above']){
    $confirmed = false;
    if (is_array($body) && isset($body['confirm'])){
      $raw = $body['confirm'];
      $confirmed = ($raw === true || $raw === 1 || $raw === '1' || $raw === 'true');
    }
    if (!$confirmed){
      return array(
        'ok' => false,
        'error' => 'confirmation_required',
        'status' => 409,
        'max' => $limits['max'],
        'threshold' => $limits['confirm_above'],
      );
    }
  }
  return array('ok' => true);
}

function dracodesk_manifest(){
  // Vite writes its manifest to .vite/manifest.json. The bare
  // dist/manifest.json is a legacy path from older builds. It used to be
  // checked FIRST, so a stale copy left in dist/ on a live server made PHP
  // serve old bundle names forever, even after a full dist upload. Read the
  // .vite path first and keep the old one only as a fallback.
  $candidates=array(
    DRACODESK_PATH.'assets/dist/.vite/manifest.json',
    DRACODESK_PATH.'assets/dist/manifest.json',
  );
  foreach($candidates as $path){
    if (!file_exists($path)) continue;
    $json=file_get_contents($path);
    $data=json_decode($json,true);
    if (is_array($data) && !empty($data)) return $data;
  }
  return null;
}
function dracodesk_manifest_entry($manifest,$key){
  $resolved_key = dracodesk_manifest_entry_key($manifest,$key);
  if ($resolved_key === null) return null;
  return $manifest[$resolved_key];
}
function dracodesk_manifest_entry_key($manifest,$key){
  if (!is_array($manifest)) return null;
  if (isset($manifest[$key])) return $key;
  $candidates=array($key.'.tsx',$key.'.ts',$key.'.js',$key.'-main.tsx',$key.'-main.ts');
  foreach($candidates as $k){ if (isset($manifest[$k])) return $k; }
  foreach($manifest as $mk=>$entry){
    if (!empty($entry['isEntry']) && strpos($mk,$key)===0){ return $mk; }
  }
  return null;
}
function dracodesk_manifest_entry_css($manifest,$key){
  $resolved_key = dracodesk_manifest_entry_key($manifest,$key);
  if ($resolved_key === null){
    return array();
  }
  $css = array();
  $seen = array();
  // Imports first, then the entry's own CSS: that is the order the source
  // modules imported them (base before feature files), so the cascade stays
  // identical to the old single-file build.
  $visit = function($current_key) use (&$visit, &$css, &$seen, $manifest){
    if (isset($seen[$current_key]) || !isset($manifest[$current_key]) || !is_array($manifest[$current_key])){
      return;
    }
    $seen[$current_key] = true;
    $entry = $manifest[$current_key];
    if (!empty($entry['imports']) && is_array($entry['imports'])){
      foreach($entry['imports'] as $import_key){
        $visit($import_key);
      }
    }
    if (!empty($entry['css']) && is_array($entry['css'])){
      foreach($entry['css'] as $css_file){
        $css[$css_file] = true;
      }
    }
  };
  $visit($resolved_key);
  return array_keys($css);
}
/**
 * Enqueue the shared admin/editor stylesheet (base + settings) for a page that
 * renders a template editor bundle owned by another plugin (the paid add-on).
 *
 * The add-on editors use the same `dd-*` design system as the free editors, so
 * they must not ship a second copy of these rules. No script is enqueued here.
 *
 * @param string $handle Style handle prefix.
 * @return void
 */
function dracodesk_enqueue_editor_base_styles($handle = 'dracodesk-editor-base'){
  $css_files = array();
  $manifest = function_exists('dracodesk_manifest') ? dracodesk_manifest() : null;
  if ($manifest){
    $css_files = dracodesk_manifest_entry_css($manifest, 'src/admin/template-editors/basic-editor');
  }
  if (empty($css_files)){
    $dir = DRACODESK_PATH.'assets/dist/';
    $dir_norm = str_replace('\\', '/', $dir);
    foreach (array('assets/save-*.css', 'assets/settings-*.css') as $pattern){
      $newest = dracodesk_newest_file(glob($dir.$pattern));
      if ($newest !== null){
        $css_files[] = str_replace($dir_norm, '', str_replace('\\', '/', $newest));
      }
    }
  }
  foreach (array_values($css_files) as $index => $css){
    $css = ltrim(str_replace('\\', '/', (string)$css), '/');
    if ($css === ''){ continue; }
    $css_handle = $handle.($index > 0 ? '-'.$index : '');
    wp_enqueue_style($css_handle, DRACODESK_URL.'assets/dist/'.$css, array(), DRACODESK_VERSION);
  }
}

// Glob fallback only runs when the vite manifest is missing or unreadable. It
// used to take $matches[0], which is whatever glob() happened to order first --
// alphabetical, not newest. After several uploads the folder holds bundles from
// more than one build, and '4' (0x34) sorts before '_' (0x5F), so an older
// main-45om3DJH.js beat a newer main-_JuPyIbe.js every single time. The stale
// bundle was then served forever. Pick the most recently modified match instead.
function dracodesk_newest_file($paths){
  if (!is_array($paths) || empty($paths)) return null;
  $best=null;
  $bestTime=-1;
  foreach($paths as $path){
    if (!is_string($path) || !file_exists($path)) continue;
    $time=@filemtime($path);
    if ($time===false) $time=0;
    // > keeps the first of equal mtimes, so results stay deterministic.
    if ($time>$bestTime){
      $bestTime=$time;
      $best=$path;
    }
  }
  return $best;
}
function dracodesk_enqueue_entry($key,$handle){
  // Customer dashboard CSS is injected into Shadow DOM via JS (main.tsx),
  // so we skip wp_enqueue_style for the customer entry to avoid duplication
  // and prevent theme CSS bleeding into the dashboard.
  $skip_css = ($key === 'src/customer/main');

  $manifest=dracodesk_manifest();
  if ($manifest){
    $entry=dracodesk_manifest_entry($manifest,$key);
    $css_files = dracodesk_manifest_entry_css($manifest,$key);
    if (!empty($css_files) && !$skip_css){
      foreach(array_values($css_files) as $index => $css){
        $css_handle = $handle . '-css' . ($index > 0 ? '-' . $index : '');
        wp_enqueue_style($css_handle,DRACODESK_URL.'assets/dist/'.$css,[],DRACODESK_VERSION);
      }
    }
    $file=$entry['file']??null;
    if ($file){
      // Do NOT append `?ver=` to a module entry. Vite's dynamic chunks import
      // the entry by its path (e.g. `./src/admin/main-<hash>.js`); a version
      // query would make the browser evaluate the entry twice. The second
      // instance has its own React contexts, so a lazy chunk that imports a
      // hook from the entry (Settings -> usePermissions) would see no provider.
      // The hashed filename is already the cache key.
      wp_enqueue_script($handle,DRACODESK_URL.'assets/dist/'.$file,array('wp-i18n','wp-element'),null,true);
      if (function_exists('wp_script_add_data')){ wp_script_add_data($handle,'type','module'); }
      if (function_exists('wp_set_script_translations')){
        wp_set_script_translations($handle, 'dracodesk', DRACODESK_PATH . 'languages');
      }
    }
  } else {
    $dir=DRACODESK_PATH.'assets/dist/assets/';
    if ($key==='src/admin/main'){
      $patternJs=$dir.'src/admin/main-*.js';
    } elseif (strpos($key,'src/admin/template-editors/')===0){
      // Theme-only template editors (basic)
      $editorName=substr($key,strlen('src/admin/template-editors/'));
      $patternJs=$dir.'src/admin/template-editors/'.$editorName.'-*.js';
    } else {
      $patternJs=$dir.'src/customer/main-*.js';
    }
    $js=glob($patternJs);
    $newest=dracodesk_newest_file($js);
    if ($newest!==null){
      $url=str_replace(DRACODESK_PATH,DRACODESK_URL,$newest);
      // Signature module entry: no `?ver=` for the same duplicate-module reason
      // as the manifest branch above.
      wp_enqueue_script($handle,$url,array('wp-i18n','wp-element'),null,true);
      if (function_exists('wp_script_add_data')){ wp_script_add_data($handle,'type','module'); }
      if (function_exists('wp_set_script_translations')){
        wp_set_script_translations($handle, 'dracodesk', DRACODESK_PATH . 'languages');
      }
    }
    // CSS fallback patterns
    if (!$skip_css){
      $cssPatterns=array();
      if (strpos($key,'src/admin/template-editors/')===0){
        $editorName=substr($key,strlen('src/admin/template-editors/'));
        $cssPatterns[]=$dir.'src/admin/template-editors/'.$editorName.'-*.css';
      }
      $cssPatterns[]=$dir.'main-*.css';
      foreach($cssPatterns as $patternCss){
        $css=glob($patternCss);
        $newestCss=dracodesk_newest_file($css);
        if ($newestCss!==null){
          $url=str_replace(DRACODESK_PATH,DRACODESK_URL,$newestCss);
          wp_enqueue_style($handle.'-css',$url,[],DRACODESK_VERSION);
          break;
        }
      }
    }
  }
}
function dracodesk_render_admin(){
  echo '<div id="dracodesk-admin-app"></div>';
}
// Theme-only template editors
function dracodesk_render_basic_editor(){
  echo '<div class="wrap"><div id="dracodesk-basic-editor-app"></div></div>';
}

// Theme-only template editors
function dracodesk_render_prime_gateway_editor(){
  echo '<div class="wrap"><div id="dracodesk-prime-gateway-editor-app"></div></div>';
}

// Cobalt template editor
function dracodesk_render_cobalt_editor(){
  echo '<div class="wrap"><div id="dracodesk-cobalt-editor-app"></div></div>';
}

// Vitrine template editor (free template)
function dracodesk_render_vitrine_editor(){
  echo '<div class="wrap"><div id="dracodesk-vitrine-editor-app"></div></div>';
}

function dracodesk_normalize_ui_locale($locale, $fallback = 'en_US'){
  $fallback = (string)$fallback !== '' ? (string)$fallback : 'en_US';
  if (function_exists('dracodesk_interface_normalize_locale')){
    return dracodesk_interface_normalize_locale($locale, $fallback);
  }
  $locale = trim((string)$locale);
  if ($locale === ''){
    return $fallback;
  }
  $normalized = strtolower(str_replace('-', '_', $locale));
  if (strpos($normalized, 'ar') === 0){ return 'ar'; }
  if (strpos($normalized, 'de') === 0){ return 'de_DE'; }
  if (strpos($normalized, 'en') === 0){ return 'en_US'; }
  if (strpos($normalized, 'es') === 0){ return 'es_ES'; }
  if (strpos($normalized, 'fr') === 0){ return 'fr_FR'; }
  if (strpos($normalized, 'hi') === 0){ return 'hi_IN'; }
  if (strpos($normalized, 'pt') === 0){ return 'pt_BR'; }
  if (strpos($normalized, 'ru') === 0){ return 'ru_RU'; }
  return $fallback;
}

/**
 * Locales the plugin ships dictionaries for.
 *
 * Keep this as the single source of truth for customer-facing language
 * validation. When a new translation is added, add its locale here (and the
 * matching dictionary file) once.
 *
 * @return string[]
 */
function dracodesk_supported_locales(){
  return array('ar', 'de_DE', 'en_US', 'es_ES', 'fr_FR', 'hi_IN', 'pt_BR', 'ru_RU');
}

/**
 * Normalise a customer-supplied language, falling back to English.
 *
 * A customer can call the REST profile endpoint directly, so this value is
 * untrusted input even when the UI has no language switcher. Unsupported
 * values become English instead of producing a 500 or junk data.
 *
 * @param string $value
 * @return string
 */
function dracodesk_normalize_customer_language($value){
  $value = trim((string)$value);
  if ($value === '') return 'en_US';
  $normalized = dracodesk_normalize_ui_locale($value, 'en_US');
  return in_array($normalized, dracodesk_supported_locales(), true) ? $normalized : 'en_US';
}

function dracodesk_lang_from_locale($locale){
  $normalized = strtolower(str_replace('-', '_', (string)$locale));
  if (strpos($normalized, 'ar') === 0){ return 'ar'; }
  if (strpos($normalized, 'de') === 0){ return 'de'; }
  if (strpos($normalized, 'en') === 0){ return 'en'; }
  if (strpos($normalized, 'es') === 0){ return 'es'; }
  if (strpos($normalized, 'fr') === 0){ return 'fr'; }
  if (strpos($normalized, 'hi') === 0){ return 'hi'; }
  if (strpos($normalized, 'pt') === 0){ return 'pt'; }
  if (strpos($normalized, 'ru') === 0){ return 'ru'; }
  return 'en';
}

function dracodesk_dir_from_lang($lang){
  return ((string)$lang === 'ar') ? 'rtl' : 'ltr';
}

/**
 * Resolve the per-language dictionary that ships with the build.
 *
 * The admin/customer bundles used to import all eight locale JSON files
 * (1.83 MB). Now the build emits `assets/dist/locales/<lang>.js`
 * (`window.DracoDeskProDict = {...}`) and PHP enqueues only the language this
 * page renders in. English stays inside the JS bundle because it is the source
 * index and the fallback.
 *
 * @param string $lang Two-letter language.
 * @return array{lang:string,js:string,json:string}
 */
function dracodesk_i18n_dict_file($lang){
  $lang = strtolower(preg_replace('/[^a-z]/', '', (string) $lang));
  $allowed = array('ar', 'de', 'en', 'es', 'fr', 'hi', 'pt', 'ru');
  if (!in_array($lang, $allowed, true)){ $lang = 'en'; }

  $js = DRACODESK_PATH . 'assets/dist/locales/' . $lang . '.js';
  if (file_exists($js)){
    return array('lang' => $lang, 'js' => $js, 'json' => '');
  }

  // Fallback for a dist built before the locale script existed: the build emits
  // the same dictionaries as runtime JSON next to locales/<lang>.js.
  $json_file = DRACODESK_PATH . 'assets/dist/locales/' . $lang . '.json';
  if (!file_exists($json_file)){
    $json_file = DRACODESK_PATH . 'assets/dist/locales/en.json';
  }
  return array('lang' => $lang, 'js' => '', 'json' => (string) @file_get_contents($json_file));
}

/**
 * Enqueue the dictionary file for the current UI language.
 *
 * Classic scripts run during parsing, while every app entry is a module (which
 * is deferred), so the dictionary is always defined before the app boots even
 * if WordPress prints it after the module tag.
 *
 * @param string $lang   Language the page renders in.
 * @param string $handle Entry handle, used only for the inline fallback.
 */
function dracodesk_enqueue_i18n_dict($lang, $handle = 'dracodesk-admin'){
  $dict = dracodesk_i18n_dict_file($lang);
  if ($dict['js'] !== ''){
    wp_enqueue_script(
      'dracodesk-i18n-dict',
      DRACODESK_URL . 'assets/dist/locales/' . $dict['lang'] . '.js',
      array(),
      DRACODESK_VERSION,
      true
    );
    return;
  }

  $raw = trim($dict['json']);
  if ($raw === '' || $raw === 'null'){ return; }
  $decoded = json_decode($raw, true);
  if (!is_array($decoded)){ return; }
  $json = wp_json_encode($decoded, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
  if (!is_string($json) || $json === ''){ return; }
  if (!wp_script_is($handle, 'registered') && !wp_script_is($handle, 'enqueued')){
    $handle = 'dracodesk-admin';
  }
  wp_add_inline_script($handle, 'window.DracoDeskProDict=' . $json . ';', 'before');
}

function dracodesk_effective_ui_locale($scope, $interface_settings = array()){
  $scope = ($scope === 'admin') ? 'admin' : 'customer';
  $mode_key = $scope . '_language_mode';
  $forced_key = $scope . '_forced_locale';

  $mode = isset($interface_settings[$mode_key]) ? (string)$interface_settings[$mode_key] : 'auto';
  if ($mode !== 'force'){
    $mode = 'auto';
  }

  if ($mode === 'force'){
    $forced = isset($interface_settings[$forced_key]) ? (string)$interface_settings[$forced_key] : 'en_US';
    return dracodesk_normalize_ui_locale($forced, 'en_US');
  }

  $detected = function_exists('determine_locale') ? determine_locale() : get_locale();
  return dracodesk_normalize_ui_locale($detected, 'en_US');
}

function dracodesk_admin_menu_icon_css(){
  $css = '#adminmenu .toplevel_page_dracodesk .wp-menu-image img{width:22px!important;height:22px!important;max-width:22px!important;max-height:22px!important;margin-top:0!important;padding:0!important;object-fit:contain!important;opacity:1!important}';
  if (function_exists('wp_register_style') && function_exists('wp_add_inline_style')){
    wp_register_style('dracodesk-admin-menu-icon', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false);
    wp_enqueue_style('dracodesk-admin-menu-icon');
    wp_add_inline_style('dracodesk-admin-menu-icon', $css);
  }
}
add_action('admin_enqueue_scripts','dracodesk_admin_menu_icon_css');
function dracodesk_admin_brand_label(){
  $label = 'DracoDesk';
  // The Pro badge appears only when a premium module provider (license) is active,
  // matching the front-end badge (ProBadge). We do not read license state directly here.
  if (function_exists('dracodesk_core_feature_flags')){
    $flags = dracodesk_core_feature_flags();
    if (is_array($flags)){
      foreach ($flags as $flag){
        if ((int) $flag === 1){
          return $label . ' Pro';
        }
      }
    }
  }
  return $label;
}
function dracodesk_admin_menu(){
  $brand_label = dracodesk_admin_brand_label();
  $menu_icon = 'dashicons-admin-users';
  $icon_path = DRACODESK_PATH . 'icon.svg';
  if (is_readable($icon_path)) {
    $svg = file_get_contents($icon_path);
    if (is_string($svg) && $svg !== '') {
      $menu_icon = 'data:image/svg+xml;base64,' . base64_encode($svg);
    } else {
      $menu_icon = plugins_url('icon.svg', __FILE__) . '?ver=' . DRACODESK_VERSION;
    }
  } else {
    $menu_icon = plugins_url('icon.svg', __FILE__) . '?ver=' . DRACODESK_VERSION;
  }
  add_menu_page($brand_label,$brand_label,'manage_options','dracodesk','dracodesk_render_admin',$menu_icon,58);

  // Theme-only template editors (hidden from main menu, accessed via template library)
  add_submenu_page('dracodesk', 'Basic Editor', 'Basic Editor', 'manage_options', 'dracodesk-basic-editor', 'dracodesk_render_basic_editor');
  add_submenu_page('dracodesk', 'Prime Gateway Editor', 'Prime Gateway Editor', 'manage_options', 'dracodesk-prime-gateway-editor', 'dracodesk_render_prime_gateway_editor');
  add_submenu_page('dracodesk', 'Cobalt Editor', 'Cobalt Editor', 'manage_options', 'dracodesk-cobalt-editor', 'dracodesk_render_cobalt_editor');
  add_submenu_page('dracodesk', 'Vitrine Editor', 'Vitrine Editor', 'manage_options', 'dracodesk-vitrine-editor', 'dracodesk_render_vitrine_editor');
}
add_action('admin_menu','dracodesk_admin_menu');
function dracodesk_hide_admin_submenus(){
  remove_submenu_page('dracodesk','dracodesk');
  remove_submenu_page('dracodesk','dracodesk-basic-editor');
  remove_submenu_page('dracodesk','dracodesk-prime-gateway-editor');
  remove_submenu_page('dracodesk','dracodesk-cobalt-editor');
  remove_submenu_page('dracodesk','dracodesk-vitrine-editor');
}
add_action('admin_head','dracodesk_hide_admin_submenus',999);
function dracodesk_get_template_customizations_runtime(){
  return function_exists('dracodesk_template_customizations_get_all') ? dracodesk_template_customizations_get_all() : array();
}

/**
 * Returns the module flags for the front end (phase 9 - frontend gating).
 * Passed through wp_localize_script so the UI does not need an extra request
 * (performance). Safe fallback: if the provider function is unavailable (for
 * example runtime.php was not loaded), an empty array means every module is locked.
 */
function dracodesk_get_modules_runtime(){
  if (!function_exists('dracodesk_core_feature_flags')){
    return array();
  }
  $flags = dracodesk_core_feature_flags();
  if (!is_array($flags)){
    return array();
  }
  // Normalize values to 0/1 only (nothing else is sent to the front end).
  $clean = array();
  foreach ($flags as $id => $val){
    $clean[(string) $id] = $val ? 1 : 0;
  }
  return $clean;
}
function dracodesk_admin_enqueue($hook){
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $page = isset($_GET['page']) ? sanitize_key(wp_unslash($_GET['page'])) : '';

  // Load WordPress Media Library for any page that uses the template editors
  // (logo upload, product images, etc.). Without this, `window.wp.media` is
  // undefined and the editors fall back to the URL input only.
  $editor_pages = array(
    'dracodesk',
    'dracodesk-basic-editor',
    'dracodesk-prime-gateway-editor',
    'dracodesk-cobalt-editor',
    'dracodesk-vitrine-editor',
  );
  if (in_array($page, $editor_pages, true)) {
    wp_enqueue_media();
  }

  if ($page === 'dracodesk'){
    
    $interface_settings = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
    $locale = dracodesk_effective_ui_locale('admin', $interface_settings);
    $lang = dracodesk_lang_from_locale($locale);
    $customer_locale = dracodesk_effective_ui_locale('customer', $interface_settings);

    dracodesk_enqueue_entry('src/admin/main','dracodesk-admin');
    wp_localize_script('dracodesk-admin','DracoDeskPro',array(
      'restUrl'=>esc_url_raw(get_rest_url()),
      'nonce'=>wp_create_nonce('wp_rest'),
      'pluginUrl'=>esc_url_raw(DRACODESK_URL),
      'version'=>DRACODESK_VERSION,
      'siteUrl'=>esc_url_raw(home_url('/')),
      'adminUrl'=>esc_url_raw(admin_url('admin.php')),
      'currentIp'=>function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : '',
      'locale'=>$locale,
      'lang'=>$lang,
      'dir'=>dracodesk_dir_from_lang($lang),
      'timezone'=>function_exists('wp_timezone_string') ? (string) wp_timezone_string() : '+00:00',
      'timezoneOffset'=>(float) get_option('gmt_offset', 0),
      'customerLocale'=>$customer_locale,
      'templateCustomizations'=>dracodesk_get_template_customizations_runtime(),
      'wooCommerceActive'=>function_exists('dracodesk_wc_is_active') ? (dracodesk_wc_is_active() ? 1 : 0) : 0,
      'modules'=>dracodesk_get_modules_runtime(),
      'upgradeUrl'=>esc_url_raw(apply_filters('dracodesk_upgrade_url', 'https://dracodesk.com/pricing')),
      'currencyCode'=>function_exists('get_woocommerce_currency') ? (string) get_woocommerce_currency() : '',
      'currencySymbol'=>function_exists('get_woocommerce_currency_symbol') ? html_entity_decode((string) get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8') : '',
      // Extension API seams: lists merged via filters; free defaults only.
      'settingsTabs'=>function_exists('dracodesk_extension_get_settings_tabs') ? dracodesk_extension_get_settings_tabs() : array(),
      'adminTabs'=>function_exists('dracodesk_extension_get_admin_tabs') ? dracodesk_extension_get_admin_tabs() : array(),
      'extensionReady'=>1,
    ));
    dracodesk_enqueue_i18n_dict($lang, 'dracodesk-admin');

    // Optional diagnostics: append &dracodesk_diag=1 to the page URL (admin only).
    // Prints no secrets: only non-JSON requests, JS errors, and the setup status report.
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    if (isset($_GET['dracodesk_diag']) && current_user_can('manage_options')) {
      $diag_js = <<<'JS'
(function(){
  try {
    var TAG = '[DracoDesk DIAG]';
    var log = function(){ try { console.log.apply(console, [TAG].concat([].slice.call(arguments))); } catch(e){} };
    log('enabled', location.href, new Date().toISOString());

    var origFetch = window.fetch ? window.fetch.bind(window) : null;
    if (origFetch) {
      window.fetch = function(){
        var args = arguments;
        var input = args[0];
        var url = (typeof input === 'string') ? input : (input && input.url) || '';
        return origFetch.apply(null, args).then(function(res){
          try {
            var ct = (res.headers.get('content-type') || '').toLowerCase();
            if (ct.indexOf('application/json') === -1) {
              res.clone().text().then(function(body){
                console.warn(TAG, 'NON-JSON RESPONSE', res.status, ct, url, String(body || '').slice(0, 800));
              }).catch(function(){});
            }
          } catch(e) {}
          return res;
        }).catch(function(err){
          console.error(TAG, 'FETCH FAILED', url, err);
          throw err;
        });
      };
    }

    window.addEventListener('unhandledrejection', function(e){
      try { console.error(TAG, 'UNHANDLED REJECTION', e.reason); } catch(err) {}
    });
    window.addEventListener('error', function(e){
      try { console.error(TAG, 'WINDOW ERROR', e.message, e.filename, e.lineno, e.colno, e.error); } catch(err) {}
    });

    setTimeout(function(){
      var cfg = window.DracoDeskPro || {};
      if (!cfg.restUrl || !origFetch) { log('no config/origFetch'); return; }
      try {
        var u = new URL(String(cfg.restUrl));
        if (u.searchParams.has('rest_route')) {
          u.searchParams.set('rest_route', '/dracodesk/v1/setup-status');
        } else {
          u.pathname = u.pathname.replace(/\/?$/, '/') + 'dracodesk/v1/setup-status';
        }
        u.searchParams.set('diagnostic', '1');
        origFetch(u.toString(), { headers: { 'X-WP-Nonce': String(cfg.nonce || '') } })
          .then(function(r){ return r.text().then(function(t){ return { r: r, t: t }; }); })
          .then(function(x){
            var j = null;
            try { j = JSON.parse(x.t); } catch(e) {}
            log('setup-status', x.r.status, j || x.t);
          })
          .catch(function(err){ console.error(TAG, 'diagnostic fetch failed', err); });
      } catch(e) { console.error(TAG, 'diagnostic build failed', e); }
    }, 2500);
  } catch(e) {
    try { console.error('[DracoDesk DIAG] init failed', e); } catch(x) {}
  }
})();
JS;
      wp_add_inline_script('dracodesk-admin', $diag_js, 'before');
    }
  }

  // Theme-only template editors
  $theme_only_editors = array(
    'dracodesk-basic-editor' => array('entry' => 'src/admin/template-editors/basic-editor', 'template' => 'basic_registration', 'handle' => 'dracodesk-basic-editor'),
    'dracodesk-prime-gateway-editor' => array('entry' => 'src/admin/template-editors/prime-gateway-editor', 'template' => 'prime_gateway_registration', 'handle' => 'dracodesk-prime-gateway-editor'),
    'dracodesk-cobalt-editor' => array('entry' => 'src/admin/template-editors/cobalt-editor', 'template' => 'cobalt_registration', 'handle' => 'dracodesk-cobalt-editor'),
    'dracodesk-vitrine-editor' => array('entry' => 'src/admin/template-editors/vitrine-editor', 'template' => 'vitrine_registration', 'handle' => 'dracodesk-vitrine-editor'),
  );

  foreach ($theme_only_editors as $page => $config) {
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    if (isset($_GET['page']) && sanitize_key(wp_unslash($_GET['page'])) === $page){
      $interface_settings = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
      $locale = dracodesk_effective_ui_locale('admin', $interface_settings);
      $lang = dracodesk_lang_from_locale($locale);
      $customer_locale = dracodesk_effective_ui_locale('customer', $interface_settings);

      dracodesk_enqueue_entry($config['entry'], $config['handle']);
      $google_enabled = function_exists('dracodesk_social_auth_is_google_enabled') ? (dracodesk_social_auth_is_google_enabled() ? 1 : 0) : 0;
      $google_client_id = '';
      $google_blocking_reason = '';
      if (function_exists('dracodesk_social_auth_get_settings')) {
        $gst = dracodesk_social_auth_get_settings();
        $google_client_id = isset($gst['google_client_id']) ? (string)$gst['google_client_id'] : '';
        if (!$google_enabled) {
          $google_blocking_reason = function_exists('dracodesk_social_auth_get_blocking_reason') ? (string)dracodesk_social_auth_get_blocking_reason() : '';
          if ($google_blocking_reason === ''){
            if (empty($gst['google_enabled'])) {
              $google_blocking_reason = 'google_not_configured';
            } elseif (empty($google_client_id)) {
              $google_blocking_reason = 'google_missing_client_id';
            }
          }
        }
      } else {
        $google_blocking_reason = 'google_not_configured';
      }
      wp_localize_script($config['handle'],'DracoDeskPro',array(
'restUrl'=>esc_url_raw(get_rest_url()),
      'nonce'=>wp_create_nonce('wp_rest'),
      'pluginUrl'=>esc_url_raw(DRACODESK_URL),
      'siteUrl'=>esc_url_raw(home_url('/')),
        'adminUrl'=>esc_url_raw(admin_url('admin.php')),
        'locale'=>$locale,
        'lang'=>$lang,
        'dir'=>dracodesk_dir_from_lang($lang),
        'customerLocale'=>$customer_locale,
        'timezone'=>function_exists('wp_timezone_string') ? (string) wp_timezone_string() : '+00:00',
        'timezoneOffset'=>(float) get_option('gmt_offset', 0),
        'templateEditorTemplate'=>$config['template'],
        'templateCustomizations'=>dracodesk_get_template_customizations_runtime(),
        'googleAuthEnabled'=>$google_enabled,
        'googleClientId'=>$google_client_id,
        'googleBlockingReason'=>$google_blocking_reason,
        'serverNow'=>time(),
      ));
      dracodesk_enqueue_i18n_dict($lang, $config['handle']);
      break;
    }
  }
}
add_action('admin_enqueue_scripts','dracodesk_admin_enqueue');
function dracodesk_get_templates_registry(){
  $templates_registry = array();
  foreach (DracoDesk_Template_Registry::get_templates() as $template) {
    $templates_registry[$template['id']] = DracoDesk_Template_Registry::get_template_config($template['id']);
  }
  return $templates_registry;
}
function dracodesk_resolve_registration_template_id($template_id){
  $template_id = sanitize_key((string)$template_id);
  if ($template_id === '') {
    return 'basic_registration';
  }
  $legacy_map = array(
    'default' => 'basic_registration',
    'default_registration' => 'basic_registration',
    'biometric_scan' => 'basic_registration',
    'biometric_registration' => 'basic_registration',
    'clay_registration' => 'basic_registration',
    'cute_monster_registration' => 'basic_registration',
    'dark_luxury_registration' => 'basic_registration',
    'clean_utility_registration' => 'basic_registration',
    'focus_dual_registration' => 'basic_registration',
    // Pre-rename id of the Vitrine template (kept so saved settings resolve).
    'saas_ads_registration' => 'vitrine_registration',
  );
  if (isset($legacy_map[$template_id])) {
    return $legacy_map[$template_id];
  }
  $core_registration_templates = array(
    'basic_registration',
    'vitrine_registration',
    'cobalt_registration',
    'ecom_ads_registration',
    'productflow_registration',
    'prime_gateway_registration',
    'aura_auth_registration',
    'mercato_registration',
    'prism_registration',
  );
  if (in_array($template_id, $core_registration_templates, true)) {
    return $template_id;
  }
  $template = DracoDesk_Template_Registry::get_template($template_id);
  if (!is_array($template) || !isset($template['type']) || $template['type'] !== 'registration_form'){
    return 'basic_registration';
  }
  return $template_id;
}
function dracodesk_resolve_dashboard_template_id($template_id){
  $template_id = sanitize_key((string)$template_id);
  if ($template_id === '') {
    return 'default_dashboard';
  }
  $legacy_map = array(
    'default' => 'default_dashboard',
    'crystal' => 'crystal_dashboard',
    'azure_flow' => 'azure_flow_dashboard',
  );
  if (isset($legacy_map[$template_id])) {
    $template_id = $legacy_map[$template_id];
  }
  $core_dashboard_templates = array(
    'default_dashboard',
    'lumina_client_hub',
    'midnight_portal',
    'glass_ui',
    'porcelain',
    'crystal_dashboard',
    'azure_flow_dashboard',
    'vellum',
  );
  if (in_array($template_id, $core_dashboard_templates, true)) {
    return $template_id;
  }
  $template = DracoDesk_Template_Registry::get_template($template_id);
  if (!is_array($template) || !isset($template['type']) || $template['type'] !== 'dashboard'){
    return 'default_dashboard';
  }
  return $template_id;
}
function dracodesk_get_customer_runtime_data($overrides = array()){
  $interface_settings = dracodesk_interface_get_settings();
  $dashboard_template_id = isset($interface_settings['dashboard_template']) ? $interface_settings['dashboard_template'] : 'default_dashboard';
  $registration_template_id = isset($interface_settings['auth_template']) ? $interface_settings['auth_template'] : 'basic_registration';
  $dashboard_template_id = dracodesk_resolve_dashboard_template_id($dashboard_template_id);
  $registration_template_id = dracodesk_resolve_registration_template_id($registration_template_id);
  $locale = dracodesk_effective_ui_locale('customer', $interface_settings);
  $lang = dracodesk_lang_from_locale($locale);

  $data = array(
    'restUrl'=>esc_url_raw(get_rest_url()),
    'nonce'=>wp_create_nonce('wp_rest'),
    'registerNonce'=>dracodesk_create_nonce('register'),
    'loginNonce'=>dracodesk_create_nonce('login'),
    'forgotPasswordRequestNonce'=>dracodesk_create_nonce('forgot_password_request'),
    'forgotPasswordVerifyNonce'=>dracodesk_create_nonce('forgot_password_verify'),
    'forgotPasswordResetNonce'=>dracodesk_create_nonce('forgot_password_reset'),
    'siteUrl'=>esc_url_raw(home_url('/')),
    'siteName'=>trim((string) get_bloginfo('name')),
    'locale'=>$locale,
    'lang'=>$lang,
    'dir'=>dracodesk_dir_from_lang($lang),
    'timezone'=>function_exists('wp_timezone_string') ? (string) wp_timezone_string() : '+00:00',
    'timezoneOffset'=>(float) get_option('gmt_offset', 0),
    'templatesUrl'=>DRACODESK_URL . 'assets/dist/',
    'dashboardTemplate'=>$dashboard_template_id,
    'registrationTemplate'=>$registration_template_id,
    'dashboardPreview'=>false,
    'dashboardPreviewTemplate'=>$dashboard_template_id,
    'authPreview'=>false,
    'authPreviewTemplate'=>$registration_template_id,
    'templateCustomizations'=>dracodesk_get_template_customizations_runtime(),
  );

  $google_enabled = function_exists('dracodesk_social_auth_is_google_enabled') ? (dracodesk_social_auth_is_google_enabled() ? 1 : 0) : 0;
  $google_client_id = '';
  $google_blocking_reason = '';
  if (function_exists('dracodesk_social_auth_get_settings')) {
    $social_st = dracodesk_social_auth_get_settings();
    $google_client_id = isset($social_st['google_client_id']) ? (string)$social_st['google_client_id'] : '';
    if (!$google_enabled) {
      $google_blocking_reason = function_exists('dracodesk_social_auth_get_blocking_reason') ? (string)dracodesk_social_auth_get_blocking_reason() : '';
      if ($google_blocking_reason === ''){
        if (empty($social_st['google_enabled'])) {
          $google_blocking_reason = 'google_not_configured';
        } elseif (empty($google_client_id)) {
          $google_blocking_reason = 'google_missing_client_id';
        }
      }
    }
  } else {
    $google_blocking_reason = 'google_not_configured';
  }
  $data['googleAuthEnabled'] = $google_enabled;
  $data['googleClientId'] = $google_client_id;
  $data['googleBlockingReason'] = $google_blocking_reason;

  $auth_settings = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  $data['registrationMethod'] = isset($auth_settings['registration_method']) ? (string)$auth_settings['registration_method'] : 'email';
  $data['signupPhoneRequired'] = isset($auth_settings['signup_phone_required']) ? ((int)$auth_settings['signup_phone_required'] ? 1 : 0) : 0;

  $phone_country_mode = isset($interface_settings['phone_country_mode']) ? (string)$interface_settings['phone_country_mode'] : 'list';
  if ($phone_country_mode === 'manual') { $phone_country_mode = 'none'; }
  if (!in_array($phone_country_mode, array('list','none'), true)) { $phone_country_mode = 'list'; }
  $phone_enabled_countries = isset($interface_settings['phone_enabled_countries']) ? $interface_settings['phone_enabled_countries'] : array();
  $phone_none_target_country = isset($interface_settings['phone_none_target_country']) ? (string)$interface_settings['phone_none_target_country'] : 'US';
  $phone_none_target_dial = isset($interface_settings['phone_none_target_dial']) ? (string)$interface_settings['phone_none_target_dial'] : '+1';

  $data['phoneCountryMode'] = $phone_country_mode;
  $data['phoneEnabledCountries'] = $phone_enabled_countries;
  $data['phoneNoneTargetCountry'] = $phone_none_target_country;
  $data['phoneNoneTargetDial'] = $phone_none_target_dial;
  $data['phoneNoCountryMinLength'] = isset($interface_settings['phone_no_country_min_length']) ? (int)$interface_settings['phone_no_country_min_length'] : 0;
  $data['phoneNoCountryMaxLength'] = isset($interface_settings['phone_no_country_max_length']) ? (int)$interface_settings['phone_no_country_max_length'] : 0;

  // Dynamic WooCommerce currency (used by customer dashboard Rewards/Coupons tabs).
  // Mirrors the pattern in includes/rest/admin.php (get_woocommerce_currency / currency_symbol).
  $data['currencyCode'] = (function_exists('get_woocommerce_currency')) ? (string) get_woocommerce_currency() : '';
  $data['currencySymbol'] = (function_exists('get_woocommerce_currency_symbol'))
    ? html_entity_decode((string) get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8')
    : '';

  // Module flags for frontend gating (phase 9) - passed for instant availability
  // without an extra /features request. The UI treats absent modules as locked (safe fallback).
  $data['modules'] = dracodesk_get_modules_runtime();

  return array_merge($data, $overrides);
}
function dracodesk_has_customer_dashboard_shortcode(){
  if (is_admin()) {
    return false;
  }

  global $post;
  return isset($post->post_content) && has_shortcode($post->post_content, 'dracodesk_customer_dashboard');
}

/**
 * Keep the dashboard/login page out of full-page caches.
 *
 * The page prints fresh login/registration nonces. A cached copy serves the
 * same nonce to every guest until it expires (12-24h), after which every
 * submit answers `invalid_nonce`. This runs on `wp` (before template_redirect)
 * because several cache plugins only read DONOTCACHEPAGE that early.
 */
function dracodesk_dashboard_no_cache(){
  if (is_admin()) return;
  if (!dracodesk_has_customer_dashboard_shortcode()) return;
  if (!defined('DONOTCACHEPAGE')) { define('DONOTCACHEPAGE', true); } // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- DONOTCACHEPAGE is a WordPress core cache constant read by caching plugins; renaming it would disable page-cache exclusion.
  if (function_exists('nocache_headers')) { nocache_headers(); }
}
add_action('wp', 'dracodesk_dashboard_no_cache', 1);

function dracodesk_enqueue_customer_runtime($overrides = array()){
  static $localized = false;

  dracodesk_enqueue_entry('src/customer/main','dracodesk-customer');

  if ($localized) {
    return;
  }

  $dracodesk_runtime = dracodesk_get_customer_runtime_data($overrides);
  wp_localize_script('dracodesk-customer','DracoDeskPro', $dracodesk_runtime);
  $dracodesk_runtime_lang = isset($dracodesk_runtime['lang']) ? (string) $dracodesk_runtime['lang'] : '';
  dracodesk_enqueue_i18n_dict($dracodesk_runtime_lang, 'dracodesk-customer');
  wp_localize_script('dracodesk-customer','DracoDeskTemplates', dracodesk_get_templates_registry());
  $localized = true;
}
function dracodesk_customer_frontend_enqueue(){
  if (dracodesk_is_auth_preview_request()) {
    dracodesk_enqueue_customer_runtime(array(
      'authPreview' => true,
    ));
    return;
  }

  if (dracodesk_is_dashboard_preview_request()) {
    dracodesk_enqueue_customer_runtime(array(
      'dashboardPreview' => true,
    ));
    return;
  }

  if (dracodesk_has_customer_dashboard_shortcode()) {
    dracodesk_enqueue_customer_runtime();
  }
}
add_action('wp_enqueue_scripts','dracodesk_customer_frontend_enqueue', 5);
function dracodesk_maybe_disable_elementor_frontend_for_dashboard(){
  if (!dracodesk_has_customer_dashboard_shortcode()) {
    return;
  }

  if (dracodesk_is_elementor_editing_context()) {
    return;
  }

  $handles = array(
    'elementor-frontend',
    'elementor-frontend-modules',
    'swiper',
    'e-sticky',
  );

  foreach ($handles as $handle) {
    wp_dequeue_script($handle);
  }
}
add_action('wp_enqueue_scripts','dracodesk_maybe_disable_elementor_frontend_for_dashboard', 999);
function dracodesk_customer_shortcode(){
  dracodesk_enqueue_customer_runtime();
  return '<div id="dracodesk-customer-app"></div>';
}
add_shortcode('dracodesk_customer_dashboard','dracodesk_customer_shortcode');
function dracodesk_script_type_module($tag,$handle,$src){
  $module_handles=array(
    'dracodesk-customer',
    'dracodesk-admin',
    'dracodesk-basic-editor',
    'dracodesk-prime-gateway-editor',
    'dracodesk-cobalt-editor',
    'dracodesk-vitrine-editor'
  );
  if (in_array($handle,$module_handles,true)){
    if (strpos($tag,'type=')===false){
      return str_replace('<script ','<script type="module" ',$tag);
    }
  }
  return $tag;
}
add_filter('script_loader_tag','dracodesk_script_type_module',10,3);
function dracodesk_is_auth_preview_request(){
  if (is_admin()) {
    return false;
  }
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (!isset($_GET['dracodesk_preview_auth'])) {
    return false;
  }
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $flag = strtolower(trim(sanitize_text_field(wp_unslash($_GET['dracodesk_preview_auth']))));
  return in_array($flag, array('1', 'true', 'yes', 'preview'), true);
}
function dracodesk_render_auth_preview_page() {
  if (!dracodesk_is_auth_preview_request()) {
    return;
  }

  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $template_id = dracodesk_resolve_registration_template_id(isset($_GET['template_id']) ? sanitize_text_field(wp_unslash($_GET['template_id'])) : '');
  $preview_locale = '';
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (isset($_GET['preview_locale'])) {
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $preview_locale = dracodesk_normalize_ui_locale(sanitize_text_field(wp_unslash($_GET['preview_locale'])), 'en_US');
  }
  $lang = $preview_locale !== '' ? dracodesk_lang_from_locale($preview_locale) : '';
  $runtime = dracodesk_get_customer_runtime_data();
  if ($preview_locale !== '') {
    $runtime['locale'] = $preview_locale;
    $runtime['lang'] = $lang;
    $runtime['dir'] = dracodesk_dir_from_lang($lang);
  }

  dracodesk_enqueue_customer_runtime(array_merge($runtime, array(
    'authPreview' => true,
    'authPreviewTemplate'=>$template_id,
  )));

  $GLOBALS['dracodesk_auth_preview_template_id'] = $template_id;

  status_header(200);
  nocache_headers();

  require DRACODESK_PATH . 'includes/templates/auth-preview.php';
  exit;
}
add_action('template_redirect', 'dracodesk_render_auth_preview_page', 0);
function dracodesk_is_dashboard_preview_request(){
  if (is_admin()) {
    return false;
  }
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (!isset($_GET['dracodesk_preview_dashboard'])) {
    return false;
  }
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $flag = strtolower(trim(sanitize_text_field(wp_unslash($_GET['dracodesk_preview_dashboard']))));
  return in_array($flag, array('1', 'true', 'yes', 'preview'), true);
}
function dracodesk_render_dashboard_preview_page() {
  if (!dracodesk_is_dashboard_preview_request()) {
    return;
  }

  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  $template_id = dracodesk_resolve_dashboard_template_id(isset($_GET['template_id']) ? sanitize_text_field(wp_unslash($_GET['template_id'])) : '');
  $preview_locale = '';
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (isset($_GET['preview_locale'])) {
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $preview_locale = dracodesk_normalize_ui_locale(sanitize_text_field(wp_unslash($_GET['preview_locale'])), 'en_US');
  }
  $lang = $preview_locale !== '' ? dracodesk_lang_from_locale($preview_locale) : '';
  $runtime = dracodesk_get_customer_runtime_data();
  if ($preview_locale !== '') {
    $runtime['locale'] = $preview_locale;
    $runtime['lang'] = $lang;
    $runtime['dir'] = dracodesk_dir_from_lang($lang);
  }

  dracodesk_enqueue_customer_runtime(array_merge($runtime, array(
    'dashboardTemplate'=>$template_id,
    'dashboardPreview'=>true,
    'dashboardPreviewTemplate'=>$template_id,
  )));

  $GLOBALS['dracodesk_dashboard_preview_template_id'] = $template_id;

  status_header(200);
  nocache_headers();

  require DRACODESK_PATH . 'includes/templates/dashboard-preview.php';
  exit;
}
add_action('template_redirect', 'dracodesk_render_dashboard_preview_page', 1);

/**
 * Detect Elementor editor/preview context.
 * We must not force blank canvas template in this context,
 * otherwise Elementor cannot find the_content() area.
 */
function dracodesk_is_elementor_editing_context() {
  if (!defined('ELEMENTOR_VERSION')) {
    return false;
  }

  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (isset($_GET['action']) && sanitize_key(wp_unslash($_GET['action'])) === 'elementor') {
    return true;
  }

  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
  if (isset($_GET['elementor-preview']) || isset($_GET['elementor_library'])) {
    return true;
  }

  if (!class_exists('\\Elementor\\Plugin')) {
    return false;
  }

  $plugin = \Elementor\Plugin::$instance;
  if (!is_object($plugin)) {
    return false;
  }

  if (isset($plugin->editor) && is_object($plugin->editor) && method_exists($plugin->editor, 'is_edit_mode')) {
    if ($plugin->editor->is_edit_mode()) {
      return true;
    }
  }

  if (isset($plugin->preview) && is_object($plugin->preview) && method_exists($plugin->preview, 'is_preview_mode')) {
    if ($plugin->preview->is_preview_mode()) {
      return true;
    }
  }

  return false;
}

/**
 * Blank Canvas Template for Customer Dashboard
 * Intercepts page template loading and provides a clean canvas
 * without any theme interference for customer dashboard pages
 */
function dracodesk_blank_canvas_template($template) {
  // Only apply to frontend pages (not admin area)
  if (is_admin()) {
    return $template;
  }

  // Important: skip blank canvas while editing/previewing with Elementor.
  // Elementor needs the theme template with the_content().
  if (dracodesk_is_elementor_editing_context()) {
    return $template;
  }
  
  // Get the current post/page
  global $post;
  
  // Check if we have a post and it contains our shortcode
  if (isset($post->post_content) && has_shortcode($post->post_content, 'dracodesk_customer_dashboard')) {
    $blank_canvas = DRACODESK_PATH . 'includes/templates/blank-canvas.php';
    
    if (file_exists($blank_canvas)) {
      // The page carries fresh login/registration nonces in its inline runtime.
      // A page cache would serve one guest's nonces to everyone until they
      // expire (12-24h), after which login and registration fail for every
      // visitor with `invalid_nonce`. Keep this one page out of page caches.
      if (!defined('DONOTCACHEPAGE')) { define('DONOTCACHEPAGE', true); } // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- DONOTCACHEPAGE is a WordPress core cache constant read by caching plugins; renaming it would disable page-cache exclusion.
      if (function_exists('nocache_headers')) { nocache_headers(); }
      if (!headers_sent()) {
        // Google sign-in returns with the session token in the query string.
        // Never let a cross-origin asset receive it as a Referer.
        header('Referrer-Policy: no-referrer');
        header('X-Frame-Options: SAMEORIGIN');
      }
      return $blank_canvas;
    }
  }
  
  return $template;
}
add_filter('template_include', 'dracodesk_blank_canvas_template', 999);
