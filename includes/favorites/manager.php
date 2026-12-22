<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_favorites_table(){
  return dracodesk_table_prefix().'favorites';
}

function dracodesk_favorites_has($customer_id, $item_id){
  global $wpdb;
  $table = dracodesk_favorites_table();
  $customer_id = (int)$customer_id;
  $item_id = (int)$item_id;
  if ($customer_id <= 0 || $item_id <= 0) return false;
  $id = (int) $wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE customer_id=%d AND item_id=%d LIMIT 1", $table, $customer_id, $item_id));
  return $id > 0;
}

/**
 * A favourite must point at a published product.
 *
 * Without this check a caller could store any post/page id: the list would
 * hide it (it is not a product) while `total` still counted it, producing
 * empty pages and junk rows.
 *
 * @param int $item_id
 * @return bool
 */
function dracodesk_favorites_item_is_product($item_id){
  $item_id = (int)$item_id;
  if ($item_id <= 0) return false;
  if (!function_exists('get_post_type')) return true;
  if ((string) get_post_type($item_id) !== 'product') return false;
  if (function_exists('get_post_status') && (string) get_post_status($item_id) !== 'publish') return false;
  if (function_exists('wc_get_product') && !wc_get_product($item_id)) return false;
  return true;
}

function dracodesk_favorites_add($customer_id, $item_id){
  global $wpdb;
  $table = dracodesk_favorites_table();
  $customer_id = (int)$customer_id;
  $item_id = (int)$item_id;
  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');
  if ($item_id <= 0) return array('success'=>false,'error'=>'invalid_item');
  if (!dracodesk_favorites_item_is_product($item_id)) return array('success'=>false,'error'=>'invalid_item');

  $now = current_time('mysql');
  $ok = $wpdb->query($wpdb->prepare(
    "INSERT IGNORE INTO %i (customer_id,item_id,created_at) VALUES (%d,%d,%s)", $table,
    $customer_id,
    $item_id,
    $now
  ));
  if ($ok === false){
    return array('success'=>false,'error'=>'db_error');
  }

  return array('success'=>true,'data'=>array('customer_id'=>$customer_id,'item_id'=>$item_id,'has'=>true));
}

function dracodesk_favorites_remove($customer_id, $item_id){
  global $wpdb;
  $table = dracodesk_favorites_table();
  $customer_id = (int)$customer_id;
  $item_id = (int)$item_id;
  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');
  if ($item_id <= 0) return array('success'=>false,'error'=>'invalid_item');

  $ok = $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE customer_id=%d AND item_id=%d", $table,
    $customer_id,
    $item_id
  ));
  if ($ok === false){
    return array('success'=>false,'error'=>'db_error');
  }

  return array('success'=>true,'data'=>array('customer_id'=>$customer_id,'item_id'=>$item_id,'has'=>false));
}

function dracodesk_favorites_toggle($customer_id, $item_id){
  $has = dracodesk_favorites_has($customer_id, $item_id);
  if ($has){
    return dracodesk_favorites_remove($customer_id, $item_id);
  }
  return dracodesk_favorites_add($customer_id, $item_id);
}

function dracodesk_favorites_list($customer_id, $page = 1, $per_page = 20){
  global $wpdb;
  $table = dracodesk_favorites_table();

  $customer_id = (int)$customer_id;
  $page = max(1, (int)$page);
  $per_page = max(1, min(100, (int)$per_page));
  $offset = ($page - 1) * $per_page;

  if ($customer_id <= 0){
    return array('items'=>array(),'total'=>0,'page'=>$page,'per_page'=>$per_page,'pages'=>1);
  }

  $total = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE customer_id=%d", $table, $customer_id));
  $rows = $wpdb->get_results($wpdb->prepare(
    "SELECT id,item_id,created_at FROM %i WHERE customer_id=%d ORDER BY id DESC LIMIT %d OFFSET %d", $table,
    $customer_id,
    $per_page,
    $offset
  ), ARRAY_A);

  $items = array();
  if (is_array($rows)){
    foreach($rows as $r){
      $items[] = array(
        'id' => (int)$r['id'],
        'item_id' => (int)$r['item_id'],
        'created_at' => (string)$r['created_at'],
      );
    }
  }

  return array(
    'items' => $items,
    'total' => $total,
    'page' => $page,
    'per_page' => $per_page,
    'pages' => $per_page ? (int) ceil($total / $per_page) : 1,
  );
}

