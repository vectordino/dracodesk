<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_password_reset_email_templates(){
  static $templates = null;
  if ($templates === null){
    $templates = array(
      'signature' => array(
        'id'          => 'signature',
        'name'        => __('Signature', 'dracodesk'),
        'name_ar'     => 'ط§ظ„طھظˆظ‚ظٹط¹',
        'description' => __('Clean, balanced and lightweight â€” a reliable look for every store.', 'dracodesk'),
        'description_ar' => 'ظ‚ط§ظ„ط¨ ظ†ط¸ظٹظپ ظˆظ…طھظˆط§ط²ظ† ظˆط®ظپظٹظپطŒ ط¨ظ…ط¸ظ‡ط± ظ…ظˆط«ظˆظ‚ ظٹظ†ط§ط³ط¨ ط£ظٹ ظ…طھط¬ط±.',
        'version'     => '1.0.0',
        'author'      => 'DracoDesk Team',
        'source'      => 'core',
        'tier'        => 'free',
        'default'     => true,
        'preview'     => DRACODESK_URL . 'assets/previews/password-reset/reset-signature.webp',
        'preview_en'  => DRACODESK_URL . 'assets/previews/password-reset/reset-signature-en.webp',
        'file'        => 'signature.php',
      ),
      'prestige' => array(
        'id'          => 'prestige',
        'name'        => __('Prestige', 'dracodesk'),
        'name_ar'     => 'ط¨ط±ظٹط³طھظٹط¬',
        'description' => __('A refined luxurious layout with a centered logo and elegant gold accents.', 'dracodesk'),
        'description_ar' => 'طھطµظ…ظٹظ… ظپط§ط®ط± ظˆط£ظ†ظٹظ‚ ظ…ط¹ ط´ط¹ط§ط± ظپظٹ ط§ظ„ظ…ظ†طھطµظپ ظˆظ„ظ…ط³ط§طھ ط°ظ‡ط¨ظٹط© ط±ط§ظ‚ظٹط©.',
        'version'     => '1.0.0',
        'author'      => 'DracoDesk Team',
        'source'      => 'core',
        'tier'        => 'free',
        'default'     => false,
        'preview'     => DRACODESK_URL . 'assets/previews/password-reset/reset-prestige.webp',
        'preview_en'  => DRACODESK_URL . 'assets/previews/password-reset/reset-prestige-en.webp',
        'file'        => 'prestige.php',
      ),
      'corporate' => array(
        'id'          => 'corporate',
        'name'        => __('Corporate', 'dracodesk'),
        'name_ar'     => 'ظƒظˆط±ط¨ظˆط±ظٹطھ',
        'description' => __('A professional business layout with your brand placed on the side.', 'dracodesk'),
        'description_ar' => 'طھطµظ…ظٹظ… ط§ط­طھط±ط§ظپظٹ ط¨ظ…ط¸ظ‡ط± ط´ط±ظƒط§طھ ظ…ط¹ ط¸ظ‡ظˆط± ط¹ظ„ط§ظ…طھظƒ ط§ظ„طھط¬ط§ط±ظٹط© ظپظٹ ط§ظ„ط¬ط§ظ†ط¨.',
        'version'     => '1.0.0',
        'author'      => 'DracoDesk Team',
        'source'      => 'core',
        'tier'        => 'free',
        'default'     => false,
        'preview'     => DRACODESK_URL . 'assets/previews/password-reset/reset-corporate.webp',
        'preview_en'  => DRACODESK_URL . 'assets/previews/password-reset/reset-corporate-en.webp',
        'file'        => 'corporate.php',
      ),
      // ط§ظ„ط£ط±ط¨ط¹ط© ط§ظ„ظ…ط¯ظپظˆط¹ط©ط© طھظڈظ†ط´ط± ط¹ط¨ط± ط§ظ„ظپظ„طھط± ظ…ظ† ط§ظ„ط¥ط¶ط§ظپط© â€” ط§ظ„ظ…ط¬ط§ظ†ظٹط© طھظڈط¨ظ‚ظٹ signature ظˆprestige ظˆcorporate.
    );
  }
  $templates = apply_filters('dracodesk_password_reset_templates', $templates);
  return is_array($templates) ? $templates : array();
}

function dracodesk_password_reset_email_templates_default_id(){
  foreach (dracodesk_password_reset_email_templates() as $id => $meta){
    if (!empty($meta['default'])) return $id;
  }
  return 'signature';
}

function dracodesk_password_reset_email_get_template($template_id){
  $list = dracodesk_password_reset_email_templates();
  $template_id = (string) $template_id;
  return isset($list[$template_id]) ? $list[$template_id] : null;
}

function dracodesk_password_reset_email_active(){
  $saved = '';
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && isset($st['password_reset_template'])) $saved = (string) $st['password_reset_template'];
  }
  if ($saved === ''){
    $saved = (string) get_option('dracodesk_password_reset_template', '');
  }
  $list = dracodesk_password_reset_email_templates();
  if ($saved !== '' && isset($list[$saved])) return $saved;
  return dracodesk_password_reset_email_templates_default_id();
}

