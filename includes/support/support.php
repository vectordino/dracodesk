<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_support_logs_has_sender_name_column(){
  static $has = null;
  if ($has !== null){
    return $has;
  }
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'support_logs';
  $has = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'sender_name'
  )) ? true : false;
  return $has;
}

function dracodesk_support_settings(){
  $auth = function_exists('dracodesk_auth_get_settings') ? dracodesk_auth_get_settings() : array();
  $url = '';
  $notify = 0;
  $email = '';
  if (is_array($auth)){
    $url = !empty($auth['support_page_url']) ? esc_url_raw((string)$auth['support_page_url']) : '';
    $notify = !empty($auth['support_notify_admin']) ? 1 : 0;
    $email = !empty($auth['support_notify_email']) ? sanitize_email((string)$auth['support_notify_email']) : '';
  }
  if ($email === ''){
    $email = sanitize_email((string)get_option('admin_email'));
  }
  return array(
    'support_page_url' => $url,
    'support_notify_admin' => $notify,
    'support_notify_email' => $email,
  );
}

function dracodesk_support_find_customer_id_by_email($email){
  $email = sanitize_email((string)$email);
  if ($email === '') return 0;
  global $wpdb;
  $p = dracodesk_table_prefix();
  $cid = (int)$wpdb->get_var($wpdb->prepare("SELECT id FROM %i WHERE email=%s LIMIT 1", $p . 'customers', $email));
  return $cid > 0 ? $cid : 0;
}

function dracodesk_support_insert_log($name, $email, $subject, $message, $ip, $customer_id = 0){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $row = array(
    'customer_id' => $customer_id > 0 ? (int)$customer_id : null,
    'email' => sanitize_email((string)$email),
    'ip' => sanitize_text_field((string)$ip),
    'subject' => sanitize_text_field((string)$subject),
    'message' => sanitize_textarea_field((string)$message),
  );
  $formats = array('%d','%s','%s','%s','%s');

  if (dracodesk_support_logs_has_sender_name_column()){
    $row = array_merge(array('sender_name' => sanitize_text_field((string)$name)), $row);
    $formats = array('%s','%d','%s','%s','%s','%s');
  }

  return $wpdb->insert(
    $p.'support_logs',
    $row,
    $formats
  ) ? (int)$wpdb->insert_id : 0;
}

function dracodesk_support_notify_admin($name, $email, $subject, $message, $ip){
  $st = dracodesk_support_settings();
  if (empty($st['support_notify_admin'])) return;
  $to = sanitize_email((string)$st['support_notify_email']);
  if ($to === '') return;

  $subject_line = '[DracoDesk Support] '.sanitize_text_field((string)$subject);
  $body = "New support request received.\n\n"
    ."Name: ".sanitize_text_field((string)$name)."\n"
    ."Email: ".sanitize_email((string)$email)."\n"
    ."IP: ".sanitize_text_field((string)$ip)."\n"
    ."Subject: ".sanitize_text_field((string)$subject)."\n\n"
    ."Message:\n".sanitize_textarea_field((string)$message);
  wp_mail($to, $subject_line, $body);
}

/**
 * Rate-limit config for the public support form.
 *
 * The form is open to guests, so it must be bounded: one visitor can otherwise
 * fill the support_logs table and flood the merchant's inbox.
 *
 * @return array
 */
function dracodesk_support_rate_config(){
  return array(
    'ip_hour_limit'    => 5,
    'ip_day_limit'     => 20,
    'email_hour_limit' => 3,
    'hour_ttl'         => HOUR_IN_SECONDS,
    'day_ttl'          => DAY_IN_SECONDS,
  );
}

/**
 * Check the support-form limiter and, when allowed, consume one slot.
 *
 * Counters are peeked first and only incremented once every bucket has room,
 * so a blocked request cannot make the block longer for the next visitor.
 *
 * @param string $ip
 * @param string $email
 * @return array{blocked:bool,error?:string,retry_after?:int}
 */
