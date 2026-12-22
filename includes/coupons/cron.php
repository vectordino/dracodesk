<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_schedule_coupons_cron(){
  if (!wp_next_scheduled('dracodesk_coupons_daily')){
    wp_schedule_event(time(), 'hourly', 'dracodesk_coupons_daily');
  }
}

function dracodesk_unschedule_coupons_cron(){
  $timestamp = wp_next_scheduled('dracodesk_coupons_daily');
  if ($timestamp){
    wp_unschedule_event($timestamp, 'dracodesk_coupons_daily');
  }
}

function dracodesk_handle_coupons_daily(){
  if (function_exists('dracodesk_coupon_expire_overdue')){
    dracodesk_coupon_expire_overdue();
  }
}
add_action('dracodesk_coupons_daily','dracodesk_handle_coupons_daily');
