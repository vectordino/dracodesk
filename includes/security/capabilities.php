<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Capability checks used by the DracoDesk admin screens and REST routes.
 *
 * DracoDesk is a single-administrator product: every admin screen and every
 * `/admin/*` REST route requires the standard WordPress `manage_options`
 * capability. There are no partial admin permissions.
 */
function dracodesk_require_manage_options(){ return current_user_can('manage_options'); }
function dracodesk_require_read(){ return current_user_can('read'); }

/**
 * REST permission callback for DracoDesk admin routes.
 *
 * @return bool
 */
function dracodesk_rest_admin_permission(){
  return current_user_can('manage_options');
}