function dracodesk_support_rate_check($ip, $email){
  if (!function_exists('dracodesk_rl_key') || !function_exists('get_transient') || !function_exists('set_transient')){
    return array('blocked' => false);
  }
  $cfg = dracodesk_support_rate_config();
  $ip_key = md5(strtolower(trim((string)$ip)));
  $email_key = md5(strtolower(trim((string)$email)));

  $checks = array(
    array('bucket' => 'support_ip_hour', 'id' => $ip_key, 'limit' => (int)$cfg['ip_hour_limit'], 'ttl' => (int)$cfg['hour_ttl']),
    array('bucket' => 'support_ip_day', 'id' => $ip_key, 'limit' => (int)$cfg['ip_day_limit'], 'ttl' => (int)$cfg['day_ttl']),
  );
  if ($email_key !== '' && $email_key !== md5('')){
    $checks[] = array('bucket' => 'support_email_hour', 'id' => $email_key, 'limit' => (int)$cfg['email_hour_limit'], 'ttl' => (int)$cfg['hour_ttl']);
  }

  $consume = array();
  foreach ($checks as $check){
    $key = dracodesk_rl_key($check['bucket'], $check['id']);
    $count = (int) get_transient($key);
    if ($count >= (int)$check['limit']){
      return array('blocked' => true, 'error' => 'rate_limited', 'retry_after' => (int)$check['ttl']);
    }
    $consume[] = array('key' => $key, 'count' => $count, 'ttl' => (int)$check['ttl']);
  }

  foreach ($consume as $item){
    set_transient($item['key'], $item['count'] + 1, max(60, (int)$item['ttl']));
  }

  return array('blocked' => false);
}

function dracodesk_support_handle_submission($payload){
  // Honeypot: bots fill hidden fields; legitimate users never see it.
  if (!empty($payload['dracodesk_hp'])){
    return array('success' => true, 'log_id' => 0, 'customer_id' => 0);
  }

  $name = isset($payload['name']) ? sanitize_text_field((string)$payload['name']) : '';
  $email = isset($payload['email']) ? sanitize_email((string)$payload['email']) : '';
  $subject = isset($payload['subject']) ? sanitize_text_field((string)$payload['subject']) : '';
  $message = isset($payload['message']) ? sanitize_textarea_field((string)$payload['message']) : '';
  $ip = function_exists('dracodesk_get_request_ip') ? dracodesk_get_request_ip() : '';

  // Defensive length caps (avoid oversized payloads and mail header abuse).
  $name = function_exists('mb_substr') ? mb_substr($name, 0, 120) : substr($name, 0, 120);
  $subject = function_exists('mb_substr') ? mb_substr($subject, 0, 200) : substr($subject, 0, 200);
  $message = function_exists('mb_substr') ? mb_substr($message, 0, 5000) : substr($message, 0, 5000);

  if ($name === '' || $email === '' || $subject === '' || $message === ''){
    return array('success' => false, 'error' => 'missing_fields');
  }
  if (!is_email($email)){
    return array('success' => false, 'error' => 'invalid_email');
  }

  $rate = dracodesk_support_rate_check($ip, $email);
  if (!empty($rate['blocked'])){
    return array(
      'success' => false,
      'error' => 'rate_limited',
      'retry_after' => isset($rate['retry_after']) ? (int)$rate['retry_after'] : 0,
    );
  }

  $cid = dracodesk_support_find_customer_id_by_email($email);
  $id = dracodesk_support_insert_log($name, $email, $subject, $message, $ip, $cid);
  if ($id <= 0){
    return array('success' => false, 'error' => 'insert_failed');
  }

  dracodesk_support_notify_admin($name, $email, $subject, $message, $ip);
  return array('success' => true, 'log_id' => $id, 'customer_id' => $cid);
}

