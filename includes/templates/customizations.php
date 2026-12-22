<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_template_customizations_table(){
  return dracodesk_table_prefix() . 'template_customizations';
}

/**
 * Map a pre-rename template id to its current id. This keeps customizations
 * saved before the Vitrine rename readable without a database migration.
 */
function dracodesk_template_customizations_normalize_template_id($template_id){
  $template_id = sanitize_key((string)$template_id);
  $legacy_map = array(
    'saas_ads_registration' => 'vitrine_registration',
  );
  return isset($legacy_map[$template_id]) ? $legacy_map[$template_id] : $template_id;
}

/**
 * Previous ids that may still own a saved row for the given current id.
 */
function dracodesk_template_customizations_legacy_ids($template_id){
  $map = array(
    'vitrine_registration' => array('saas_ads_registration'),
  );
  return isset($map[$template_id]) ? $map[$template_id] : array();
}

function dracodesk_template_customizations_supported_template_ids(){
  return array(
    'vitrine_registration',
    'cobalt_registration',
    'ecom_ads_registration',
    'product_flow_registration',
    'mercato_registration',
    'basic_registration',
    'prime_gateway_registration',
    'aura_auth_registration',
    'prism_registration',
    // Porcelain: first customer-dashboard template with a dedicated editor
    // (brains answered by the paid add-on via the
    // `dracodesk_template_customization_action` filter).
    'porcelain',
  );
}

/**
 * Registration templates that stay free even while the extra-template pack is
 * locked. Consumed by the settings guard and the editor REST gate: the other
 * paid ids continue to require the relevant module.
 */
function dracodesk_template_customizations_free_template_ids(){
  // Basic is a free template too: its editor must keep working while the paid
  // `template_editor` module is locked. Cobalt/Vitrine/Prime Gateway moved to
  // the free core with their templates and editors.
  return array('basic_registration', 'vitrine_registration', 'cobalt_registration', 'prime_gateway_registration');
}

function dracodesk_template_customizations_supports($template_id){
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  return in_array($template_id, dracodesk_template_customizations_supported_template_ids(), true);
}

/* empty_{ecom_ads,product_flow} ما زالت في المدفوعة.
   empty_basic وempty_vitrine وempty_prime_gateway هنا (الأخيران انتقلا
   إلى المجانية مع قالبيهما). */
/**
 * Empty Basic Glow customization skeleton.
 * Mirrors the JS types in
 * frontend/src/forms/AuthForm_basic/customization.ts so cross-checks
 * stay easy when reviewing both sides.
 */
function dracodesk_template_customizations_empty_basic(){
  return array(
    'version' => 1,
    'initialized' => false,
    // Page background (the soft indigo page behind the card)
    'pageBgMode' => 'gradient',
    'pageBgColor1' => '',
    'pageBgColor2' => '',
    // Optional brand label inside the card
    'showBrand' => false,
    'brandTitle' => '',
    'brandTitleColor' => '',
    // Submit button (Create account / Log in)
    'buttonColor' => '',
    'buttonTextColor' => '',
    // Accent color (focus rings, links, top accent line)
    'accentColor' => '',
    // Decorative blurred circles behind the form
    'glowColor' => '',
    'glowOpacity' => null,
  );
}

/**
 * Default Basic Glow customization — the values shown the first time the
 * user opens the editor before they customize anything. Mirrors the
 * hard-coded visual defaults shipped with AuthForm_basic.tsx.
 */
function dracodesk_template_customizations_default_basic(){
  $base = dracodesk_template_customizations_empty_basic();
  // يجب أن تطابق هذه القيم getDefaultBasicCustomization() في
  // frontend/src/forms/AuthForm_basic/customization.ts وهوية "Linen & Ink"
  // الجديدة للقالب (كتان دافئ + حبر + لمسة Terra-cotta).
  $base['initialized'] = true;
  $base['showBrand'] = false;
  $base['brandTitleColor'] = '#1c1917';
  $base['buttonColor'] = '#1c1917';
  $base['buttonTextColor'] = '#faf7f0';
  $base['accentColor'] = '#b5533c';
  $base['glowColor'] = '#dcc39f';
  $base['glowOpacity'] = 35;
  return $base;
}

