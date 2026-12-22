<?php
if (!defined('ABSPATH')) { exit; }

/**
 * V-11: the admin settings screen never receives the reCAPTCHA secrets.
 *
 * The plaintext keys stay server-side (the verifier reads them straight from
 * the stored settings); the browser only learns whether a secret is stored and
 * whether the active type still needs one. An empty submitted secret keeps the
 * stored value, and the explicit `recaptcha_<type>_secret_clear` flag removes it.
 *
 * @param mixed $st Interface settings array.
 * @return mixed Sanitized settings array.
 */
function dracodesk_interface_settings_admin_payload($st){
  if (!is_array($st)){
    return $st;
  }
  $v2_secret = isset($st['recaptcha_v2_secret_key']) ? (string) $st['recaptcha_v2_secret_key'] : '';
  $v3_secret = isset($st['recaptcha_v3_secret_key']) ? (string) $st['recaptcha_v3_secret_key'] : '';
  unset($st['recaptcha_v2_secret_key'], $st['recaptcha_v3_secret_key']);

  $enabled = isset($st['recaptcha_status']) && (string) $st['recaptcha_status'] === 'enabled';
  $active_type = isset($st['recaptcha_type']) ? (string) $st['recaptcha_type'] : 'v2';

  $st['recaptcha_v2_secret_present'] = ($v2_secret !== '') ? 1 : 0;
  $st['recaptcha_v3_secret_present'] = ($v3_secret !== '') ? 1 : 0;
  // needs_reset = the selected type is active but has no usable secret, so the
  // merchant has to paste one before verification can start working.
  $st['recaptcha_v2_secret_needs_reset'] = ($enabled && $active_type === 'v2' && $v2_secret === '') ? 1 : 0;
  $st['recaptcha_v3_secret_needs_reset'] = ($enabled && $active_type === 'v3' && $v3_secret === '') ? 1 : 0;
  return $st;
}

/**
 * Interface-settings payload keys that belong to authentication/security.
 *
 * `settings.edit_interface` controls presentation (templates, dashboard tabs,
 * localization, favorites, support). Changing signup identity fields, password
 * policy, reCAPTCHA, or staff-system activation requires `settings.edit_auth`.
 *
 * @return string[]
 */
function dracodesk_interface_auth_field_keys(){
  return array(
    'name_field_enabled', 'name_field_mode',
    'phone_country_mode', 'phone_enabled_countries', 'phone_none_target_country',
    'phone_none_target_dial', 'phone_no_country_min_length', 'phone_no_country_max_length',
    'phone_custom_min_length', 'phone_custom_max_length', 'phone_custom_allowed_prefixes',
    'password_policy', 'password_custom_min_length', 'password_require_numbers',
    'password_require_letters', 'password_require_symbols', 'password_require_mixed_case',
    'recaptcha_status', 'recaptcha_type',
    'recaptcha_v2_site_key', 'recaptcha_v2_secret_key', 'recaptcha_v2_secret_clear',
    'recaptcha_v3_site_key', 'recaptcha_v3_secret_key', 'recaptcha_v3_secret_clear',
    'recaptcha_v3_score_threshold', 'recaptcha_show_on',
    'enable_staff_system',
  );
}

/**
 * Remove authentication/security fields from an interface-settings write when
 * the caller lacks `settings.edit_auth`.
 *
 * The screen often submits the whole settings object, including unchanged
 * security fields. Stripping those keys keeps presentation saves working while
 * making it impossible for an interface-only role to weaken login protections.
 *
 * @param array $body   Submitted JSON body.
 * @param bool  $can_auth Whether the current user may edit authentication settings.
 * @return array
 */
function dracodesk_interface_filter_auth_payload($body, $can_auth){
  if (!is_array($body) || $can_auth){
    return is_array($body) ? $body : array();
  }
  foreach (dracodesk_interface_auth_field_keys() as $key){
    unset($body[$key]);
  }
  return $body;
}

