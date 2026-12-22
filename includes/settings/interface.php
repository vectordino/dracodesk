<?php
if (!defined('ABSPATH')) { exit; }

/**
 * تُرجع وضع الدعم الفعّال بعد تطبيق قفل وحدة الشات المباشر (chat).
 * إذا كانت الوحدة مقفولة، تُجبر الوضع على 'tickets' (التذاكر تبقى مجانية).
 * لو مفتوحة، تُرجع الوضع كما هو.
 *
 * الاسم مموه عمداً: "dracodesk_resolve_support_mode" لا يكشف أن الأمر يتعلق بقفل ميزة مدفوعة.
 *
 * @param string $mode  الوضع المطلوب ('live_chat' أو 'tickets').
 * @param array  $flags خريطة قفل الوحدات (من dracodesk_core_feature_flags).
 * @return string الوضع المسموح به فعلياً.
 */
function dracodesk_resolve_support_mode($mode, $flags){
  $mode = (string)$mode;
  if (!in_array($mode, array('live_chat','tickets'), true)) $mode = 'tickets';
  $chat_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('chat');
  if ($chat_locked) return 'tickets';
  return $mode;
}

/**
 * Option shapes this settings layer accepts. The free values come first and are
 * never dropped; an add-on may widen the list through the Extension API seam.
 * The matching module locks are ALLOWLISTS (see dracodesk_iface_free_*), so a widened
 * value can never slip past them.
 */
function dracodesk_iface_password_policies(){
  return dracodesk_extension_option_list(array('simple','medium','strong','custom'), 'dracodesk_extension_password_policies');
}

function dracodesk_iface_recaptcha_types(){
  return dracodesk_extension_option_list(array('v2','v3'), 'dracodesk_extension_recaptcha_types');
}

/* * The two policy tiers the free install keeps. */
function dracodesk_iface_free_password_policies(){
  return array('simple','medium');
}

/* * reCAPTCHA v2 is the free tier. */
function dracodesk_iface_free_recaptcha_types(){
  return array('v2');
}

/** Registration templates that stay selectable while the extra pack is locked.
 *  `saas_ads_registration` is the pre-rename id of Vitrine; keeping it here
 *  preserves existing saved settings until they are re-saved under the new id. */
function dracodesk_iface_free_auth_templates(){
  return array('basic_registration','vitrine_registration','cobalt_registration','prime_gateway_registration','saas_ads_registration');
}

/** Dashboard templates that stay selectable while the extra pack is locked. */
function dracodesk_iface_free_dashboard_templates(){
  return array('default_dashboard','vellum');
}

function dracodesk_interface_defaults(){
  return array(
    'dashboard_template' => 'default_dashboard',
    'auth_template' => 'basic_registration',
    'favorites_button_template' => 'default',
    'favorites_enabled' => 1,
    'favorites_placement' => 'manual',
    'password_reset_template' => 'signature',
    'password_reset_header_type' => 'site_logo',
    'password_reset_logo_id' => 0,
    'password_reset_custom_name' => '',

    'name_field_enabled' => 1,
    'name_field_mode' => 'full',

    'password_policy' => 'medium',
    'password_custom_min_length' => 6,
    'password_require_numbers' => 0,
    'password_require_letters' => 0,
    'password_require_symbols' => 0,
    'password_require_mixed_case' => 0,

    'phone_country_mode' => 'list',
    'phone_enabled_countries' => array(),
    'phone_none_target_country' => 'US',
    'phone_none_target_dial' => '+1',
    'phone_no_country_min_length' => 0,
    'phone_no_country_max_length' => 0,

    'phone_custom_min_length' => 0,
    'phone_custom_max_length' => 0,
    'phone_custom_allowed_prefixes' => array(),

    'recaptcha_status' => 'disabled',
    'recaptcha_type' => 'v2',
    'recaptcha_v2_site_key' => '',
    'recaptcha_v2_secret_key' => '',
    'recaptcha_v3_site_key' => '',
    'recaptcha_v3_secret_key' => '',
    'recaptcha_v3_score_threshold' => 0.5,
    'recaptcha_show_on' => 'both',
    'admin_language_mode' => 'auto',
    'admin_forced_locale' => 'en_US',
    'customer_language_mode' => 'auto',
    'customer_forced_locale' => 'en_US',

    'support_mode' => 'tickets',
    'enable_staff_system' => 0,

    'dashboard_tabs' => array(
      array('id'=>'orders','enabled'=>1),
      array('id'=>'rewards','enabled'=>1),
      array('id'=>'coupons','enabled'=>1),
      array('id'=>'favorites','enabled'=>1),
      array('id'=>'messages','enabled'=>1),
      array('id'=>'details','enabled'=>1),
    ),
  );
}

function dracodesk_interface_supported_locales(){
  return array(
    'ar' => array('label' => 'Arabic', 'dir' => 'rtl'),
    'en_US' => array('label' => 'English (US)', 'dir' => 'ltr'),
    'de_DE' => array('label' => 'German (Germany)', 'dir' => 'ltr'),
    'es_ES' => array('label' => 'Spanish (Spain)', 'dir' => 'ltr'),
    'fr_FR' => array('label' => 'French (France)', 'dir' => 'ltr'),
    'hi_IN' => array('label' => 'Hindi (India)', 'dir' => 'ltr'),
    'pt_BR' => array('label' => 'Portuguese (Brazil)', 'dir' => 'ltr'),
    'ru_RU' => array('label' => 'Russian (Russia)', 'dir' => 'ltr'),
  );
}

function dracodesk_interface_normalize_language_mode($mode){
  $mode = strtolower(trim((string)$mode));
  return in_array($mode, array('auto', 'force'), true) ? $mode : 'auto';
}