/* Vitrine وPrime Gateway انتقلا إلى المجانية (قرار المالك).
   بقيت باقي القوالب المدفوعة خلف فلتر الخط الواحد أدناه. */
function dracodesk_template_customizations_empty_vitrine(){
  return array(
    'version' => 1,
    'initialized' => false,
    // Page background (the soft slate page behind the card)
    'pageBgMode' => 'gradient',
    'pageBgColor1' => '',
    'pageBgColor2' => '',
    'badgeText' => '',
    'badgeColor' => '',
    'trialText' => '',
    'trialColor' => '',
    'gradientFrom' => '',
    'gradientTo' => '',
    'buttonColor' => '',
    'buttonTextColor' => '',
    // أيقونات افتراضية مطابقة لما يعرضه
    // المحرر أول مرة (كانت فارغة فيظهر القالب بلا أيقونات حتى أول حفظ).
    // النصوص تُترك فارغة عمداً (محتوى التاجر، لا كروم).
    'slides' => array(
      array('enabled' => true, 'title' => '', 'description' => '', 'titleColor' => '', 'descriptionColor' => '', 'icon' => 'BadgePercent', 'promoText' => '', 'promoColor' => ''),
      array('enabled' => true, 'title' => '', 'description' => '', 'titleColor' => '', 'descriptionColor' => '', 'icon' => 'Truck', 'promoText' => '', 'promoColor' => ''),
      array('enabled' => true, 'title' => '', 'description' => '', 'titleColor' => '', 'descriptionColor' => '', 'icon' => 'RotateCcw', 'promoText' => '', 'promoColor' => ''),
    ),
  );
}

/**
 * Empty Prime Gateway customization skeleton.
 * Mirrors the JS types in
 * frontend/src/forms/AuthForm_Prime_Gateway/customization.ts so cross-checks
 * stay easy when reviewing both sides.
 */
function dracodesk_template_customizations_empty_prime_gateway(){
  return array(
    'version' => 1,
    'initialized' => false,
    // Page background (the soft slate page behind the card)
    'pageBgMode' => 'gradient',
    'pageBgColor1' => '',
    'pageBgColor2' => '',
    // Header text displayed above the form title (replaces the user icon)
    'headerText' => '',
    'showHeaderText' => true,
    'headerBgColor' => '',
    'headerTextColor' => '',
    // Submit button (Create account / Log in)
    'buttonColor' => '',
    'buttonTextColor' => '',
    // Accent color (links, focus rings, active state in country dropdown)
    'accentColor' => '',
  );
}

/**
 * Default Prime Gateway customization — the values shown the first time the
 * user opens the editor before they customize anything. Mirrors the
 * hard-coded visual defaults shipped with AuthForm_Prime_Gateway.tsx.
 */
function dracodesk_template_customizations_default_prime_gateway(){
  $base = dracodesk_template_customizations_empty_prime_gateway();
  $base['initialized'] = true;
  $base['headerText'] = '';
  $base['showHeaderText'] = true;
  $base['headerBgColor'] = '';
  $base['headerTextColor'] = '';
  $base['buttonColor'] = '#0f172a';
  $base['buttonTextColor'] = '#ffffff';
  $base['accentColor'] = '#0f172a';
  return $base;
}

/**
 * Empty Cobalt customization skeleton.
 * Mirrors the JS types in
 * frontend/src/forms/AuthForm_Cobalt/customization.ts.
 */
function dracodesk_template_customizations_empty_cobalt(){
  return array(
    'version' => 1,
    'initialized' => false,
    'pageBgMode' => 'gradient',
    'pageBgColor1' => '',
    'pageBgColor2' => '',
    'brandShow' => true,
    'brandMode' => 'icon',
    'brandStyle' => 'badge',
    'brandIcon' => 'package',
    'brandText' => '',
    'brandColor' => '',
    'buttonColor' => '',
    'buttonTextColor' => '',
    'accentColor' => '',
  );
}