function dracodesk_favorites_clear($customer_id){
  global $wpdb;
  $table = dracodesk_favorites_table();
  $customer_id = (int)$customer_id;
  if ($customer_id <= 0) return array('success'=>false,'error'=>'invalid_customer');

  $ok = $wpdb->query($wpdb->prepare(
    "DELETE FROM %i WHERE customer_id=%d", $table,
    $customer_id
  ));
  if ($ok === false){
    return array('success'=>false,'error'=>'db_error');
  }

  return array('success'=>true,'data'=>array('customer_id'=>$customer_id,'cleared'=>true));
}

function dracodesk_favorites_button_templates(){
  return array_keys(dracodesk_favorites_button_template_catalog());
}

function dracodesk_favorites_button_template_catalog(){
  // Free core ships three button skins: the default plus Liquid Fill and
  // Particle Pop (moved here from the add-on). The remaining paid skins are
  // published through the filter below only when the add-on is present.
  $templates = array(
    'default' => array('file' => 'default.php'),
    'liquid_fill' => array('file' => 'liquid-fill.php'),
    'particle_pop' => array('file' => 'particle-pop.php'),
  );

  $legacy_templates = apply_filters('dracodesk_favorites_button_templates', array_keys($templates));
  if (is_array($legacy_templates)){
    foreach($legacy_templates as $legacy_id){
      $legacy_id = sanitize_key((string)$legacy_id);
      if ($legacy_id === '' || isset($templates[$legacy_id])){
        continue;
      }
      $templates[$legacy_id] = array('file' => $legacy_id.'.php');
    }
  }

  $templates = apply_filters('dracodesk_favorites_button_template_catalog', $templates);

  $out = array();
  if (is_array($templates)){
    foreach($templates as $id => $cfg){
      $id = sanitize_key((string)$id);
      if ($id === ''){
        continue;
      }

      $file = '';
      if (is_array($cfg) && !empty($cfg['file'])){
        $file = basename((string)$cfg['file']);
      } elseif (is_string($cfg) && $cfg !== ''){
        $file = basename((string)$cfg);
      } else {
        $file = $id.'.php';
      }

      if ($file === ''){
        $file = $id.'.php';
      }

      $out[$id] = array('file' => $file);
    }
  }

  if (!isset($out['default'])){
    $out['default'] = array('file' => 'default.php');
  }

  return $out;
}

function dracodesk_favorites_normalize_button_template($template_id){
  $template_id = sanitize_key((string)$template_id);
  if ($template_id === ''){
    return 'default';
  }
  $allowed = dracodesk_favorites_button_templates();
  return in_array($template_id, $allowed, true) ? $template_id : 'default';
}

function dracodesk_favorites_get_selected_button_template(){
  $selected = 'default';
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && !empty($st['favorites_button_template'])){
      $selected = (string)$st['favorites_button_template'];
    }
  }
  return dracodesk_favorites_normalize_button_template($selected);
}