function dracodesk_interface_normalize_locale($locale, $fallback = 'en_US'){
  $fallback = (string)$fallback !== '' ? (string)$fallback : 'en_US';
  $locale = trim((string)$locale);
  if ($locale === ''){
    return $fallback;
  }

  $supported = dracodesk_interface_supported_locales();
  if (isset($supported[$locale])){
    return $locale;
  }

  $normalized = strtolower(str_replace('-', '_', $locale));
  if (strpos($normalized, 'ar') === 0){
    return 'ar';
  }
  if (strpos($normalized, 'de') === 0){
    return 'de_DE';
  }
  if (strpos($normalized, 'en') === 0){
    return 'en_US';
  }
  if (strpos($normalized, 'es') === 0){
    return 'es_ES';
  }
  if (strpos($normalized, 'fr') === 0){
    return 'fr_FR';
  }
  if (strpos($normalized, 'hi') === 0){
    return 'hi_IN';
  }
  if (strpos($normalized, 'pt') === 0){
    return 'pt_BR';
  }
  if (strpos($normalized, 'ru') === 0){
    return 'ru_RU';
  }

  foreach(array_keys($supported) as $candidate){
    $c = strtolower(str_replace('-', '_', $candidate));
    if ($normalized === $c){
      return $candidate;
    }
  }

  return $fallback;
}

function dracodesk_interface_db_get($name){
  global $wpdb; $p = dracodesk_table_prefix();
  $row = $wpdb->get_row($wpdb->prepare("SELECT value FROM %i WHERE name=%s LIMIT 1", $p . 'options', (string)$name), ARRAY_A);
  return $row ? (string)$row['value'] : null;
}

function dracodesk_interface_db_set($name, $value){
  global $wpdb; $p = dracodesk_table_prefix();
  $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE name=%s LIMIT 1", $p . 'options', (string)$name));
  if ($exists){
    $wpdb->update($p.'options', array('value'=>$value), array('name'=>$name), array('%s'), array('%s'));
  } else {
    $wpdb->insert($p.'options', array('name'=>$name,'value'=>$value), array('%s','%s'));
  }
}

function dracodesk_interface_known_tab_ids(){
  return array('orders','rewards','coupons','favorites','messages','details');
}

function dracodesk_interface_sanitize_tabs($tabs){
  $known = dracodesk_interface_known_tab_ids();
  $out = array();
  $seen = array();

  if (is_array($tabs)){
    foreach($tabs as $t){
      if (!is_array($t)) continue;
      $id = isset($t['id']) ? sanitize_key((string)$t['id']) : '';
      if (!$id || !in_array($id, $known, true)) continue;
      if (isset($seen[$id])) continue;
      $seen[$id] = true;
      $en = isset($t['enabled']) ? ((int)$t['enabled'] ? 1 : 0) : 1;
      $out[] = array('id'=>$id,'enabled'=>$en);
    }
  }

  foreach($known as $id){
    if (!isset($seen[$id])){
      $out[] = array('id'=>$id,'enabled'=>1);
    }
  }

  $any = false;
  foreach($out as $t){
    if (!empty($t['enabled'])){ $any = true; break; }
  }
  if (!$any){
    $out[0]['enabled'] = 1;
  }

  return $out;
}

