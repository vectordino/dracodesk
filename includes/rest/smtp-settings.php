<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_smtp_get_settings_payload(){
  $mail_service = (string) dracodesk_get_smtp_option('mail_service', 'custom');
  if (!in_array($mail_service, array('custom','gmail','outlook'), true)){
    $mail_service = 'custom';
  }
  $enabled = (int) dracodesk_get_smtp_option('enabled', 0) ? 1 : 0;
  $host = (string) dracodesk_get_smtp_option('host', '');
  $port = (int) dracodesk_get_smtp_option('port', 587);
  $user = (string) dracodesk_get_smtp_option('user', '');
  $from_name = (string) dracodesk_get_smtp_option('from_name', 'DracoDesk');
  $from_email = (string) dracodesk_get_smtp_option('from_email', '');
  $enc = (string) dracodesk_get_smtp_option('encryption', 'tls');
  $auth = (int) dracodesk_get_smtp_option('auth', 1) ? 1 : 0;

  if ($mail_service === 'gmail'){
    $host = 'smtp.gmail.com';
    $port = 587;
    $enc = 'tls';
    $auth = 1;
  } elseif ($mail_service === 'outlook'){
    $host = 'smtp.office365.com';
    $port = 587;
    $enc = 'tls';
    $auth = 1;
  }

  $key_source = function_exists('dracodesk_get_encryption_key_source') ? dracodesk_get_encryption_key_source() : 'salts';

  $pwd_state = function_exists('dracodesk_smtp_get_password_state') ? dracodesk_smtp_get_password_state() : array('present'=>false,'needs_reset'=>false);

  $payload = array(
    'mail_service' => $mail_service,
    'enabled' => $enabled,
    'host' => $host,
    'port' => $port,
    'user' => $user,
    'from_name' => $from_name,
    'from_email' => $from_email,
    'encryption' => in_array($enc, array('ssl','tls','none'), true) ? $enc : 'tls',
    'auth' => $auth,
    'password_present' => !empty($pwd_state['present']) ? 1 : 0,
    'password_needs_reset' => !empty($pwd_state['needs_reset']) ? 1 : 0,
    'encryption_status' => array(
      'source' => $key_source,
      'wp_config_has_key' => function_exists('dracodesk_wp_config_has_enc_key') ? (dracodesk_wp_config_has_enc_key() ? 1 : 0) : 0,
    ),
  );

  $engine = function_exists('dracodesk_smtp_active_engine') ? dracodesk_smtp_active_engine() : 'smtp';
  $payload['mail_engine'] = $engine === 'gmail_api' ? 'gmail_api' : 'smtp';
  if (function_exists('dracodesk_gmail_api_payload_fragment')){
    $payload = array_merge($payload, dracodesk_gmail_api_payload_fragment());
  }
  $payload['last_error'] = function_exists('dracodesk_smtp_get_last_error') ? dracodesk_smtp_get_last_error() : null;
  return $payload;
}

