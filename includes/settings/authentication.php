<?php
if (!defined('ABSPATH')) { exit; }

/**
 * تُرجع طريقة التسجيل الفعّالة بعد تطبيق قفل وحدة الهاتف (phone_auth).
 * إذا كانت الوحدة مقفولة، تُجبر الطريقة على 'email' (البريد فقط يبقى مجانياً).
 * لو مفتوحة، تُرجع الطريقة كما هي.
 *
 * الاسم مموه عمداً: "dracodesk_resolve_identity_method" لا يكشف أن الأمر يتعلق بقفل ميزة مدفوعة.
 *
 * @param string $method الطريقة المطلوبة ('email' أو 'both').
 * @param array  $flags  خريطة قفل الوحدات (من dracodesk_core_feature_flags).
 * @return string الطريقة المسموح بها فعلياً.
 */
/**
 * Option shapes this settings layer accepts. The free values come first and are
 * never dropped; an add-on may widen the list through the Extension API seam.
 * Module locks stay allowlists, so a widened value can never slip past them.
 */
function dracodesk_auth_registration_methods(){
  return dracodesk_extension_option_list(array('email','both'), 'dracodesk_extension_registration_methods');
}

function dracodesk_auth_consent_types(){
  return dracodesk_extension_option_list(array('implicit','explicit'), 'dracodesk_extension_consent_types');
}

function dracodesk_resolve_identity_method($method, $flags){
  $method = (string)$method;
  if (!in_array($method, dracodesk_auth_registration_methods(), true)) $method = 'email';
  $phone_auth_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth');
  if ($phone_auth_locked) return 'email';
  return $method;
}

/**
 * Builds the default ban message in a specific locale when one is supplied.
 * This lets the customer-facing endpoints follow the plugin's customer
 * language mode, not only the WordPress site/user locale.
 */
function dracodesk_auth_default_ban_html($locale = ''){
  $switched = false;
  if ($locale !== '' && function_exists('switch_to_locale')){
    $switched = switch_to_locale($locale);
  }
  $html = '<p>' . esc_html__('Sorry, your account has been disabled. Please contact support.', 'dracodesk') . '</p>';
  if ($switched && function_exists('restore_previous_locale')){
    restore_previous_locale();
  }
  return $html;
}