function dracodesk_password_reset_email_header_type(){
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && isset($st['password_reset_header_type']) && (string)$st['password_reset_header_type'] === 'site_name'){
      return 'site_name';
    }
  }
  return 'site_logo';
}

function dracodesk_password_reset_email_site_name(){
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && isset($st['password_reset_custom_name']) && trim((string)$st['password_reset_custom_name']) !== ''){
      return wp_strip_all_tags(trim((string)$st['password_reset_custom_name']));
    }
  }
  return get_bloginfo('name');
}

function dracodesk_password_reset_email_logo_html(){
  // 1) Optional per-email override uploaded by the store owner.
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    $lid = is_array($st) && isset($st['password_reset_logo_id']) ? (int)$st['password_reset_logo_id'] : 0;
    if ($lid > 0 && function_exists('wp_get_attachment_image_src')){
      $src = wp_get_attachment_image_src($lid, 'full');
      if (is_array($src) && !empty($src[0])){
        return '<img src="' . esc_url($src[0]) . '" alt="' . esc_attr(dracodesk_password_reset_email_site_name()) . '" style="display:block; margin:0 auto; max-height:64px; max-width:220px; height:auto; width:auto;" />';
      }
    }
  }
  $custom_logo_id = get_theme_mod('custom_logo');
  if ($custom_logo_id){
    $logo = wp_get_attachment_image_src($custom_logo_id, 'full');
    if ($logo){
      return '<img src="' . esc_url($logo[0]) . '" alt="' . esc_attr(dracodesk_password_reset_email_site_name()) . '" style="display:block; margin:0 auto; max-height:64px; max-width:220px; height:auto; width:auto;" />';
    }
  }
  $site_icon_url = get_site_icon_url();
  if ($site_icon_url){
    return '<img src="' . esc_url($site_icon_url) . '" alt="' . esc_attr(dracodesk_password_reset_email_site_name()) . '" style="display:block; margin:0 auto; max-height:64px; max-width:220px; height:auto; width:auto;" />';
  }
  return '<span style="font-size:24px; font-weight:800; color:#1e293b;">' . esc_html(dracodesk_password_reset_email_site_name()) . '</span>';
}

function dracodesk_password_reset_email_default_variables(){
  $locale = determine_locale();
  $is_rtl = (strpos($locale, 'ar') === 0 || strpos($locale, 'fa') === 0 || strpos($locale, 'he') === 0 || strpos($locale, 'ur') === 0);
  $site_name = dracodesk_password_reset_email_site_name();
  return array(
    'site_name'           => esc_html(wp_specialchars_decode($site_name, ENT_QUOTES)),
    'site_url'            => esc_url(home_url()),
    'site_logo'           => dracodesk_password_reset_email_logo_html(),
    'header_type'         => dracodesk_password_reset_email_header_type(),
    'support_email'       => esc_html(get_option('admin_email')),
    'support_phone'       => '',
    'current_year'        => gmdate('Y'),
    'current_date'        => date_i18n(get_option('date_format')),
    'text_direction'      => $is_rtl ? 'rtl' : 'ltr',
    'lang_code'           => substr($locale, 0, 2),
'verification_code'   => '',
    'code_expiry_minutes' => '',
    'customer_name'       => '',
    'customer_email'      => '',
  );
}

function dracodesk_password_reset_email_variables($email, $code, $minutes, $customer_name = ''){
  $vars = dracodesk_password_reset_email_default_variables();
$vars['verification_code'] = esc_html(trim((string) $code));
  $minutes = max(1, (int) $minutes);
  $vars['code_expiry_minutes'] = (string) $minutes;
  $name = trim((string) $customer_name);
  $vars['customer_name'] = $name !== '' ? esc_html($name) : '';
  $vars['customer_email'] = esc_html(trim((string) $email));
  return $vars;
}

function dracodesk_password_reset_email_render($template_id, $vars = array()){
  $list = dracodesk_password_reset_email_templates();
  $template_id = (string) $template_id;
  if (!isset($list[$template_id])) $template_id = dracodesk_password_reset_email_templates_default_id();
  $meta = $list[$template_id];
  $path = DRACODESK_PATH . 'includes/password-reset/templates/' . $meta['file'];
  // ط®ط· ط§ظ„ظ…ظ„ظپ ط§ظ„ظˆط­ظٹط¯ â€” ط§ظ„ظ…ط¯ظپظˆط¹ط© طھط­ظ„ ظ…ظ„ظپظ‡ط§ ظ…ظ† ظ…ط¬ظ„ط¯ظ‡ط§.
  $path = apply_filters('dracodesk_password_reset_template_file', $path, $template_id, isset($meta['file']) ? (string) $meta['file'] : '');
  if (!is_string($path) || !file_exists($path)) return '';

  $vars = array_merge(dracodesk_password_reset_email_default_variables(), is_array($vars) ? $vars : array());

  ob_start();
  extract($vars, EXTR_SKIP);
  include $path;
  $html = ob_get_clean();

  if (!is_string($html) || trim($html) === '') return '';
  foreach ($vars as $key => $value){
    if (is_scalar($value)) {
      $html = str_replace('{' . $key . '}', (string) $value, $html);
    }
  }
  return $html;
}