function dracodesk_support_shortcode(){
  // Read-only status flag for the post-submit message.
  // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only status flag used to show a message.
  $status = isset($_GET['dracodesk_support']) ? sanitize_key(wp_unslash((string)$_GET['dracodesk_support'])) : '';

  // Follow the plugin's customer language mode, not only the WordPress locale.
  $locale = '';
  if (function_exists('dracodesk_effective_ui_locale')){
    $iface = function_exists('dracodesk_interface_get_settings') ? dracodesk_interface_get_settings() : array();
    $locale = (string) dracodesk_effective_ui_locale('customer', is_array($iface) ? $iface : array());
  }
  $switched = false;
  if ($locale !== '' && function_exists('switch_to_locale')){
    $switched = switch_to_locale($locale);
  }

  $dir = (function_exists('is_rtl') && is_rtl()) ? 'rtl' : 'ltr';
  $msg = '';
  if ($status === 'ok'){
    $msg = '<div dir="'.$dir.'" style="margin-bottom:14px;padding:10px;border-radius:8px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0">'.esc_html__('Your request was sent successfully. It will be reviewed soon.', 'dracodesk').'</div>';
  } elseif ($status === 'error'){
    $msg = '<div dir="'.$dir.'" style="margin-bottom:14px;padding:10px;border-radius:8px;background:#fef2f2;color:#991b1b;border:1px solid #fecaca">'.esc_html__('We could not send your request. Please check your details and try again.', 'dracodesk').'</div>';
  }

  $nonce = wp_create_nonce('dracodesk_support_submit');
  $action = esc_url(admin_url('admin-post.php'));
  $name_label = esc_html__('Name', 'dracodesk');
  $email_label = esc_html__('Email', 'dracodesk');
  $subject_label = esc_html__('Subject', 'dracodesk');
  $message_label = esc_html__('Message', 'dracodesk');
  $send_label = esc_html__('Send request', 'dracodesk');
  $html = $msg
    .'<form method="post" action="'.$action.'" dir="'.$dir.'" style="max-width:640px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;background:#fff">'
    .'<input type="hidden" name="action" value="dracodesk_support_submit" />'
    .'<input type="hidden" name="_wpnonce" value="'.esc_attr($nonce).'" />'
    .'<div style="margin-bottom:10px"><label style="display:block;margin-bottom:6px;font-weight:700">'.$name_label.'</label><input type="text" name="name" required maxlength="120" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px" /></div>'
    .'<div style="margin-bottom:10px"><label style="display:block;margin-bottom:6px;font-weight:700">'.$email_label.'</label><input type="email" name="email" required maxlength="190" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px" /></div>'
    .'<div style="margin-bottom:10px"><label style="display:block;margin-bottom:6px;font-weight:700">'.$subject_label.'</label><input type="text" name="subject" required maxlength="200" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px" /></div>'
    .'<div style="margin-bottom:12px"><label style="display:block;margin-bottom:6px;font-weight:700">'.$message_label.'</label><textarea name="message" rows="6" required maxlength="5000" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:8px"></textarea></div>'
    .'<div style="position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden" aria-hidden="true"><label>Website <input type="text" name="dracodesk_hp" value="" tabindex="-1" autocomplete="off" /></label></div>'
    .'<button type="submit" style="padding:10px 16px;background:#111827;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer">'.$send_label.'</button>'
    .'</form>';
  if ($switched && function_exists('restore_previous_locale')){
    restore_previous_locale();
  }
  return $html;
}
add_shortcode('dracodesk_support_form', 'dracodesk_support_shortcode');

function dracodesk_support_submit_redirect($ok){
  $ref = wp_get_referer();
  if (!$ref){
    $st = dracodesk_support_settings();
    $ref = !empty($st['support_page_url']) ? $st['support_page_url'] : home_url('/');
  }
  $url = add_query_arg('dracodesk_support', $ok ? 'ok' : 'error', $ref);
  wp_safe_redirect($url);
  exit;
}

function dracodesk_support_submit_handler(){
  check_admin_referer('dracodesk_support_submit');
  $res = dracodesk_support_handle_submission(wp_unslash($_POST));
  dracodesk_support_submit_redirect(!empty($res['success']));
}
add_action('admin_post_nopriv_dracodesk_support_submit', 'dracodesk_support_submit_handler');
add_action('admin_post_dracodesk_support_submit', 'dracodesk_support_submit_handler');

function dracodesk_register_support_rest(){
  register_rest_route('dracodesk/v1','/support/contact',array(
    'methods' => 'POST',
    'permission_callback' => '__return_true',
    'callback' => function(WP_REST_Request $req){
      $payload = $req->get_json_params();
      if (!is_array($payload)) $payload = array();
      $res = dracodesk_support_handle_submission($payload);
      if (empty($res['success'])){
        $out = array('success'=>false,'error'=>isset($res['error'])?(string)$res['error']:'failed');
        $status = 400;
        if ($out['error'] === 'rate_limited'){
          $status = 429;
          if (!empty($res['retry_after'])) $out['retry_after'] = (int)$res['retry_after'];
        }
        return new WP_REST_Response($out,$status);
      }
      // Never expose customer_id on this public endpoint (prevents account enumeration).
      return new WP_REST_Response(array('success'=>true,'data'=>array('log_id'=>(int)($res['log_id'] ?? 0))),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_support_rest');