function dracodesk_interface_get_settings(){
  $defaults = dracodesk_interface_defaults();

  $raw = dracodesk_interface_db_get('interface_settings');
  $opt = array();
  if ($raw){
    $decoded = json_decode((string)$raw, true);
    if (is_array($decoded)) $opt = $decoded;
  }

  // ترحيل المفاتيح القديمة (المشتركة) إلى حقول كل نوع حسب النوع المخزّن وقت الترقية.
  if (isset($opt['recaptcha_site_key']) || isset($opt['recaptcha_secret_key'])){
    $legacy_site = isset($opt['recaptcha_site_key']) ? (string)$opt['recaptcha_site_key'] : '';
    $legacy_secret = isset($opt['recaptcha_secret_key']) ? (string)$opt['recaptcha_secret_key'] : '';
    $legacy_type = (isset($opt['recaptcha_type']) && (string)$opt['recaptcha_type'] === 'v3') ? 'v3' : 'v2';
    if ($legacy_site !== '' && empty($opt['recaptcha_'.$legacy_type.'_site_key'])){
      $opt['recaptcha_'.$legacy_type.'_site_key'] = $legacy_site;
    }
    if ($legacy_secret !== '' && empty($opt['recaptcha_'.$legacy_type.'_secret_key'])){
      $opt['recaptcha_'.$legacy_type.'_secret_key'] = $legacy_secret;
    }
    unset($opt['recaptcha_site_key'], $opt['recaptcha_secret_key']);
  }

  $st = $defaults;

  if (isset($opt['dashboard_template'])) $st['dashboard_template'] = sanitize_key((string)$opt['dashboard_template']);
  if (isset($opt['auth_template'])) $st['auth_template'] = sanitize_key((string)$opt['auth_template']);
  if (isset($opt['favorites_button_template'])) $st['favorites_button_template'] = sanitize_key((string)$opt['favorites_button_template']);
  if (array_key_exists('favorites_enabled', $opt)) $st['favorites_enabled'] = (int)$opt['favorites_enabled'] ? 1 : 0;
  if (isset($opt['favorites_placement'])){
    $fp = (string)$opt['favorites_placement'];
    if (in_array($fp, array('manual','before_add_to_cart','beside_add_to_cart','after_add_to_cart','after_summary'), true)) $st['favorites_placement'] = $fp;
  }
  if (isset($opt['password_reset_template'])){
    $prt = sanitize_key((string)$opt['password_reset_template']);
    if ($prt === '' || (function_exists('dracodesk_password_reset_email_get_template') && !dracodesk_password_reset_email_get_template($prt))){
      $prt = 'signature';
    }
    $st['password_reset_template'] = $prt;
  }
  if (isset($opt['password_reset_header_type'])){
    $ht = strtolower(trim((string)$opt['password_reset_header_type']));
    $st['password_reset_header_type'] = ($ht === 'site_name') ? 'site_name' : 'site_logo';
  }
  if (array_key_exists('password_reset_logo_id', $opt)) $st['password_reset_logo_id'] = max(0, (int)$opt['password_reset_logo_id']);
  if (isset($opt['password_reset_custom_name'])){
    $cn = sanitize_text_field((string)$opt['password_reset_custom_name']);
    if (function_exists('mb_substr')) $cn = mb_substr($cn, 0, 80);
    else $cn = substr($cn, 0, 80);
    $st['password_reset_custom_name'] = trim($cn);
  }
  if (array_key_exists('name_field_enabled', $opt)) $st['name_field_enabled'] = (int)$opt['name_field_enabled'] ? 1 : 0;
  if (isset($opt['name_field_mode'])){
    $mode = (string)$opt['name_field_mode'];
    if (in_array($mode, array('full','first_last','first_father_last'), true)) $st['name_field_mode'] = $mode;
  }

  if (isset($opt['password_policy'])){
    $pp = (string)$opt['password_policy'];
    if (in_array($pp, dracodesk_iface_password_policies(), true)) $st['password_policy'] = $pp;
  }
  if (array_key_exists('password_custom_min_length', $opt)) $st['password_custom_min_length'] = max(4, min(20, (int)$opt['password_custom_min_length']));
  if (array_key_exists('password_require_numbers', $opt)) $st['password_require_numbers'] = (int)$opt['password_require_numbers'] ? 1 : 0;
  if (array_key_exists('password_require_letters', $opt)) $st['password_require_letters'] = (int)$opt['password_require_letters'] ? 1 : 0;
  if (array_key_exists('password_require_symbols', $opt)) $st['password_require_symbols'] = (int)$opt['password_require_symbols'] ? 1 : 0;
  if (array_key_exists('password_require_mixed_case', $opt)) $st['password_require_mixed_case'] = (int)$opt['password_require_mixed_case'] ? 1 : 0;

  if (isset($opt['phone_country_mode'])){
    $pm = (string)$opt['phone_country_mode'];
    if ($pm === 'custom') $pm = 'none';
    if ($pm === 'manual') $pm = 'none';
    if (in_array($pm, array('list','none'), true)) $st['phone_country_mode'] = $pm;
  }

  if (isset($opt['phone_none_target_country'])){
    $x = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$opt['phone_none_target_country']));
    $x = substr($x, 0, 2);
    if (strlen($x) === 2) $st['phone_none_target_country'] = $x;
  }
  if (isset($opt['phone_none_target_dial'])){
    $d = preg_replace('/[^0-9\+]/', '', (string)$opt['phone_none_target_dial']);
    if ($d !== '' && $d[0] !== '+') $d = '+'.$d;
    $d = substr($d, 0, 6);
    if ($d !== '' && $d[0] === '+') $st['phone_none_target_dial'] = $d;
  }

  // Legacy default: Saudi Arabia was the old fixed-country default.
  // Treat the exact legacy pair as "not customized" so the new US default wins.
  if ($st['phone_none_target_country'] === 'SA' && $st['phone_none_target_dial'] === '+966'){
    $st['phone_none_target_country'] = 'US';
    $st['phone_none_target_dial'] = '+1';
  }
  if (array_key_exists('phone_enabled_countries', $opt)){
    $v = $opt['phone_enabled_countries'];
    $out = array();
    if (is_array($v)){
      foreach($v as $x){
        $x = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$x));
        $x = substr($x, 0, 2);
        if (strlen($x) !== 2) continue;
        $out[$x] = true;
        if (count($out) >= 300) break;
      }
    }
    $st['phone_enabled_countries'] = array_keys($out);

    // Legacy default: the old install preselected 14 MENA/Turkey countries.
    // Treat that exact set as "not customized" so the new empty default wins.
    $legacy_phone_defaults = array('SA','EG','AE','QA','KW','BH','OM','JO','IQ','LB','MA','DZ','TN','TR');
    $current_sorted = $st['phone_enabled_countries'];
    sort($current_sorted);
    sort($legacy_phone_defaults);
    if ($current_sorted === $legacy_phone_defaults){
      $st['phone_enabled_countries'] = array();
    }
  }
  if (array_key_exists('phone_no_country_min_length', $opt)) $st['phone_no_country_min_length'] = max(0, (int)$opt['phone_no_country_min_length']);
  if (array_key_exists('phone_no_country_max_length', $opt)) $st['phone_no_country_max_length'] = max(0, (int)$opt['phone_no_country_max_length']);

  if (array_key_exists('phone_custom_min_length', $opt)) $st['phone_custom_min_length'] = max(0, (int)$opt['phone_custom_min_length']);
  if (array_key_exists('phone_custom_max_length', $opt)) $st['phone_custom_max_length'] = max(0, (int)$opt['phone_custom_max_length']);
  if (array_key_exists('phone_custom_allowed_prefixes', $opt)){
    $px = $opt['phone_custom_allowed_prefixes'];
    $out = array();
    if (is_array($px)){
      foreach($px as $v){
        $v = preg_replace('/\D+/', '', (string)$v);
        $v = substr($v, 0, 10);
        if ($v === '') continue;
        $out[$v] = true;
      }
    }
    $st['phone_custom_allowed_prefixes'] = array_keys($out);
  }

  if (isset($opt['recaptcha_status'])){
    $rs = (string)$opt['recaptcha_status'];
    if (in_array($rs, array('enabled','disabled'), true)) $st['recaptcha_status'] = $rs;
  }
  if (isset($opt['recaptcha_type'])){
    $rt = (string)$opt['recaptcha_type'];
    if (in_array($rt, dracodesk_iface_recaptcha_types(), true)) $st['recaptcha_type'] = $rt;
  }
  if (isset($opt['recaptcha_v2_site_key'])) $st['recaptcha_v2_site_key'] = sanitize_text_field((string)$opt['recaptcha_v2_site_key']);
  if (isset($opt['recaptcha_v2_secret_key'])) $st['recaptcha_v2_secret_key'] = sanitize_text_field((string)$opt['recaptcha_v2_secret_key']);
  if (isset($opt['recaptcha_v3_site_key'])) $st['recaptcha_v3_site_key'] = sanitize_text_field((string)$opt['recaptcha_v3_site_key']);
  if (isset($opt['recaptcha_v3_secret_key'])) $st['recaptcha_v3_secret_key'] = sanitize_text_field((string)$opt['recaptcha_v3_secret_key']);
  if (array_key_exists('recaptcha_v3_score_threshold', $opt)) $st['recaptcha_v3_score_threshold'] = dracodesk_interface_sanitize_recaptcha_score($opt['recaptcha_v3_score_threshold']);
  if (isset($opt['recaptcha_show_on'])){
    $so = (string)$opt['recaptcha_show_on'];
    if (in_array($so, array('login','signup','both'), true)) $st['recaptcha_show_on'] = $so;
  }

  if (array_key_exists('admin_language_mode', $opt)){
    $st['admin_language_mode'] = dracodesk_interface_normalize_language_mode($opt['admin_language_mode']);
  }
  if (array_key_exists('admin_forced_locale', $opt)){
    $st['admin_forced_locale'] = dracodesk_interface_normalize_locale($opt['admin_forced_locale'], 'en_US');
  }
  if (array_key_exists('customer_language_mode', $opt)){
    $st['customer_language_mode'] = dracodesk_interface_normalize_language_mode($opt['customer_language_mode']);
  }
  if (array_key_exists('customer_forced_locale', $opt)){
    $st['customer_forced_locale'] = dracodesk_interface_normalize_locale($opt['customer_forced_locale'], 'en_US');
  }

  if (isset($opt['support_mode'])){
    $sm = (string)$opt['support_mode'];
    if (in_array($sm, array('live_chat','tickets'), true)) $st['support_mode'] = $sm;
  }
  if (array_key_exists('enable_staff_system', $opt)){
    $st['enable_staff_system'] = (int)$opt['enable_staff_system'] ? 1 : 0;
  }

  $st['dashboard_tabs'] = dracodesk_interface_sanitize_tabs(isset($opt['dashboard_tabs']) ? $opt['dashboard_tabs'] : null);

  // Apply module-gated field enforcement (defense in depth)
  $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();

  // registration_templates_extra: lock everything except the free templates
  $reg_templates_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('registration_templates_extra');
  if ($reg_templates_locked && !in_array($st['auth_template'], dracodesk_iface_free_auth_templates(), true)){
    $st['auth_template'] = 'basic_registration';
  }
  $st['registration_templates_locked'] = $reg_templates_locked ? 1 : 0;

  // dashboard_templates_extra: lock non-default dashboard templates
  $dash_templates_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('dashboard_templates_extra');
  if ($dash_templates_locked && !in_array($st['dashboard_template'], dracodesk_iface_free_dashboard_templates(), true)){
    $st['dashboard_template'] = 'default_dashboard';
  }
  $st['dashboard_templates_locked'] = $dash_templates_locked ? 1 : 0;

  // Removed template: never leave a stale `midnight_portal` selection behind —
  // the loader falls back to the default dashboard for unknown ids.
  if (isset($st['dashboard_template']) && 'midnight_portal' === $st['dashboard_template']){
    $st['dashboard_template'] = 'default_dashboard';
  }

  // favorites_button_templates: lock paid-only button templates.
  // The free skins (default, liquid_fill, particle_pop) always stay selectable.
  $fav_btn_free = array('default', 'liquid_fill', 'particle_pop');
  $fav_btn_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('favorites_button_templates');
  if ($fav_btn_locked && !in_array((string)$st['favorites_button_template'], $fav_btn_free, true)){
    $st['favorites_button_template'] = 'default';
  }
  $st['favorites_button_templates_locked'] = $fav_btn_locked ? 1 : 0;

  // password-reset templates: structural lock (no provider on purpose).
  // Paid ids unknown to the registry (add-on absent)
  // are reported locked; the read/write paths already force `signature`
  // for unknown ids, so this list only drives the library badges.
  $pwreset_paid = array('aurora', 'boutique', 'nova', 'onyx');
  $pwreset_known = function_exists('dracodesk_password_reset_email_templates') ? array_keys((array) dracodesk_password_reset_email_templates()) : array('signature');
  $st['password_reset_locked_ids'] = array_values(array_diff($pwreset_paid, $pwreset_known));

  // advanced_password_policy: keep only the free tiers when locked (allowlist,
  // not a deny-list — a value added through the seam must not slip through)
  $pwd_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('advanced_password_policy');
  if ($pwd_locked){
    $pp_cur = isset($st['password_policy']) ? (string)$st['password_policy'] : 'medium';
    if (!in_array($pp_cur, dracodesk_iface_free_password_policies(), true)){
      // The strongest FREE tier, not the weakest: an expired licence must not
      // silently weaken a strong/custom policy to a six-character password.
      // (Enforcement only runs on registration / reset / change, so existing
      // customers with shorter passwords are never locked out.)
      $st['password_policy'] = 'medium';
      $st['password_custom_min_length'] = $defaults['password_custom_min_length'];
      $st['password_require_numbers'] = $defaults['password_require_numbers'];
      $st['password_require_letters'] = $defaults['password_require_letters'];
      $st['password_require_symbols'] = $defaults['password_require_symbols'];
      $st['password_require_mixed_case'] = $defaults['password_require_mixed_case'];
    }
  }
  $st['advanced_password_policy_locked'] = $pwd_locked ? 1 : 0;

  // recaptcha_v3: force the type back to the free tier, and never report the paid
  // credentials back while the module is locked (the secret must not reach any
  // caller: admin settings, customer config, or a stored read).
  $rc_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('recaptcha_v3');
  if ($rc_locked){
    if (!isset($st['recaptcha_type']) || !in_array((string)$st['recaptcha_type'], dracodesk_iface_free_recaptcha_types(), true)){
      $st['recaptcha_type'] = 'v2';
    }
    $st['recaptcha_v3_site_key'] = '';
    $st['recaptcha_v3_secret_key'] = '';
    $st['recaptcha_v3_score_threshold'] = $defaults['recaptcha_v3_score_threshold'];
  }
  $st['recaptcha_v3_locked'] = $rc_locked ? 1 : 0;

  // chat: force support_mode back to tickets when locked (live chat is paid)
  if (isset($st['support_mode'])){
    $st['support_mode'] = dracodesk_resolve_support_mode($st['support_mode'], $flags);
  }
  $st['chat_locked'] = (!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('chat')) ? 1 : 0;

  return $st;
}