function dracodesk_register_admin_smtp_settings_rest(){
  register_rest_route('dracodesk/v1','/admin/smtp/settings',array(
    'methods'=>'GET',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_smtp'); },
    'callback'=>function(WP_REST_Request $req){
      return new WP_REST_Response(array('success'=>true,'data'=>dracodesk_smtp_get_settings_payload()),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/smtp/settings',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_smtp'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $body = $req->get_json_params();
      $body = is_array($body) ? $body : array();

      $mail_service = isset($body['mail_service']) ? sanitize_key((string)$body['mail_service']) : 'custom';
      if (!in_array($mail_service, array('custom','gmail','outlook'), true)) $mail_service = 'custom';
      $enabled = !empty($body['enabled']) ? 1 : 0;
      $host = isset($body['host']) ? sanitize_text_field((string)$body['host']) : '';
      $port = isset($body['port']) ? (int)$body['port'] : 0;
      $user = isset($body['user']) ? sanitize_text_field((string)$body['user']) : '';
      $from_name = isset($body['from_name']) ? sanitize_text_field((string)$body['from_name']) : 'DracoDesk';
      $from_email = isset($body['from_email']) ? sanitize_text_field((string)$body['from_email']) : '';
      $enc = isset($body['encryption']) ? sanitize_key((string)$body['encryption']) : 'tls';
      $auth = !empty($body['auth']) ? 1 : 0;
      $password = isset($body['password']) && is_string($body['password']) ? (string)$body['password'] : '';

      if ($mail_service === 'gmail'){
        $host = 'smtp.gmail.com';
        $port = 587;
        $enc = 'tls';
        $auth = 1;
      } elseif ($mail_service === 'outlook'){
        $host = 'smtp.office365.com';
        $port = 587;
        $enc = 'tls';
        $auth = 1;
      }

      if (!in_array($enc, array('ssl','tls','none'), true)) $enc = 'tls';
      if ($port <= 0) $port = 587;

      $mail_engine = isset($body['mail_engine']) ? sanitize_key((string)$body['mail_engine']) : 'smtp';
      if (!in_array($mail_engine, array('smtp','gmail_api'), true)) $mail_engine = 'smtp';

      // Gmail API is a Pro engine. A locked install cannot select it and cannot
      // write its credentials through this route; the values already stored are
      // left untouched so activating a licence later restores the configuration.
      $gmail_api_unlocked = function_exists('dracodesk_gmail_api_module_enabled')
        ? dracodesk_gmail_api_module_enabled()
        : false;
      if (!$gmail_api_unlocked){
        if ($mail_engine === 'gmail_api'){
          return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
        }
        $mail_engine = 'smtp';
      }

      $gmail_client_id = isset($body['gmail_client_id']) ? sanitize_text_field((string)$body['gmail_client_id']) : '';
      $gmail_secret = isset($body['gmail_client_secret']) && is_string($body['gmail_client_secret']) ? (string)$body['gmail_client_secret'] : '';

      if ($enabled && $mail_engine === 'smtp'){
        $host_trim = trim((string)$host);
        if ($host_trim === ''){
          return new WP_REST_Response(array('success'=>false,'error'=>'smtp_host_required'),400);
        }
        if ((int)$port <= 0){
          return new WP_REST_Response(array('success'=>false,'error'=>'smtp_port_required'),400);
        }

        $u = strtolower(trim($user));
        $f = strtolower(trim($from_email));
        if ($u === '' || $f === '' || $u !== $f){
          return new WP_REST_Response(array('success'=>false,'error'=>'from_email_must_match_username'),400);
        }

        if ($auth){
          $has_existing = false;
          if (function_exists('dracodesk_smtp_get_password_state')){
            $st = dracodesk_smtp_get_password_state();
            $has_existing = !empty($st['present']);
          }
          if ($password === '' && !$has_existing){
            return new WP_REST_Response(array('success'=>false,'error'=>'smtp_password_required'),400);
          }
        }
      }

      if ($gmail_api_unlocked && $gmail_secret !== '' && function_exists('dracodesk_gmail_api_set_secret')){
        $ok = dracodesk_gmail_api_set_secret($gmail_secret);
        if (!$ok){
          return new WP_REST_Response(array('success'=>false,'error'=>'encrypt_failed'),500);
        }
      }

      if ($enabled && $mail_engine === 'gmail_api'){
        if (trim($gmail_client_id) === ''){
          return new WP_REST_Response(array('success'=>false,'error'=>'gmail_client_id_required'),400);
        }
        if (!is_email($from_email)){
          return new WP_REST_Response(array('success'=>false,'error'=>'gmail_from_email_required'),400);
        }
        $secret_ok = false;
        if (function_exists('dracodesk_gmail_api_secret_state')){
          $gst = dracodesk_gmail_api_secret_state();
          $secret_ok = !empty($gst['present']);
        }
        if (!$secret_ok){
          return new WP_REST_Response(array('success'=>false,'error'=>'gmail_secret_required'),400);
        }
      }

      update_option('dracodesk_smtp_mail_service', $mail_service, false);
      update_option('dracodesk_smtp_mail_engine', $mail_engine, false);
      if ($gmail_api_unlocked){
        update_option('dracodesk_gmail_api_client_id', $gmail_client_id, false);
      }
      update_option('dracodesk_smtp_enabled', $enabled, false);
      update_option('dracodesk_smtp_host', $host, false);
      update_option('dracodesk_smtp_port', $port, false);
      update_option('dracodesk_smtp_user', $user, false);
      update_option('dracodesk_smtp_from_name', $from_name, false);
      update_option('dracodesk_smtp_from_email', $from_email, false);
      update_option('dracodesk_smtp_encryption', $enc, false);
      update_option('dracodesk_smtp_auth', $auth, false);

      if ($password !== ''){
        if (function_exists('dracodesk_smtp_set_password')){
          $ok = dracodesk_smtp_set_password($password);
          if (!$ok){
            return new WP_REST_Response(array('success'=>false,'error'=>'encrypt_failed'),500);
          }
        } else {
          return new WP_REST_Response(array('success'=>false,'error'=>'encrypt_not_available'),500);
        }
      }

      if (function_exists('dracodesk_wp_config_has_enc_key') && dracodesk_wp_config_has_enc_key()){
        $db = get_option('_dracodesk_db_enc_key');
        if (is_string($db) && $db !== ''){
          delete_option('_dracodesk_db_enc_key');
        }
      }

      return new WP_REST_Response(array('success'=>true,'data'=>dracodesk_smtp_get_settings_payload()),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/smtp/encryption-status',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_smtp'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      $has = function_exists('dracodesk_wp_config_has_enc_key') ? (dracodesk_wp_config_has_enc_key() ? 1 : 0) : 0;
      $data = dracodesk_smtp_get_settings_payload();
      if (isset($data['encryption_status']) && is_array($data['encryption_status'])){
        $data['encryption_status']['wp_config_has_key'] = $has;
      }
      return new WP_REST_Response(array('success'=>true,'data'=>$data),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/smtp/test',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_smtp'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }

      $body = $req->get_json_params();
      $body = is_array($body) ? $body : array();
      $to = isset($body['to']) ? sanitize_email((string)$body['to']) : '';
      if ($to === ''){
        $to = (string) get_option('admin_email');
      }
      if (!is_email($to)){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_to'),400);
      }

      if (function_exists('dracodesk_smtp_enable_debug_for_next_mail')){
        dracodesk_smtp_enable_debug_for_next_mail(true);
      }

      $subject = isset($body['subject']) ? sanitize_text_field((string)$body['subject']) : '';
      if ($subject === ''){
        $subject = 'DracoDesk - SMTP Test';
      }

      $message_text = '';
      if (isset($body['message']) && is_string($body['message'])){
        $message_text = trim(wp_kses((string)$body['message'], array()));
      }
      if ($message_text === ''){
        $message_text = 'This is a test email sent from the DracoDesk plugin to verify your email sending settings.';
      }
      $message_html = nl2br(esc_html($message_text));
      $message = '<div style="font-family:Arial,sans-serif;line-height:1.7">'
        .'<div style="color:#333">'.$message_html.'</div>'
        .'<p style="color:#999;font-size:12px;margin-top:16px;margin-bottom:0">'.esc_html(current_time('mysql')).'</p>'
        .'</div>';

      $headers = array('Content-Type: text/html; charset=UTF-8');

      $failed = null;
      $hook = function($wp_error) use (&$failed){
        $failed = $wp_error;
      };
      add_action('wp_mail_failed', $hook, 10, 1);

      $ok = wp_mail($to, $subject, $message, $headers);

      remove_action('wp_mail_failed', $hook, 10);

      $debug = function_exists('dracodesk_smtp_get_debug_log') ? dracodesk_smtp_get_debug_log() : array();
      if (function_exists('dracodesk_smtp_enable_debug_for_next_mail')){
        dracodesk_smtp_enable_debug_for_next_mail(false);
      }

      $report = array(
        'to' => $to,
        'subject' => $subject,
        'ok' => $ok ? 1 : 0,
        'wp_error' => null,
        'debug' => $debug,
      );

      if (is_wp_error($failed)){
        $report['wp_error'] = array(
          'code' => $failed->get_error_code(),
          'message' => $failed->get_error_message(),
          'data' => $failed->get_error_data(),
        );
      }

      if (!$ok){
        return new WP_REST_Response(array('success'=>false,'error'=>'send_failed','report'=>$report),500);
      }

      // A successful manual test proves the line works → clear any stale last-error slot.
      if (function_exists('dracodesk_smtp_clear_last_error')){
        dracodesk_smtp_clear_last_error();
      }

      return new WP_REST_Response(array('success'=>true,'data'=>$report),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/smtp/clear-last-error',array(
    'methods'=>'POST',
    'permission_callback'=>function(){ return dracodesk_has_permission('settings.edit_smtp'); },
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){ if (!dracodesk_rest_check_nonce()){ return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403); } }
      if (function_exists('dracodesk_smtp_clear_last_error')){
        dracodesk_smtp_clear_last_error();
      }
      return new WP_REST_Response(array('success'=>true),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_admin_smtp_settings_rest');