function dracodesk_favorites_render_button_template($template_id, $context = array()){
  $template_id = dracodesk_favorites_normalize_button_template($template_id);
  $context = is_array($context) ? $context : array();

  $dir = trailingslashit(DRACODESK_PATH).'includes/favorites/templates/';
  $catalog = dracodesk_favorites_button_template_catalog();
  $template_file_name = isset($catalog[$template_id]['file']) ? basename((string)$catalog[$template_id]['file']) : ($template_id.'.php');
  $template_file = $dir.$template_file_name;
  // خط الملف الوحيد — المدفوعة تحل ملفها من مجلدها.
  $template_file = apply_filters('dracodesk_favorites_button_template_file', $template_file, $template_id, $template_file_name);
  $fallback_file = $dir.'default.php';

  if (!is_readable($template_file)){
    $template_file = $fallback_file;
  }
  if (!is_readable($template_file)){
    return '';
  }

  ob_start();
  include $template_file;
  return (string) ob_get_clean();
}

function dracodesk_favorites_lang_from_locale($locale){
  if (function_exists('dracodesk_lang_from_locale')){
    return (string) dracodesk_lang_from_locale($locale);
  }

  $normalized = strtolower(str_replace('-', '_', (string)$locale));
  if (strpos($normalized, 'ar') === 0){ return 'ar'; }
  if (strpos($normalized, 'de') === 0){ return 'de'; }
  if (strpos($normalized, 'es') === 0){ return 'es'; }
  if (strpos($normalized, 'fr') === 0){ return 'fr'; }
  if (strpos($normalized, 'hi') === 0){ return 'hi'; }
  if (strpos($normalized, 'pt') === 0){ return 'pt'; }
  if (strpos($normalized, 'ru') === 0){ return 'ru'; }
  return 'en';
}

function dracodesk_favorites_locale_dictionary($lang){
  static $cache = array();

  $lang = sanitize_key((string)$lang);
  if (!in_array($lang, array('ar', 'de', 'en', 'es', 'fr', 'hi', 'pt', 'ru'), true)){
    $lang = 'en';
  }

  if (isset($cache[$lang])){
    return $cache[$lang];
  }

  // Runtime dictionary emitted next to the locale script by the Vite build.
  // Reading from assets/dist keeps the production package independent from the
  // unminified frontend source tree (which lives in the public repository).
  $path = trailingslashit(DRACODESK_PATH).'assets/dist/locales/'.$lang.'.json';
  if (!is_readable($path)){
    $cache[$lang] = array();
    return $cache[$lang];
  }

  $raw = file_get_contents($path);
  if (!is_string($raw) || $raw === ''){
    $cache[$lang] = array();
    return $cache[$lang];
  }

  // Locale JSON files may include UTF-8 BOM, which breaks json_decode in PHP.
  if (strncmp($raw, "\xEF\xBB\xBF", 3) === 0){
    $raw = substr($raw, 3);
  }

  $decoded = json_decode($raw, true);
  if (!is_array($decoded)){
    $cache[$lang] = array();
    return $cache[$lang];
  }

  $cache[$lang] = $decoded;
  return $cache[$lang];
}

function dracodesk_favorites_preview_locale($locale_override = ''){
  $locale_override = trim((string)$locale_override);
  if ($locale_override !== ''){
    if (function_exists('dracodesk_normalize_ui_locale')){
      return (string) dracodesk_normalize_ui_locale($locale_override, 'ar');
    }
    return $locale_override;
  }

  $interface_settings = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();

  if (function_exists('dracodesk_effective_ui_locale')){
    return (string) dracodesk_effective_ui_locale('customer', $interface_settings);
  }

  return function_exists('determine_locale') ? (string) determine_locale() : (string) get_locale();
}

