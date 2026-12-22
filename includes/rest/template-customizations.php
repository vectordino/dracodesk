<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Whether the current request may edit this template.
 *
 * Free template editors stay available without the paid `template_editor`
 * module; every other supported template requires it. This is a module gate,
 * not a user-permission check, so it runs inside the route callback after the
 * permission callback has already required `manage_options`.
 *
 * @param string $template_id Template id from the request.
 * @return bool
 */
function dracodesk_template_customization_request_allowed($template_id){
  $normalized = function_exists('dracodesk_template_customizations_normalize_template_id')
    ? dracodesk_template_customizations_normalize_template_id($template_id)
    : sanitize_key((string) $template_id);
  $free_templates = function_exists('dracodesk_template_customizations_free_template_ids')
    ? dracodesk_template_customizations_free_template_ids()
    : array();
  if (in_array($normalized, $free_templates, true)){
    return true;
  }
  return dracodesk_rest_module_allows('template_editor');
}

function dracodesk_register_template_customizations_rest(){
  $admin_only = function(){
    return current_user_can('manage_options');
  };

  register_rest_route('dracodesk/v1', '/admin/template-customizations/(?P<template_id>[a-zA-Z0-9_\-]+)', array(
    'methods' => 'GET',
    'permission_callback' => $admin_only,
    'callback' => function(WP_REST_Request $req){
      $template_id = sanitize_key((string)$req['template_id']);
      if (!dracodesk_template_customization_request_allowed($template_id)){
        return dracodesk_rest_module_locked_response();
      }
      if (!dracodesk_template_customizations_supports($template_id)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'unsupported_template'), 404);
      }
      return new WP_REST_Response(array(
        'success' => true,
        'data' => array(
          'template_id' => $template_id,
          'customization' => dracodesk_template_customizations_get($template_id),
        ),
      ), 200);
    }
  ));

  register_rest_route('dracodesk/v1', '/admin/template-customizations/(?P<template_id>[a-zA-Z0-9_\-]+)', array(
    'methods' => 'POST',
    'permission_callback' => $admin_only,
    'callback' => function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')) {
        if (!dracodesk_rest_check_nonce()) {
          return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
        }
      }
      $template_id = sanitize_key((string)$req['template_id']);
      if (!dracodesk_template_customization_request_allowed($template_id)){
        return dracodesk_rest_module_locked_response();
      }
      if (!dracodesk_template_customizations_supports($template_id)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'unsupported_template'), 404);
      }
      $body = $req->get_json_params();
      $result = dracodesk_template_customizations_save($template_id, isset($body['customization']) ? $body['customization'] : array());
      if (is_wp_error($result)) {
        return new WP_REST_Response(array('success' => false, 'error' => $result->get_error_code()), 400);
      }
      return new WP_REST_Response(array(
        'success' => true,
        'data' => array(
          'template_id' => $template_id,
          'customization' => $result,
        ),
      ), 200);
    }
  ));

  register_rest_route('dracodesk/v1', '/admin/template-customizations/(?P<template_id>[a-zA-Z0-9_\-]+)/reset', array(
    'methods' => 'POST',
    'permission_callback' => $admin_only,
    'callback' => function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')) {
        if (!dracodesk_rest_check_nonce()) {
          return new WP_REST_Response(array('success' => false, 'error' => 'invalid_nonce'), 403);
        }
      }
      $template_id = sanitize_key((string)$req['template_id']);
      if (!dracodesk_template_customization_request_allowed($template_id)){
        return dracodesk_rest_module_locked_response();
      }
      if (!dracodesk_template_customizations_supports($template_id)) {
        return new WP_REST_Response(array('success' => false, 'error' => 'unsupported_template'), 404);
      }
      dracodesk_template_customizations_delete($template_id);
      return new WP_REST_Response(array(
        'success' => true,
        'data' => array(
          'template_id' => $template_id,
          'customization' => dracodesk_template_customizations_default_payload($template_id),
        ),
      ), 200);
    }
  ));
}
add_action('rest_api_init', 'dracodesk_register_template_customizations_rest');