function dracodesk_interface_update_settings($settings){
  $settings = is_array($settings) ? $settings : array();
  $cur = dracodesk_interface_get_settings();
  $next = $cur;
  $defaults = dracodesk_interface_defaults();
  $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();

  // registration_templates_extra: ignore paid auth templates when locked
  if (array_key_exists('auth_template', $settings)){
    $requested_auth_template = sanitize_key((string)$settings['auth_template']);
    if ((!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('registration_templates_extra')) && !in_array($requested_auth_template, dracodesk_iface_free_auth_templates(), true)){
      // locked — keep existing (already forced to a free template in get_settings)
    } else {
      $next['auth_template'] = $requested_auth_template;
    }
  }

  // dashboard_templates_extra: ignore non-default dashboard templates when locked
  // (`vellum` is paid like its sisters — no second free dashboard)
  if (array_key_exists('dashboard_template', $settings)){
    $allowed_unlocked = dracodesk_iface_free_dashboard_templates();
    if ((!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('dashboard_templates_extra')) && !in_array(sanitize_key((string)$settings['dashboard_template']), $allowed_unlocked, true)){
      // locked — keep existing
    } else {
      $next['dashboard_template'] = sanitize_key((string)$settings['dashboard_template']);
    }
  }

  if (array_key_exists('password_reset_template', $settings)){
    $prt = sanitize_key((string)$settings['password_reset_template']);
    if ($prt !== '' && function_exists('dracodesk_password_reset_email_get_template') && dracodesk_password_reset_email_get_template($prt)){
      $next['password_reset_template'] = $prt;
    }
  }
  if (array_key_exists('password_reset_header_type', $settings)){
    $ht = strtolower(trim((string)$settings['password_reset_header_type']));
    $next['password_reset_header_type'] = ($ht === 'site_name') ? 'site_name' : 'site_logo';
  }
  if (array_key_exists('password_reset_logo_id', $settings)){
    $lid = (int)$settings['password_reset_logo_id'];
    if ($lid < 0) $lid = 0;
    // Verify the attachment is an image when possible.
    if ($lid > 0 && function_exists('wp_get_attachment_image_src')){
      $chk = wp_get_attachment_image_src($lid, 'full');
      if (!$chk) $lid = 0;
    }
    $next['password_reset_logo_id'] = $lid;
  }
  if (array_key_exists('password_reset_custom_name', $settings)){
    $cn = sanitize_text_field((string)$settings['password_reset_custom_name']);
    if (function_exists('mb_substr')) $cn = mb_substr($cn, 0, 80);
    else $cn = substr($cn, 0, 80);
    $next['password_reset_custom_name'] = trim($cn);
  }

  if (array_key_exists('favorites_enabled', $settings)) $next['favorites_enabled'] = (int)$settings['favorites_enabled'] ? 1 : 0;
  if (array_key_exists('favorites_placement', $settings)){
    $fp = (string)$settings['favorites_placement'];
    if (in_array($fp, array('manual','before_add_to_cart','beside_add_to_cart','after_add_to_cart','after_summary'), true)) $next['favorites_placement'] = $fp;
  }

  // favorites_button_templates: ignore paid-only button template when locked
  // (the free skins default/liquid_fill/particle_pop always pass through)
  if (array_key_exists('favorites_button_template', $settings)){
    if ((!function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('favorites_button_templates')) && !in_array(sanitize_key((string)$settings['favorites_button_template']), array('default','liquid_fill','particle_pop'), true)){
      // locked — keep existing
    } else {
      $next['favorites_button_template'] = sanitize_key((string)$settings['favorites_button_template']);
    }
  }

  if (array_key_exists('name_field_enabled', $settings)) $next['name_field_enabled'] = (int)$settings['name_field_enabled'] ? 1 : 0;
  if (array_key_exists('name_field_mode', $settings)){
    $mode = (string)$settings['name_field_mode'];
    if (in_array($mode, array('full','first_last','first_father_last'), true)) $next['name_field_mode'] = $mode;
  }

  // advanced_password_policy: while locked, keep only the free tiers (allowlist)
  if (array_key_exists('password_policy', $settings)){
    $pp = (string)$settings['password_policy'];
    $pp_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('advanced_password_policy');
    if (in_array($pp, dracodesk_iface_password_policies(), true)){
      if ($pp_locked && !in_array($pp, dracodesk_iface_free_password_policies(), true)){
        // locked — keep existing
      } else {
        $next['password_policy'] = $pp;
      }
    }
  }
  if (array_key_exists('password_custom_min_length', $settings)) $next['password_custom_min_length'] = max(4, min(20, (int)$settings['password_custom_min_length']));
  if (array_key_exists('password_require_numbers', $settings)) $next['password_require_numbers'] = (int)$settings['password_require_numbers'] ? 1 : 0;
  if (array_key_exists('password_require_letters', $settings)) $next['password_require_letters'] = (int)$settings['password_require_letters'] ? 1 : 0;
  if (array_key_exists('password_require_symbols', $settings)) $next['password_require_symbols'] = (int)$settings['password_require_symbols'] ? 1 : 0;
  if (array_key_exists('password_require_mixed_case', $settings)) $next['password_require_mixed_case'] = (int)$settings['password_require_mixed_case'] ? 1 : 0;

  // phone_auth: the whole phone field configuration is a paid capability.
  // Locked → ignore the writes; get_settings() already reports the defaults.
  $phone_write_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth');
  if (!$phone_write_locked){

  if (array_key_exists('phone_country_mode', $settings)){
    $pm = (string)$settings['phone_country_mode'];
    if ($pm === 'custom') $pm = 'none';
    if ($pm === 'manual') $pm = 'none';
    if (in_array($pm, array('list','none'), true)) $next['phone_country_mode'] = $pm;
  }

  if (array_key_exists('phone_none_target_country', $settings)){
    $x = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$settings['phone_none_target_country']));
    $x = substr($x, 0, 2);
    if (strlen($x) === 2) $next['phone_none_target_country'] = $x;
  }
  if (array_key_exists('phone_none_target_dial', $settings)){
    $d = preg_replace('/[^0-9\+]/', '', (string)$settings['phone_none_target_dial']);
    if ($d !== '' && $d[0] !== '+') $d = '+'.$d;
    $d = substr($d, 0, 6);
    if ($d !== '' && $d[0] === '+') $next['phone_none_target_dial'] = $d;
  }

  if (array_key_exists('phone_enabled_countries', $settings)){
    $v = $settings['phone_enabled_countries'];
    $out = array();
    if (is_array($v)){
      foreach($v as $x){
        $x = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$x));
        $x = substr($x, 0, 2);
        if (strlen($x) !== 2) continue;
        $out[$x] = true;
        if (count($out) >= 300) break;
      }
    }
    $next['phone_enabled_countries'] = array_keys($out);
  }
  if (array_key_exists('phone_no_country_min_length', $settings)) $next['phone_no_country_min_length'] = max(0, (int)$settings['phone_no_country_min_length']);
  if (array_key_exists('phone_no_country_max_length', $settings)) $next['phone_no_country_max_length'] = max(0, (int)$settings['phone_no_country_max_length']);

  if (array_key_exists('phone_custom_min_length', $settings)) $next['phone_custom_min_length'] = max(0, (int)$settings['phone_custom_min_length']);
  if (array_key_exists('phone_custom_max_length', $settings)) $next['phone_custom_max_length'] = max(0, (int)$settings['phone_custom_max_length']);
  if (array_key_exists('phone_custom_allowed_prefixes', $settings)){
    $px = $settings['phone_custom_allowed_prefixes'];
    $out = array();
    if (is_array($px)){
      foreach($px as $v){
        $v = preg_replace('/\D+/', '', (string)$v);
        $v = substr($v, 0, 10);
        if ($v === '') continue;
        $out[$v] = true;
      }
    }
    $next['phone_custom_allowed_prefixes'] = array_keys($out);
  }

  } // end phone_auth locked

  if (array_key_exists('recaptcha_status', $settings)){
    $rs = (string)$settings['recaptcha_status'];
    if (in_array($rs, array('enabled','disabled'), true)) $next['recaptcha_status'] = $rs;
  }
  // recaptcha_v3: while locked keep the free type and the v3 credentials out
  $rc_write_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('recaptcha_v3');
  if (array_key_exists('recaptcha_type', $settings)){
    $rt = (string)$settings['recaptcha_type'];
    if (in_array($rt, dracodesk_iface_recaptcha_types(), true)){
      if (!$rc_write_locked || in_array($rt, dracodesk_iface_free_recaptcha_types(), true)){
        $next['recaptcha_type'] = $rt;
      }
      // locked + paid type — keep existing
    }
  }
  if (array_key_exists('recaptcha_v2_site_key', $settings)) $next['recaptcha_v2_site_key'] = sanitize_text_field((string)$settings['recaptcha_v2_site_key']);
  // V-11: an empty secret means "keep the stored one" (the browser never holds
  // the plaintext any more). Clearing is explicit via the *_secret_clear flag.
  if (array_key_exists('recaptcha_v2_secret_key', $settings)){
    $v2_secret = is_string($settings['recaptcha_v2_secret_key']) ? sanitize_text_field($settings['recaptcha_v2_secret_key']) : '';
    if ($v2_secret !== '') $next['recaptcha_v2_secret_key'] = $v2_secret;
  }
  if (!empty($settings['recaptcha_v2_secret_clear'])) $next['recaptcha_v2_secret_key'] = '';
  if (!$rc_write_locked){
    if (array_key_exists('recaptcha_v3_site_key', $settings)) $next['recaptcha_v3_site_key'] = sanitize_text_field((string)$settings['recaptcha_v3_site_key']);
    if (array_key_exists('recaptcha_v3_secret_key', $settings)){
      $v3_secret = is_string($settings['recaptcha_v3_secret_key']) ? sanitize_text_field($settings['recaptcha_v3_secret_key']) : '';
      if ($v3_secret !== '') $next['recaptcha_v3_secret_key'] = $v3_secret;
    }
    if (!empty($settings['recaptcha_v3_secret_clear'])) $next['recaptcha_v3_secret_key'] = '';
    if (array_key_exists('recaptcha_v3_score_threshold', $settings)) $next['recaptcha_v3_score_threshold'] = dracodesk_interface_sanitize_recaptcha_score($settings['recaptcha_v3_score_threshold']);
  }
  if (array_key_exists('recaptcha_show_on', $settings)){
    $so = (string)$settings['recaptcha_show_on'];
    if (in_array($so, array('login','signup','both'), true)) $next['recaptcha_show_on'] = $so;
  }

  if (array_key_exists('admin_language_mode', $settings)){
    $next['admin_language_mode'] = dracodesk_interface_normalize_language_mode($settings['admin_language_mode']);
  }
  if (array_key_exists('admin_forced_locale', $settings)){
    $next['admin_forced_locale'] = dracodesk_interface_normalize_locale($settings['admin_forced_locale'], 'en_US');
  }
  if (array_key_exists('customer_language_mode', $settings)){
    $next['customer_language_mode'] = dracodesk_interface_normalize_language_mode($settings['customer_language_mode']);
  }
  if (array_key_exists('customer_forced_locale', $settings)){
    $next['customer_forced_locale'] = dracodesk_interface_normalize_locale($settings['customer_forced_locale'], 'en_US');
  }

  if (array_key_exists('support_mode', $settings)){
    $sm = (string)$settings['support_mode'];
    if (in_array($sm, array('live_chat','tickets'), true)) $next['support_mode'] = dracodesk_resolve_support_mode($sm, $flags);
  }
  if (array_key_exists('enable_staff_system', $settings)){
    // Stored for the paid add-on. No free screen exposes or acts on it.
    $next['enable_staff_system'] = (int)$settings['enable_staff_system'] ? 1 : 0;
  }

  // dashboard_tabs: always accept custom tab order (reorder_tabs is a free feature)
  if (array_key_exists('dashboard_tabs', $settings)){
    $next['dashboard_tabs'] = dracodesk_interface_sanitize_tabs($settings['dashboard_tabs']);
  }

  // Strip derived lock flags before persistence (they are recomputed on read)
  $persist = $next;
  unset($persist['password_reset_locked_ids']);
  unset($persist['registration_templates_locked']);
  unset($persist['dashboard_templates_locked']);
  unset($persist['favorites_button_templates_locked']);
  unset($persist['advanced_password_policy_locked']);
  unset($persist['recaptcha_v3_locked']);
  unset($persist['chat_locked']);

  dracodesk_interface_db_set('interface_settings', json_encode($persist));

  // Re-read to apply lock enforcement + flags (derived values are not persisted)
  return dracodesk_interface_get_settings();
}