function dracodesk_favorites_button_label($key, $fallback, $locale_override = ''){
  static $labels_cache = array();

  $locale = dracodesk_favorites_preview_locale($locale_override);

  if (isset($labels_cache[$locale][$key])){
    return $labels_cache[$locale][$key];
  }

  $lang = dracodesk_favorites_lang_from_locale($locale);
  $dict = dracodesk_favorites_locale_dictionary($lang);

  $value = '';
  if (isset($dict[$key]) && is_string($dict[$key]) && $dict[$key] !== ''){
    $value = (string) $dict[$key];
  } else {
    $dict_en = dracodesk_favorites_locale_dictionary('en');
    if (isset($dict_en[$key]) && is_string($dict_en[$key]) && $dict_en[$key] !== ''){
      $value = (string) $dict_en[$key];
    }
  }

  if ($value === ''){
    $value = (string) $fallback;
  }

  if (!isset($labels_cache[$locale])){
    $labels_cache[$locale] = array();
  }
  $labels_cache[$locale][$key] = $value;
  return $value;
}

function dracodesk_favorites_preview_mode($mode){
  $mode = sanitize_key((string)$mode);
  if (!in_array($mode, array('static_preview', 'interactive_preview'), true)){
    return 'static_preview';
  }
  return $mode;
}

function dracodesk_favorites_preview_labels($locale_override = ''){
  return array(
    'add' => dracodesk_favorites_button_label('customer.favorites.button.add', __('Add to favorites', 'dracodesk'), $locale_override),
    'remove' => dracodesk_favorites_button_label('customer.favorites.remove', __('Remove from favorites', 'dracodesk'), $locale_override),
    'login_required' => dracodesk_favorites_button_label('customer.favorites.button.login_required', __('Sign in to add favorites', 'dracodesk'), $locale_override),
    'login_required_toast' => dracodesk_favorites_button_label('customer.favorites.button.login_required_toast', __('Please sign in first.', 'dracodesk'), $locale_override),
    'action_failed' => dracodesk_favorites_button_label('customer.favorites.button.action_failed', __('Unable to complete the request.', 'dracodesk'), $locale_override),
  );
}

/**
 * Print a favorite button template's inline CSS (preview mode).
 *
 * WordPress has no `wp_print_inline_style_tag()` helper. The standalone preview
 * response therefore goes through the style registry (`wp_add_inline_style()` +
 * `wp_print_styles()`), which is the sanctioned way to emit inline CSS without
 * hand-writing a `<style>` tag. The CSS is a static heredoc inside each template.
 *
 * @param string $css
 * @return void
 */
function dracodesk_favorites_print_inline_css($css){
  $tag = function_exists('dracodesk_get_inline_style_tag')
    ? dracodesk_get_inline_style_tag($css, 'favorites-preview')
    : '';
  if ($tag !== ''){
    echo $tag; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress-generated style tag from static template CSS.
  }
}

function dracodesk_favorites_preview_html($template_id, $mode = 'static_preview', $locale_override = ''){
  $template_id = dracodesk_favorites_normalize_button_template($template_id);
  $mode = dracodesk_favorites_preview_mode($mode);

  $btn_id = 'dracodesk-fav-preview-'.sanitize_key($template_id).'-'.wp_generate_password(6, false, false);
  $rest = esc_url_raw(get_rest_url());
  if ($rest === ''){
    $rest = '/wp-json/';
  }

  return dracodesk_favorites_render_button_template($template_id, array(
    'button_id' => $btn_id,
    'item_id' => 1,
    'rest_url' => $rest,
    'wp_auth' => true,
    'labels' => dracodesk_favorites_preview_labels($locale_override),
    'preview_mode' => $mode,
    'initial_has' => 0,
  ));
}

function dracodesk_favorites_static_previews($locale_override = ''){
  $out = array();
  foreach(dracodesk_favorites_button_templates() as $template_id){
    $template_id = dracodesk_favorites_normalize_button_template($template_id);
    if ($template_id === ''){
      continue;
    }
    $out[$template_id] = dracodesk_favorites_preview_html($template_id, 'static_preview', $locale_override);
  }
  return $out;
}

