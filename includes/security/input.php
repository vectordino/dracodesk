<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_sanitize_text($v){ return sanitize_text_field($v); }
function dracodesk_sanitize_email($v){ return sanitize_email($v); }
function dracodesk_sanitize_key($v){ return sanitize_key($v); }
function dracodesk_esc_html($v){ return esc_html($v); }
function dracodesk_esc_attr($v){ return esc_attr($v); }
function dracodesk_esc_url($v){ return esc_url($v); }