/**
 * The free tiers' own decision: `simple` and `medium`, nothing else.
 *
 * The free rules are the whole free answer, in one function; `strong` and
 * `custom` are asked from the add-on instead of being executed here.
 *
 * `simple` = 6+ characters, `medium` = 8+ with a letter and a digit, `custom`
 * min length clamped to 4..20.
 */
function dracodesk_interface_free_password_decision($password, $policy){
  $password = (string) $password;
  $len = strlen($password);

  if ($policy === 'medium'){
    if ($len < 8) return array('ok' => false, 'error' => 'weak_password');
    if (!preg_match('/[A-Za-z]/', $password)) return array('ok' => false, 'error' => 'weak_password');
    if (!preg_match('/\d/', $password)) return array('ok' => false, 'error' => 'weak_password');
    return array('ok' => true, 'error' => '');
  }

  if ($len < 6) return array('ok' => false, 'error' => 'weak_password');
  return array('ok' => true, 'error' => '');
}

/**
 * The one place the free core decides whether a password is acceptable.
 *
 * Two deliberate structural choices, both hardening rather than style:
 *
 * 1. **The free tiers never consult the seam.** `simple` and `medium` are answered
 *    here and nowhere else, so no add-on — correct, buggy or hostile — can write
 *    the free floor. Previously the branches lived in one function and a filter
 *    could not reach them at all; that is preserved on purpose.
 * 2. **A paid tier with nobody answering becomes the strongest FREE tier**
 *    (`medium`), not the `len >= 6` floor. Reaching that line needs a `$st` that
 *    `dracodesk_interface_get_settings()` could not have produced (it rewrites
 *    a paid policy to `simple` while locked), so it is defence in depth — and in
 *    defence in depth the safe reading is "the customer gets at least what the
 *    free product promises", never "the paid rule happens to apply for free".
 *
 * The answer is validated before it is believed: `ok` must be boolean-ish, and the
 * error token must be a short lowercase slug. A filter that returned prose, or
 * returned a different error string that the REST layer would echo into a response
 * body, is reduced to `weak_password`.
 *
 * Any policy string other than `strong`/`custom` (including garbage that no
 * settings reader can produce) takes the earlier path unchanged — the change here
 * is surgical, not a rewrite of the whole function.
 */