function dracodesk_favorite_button_shortcode($atts = array()){
  $atts = is_array($atts) ? $atts : array();
  $item_id = isset($atts['product_id']) ? (int)$atts['product_id'] : (isset($atts['item_id']) ? (int)$atts['item_id'] : 0);

  if ($item_id <= 0){
    if (function_exists('is_product') && is_product()){
      global $product;
      if (is_object($product) && method_exists($product, 'get_id')){
        $item_id = (int) $product->get_id();
      }
      if ($item_id <= 0 && function_exists('get_queried_object_id')){
        $item_id = (int) get_queried_object_id();
      }
    } else {
      if (function_exists('get_queried_object_id')){
        $maybe = (int) get_queried_object_id();
        if ($maybe > 0){
          $item_id = $maybe;
        }
      }
    }
  }

  if ($item_id <= 0) return '';

  $uid = get_current_user_id();
  $cid = 0;
  if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
  if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }

  $rest = esc_url_raw(get_rest_url());
  $btn_id = 'dracodesk-fav-btn-'.(int)$item_id.'-'.wp_generate_password(6,false,false);
  $template_id = dracodesk_favorites_get_selected_button_template();

  $labels = array(
    'add' => dracodesk_favorites_button_label('customer.favorites.button.add', __('Add to favorites', 'dracodesk')),
    'remove' => dracodesk_favorites_button_label('customer.favorites.remove', __('Remove from favorites', 'dracodesk')),
    'login_required' => dracodesk_favorites_button_label('customer.favorites.button.login_required', __('Sign in to add favorites', 'dracodesk')),
    'login_required_toast' => dracodesk_favorites_button_label('customer.favorites.button.login_required_toast', __('Please sign in first.', 'dracodesk')),
    'action_failed' => dracodesk_favorites_button_label('customer.favorites.button.action_failed', __('Unable to complete the request.', 'dracodesk')),
  );

  return dracodesk_favorites_render_button_template($template_id, array(
    'button_id' => $btn_id,
    'item_id' => (int)$item_id,
    'rest_url' => $rest,
    'wp_auth' => $cid > 0,
    'labels' => $labels,
  ));
}
add_shortcode('dracodesk_favorite_button','dracodesk_favorite_button_shortcode');

function dracodesk_favorites_is_enabled(){
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && !empty($st['favorites_enabled'])){
      return true;
    }
  }
  return false;
}

function dracodesk_favorites_get_placement(){
  // Literal semantics:
  //   manual             → no auto output (shortcode only)
  //   before_add_to_cart → own row ABOVE the cart row
  //   beside_add_to_cart → inline BESIDE the cart button (after side)
  //   after_add_to_cart  → own row BELOW the cart row
  //   after_summary      → full-width row below the product summary
  $placement = 'manual';
  if (function_exists('dracodesk_interface_get_settings')){
    $st = dracodesk_interface_get_settings();
    if (is_array($st) && !empty($st['favorites_placement'])){
      $fp = (string)$st['favorites_placement'];
      if (in_array($fp, array('manual','before_add_to_cart','beside_add_to_cart','after_add_to_cart','after_summary'), true)){
        $placement = $fp;
      }
    }
  }
  return $placement;
}

function dracodesk_favorites_should_auto_place(){
  if (!dracodesk_favorites_is_enabled()){
    return false;
  }
  $placement = dracodesk_favorites_get_placement();
  return $placement !== 'manual';
}