/**
 * Default Cobalt customization — the clean white card on a soft gray page
 * with the blue cube mark shown in the original design.
 */
function dracodesk_template_customizations_default_cobalt(){
  $base = dracodesk_template_customizations_empty_cobalt();
  $base['initialized'] = true;
  $base['pageBgColor1'] = '#f9fafb';
  $base['pageBgColor2'] = '#f3f4f6';
  $base['brandIcon'] = 'package';
  $base['brandColor'] = '#2563eb';
  $base['buttonColor'] = '#2563eb';
  $base['buttonTextColor'] = '#ffffff';
  $base['accentColor'] = '#2563eb';
  return $base;
}

function dracodesk_template_customizations_default_payload($template_id){
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  if ($template_id === 'basic_registration') {
    return dracodesk_template_customizations_default_basic();
  }
  if ($template_id === 'vitrine_registration') {
    return dracodesk_template_customizations_empty_vitrine();
  }
  if ($template_id === 'prime_gateway_registration') {
    return dracodesk_template_customizations_default_prime_gateway();
  }
  if ($template_id === 'cobalt_registration') {
    return dracodesk_template_customizations_default_cobalt();
  }
  // المدفوع عبر خط واحد — الصمت يعني الافتراضي الآمن
  // (المسارات مبوبة 403 أصلاً عند القفل، فلا يصل هنا مقفل).
  $answered = apply_filters('dracodesk_template_customization_action', null, 'default_payload', $template_id, null);
  if (is_array($answered)) {
    return $answered;
  }
  return array('version' => 1);
}

function dracodesk_template_customizations_sanitize_optional_hex($value){
  $value = trim((string)$value);
  if ($value === '') {
    return '';
  }
  // Accept rgba()/rgb() expressions (used for card/glow with transparency)
  if (preg_match('/^rgba?\([^)]*\)$/i', $value)) {
    return $value;
  }
  if (function_exists('sanitize_hex_color')) {
    $sanitized = sanitize_hex_color($value);
    if (is_string($sanitized) && $sanitized !== '') {
      return strtolower($sanitized);
    }
  }
  if ($value[0] !== '#') {
    $value = '#'.$value;
  }
  if (preg_match('/^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/', $value)) {
    return strtolower($value);
  }
  return '';
}

function dracodesk_template_customizations_sanitize_optional_int($value, $min, $max){
  if ($value === null || $value === '' || !is_numeric($value)) {
    return null;
  }
  $n = (int)$value;
  if ($n < $min) $n = $min;
  if ($n > $max) $n = $max;
  return $n;
}

function dracodesk_template_customizations_trim_text($value, $max_length){
  $value = sanitize_text_field((string)$value);
  if (function_exists('mb_substr')) {
    return mb_substr($value, 0, $max_length);
  }
  return substr($value, 0, $max_length);
}

function dracodesk_template_customizations_trim_textarea($value, $max_length){
  $value = sanitize_textarea_field((string)$value);
  if (function_exists('mb_substr')) {
    return mb_substr($value, 0, $max_length);
  }
  return substr($value, 0, $max_length);
}

/* sanitize_{vitrine,ecom,product_flow} انتقلت للمدفوعة. */
function dracodesk_template_customizations_empty_theme_only(){
  return array(
    'version' => 1,
    'buttonColor' => '',
    'buttonTextColor' => '',
    'accentColor' => '',
    'glowColor' => '',
    'glowOpacity' => null,
  );
}