function dracodesk_interface_password_policy_decision($password, $policy, $st){
  $policy = (string) $policy;

  if ($policy !== 'strong' && $policy !== 'custom'){
    return dracodesk_interface_free_password_decision($password, $policy);
  }

  $answer = null;
  if (function_exists('apply_filters')){
    $answer = apply_filters(
      'dracodesk_password_policy_decision',
      null,
      (string) $password,
      $policy,
      is_array($st) ? $st : array()
    );
  }

  if (is_array($answer) && array_key_exists('ok', $answer)){
    $ok = (bool) $answer['ok'];
    $error = (isset($answer['error']) && is_string($answer['error'])) ? trim($answer['error']) : '';
    if ($error !== '' && !preg_match('/^[a-z0-9_]{1,32}$/', $error)) $error = 'weak_password';
    if ($ok) $error = '';
    if (!$ok && $error === '') $error = 'weak_password';
    return array('ok' => $ok, 'error' => $error);
  }

  return dracodesk_interface_free_password_decision($password, 'medium');
}

/**
 * Public contract, unchanged from the start: same name, same signature, same
 * by-reference `$error`, same `weak_password` token, same `strlen >= 6` floor for
 * everything it does not recognise. Its three call sites — registration
 * (`rest/register.php:119`), the new password step of a reset
 * (`rest/forgot-password.php:241`) and the customer profile
 * (`rest/customer.php:440`) — are not edited, because there was nothing to edit.
 */