function dracodesk_favorites_auto_render(){
  if (!function_exists('is_product') || !is_product()){
    return;
  }
  global $product;
  if (!is_object($product) || !method_exists($product, 'get_id')){
    return;
  }
  $item_id = (int) $product->get_id();
  if ($item_id <= 0){
    return;
  }

  $uid = get_current_user_id();
  $cid = 0;
  if ($uid){ $cid = (int) get_user_meta($uid,'dracodesk_customer_id',true); }
  if (!$cid && function_exists('dracodesk_req_customer_id')){ $cid = (int) dracodesk_req_customer_id(); }

  $rest = esc_url_raw(get_rest_url());
  $btn_id = 'dracodesk-fav-btn-auto-'.(int)$item_id.'-'.wp_generate_password(6,false,false);
  $template_id = dracodesk_favorites_get_selected_button_template();
  $placement = dracodesk_favorites_get_placement();

  $labels = array(
    'add' => dracodesk_favorites_button_label('customer.favorites.button.add', __('Add to favorites', 'dracodesk')),
    'remove' => dracodesk_favorites_button_label('customer.favorites.remove', __('Remove from favorites', 'dracodesk')),
    'login_required' => dracodesk_favorites_button_label('customer.favorites.button.login_required', __('Sign in to add favorites', 'dracodesk')),
    'login_required_toast' => dracodesk_favorites_button_label('customer.favorites.button.login_required_toast', __('Please sign in first.', 'dracodesk')),
    'action_failed' => dracodesk_favorites_button_label('customer.favorites.button.action_failed', __('Unable to complete the request.', 'dracodesk')),
  );

  $margin_style = '';
  $wrap_display = 'display:block;';
  if ($placement === 'before_add_to_cart'){
    // Own row ABOVE the cart row. clear:both keeps it a true full row even
    // when the theme floats the cart button/quantity (e.g. Astra); width:100%
    // forces its own line when the theme makes form.cart a flex row.
    $margin_style = 'margin:0 0 14px 0;';
    $wrap_display = 'display:block;clear:both;width:100%;';
  } elseif ($placement === 'beside_add_to_cart'){
    // Inline BESIDE the cart button (after side: proven in every theme).
    // Logical props: correct gap on both LTR and RTL stores.
    // Split into margin + padding so an aggressive theme margin reset
    // (`!important`) can never glue the button fully to the cart button.
    $margin_style = 'margin-inline-start:8px;padding-inline-start:6px;margin-block:4px;';
    $wrap_display = 'display:inline-flex;align-items:center;align-self:center;flex-shrink:0;vertical-align:middle;';
  } elseif ($placement === 'after_add_to_cart'){
    // Own row BELOW the cart row. clear:both is required: themes like Astra
    // float the cart button, and without it a plain block wrapper slides up
    // beside the float ("beside but slightly lower" instead of below).
    // width:100% forces its own line when form.cart is a flex row.
    $margin_style = 'margin:14px 0 0 0;';
    $wrap_display = 'display:block;clear:both;width:100%;';
  } elseif ($placement === 'after_summary'){
    $margin_style = 'margin:20px 0 0 0;';
    $wrap_display = 'display:block;';
  }

  echo '<div class="dracodesk-fav-auto-wrap" style="'.esc_attr($wrap_display . $margin_style . 'overflow:visible;max-width:100%;').'">';
  // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The button template escapes its own attributes.
  echo dracodesk_favorites_render_button_template($template_id, array(
    'button_id' => $btn_id,
    'item_id' => (int)$item_id,
    'rest_url' => $rest,
    'wp_auth' => $cid > 0,
    'labels' => $labels,
  ));
  echo '</div>';
}

function dracodesk_favorites_register_auto_placement(){
  if (!dracodesk_favorites_should_auto_place()){
    return;
  }
  $placement = dracodesk_favorites_get_placement();
  if ($placement === 'before_add_to_cart'){
    add_action('woocommerce_before_add_to_cart_button', 'dracodesk_favorites_auto_render', 10);
  } elseif ($placement === 'beside_add_to_cart' || $placement === 'after_add_to_cart'){
    // Beside rides the same hook as after (proven row position in every
    // theme); the wrapper display decides inline vs own-row below.
    add_action('woocommerce_after_add_to_cart_button', 'dracodesk_favorites_auto_render', 10);
  } elseif ($placement === 'after_summary'){
    add_action('woocommerce_after_single_product_summary', 'dracodesk_favorites_auto_render', 5);
  }
}
add_action('wp', 'dracodesk_favorites_register_auto_placement', 20);
