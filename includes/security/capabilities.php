<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_require_manage_options(){ return current_user_can('manage_options'); }
function dracodesk_require_read(){ return current_user_can('read'); }