function dracodesk_interface_password_ok($password, $st, &$error){
  $error = '';
  $st = is_array($st) ? $st : array();
  $policy = isset($st['password_policy']) ? (string)$st['password_policy'] : 'medium';
  $decision = dracodesk_interface_password_policy_decision($password, $policy, $st);
  if (empty($decision['ok'])){
    $error = isset($decision['error']) ? (string)$decision['error'] : 'weak_password';
    return false;
  }
  $error = '';
  return true;
}

function dracodesk_interface_recaptcha_keys($st, $type){
  $st = is_array($st) ? $st : array();
  $type = ((string)$type === 'v3') ? 'v3' : 'v2';
  return array(
    'site' => isset($st['recaptcha_'.$type.'_site_key']) ? (string)$st['recaptcha_'.$type.'_site_key'] : '',
    'secret' => isset($st['recaptcha_'.$type.'_secret_key']) ? (string)$st['recaptcha_'.$type.'_secret_key'] : '',
  );
}

function dracodesk_interface_recaptcha_active($st){
  $st = is_array($st) ? $st : array();
  if (!isset($st['recaptcha_status']) || (string)$st['recaptcha_status'] !== 'enabled') return false;
  $type = isset($st['recaptcha_type']) ? (string)$st['recaptcha_type'] : 'v2';
  $keys = dracodesk_interface_recaptcha_keys($st, $type);
  return ($keys['site'] !== '' && $keys['secret'] !== '');
}

function dracodesk_interface_sanitize_recaptcha_score($value){
  if (!is_numeric($value)) return 0.5;
  $s = (float)$value;
  if ($s < 0.0) $s = 0.0;
  if ($s > 1.0) $s = 1.0;
  return $s;
}

function dracodesk_interface_recaptcha_required_for($st, $context){
  $st = is_array($st) ? $st : array();
  $context = (string)$context;

  $status = isset($st['recaptcha_status']) ? (string)$st['recaptcha_status'] : 'disabled';
  if ($status !== 'enabled') return false;

  // Fail-open: لا نطلب التحقق أبداً عندما تكون مفاتيح النوع النشط غير مكتملة.
  if (!dracodesk_interface_recaptcha_active($st)) return false;

  $show_on = isset($st['recaptcha_show_on']) ? (string)$st['recaptcha_show_on'] : 'both';
  if ($show_on === 'both') return in_array($context, array('login','signup'), true);
  return $show_on === $context;
}

/**
 * The free core does not decide what a reCAPTCHA v3 risk signal means.
 * `dracodesk_interface_verify_recaptcha()` asks this for a verdict instead of
 * running the action/score comparison itself; that comparison is the whole paid
 * capability.
 *
 * v2 never reaches this function. The free type allow-list
 * (`dracodesk_iface_free_recaptcha_types`) forces the type back to `v2` and blanks
 * the v3 credentials on read (`dracodesk_interface_get_settings()`), and
 * refuses to store them at all on write
 * (`dracodesk_interface_update_settings()`), so v2 is decided by Google's
 * `success` alone.
 *
 * The answer-less fallback is that same v2 rule — accept a successful siteverify —
 * and not a paid rule invented here. It follows the same principle as the free
 * password tier: the free floor is the one thing a provider must never be able to
 * lower, and here the free floor is "Google said yes". Unreachable in practice
 * while the module is locked, since the locked read cannot produce
 * `recaptcha_type = v3` in the first place.
 *
 * `$threshold` is handed over RAW on purpose. The stored number and its sanitiser
 * (`dracodesk_interface_sanitize_recaptcha_score()`) stay free — they are a
 * merchant's settings value — but the module that owns the capability applies its
 * own default and its own clamp before comparing, so a stored value cannot weaken
 * the verdict by being out of range or non-numeric.
 */