/* empty/default_mercato انتقلا للمدفوعة (عقول مدفوعة). */
/* sanitize_mercato انتقل للمدفوعة (عقل مدفوع). */
function dracodesk_template_customizations_sanitize_theme_only($input){
  $base = dracodesk_template_customizations_empty_theme_only();
  $input = is_array($input) ? $input : array();

  $base['buttonColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonColor'] ?? '');
  $base['buttonTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonTextColor'] ?? '');
  $base['accentColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['accentColor'] ?? '');
  $base['glowColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['glowColor'] ?? '');
  $base['glowOpacity'] = dracodesk_template_customizations_sanitize_optional_int($input['glowOpacity'] ?? null, 0, 100);

  return $base;
}

/**
 * Sanitize Basic Glow customization input from the editor.
 */
function dracodesk_template_customizations_sanitize_basic($input){
  $base = dracodesk_template_customizations_empty_basic();
  $input = is_array($input) ? $input : array();

  $page_mode = isset($input['pageBgMode']) ? (string) $input['pageBgMode'] : '';
  $base['pageBgMode'] = ($page_mode === 'solid' || $page_mode === 'transparent') ? $page_mode : 'gradient';
  $base['pageBgColor1'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor1'] ?? '');
  $base['pageBgColor2'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor2'] ?? '');

  $base['showBrand'] = !empty($input['showBrand']);
  $base['brandTitle'] = dracodesk_template_customizations_trim_text($input['brandTitle'] ?? '', 60);
  $base['brandTitleColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['brandTitleColor'] ?? '');
  $base['buttonColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonColor'] ?? '');
  $base['buttonTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonTextColor'] ?? '');
  $base['accentColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['accentColor'] ?? '');
  $base['glowColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['glowColor'] ?? '');
  $base['glowOpacity'] = dracodesk_template_customizations_sanitize_optional_int($input['glowOpacity'] ?? null, 0, 100);

  return $base;
}

/* sanitize_vitrine وsanitize_prime_gateway انتقلا إلى المجانية
   مع القالبين. المدفوع الباقي يُسأل عبر الخط الواحد أدناه. */
function dracodesk_template_customizations_sanitize_vitrine($input){
  $base = dracodesk_template_customizations_empty_vitrine();
  $input = is_array($input) ? $input : array();
  $slides = isset($input['slides']) && is_array($input['slides']) ? array_values($input['slides']) : array();

  $page_mode = isset($input['pageBgMode']) ? (string) $input['pageBgMode'] : '';
  $base['pageBgMode'] = ($page_mode === 'solid' || $page_mode === 'transparent') ? $page_mode : 'gradient';
  $base['pageBgColor1'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor1'] ?? '');
  $base['pageBgColor2'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor2'] ?? '');

  $base['badgeText'] = dracodesk_template_customizations_trim_text($input['badgeText'] ?? '', 120);
  $base['badgeColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['badgeColor'] ?? '');
  $base['trialText'] = dracodesk_template_customizations_trim_text($input['trialText'] ?? '', 160);
  $base['trialColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['trialColor'] ?? '');
  $base['gradientFrom'] = dracodesk_template_customizations_sanitize_optional_hex($input['gradientFrom'] ?? '');
  $base['gradientTo'] = dracodesk_template_customizations_sanitize_optional_hex($input['gradientTo'] ?? '');
  $base['buttonColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonColor'] ?? '');
  $base['buttonTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonTextColor'] ?? '');

  for ($i = 0; $i < 3; $i++) {
    $slide = isset($slides[$i]) && is_array($slides[$i]) ? $slides[$i] : array();
    $base['slides'][$i] = array(
      'enabled' => isset($slide['enabled']) ? !empty($slide['enabled']) : true,
      'title' => dracodesk_template_customizations_trim_text($slide['title'] ?? '', 120),
      'description' => dracodesk_template_customizations_trim_textarea($slide['description'] ?? '', 280),
      'titleColor' => dracodesk_template_customizations_sanitize_optional_hex($slide['titleColor'] ?? ''),
      'descriptionColor' => dracodesk_template_customizations_sanitize_optional_hex($slide['descriptionColor'] ?? ''),
      'icon' => dracodesk_template_customizations_trim_text($slide['icon'] ?? '', 40),
      'promoText' => dracodesk_template_customizations_trim_text($slide['promoText'] ?? '', 160),
      'promoColor' => dracodesk_template_customizations_sanitize_optional_hex($slide['promoColor'] ?? ''),
    );
  }

  return $base;
}

/**
 * Sanitize Prime Gateway customization input from the editor.
 */
function dracodesk_template_customizations_sanitize_prime_gateway($input){
  $base = dracodesk_template_customizations_empty_prime_gateway();
  $input = is_array($input) ? $input : array();

  $page_mode = isset($input['pageBgMode']) ? (string) $input['pageBgMode'] : '';
  $base['pageBgMode'] = ($page_mode === 'solid' || $page_mode === 'transparent') ? $page_mode : 'gradient';
  $base['pageBgColor1'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor1'] ?? '');
  $base['pageBgColor2'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor2'] ?? '');

  $base['headerText'] = dracodesk_template_customizations_trim_text($input['headerText'] ?? '', 50);
  $base['showHeaderText'] = !empty($input['showHeaderText']);
  $base['headerBgColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['headerBgColor'] ?? '');
  $base['headerTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['headerTextColor'] ?? '');

  $base['buttonColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonColor'] ?? '');
  $base['buttonTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonTextColor'] ?? '');
  $base['accentColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['accentColor'] ?? '');

  return $base;
}

/**
 * Sanitize Cobalt customization input from the editor.
 */
function dracodesk_template_customizations_sanitize_cobalt($input){
  $base = dracodesk_template_customizations_empty_cobalt();
  $input = is_array($input) ? $input : array();

  $page_mode = isset($input['pageBgMode']) ? (string) $input['pageBgMode'] : '';
  $base['pageBgMode'] = in_array($page_mode, array('solid', 'transparent'), true) ? $page_mode : 'gradient';
  $base['pageBgColor1'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor1'] ?? '');
  $base['pageBgColor2'] = dracodesk_template_customizations_sanitize_optional_hex($input['pageBgColor2'] ?? '');

  $base['brandShow'] = !empty($input['brandShow']);
  $brand_mode = isset($input['brandMode']) ? (string) $input['brandMode'] : '';
  $base['brandMode'] = in_array($brand_mode, array('text', 'icon_text'), true) ? $brand_mode : 'icon';
  $brand_style = isset($input['brandStyle']) ? (string) $input['brandStyle'] : '';
  $base['brandStyle'] = in_array($brand_style, array('plain', 'ornament', 'underline'), true) ? $brand_style : 'badge';
  $brand_icon = dracodesk_template_customizations_trim_text($input['brandIcon'] ?? '', 40);
  $base['brandIcon'] = $brand_icon !== '' ? $brand_icon : 'package';
  $base['brandText'] = dracodesk_template_customizations_trim_text($input['brandText'] ?? '', 60);
  $base['brandColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['brandColor'] ?? '');
  $base['buttonColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonColor'] ?? '');
  $base['buttonTextColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['buttonTextColor'] ?? '');
  $base['accentColor'] = dracodesk_template_customizations_sanitize_optional_hex($input['accentColor'] ?? '');

  return $base;
}

function dracodesk_template_customizations_sanitize($template_id, $input){
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  if ($template_id === 'basic_registration') {
    return dracodesk_template_customizations_sanitize_basic($input);
  }
  if ($template_id === 'vitrine_registration') {
    return dracodesk_template_customizations_sanitize_vitrine($input);
  }
  if ($template_id === 'prime_gateway_registration') {
    return dracodesk_template_customizations_sanitize_prime_gateway($input);
  }
  if ($template_id === 'cobalt_registration') {
    return dracodesk_template_customizations_sanitize_cobalt($input);
  }
  // المدفوع عبر خط واحد — الصمت يعني تعقيماً فارغاً
  // آمناً (المسارات مبوبة 403 أصلاً عند القفل، فلا يصل هنا مقفل).
  $answered = apply_filters('dracodesk_template_customization_action', null, 'sanitize', $template_id, $input);
  if (is_array($answered)) {
    return $answered;
  }
  return array('version' => 1);
}

function dracodesk_template_customizations_has_values($template_id, $data){
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  $data = is_array($data) ? $data : array();

  // Basic Glow — full customization
  if ($template_id === 'basic_registration') {
    if (!empty($data['pageBgColor1']) || !empty($data['pageBgColor2']) || (isset($data['pageBgMode']) && $data['pageBgMode'] !== 'gradient')) {
      return true;
    }
    if (!empty($data['brandTitle']) || !empty($data['brandTitleColor']) || !empty($data['showBrand'])) {
      return true;
    }
    if (!empty($data['buttonColor']) || !empty($data['buttonTextColor']) || !empty($data['accentColor']) || !empty($data['glowColor']) || (isset($data['glowOpacity']) && $data['glowOpacity'] !== null)) {
      return true;
    }
    return false;
  }

  // Vitrine — full customization (moved to the free core with the template).
  if ($template_id === 'vitrine_registration') {
    if (!empty($data['badgeText']) || !empty($data['badgeColor']) || !empty($data['trialText']) || !empty($data['trialColor'])) {
      return true;
    }
    if (!empty($data['gradientFrom']) || !empty($data['gradientTo']) || !empty($data['buttonColor']) || !empty($data['buttonTextColor'])) {
      return true;
    }
    if (!empty($data['pageBgColor1']) || !empty($data['pageBgColor2']) || (isset($data['pageBgMode']) && $data['pageBgMode'] !== 'gradient')) {
      return true;
    }
    if (!empty($data['slides']) && is_array($data['slides'])) {
      foreach ($data['slides'] as $slide) {
        if (!is_array($slide)) continue;
        if (!empty($slide['title']) || !empty($slide['description']) || !empty($slide['titleColor']) || !empty($slide['descriptionColor'])) {
          return true;
        }
        if (!empty($slide['icon'])) {
          return true;
        }
        if (!empty($slide['promoText']) || !empty($slide['promoColor'])) {
          return true;
        }
      }
    }
    return false;
  }

  // Prime Gateway — full customization (moved to the free core with the template).
  if ($template_id === 'prime_gateway_registration') {
    if (!empty($data['pageBgColor1']) || !empty($data['pageBgColor2']) || (isset($data['pageBgMode']) && $data['pageBgMode'] !== 'gradient')) {
      return true;
    }
    if (!empty($data['headerText']) || (isset($data['showHeaderText']) && !$data['showHeaderText'])) {
      return true;
    }
    if (!empty($data['headerBgColor']) || !empty($data['headerTextColor'])) {
      return true;
    }
    if (!empty($data['buttonColor']) || !empty($data['buttonTextColor']) || !empty($data['accentColor'])) {
      return true;
    }
    return false;
  }

  // Cobalt — full customization.
  if ($template_id === 'cobalt_registration') {
    foreach (array('pageBgColor1', 'pageBgColor2', 'brandText', 'brandColor', 'buttonColor', 'buttonTextColor', 'accentColor') as $key) {
      if (!empty($data[$key])) {
        return true;
      }
    }
    return false;
  }

  // فروع المدفوع الباقي (mercato/ecom/flow/aura) تُسأل عبر
  // الخط الواحد، والصمت يعني بلا قيم (آمن).
  $answered = apply_filters('dracodesk_template_customization_action', null, 'has_values', $template_id, $data);
  if (is_bool($answered)) {
    return $answered;
  }
  return false;
}

function dracodesk_template_customizations_get($template_id){
  global $wpdb;
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  if (!dracodesk_template_customizations_supports($template_id)) {
    return dracodesk_template_customizations_default_payload($template_id);
  }
  $table = dracodesk_template_customizations_table();
  $row = $wpdb->get_row($wpdb->prepare("SELECT data FROM %i WHERE template_id=%s LIMIT 1", $table, $template_id), ARRAY_A);
  // Pre-rename rows still live under their old id; read them until the next save
  // rewrites the row under the current id.
  if (!$row || !isset($row['data'])) {
    foreach (dracodesk_template_customizations_legacy_ids($template_id) as $legacy_id) {
      $row = $wpdb->get_row($wpdb->prepare("SELECT data FROM %i WHERE template_id=%s LIMIT 1", $table, $legacy_id), ARRAY_A);
      if ($row && isset($row['data'])) {
        break;
      }
    }
  }
  if (!$row || !isset($row['data'])) {
    return dracodesk_template_customizations_default_payload($template_id);
  }
  $decoded = json_decode((string)$row['data'], true);
  return dracodesk_template_customizations_sanitize($template_id, $decoded);
}

function dracodesk_template_customizations_get_all(){
  global $wpdb;
  $table = dracodesk_template_customizations_table();
  $rows = $wpdb->get_results($wpdb->prepare("SELECT template_id, data FROM %i", $table), ARRAY_A);
  $out = array();
  // نضمن دائماً وجود مدخل لكل قالب مدعوم، حتى لو لم يحفظه المستخدم.
  // هذا يضمن أن الـ frontend يحصل على البيانات الافتراضية الكاملة عند عدم
  // وجود تخصيص محفوظ.
  foreach (dracodesk_template_customizations_supported_template_ids() as $supported_id) {
    $out[$supported_id] = dracodesk_template_customizations_default_payload($supported_id);
  }
  if (!is_array($rows)) {
    return $out;
  }
  foreach ($rows as $row) {
    if (!is_array($row) || empty($row['template_id'])) continue;
    $template_id = dracodesk_template_customizations_normalize_template_id($row['template_id']);
    if (!dracodesk_template_customizations_supports($template_id)) continue;
    $decoded = json_decode((string)($row['data'] ?? ''), true);
    $sanitized = dracodesk_template_customizations_sanitize($template_id, $decoded);
    // إذا لم تكن هناك قيم محفوظة فعلاً، نحتفظ بالقيم الافتراضية الكاملة.
    if (dracodesk_template_customizations_has_values($template_id, $sanitized)) {
      $sanitized['initialized'] = true;
      $out[$template_id] = $sanitized;
    }
  }
  return $out;
}

function dracodesk_template_customizations_delete($template_id){
  global $wpdb;
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  if (!dracodesk_template_customizations_supports($template_id)) {
    return false;
  }
  $table = dracodesk_template_customizations_table();
  $wpdb->delete($table, array('template_id' => $template_id), array('%s'));
  return true;
}

function dracodesk_template_customizations_save($template_id, $input){
  global $wpdb;
  $template_id = dracodesk_template_customizations_normalize_template_id($template_id);
  if (!dracodesk_template_customizations_supports($template_id)) {
    return new WP_Error('unsupported_template', 'unsupported_template');
  }

  $sanitized = dracodesk_template_customizations_sanitize($template_id, $input);
  if (!dracodesk_template_customizations_has_values($template_id, $sanitized)) {
    dracodesk_template_customizations_delete($template_id);
    return dracodesk_template_customizations_default_payload($template_id);
  }

  $sanitized['initialized'] = true;

  $table = dracodesk_template_customizations_table();
  $now = current_time('mysql');
  $json = wp_json_encode($sanitized);
  $exists = $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE template_id=%s LIMIT 1", $table, $template_id));

  if ($exists) {
    $wpdb->update(
      $table,
      array(
        'customization_scope' => 'ads_panel',
        'data' => $json,
        'updated_at' => $now,
      ),
      array('template_id' => $template_id),
      array('%s', '%s', '%s'),
      array('%s')
    );
  } else {
    $wpdb->insert(
      $table,
      array(
        'template_id' => $template_id,
        'customization_scope' => 'ads_panel',
        'data' => $json,
        'created_at' => $now,
        'updated_at' => $now,
      ),
      array('%s', '%s', '%s', '%s', '%s')
    );
  }

  // The current id now owns the data; drop any stale pre-rename row.
  foreach (dracodesk_template_customizations_legacy_ids($template_id) as $legacy_id) {
    $wpdb->delete($table, array('template_id' => $legacy_id), array('%s'));
  }

  return $sanitized;
}