function dracodesk_auth_get_settings(){
  // Customer auth endpoints should use the customer language mode for the
  // default ban message. Admin/settings requests keep the current locale.
  $default_ban_locale = '';
  if (defined('REST_REQUEST') && REST_REQUEST && isset($_SERVER['REQUEST_URI'])){
    $request_uri = (string) $_SERVER['REQUEST_URI'];
    if (preg_match('#/dracodesk/v1/(login|register|social-auth|forgot-password)#', $request_uri)){
      if (function_exists('dracodesk_effective_ui_locale')){
        $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
        $default_ban_locale = (string) dracodesk_effective_ui_locale('customer', is_array($iface) ? $iface : array());
      }
    }
  }

  $defaults = array(
    'enable_email_login' => 1,
    'registration_method' => 'email',
    'signup_email_required' => 1,
    'signup_phone_required' => 0,
    'signup_name_required' => 0,
    'forgot_password_code_type' => 'numeric',
    'forgot_password_code_length' => 6,
    'ban_message_html' => dracodesk_auth_default_ban_html($default_ban_locale),
    'complaint_enabled' => 0,
    'support_page_url' => '',
    'support_notify_admin' => 0,
    'support_notify_email' => '',
    'consent_enabled' => 0,
    'consent_type' => 'explicit',
    'consent_policy_type' => 'both',
    'consent_terms_url' => '',
    'consent_privacy_url' => '',
    'consent_agreement_text' => 'by_registering_you_agree',
  );

  $opt = get_option('dracodesk_auth_settings', array());
  if (!is_array($opt)) $opt = array();

  // تسوية أي قيمة قديمة غير مدعومة (phone) إلى القيم الجديدة
  $raw_rm = isset($opt['registration_method']) ? (string)$opt['registration_method'] : 'email';
  if (!in_array($raw_rm, dracodesk_auth_registration_methods(), true)) $raw_rm = 'email';

  $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();
  // phone_auth مقفول → التسجيل بالبريد فقط (إجبار email)
  $raw_rm = dracodesk_resolve_identity_method($raw_rm, $flags);

  $st = array(
    'enable_email_login' => isset($opt['enable_email_login']) ? ((int)$opt['enable_email_login'] ? 1 : 0) : (int)$defaults['enable_email_login'],
    'registration_method' => $raw_rm,
    'signup_email_required' => 1,
    'signup_phone_required' => isset($opt['signup_phone_required']) ? ((int)$opt['signup_phone_required'] ? 1 : 0) : (int)$defaults['signup_phone_required'],
    'signup_name_required' => isset($opt['signup_name_required']) ? ((int)$opt['signup_name_required'] ? 1 : 0) : (int)$defaults['signup_name_required'],
    'forgot_password_code_type' => isset($opt['forgot_password_code_type']) ? dracodesk_password_reset_normalize_code_type($opt['forgot_password_code_type']) : (string)$defaults['forgot_password_code_type'],
    'forgot_password_code_length' => isset($opt['forgot_password_code_length']) ? dracodesk_password_reset_normalize_code_length($opt['forgot_password_code_length']) : (int)$defaults['forgot_password_code_length'],
    // The ban message is a free, fixed default. Custom wording is a paid feature
    // that lives entirely in the add-on; the free core neither stores nor edits it.
    'ban_message_html' => (string)$defaults['ban_message_html'],
    'complaint_enabled' => isset($opt['complaint_enabled']) ? ((int)$opt['complaint_enabled'] ? 1 : 0) : (int)$defaults['complaint_enabled'],
    'support_page_url' => isset($opt['support_page_url']) ? esc_url_raw((string)$opt['support_page_url']) : (string)$defaults['support_page_url'],
    'support_notify_admin' => isset($opt['support_notify_admin']) ? ((int)$opt['support_notify_admin'] ? 1 : 0) : (int)$defaults['support_notify_admin'],
    'support_notify_email' => isset($opt['support_notify_email']) ? sanitize_email((string)$opt['support_notify_email']) : (string)$defaults['support_notify_email'],
    'consent_enabled' => isset($opt['consent_enabled']) ? ((int)$opt['consent_enabled'] ? 1 : 0) : (int)$defaults['consent_enabled'],
    'consent_type' => isset($opt['consent_type']) && in_array((string)$opt['consent_type'], dracodesk_auth_consent_types(), true) ? (string)$opt['consent_type'] : (string)$defaults['consent_type'],
    'consent_policy_type' => isset($opt['consent_policy_type']) && in_array((string)$opt['consent_policy_type'], array('terms','privacy','both'), true) ? (string)$opt['consent_policy_type'] : (string)$defaults['consent_policy_type'],
    'consent_terms_url' => isset($opt['consent_terms_url']) ? esc_url_raw((string)$opt['consent_terms_url']) : (string)$defaults['consent_terms_url'],
    'consent_privacy_url' => isset($opt['consent_privacy_url']) ? esc_url_raw((string)$opt['consent_privacy_url']) : (string)$defaults['consent_privacy_url'],
    'consent_agreement_text' => isset($opt['consent_agreement_text']) && in_array((string)$opt['consent_agreement_text'], array('by_registering_you_agree','by_creating_account_you_accept','continuing_means_your_consent'), true) ? (string)$opt['consent_agreement_text'] : (string)$defaults['consent_agreement_text'],
  );

  // phone_auth: force phone field off when locked (email-only registration stays free)
  $phone_auth_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth');
  if ($phone_auth_locked){
    $st['signup_phone_required'] = 0;
  }
  $st['phone_auth_locked'] = $phone_auth_locked ? 1 : 0;

  // advanced_consent is a free capability: explicit consent and every agreement
  // wording are available without a licence, so there is nothing to force here.

  return $st;
}