function dracodesk_interface_recaptcha_v3_verdict($response, $st, $context){
  $st = is_array($st) ? $st : array();
  $response = is_array($response) ? $response : array();

  $threshold = array_key_exists('recaptcha_v3_score_threshold', $st)
    ? $st['recaptcha_v3_score_threshold']
    : null;

  $answer = null;
  if (function_exists('apply_filters')){
    $answer = apply_filters(
      'dracodesk_recaptcha_v3_verdict',
      null,
      $response,
      $threshold,
      (string) $context
    );
  }

  // No provider, or a provider that did not answer with a verdict: the v2 rule.
  if (!is_array($answer) || !array_key_exists('ok', $answer)){
    return array('ok' => true, 'error' => '');
  }

  $ok = (bool) $answer['ok'];
  $error = (isset($answer['error']) && is_string($answer['error'])) ? trim($answer['error']) : '';
  // The token reaches a REST body, so only a slug can travel out of here.
  if ($error !== '' && !preg_match('/^[a-z0-9_]{1,32}$/', $error)) $error = 'recaptcha_failed';
  if ($ok) $error = '';
  if (!$ok && $error === '') $error = 'recaptcha_failed';
  return array('ok' => $ok, 'error' => $error);
}

function dracodesk_interface_verify_recaptcha($token, $st, $context, $ip, &$error){
  $error = '';
  $st = is_array($st) ? $st : array();
  $context = (string)$context;

  if (!dracodesk_interface_recaptcha_required_for($st, $context)){
    return true;
  }

  $token = (string)$token;
  if ($token === ''){
    $error = 'missing_recaptcha';
    return false;
  }

  $type = isset($st['recaptcha_type']) ? (string)$st['recaptcha_type'] : 'v2';
  $keys = dracodesk_interface_recaptcha_keys($st, $type);
  $secret = $keys['secret'];
  if ($secret === ''){
    $error = 'recaptcha_failed';
    return false;
  }

  if (!function_exists('wp_remote_post')){
    $error = 'recaptcha_failed';
    return false;
  }

  $resp = wp_remote_post('https://www.google.com/recaptcha/api/siteverify', array(
    'timeout' => 8,
    'body' => array(
      'secret' => $secret,
      'response' => $token,
      'remoteip' => (string)$ip,
    ),
  ));

  if (is_wp_error($resp)){
    $error = 'recaptcha_failed';
    return false;
  }

  $code = wp_remote_retrieve_response_code($resp);
  $body = wp_remote_retrieve_body($resp);
  if ((int)$code !== 200 || !is_string($body) || $body === ''){
    $error = 'recaptcha_failed';
    return false;
  }

  $j = json_decode($body, true);
  if (!is_array($j) || empty($j['success'])){
    $error = 'recaptcha_failed';
    return false;
  }

  if ($type === 'v3'){
    // Reading the risk signal is the paid capability, so the verdict is
    // asked for instead of computed here. v2 never gets this far.
    $verdict = dracodesk_interface_recaptcha_v3_verdict($j, $st, $context);
    if (empty($verdict['ok'])){
      $error = isset($verdict['error']) ? (string)$verdict['error'] : 'recaptcha_failed';
      return false;
    }
  }

  return true;
}

function dracodesk_interface_phone_ok($phone, $st, &$error){
  $error = '';
  $phone = (string)$phone;
  $st = is_array($st) ? $st : array();
  $mode = isset($st['phone_country_mode']) ? (string)$st['phone_country_mode'] : 'list';

  if ($mode === 'manual') { $mode = 'none'; }

  $digits = preg_replace('/\D+/', '', $phone);
  $has_plus = (strpos($phone, '+') === 0);

  if ($mode === 'none'){
    if (!$has_plus){ $error = 'invalid_phone'; return false; }
    $len = strlen($digits);
    if ($len < 6 || $len > 15){ $error = 'invalid_phone'; return false; }

    $dial = isset($st['phone_none_target_dial']) ? (string)$st['phone_none_target_dial'] : '';
    $dial_digits = preg_replace('/\D+/', '', $dial);
    if ($dial_digits !== ''){
      if (strpos($digits, $dial_digits) !== 0){ $error = 'invalid_phone'; return false; }
    }
  }

  if ($mode === 'custom'){
    $min = isset($st['phone_custom_min_length']) ? (int)$st['phone_custom_min_length'] : 0;
    $max = isset($st['phone_custom_max_length']) ? (int)$st['phone_custom_max_length'] : 0;
    $min = max(0, $min);
    $max = max(0, $max);

    $prefixes = isset($st['phone_custom_allowed_prefixes']) && is_array($st['phone_custom_allowed_prefixes']) ? $st['phone_custom_allowed_prefixes'] : array();
    $clean = array();
    foreach($prefixes as $p){
      $p = preg_replace('/\D+/', '', (string)$p);
      $p = substr($p, 0, 10);
      if ($p === '') continue;
      $clean[] = $p;
      if (strlen($p) > 1 && $p[0] === '0'){
        $clean[] = ltrim($p, '0');
      }
    }
    $clean = array_values(array_unique($clean));

    $len = strlen($digits);
    $candidates = array($digits);
    if ($has_plus){
      $candidates = array();
      for($cc=1; $cc<=3; $cc++){
        $nl = $len - $cc;
        if ($nl <= 0) continue;
        $candidates[] = substr($digits, $cc);
      }
    }

    $ok_len = true;
    if ($min > 0 || $max > 0){
      $ok_len = false;
      foreach($candidates as $cand){
        $nl = strlen($cand);
        if ($min > 0 && $nl < $min) continue;
        if ($max > 0 && $nl > $max) continue;
        $ok_len = true; break;
      }
    }
    if (!$ok_len){ $error = 'invalid_phone'; return false; }

    if (!empty($clean)){
      $ok_px = false;
      foreach($candidates as $cand){
        foreach($clean as $p){
          if ($p !== '' && strpos($cand, $p) === 0){ $ok_px = true; break 2; }
        }
      }
      if (!$ok_px){ $error = 'invalid_phone'; return false; }
    }
  }

  return true;
}