function dracodesk_register_interface_settings_rest(){
  // Button live previews: permission-gated only. No module gate here — when
  // the add-on is absent the catalog holds just the free skins (default,
  // liquid_fill, particle_pop) and unknown ids normalize to default, so no
  // paid skin can ever leak through these endpoints.
  $favorites_templates_perm = function(){
    return dracodesk_has_permission('settings.edit_interface');
  };

  register_rest_route('dracodesk/v1','/admin/interface/settings',array(
    'methods'=>'GET',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_interface'); },
    'callback'=>function(WP_REST_Request $req){
      $st = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
      $st = dracodesk_interface_settings_admin_payload($st);
      return new WP_REST_Response(array('success'=>true,'data'=>$st),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/interface/settings',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_interface'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $body = $req->get_json_params();
      $body = dracodesk_interface_filter_auth_payload(is_array($body) ? $body : array(), dracodesk_has_permission('settings.edit_auth'));
      $next = function_exists('dracodesk_interface_update_settings') ? dracodesk_interface_update_settings($body) : array();
      $next = dracodesk_interface_settings_admin_payload($next);
      return new WP_REST_Response(array('success'=>true,'data'=>$next),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/interface/favorites-button-previews',array(
    'methods'=>'GET',
    'permission_callback'=> $favorites_templates_perm,
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }
      if (!function_exists('dracodesk_favorites_static_previews')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),500);
      }
      $preview_locale = '';
      if ($req->get_param('preview_locale') !== null){
        $preview_locale = (string) $req->get_param('preview_locale');
        if (function_exists('dracodesk_normalize_ui_locale')){
          $preview_locale = (string) dracodesk_normalize_ui_locale($preview_locale, 'ar');
        }
      }
      return new WP_REST_Response(array(
        'success'=>true,
        'data'=>array(
          'templates'=>dracodesk_favorites_static_previews($preview_locale),
        ),
      ),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/interface/favorites-button-preview',array(
    'methods'=>'GET',
    'permission_callback'=> $favorites_templates_perm,
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }
      if (!function_exists('dracodesk_favorites_preview_html')){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_available'),500);
      }

      $template_id = sanitize_key((string)$req->get_param('template_id'));
      if ($template_id === ''){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_template'),400);
      }

      $mode = sanitize_key((string)$req->get_param('mode'));
      if ($mode !== 'interactive' && $mode !== 'static'){
        $mode = 'interactive';
      }
      $preview_locale = '';
      if ($req->get_param('preview_locale') !== null){
        $preview_locale = (string) $req->get_param('preview_locale');
        if (function_exists('dracodesk_normalize_ui_locale')){
          $preview_locale = (string) dracodesk_normalize_ui_locale($preview_locale, 'ar');
        }
      }

      $html = dracodesk_favorites_preview_html(
        $template_id,
        $mode === 'static' ? 'static_preview' : 'interactive_preview',
        $preview_locale
      );

      return new WP_REST_Response(array(
        'success'=>true,
        'data'=>array(
          'template_id'=>$template_id,
          'mode'=>$mode,
          'html'=>$html,
        ),
      ),200);
    }
  ));

  register_rest_route('dracodesk/v1','/interface/settings',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $st = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
      $recaptcha_active = (is_array($st) && function_exists('dracodesk_interface_recaptcha_active')) ? (dracodesk_interface_recaptcha_active($st) ? 1 : 0) : 0;
      if (is_array($st)){
        unset($st['recaptcha_secret_key']);
        unset($st['recaptcha_v2_secret_key']);
        unset($st['recaptcha_v3_secret_key']);
        // Strip admin-only lock flags from customer-facing payload (defense in depth)
        unset($st['password_reset_locked_ids']);
        unset($st['registration_templates_locked']);
        unset($st['dashboard_templates_locked']);
        unset($st['favorites_button_templates_locked']);
        unset($st['advanced_password_policy_locked']);
        unset($st['recaptcha_v3_locked']);
        // علامة محسوبة تتيح لنموذج العميل معرفة إن كان الري كابتشا مفعّلاً فعلياً (دون كشف السر).
        $st['recaptcha_active'] = $recaptcha_active;
      }

      // Inject loyalty_enabled flag so the customer dashboard can hide the
      // rewards tab without an extra request. Also strip the rewards tab from
      // dashboard_tabs when the loyalty system is disabled, so the tab never
      // reaches the customer UI (server-side enforcement, defense in depth).
      // The flag includes the module gate: a locked module (expired licence or
      // no add-on) is not "enabled", even if the merchant's option is still on.
      $loyalty_settings = function_exists('dracodesk_loyalty_get_settings') ? dracodesk_loyalty_get_settings() : array('enabled'=>0);
      $loyalty_module_ok = !function_exists('dracodesk_core_module_guard') || dracodesk_core_module_guard('loyalty');
      $loyalty_enabled = (!empty($loyalty_settings['enabled']) && $loyalty_module_ok) ? 1 : 0;
      $st['loyalty_enabled'] = $loyalty_enabled;

      if (!$loyalty_enabled && isset($st['dashboard_tabs']) && is_array($st['dashboard_tabs'])){
        $filtered = array();
        foreach ($st['dashboard_tabs'] as $tab){
          if (is_array($tab) && isset($tab['id']) && $tab['id'] === 'rewards') continue;
          $filtered[] = $tab;
        }
        $st['dashboard_tabs'] = $filtered;
      }

      // Strip the favorites tab when the favorites system is disabled (defense in depth)
      $favorites_system_enabled = function_exists('dracodesk_favorites_is_enabled') ? dracodesk_favorites_is_enabled() : true;
      if (!$favorites_system_enabled && isset($st['dashboard_tabs']) && is_array($st['dashboard_tabs'])){
        $filtered = array();
        foreach ($st['dashboard_tabs'] as $tab){
          if (is_array($tab) && isset($tab['id']) && $tab['id'] === 'favorites') continue;
          $filtered[] = $tab;
        }
        $st['dashboard_tabs'] = $filtered;
      }

      // Strip paid tabs from dashboard_tabs when their module is locked (defense in depth)
      if (function_exists('dracodesk_core_module_guard') && isset($st['dashboard_tabs']) && is_array($st['dashboard_tabs'])){
        $tab_feature_map = array(
          'rewards' => 'loyalty',
        );
        $filtered = array();
        foreach ($st['dashboard_tabs'] as $tab){
          if (!is_array($tab) || !isset($tab['id'])) { $filtered[] = $tab; continue; }
          $tid = (string) $tab['id'];
          if (isset($tab_feature_map[$tid])){
            $feat = $tab_feature_map[$tid];
            // لو الميزة مقفولة → أَخْفِ التبويب (defense in depth)
            if (!dracodesk_core_module_guard($feat)){ continue; }
          }
          $filtered[] = $tab;
        }
        $st['dashboard_tabs'] = $filtered;
      }

      $resp = new WP_REST_Response(array('success'=>true,'data'=>$st),200);
      $resp->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      $resp->header('Pragma', 'no-cache');
      return $resp;
    }
  ));
}
add_action('rest_api_init','dracodesk_register_interface_settings_rest');