function dracodesk_auth_update_settings($settings){
  $settings = is_array($settings) ? $settings : array();
  $cur = dracodesk_auth_get_settings();

  // خريطة قفل الوحدات (تُعرّف مرة واحدة في بداية الدالة)
  $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();
  $phone_auth_locked = !function_exists('dracodesk_core_module_guard') || !dracodesk_core_module_guard('phone_auth');

  $next = $cur;
  if (array_key_exists('enable_email_login', $settings)) $next['enable_email_login'] = (int)$settings['enable_email_login'] ? 1 : 0;

  if (array_key_exists('registration_method', $settings)){
    $rm = (string)$settings['registration_method'];
    if (in_array($rm, dracodesk_auth_registration_methods(), true)) $next['registration_method'] = dracodesk_resolve_identity_method($rm, $flags);
  }

  // البريد الإلكتروني إجباري دائماً (لا يمكن للمدير جعله اختيارياً)
  $next['signup_email_required'] = 1;
  // phone_auth: ignore phone_required when locked (email-only stays free)
  if (array_key_exists('signup_phone_required', $settings) && !$phone_auth_locked){
    $next['signup_phone_required'] = (int)$settings['signup_phone_required'] ? 1 : 0;
  } elseif ($phone_auth_locked){
    $next['signup_phone_required'] = 0;
  }
  if (array_key_exists('signup_name_required', $settings)) $next['signup_name_required'] = (int)$settings['signup_name_required'] ? 1 : 0;
  // Password-reset code type and length are free for all three types and
  // lengths 4..8; the normalisers validate the submitted values.
  if (array_key_exists('forgot_password_code_type', $settings)){
    $next['forgot_password_code_type'] = dracodesk_password_reset_normalize_code_type($settings['forgot_password_code_type']);
  }
  if (array_key_exists('forgot_password_code_length', $settings)){
    $next['forgot_password_code_length'] = dracodesk_password_reset_normalize_code_length($settings['forgot_password_code_length']);
  }

  $rm = isset($next['registration_method']) ? (string)$next['registration_method'] : 'email';
  // البريد إجباري دائماً. الهاتف إجباري فقط إن اختار المدير ذلك ضمن both، أو مُخفي في email.
  $next['signup_email_required'] = 1;
  if ($rm === 'email'){
    $next['signup_phone_required'] = 0;
  }

  if (array_key_exists('complaint_enabled', $settings)){
    $next['complaint_enabled'] = (int)$settings['complaint_enabled'] ? 1 : 0;
  }
  if (array_key_exists('support_page_url', $settings)){
    $next['support_page_url'] = esc_url_raw((string)$settings['support_page_url']);
  }
  if (array_key_exists('support_notify_admin', $settings)){
    $next['support_notify_admin'] = (int)$settings['support_notify_admin'] ? 1 : 0;
  }
  if (array_key_exists('support_notify_email', $settings)){
    $next['consent_terms_url'] = isset($next['consent_terms_url']) ? (string)$next['consent_terms_url'] : '';
    $next['consent_privacy_url'] = isset($next['consent_privacy_url']) ? (string)$next['consent_privacy_url'] : '';
    $next['support_notify_email'] = sanitize_email((string)$settings['support_notify_email']);
  }

  if (array_key_exists('consent_enabled', $settings)){
    $next['consent_enabled'] = (int)$settings['consent_enabled'] ? 1 : 0;
  }
  if (array_key_exists('consent_type', $settings)){
    $ct = (string)$settings['consent_type'];
    if (in_array($ct, dracodesk_auth_consent_types(), true)) $next['consent_type'] = $ct;
  }
  if (array_key_exists('consent_policy_type', $settings)){
    $cpt = (string)$settings['consent_policy_type'];
    if (in_array($cpt, array('terms','privacy','both'), true)) $next['consent_policy_type'] = $cpt;
  }
  if (array_key_exists('consent_terms_url', $settings)){
    $next['consent_terms_url'] = esc_url_raw((string)$settings['consent_terms_url']);
  }
  if (array_key_exists('consent_privacy_url', $settings)){
    $next['consent_privacy_url'] = esc_url_raw((string)$settings['consent_privacy_url']);
  }
  if (array_key_exists('consent_agreement_text', $settings)){
    $cat = (string)$settings['consent_agreement_text'];
    if (in_array($cat, array('by_registering_you_agree','by_creating_account_you_accept','continuing_means_your_consent'), true)) $next['consent_agreement_text'] = $cat;
  }

  // Strip derived lock flags before persistence (recomputed on read)
  $persist = $next;
  unset($persist['phone_auth_locked']);

  update_option('dracodesk_auth_settings', $persist, false);
  // Re-read to apply lock enforcement + flags (derived values are not persisted)
  return dracodesk_auth_get_settings();
}

