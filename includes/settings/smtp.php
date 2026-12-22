<?php
if (!defined('ABSPATH')) { exit; }
function dracodesk_get_smtp_option($name,$default=null){
  $opt = get_option('dracodesk_smtp_'.$name);
  return $opt!==false ? $opt : $default;
}
function dracodesk_smtp_cipher_algo(){
  return 'aes-256-cbc';
}
function dracodesk_smtp_key_bytes($key){
  $key = (string)$key;
  if ($key === '') return null;
  return hash('sha256', $key, true);
}
function dracodesk_smtp_encrypt_password($plain){
  $plain = (string)$plain;
  if ($plain === '') return false;
  if (!function_exists('openssl_encrypt')) return false;
  if (!function_exists('dracodesk_get_encryption_key')) return false;
  
  try {
    $k = dracodesk_get_encryption_key();
    $kb = dracodesk_smtp_key_bytes($k);
    if (!$kb) return false;
    
    $iv = random_bytes(16);
    $enc = openssl_encrypt($plain, dracodesk_smtp_cipher_algo(), $kb, OPENSSL_RAW_DATA, $iv);
    if ($enc === false) return false;
    
    return base64_encode($iv.$enc);
  } catch (Exception $e) {
    return false;
  }
}
function dracodesk_smtp_decrypt_password($cipher){
  $cipher = (string)$cipher;
  if ($cipher === '') return false;
  if (!function_exists('openssl_decrypt')) return false;
  if (!function_exists('dracodesk_get_encryption_key')) return false;
  
  try {
    $k = dracodesk_get_encryption_key();
    $kb = dracodesk_smtp_key_bytes($k);
    if (!$kb) return false;
    
    $bin = base64_decode($cipher, true);
    if ($bin === false || strlen($bin) < 17) return false;
    
    $iv = substr($bin, 0, 16);
    $ct = substr($bin, 16);
    $plain = openssl_decrypt($ct, dracodesk_smtp_cipher_algo(), $kb, OPENSSL_RAW_DATA, $iv);
    
    return $plain === false ? false : $plain;
  } catch (Exception $e) {
    return false;
  }
}
function dracodesk_smtp_set_password($plain){
  $enc = dracodesk_smtp_encrypt_password($plain);
  if ($enc === false) return false;
  return update_option('dracodesk_smtp_password', $enc, false);
}
function dracodesk_smtp_get_password_state(){
  $cipher = get_option('dracodesk_smtp_password');
  if (!is_string($cipher) || $cipher === ''){
    return array('present'=>false,'needs_reset'=>false);
  }
  $plain = dracodesk_smtp_decrypt_password($cipher);
  if ($plain === false){
    delete_option('dracodesk_smtp_password');
    return array('present'=>false,'needs_reset'=>true);
  }
  return array('present'=>true,'needs_reset'=>false);
}
function dracodesk_get_smtp_password(){
  $cipher = get_option('dracodesk_smtp_password');
  if (!is_string($cipher) || $cipher === '') return null;
  $plain = dracodesk_smtp_decrypt_password($cipher);
  return $plain === false ? null : $plain;
}

$GLOBALS['dracodesk_smtp_debug_enabled'] = false;
$GLOBALS['dracodesk_smtp_debug_log'] = array();
$GLOBALS['dracodesk_smtp_debug_auth_pending'] = 0;
$GLOBALS['dracodesk_smtp_debug_data_mode'] = false;
function dracodesk_smtp_enable_debug_for_next_mail($enabled){
  $GLOBALS['dracodesk_smtp_debug_enabled'] = $enabled ? true : false;
  if ($enabled){
    $GLOBALS['dracodesk_smtp_debug_log'] = array();
    $GLOBALS['dracodesk_smtp_debug_auth_pending'] = 0;
    $GLOBALS['dracodesk_smtp_debug_data_mode'] = false;
  }
}
function dracodesk_smtp_add_debug_line($line){
  if (!isset($GLOBALS['dracodesk_smtp_debug_log']) || !is_array($GLOBALS['dracodesk_smtp_debug_log'])){
    $GLOBALS['dracodesk_smtp_debug_log'] = array();
  }
  $line = is_string($line) ? trim($line) : '';
  if ($line === '') return;
  if (!isset($GLOBALS['dracodesk_smtp_debug_auth_pending'])) { $GLOBALS['dracodesk_smtp_debug_auth_pending'] = 0; }
  if (!isset($GLOBALS['dracodesk_smtp_debug_data_mode'])) { $GLOBALS['dracodesk_smtp_debug_data_mode'] = false; }

  if (preg_match('/^(.*?\bCLIENT\s*->\s*SERVER:\s*)(.*)$/s', $line, $m)){
    $prefix = $m[1];
    $payload = trim($m[2]);
    if ($payload !== '' && $GLOBALS['dracodesk_smtp_debug_auth_pending'] > 0){
      $GLOBALS['dracodesk_smtp_debug_auth_pending']--;
      $line = $prefix . '[credentials redacted]';
    } elseif (preg_match('/^AUTH\s+LOGIN\b/i', $payload)){
      $GLOBALS['dracodesk_smtp_debug_auth_pending'] = 2;
    } elseif (preg_match('/^AUTH\s+(?:PLAIN|CRAM-MD5)\b/i', $payload)){
      $line = $prefix . 'AUTH [credentials redacted]';
    } elseif (preg_match('/^(?:XOAUTH2|OAUTHBEARER)\b/i', $payload)){
      $line = $prefix . '[credentials redacted]';
    } elseif (preg_match('/^[A-Za-z0-9+\/]{24,}={0,2}$/', $payload)){
      $line = $prefix . '[credentials redacted]';
    } elseif (preg_match('/^DATA\b/i', $payload)){
      $GLOBALS['dracodesk_smtp_debug_data_mode'] = true;
    } elseif ($GLOBALS['dracodesk_smtp_debug_data_mode'] && $payload !== '.'){
      $line = $prefix . '[message content redacted]';
    }
  } elseif ($GLOBALS['dracodesk_smtp_debug_data_mode'] && preg_match('/\bSERVER\s*->\s*CLIENT:\s*[25]\d{2}\b/', $line)){
    $GLOBALS['dracodesk_smtp_debug_data_mode'] = false;
  }

  $GLOBALS['dracodesk_smtp_debug_log'][] = $line;
  if (count($GLOBALS['dracodesk_smtp_debug_log']) > 400){
    $GLOBALS['dracodesk_smtp_debug_log'] = array_slice($GLOBALS['dracodesk_smtp_debug_log'], -400);
  }
}
function dracodesk_smtp_get_debug_log(){
  $log = isset($GLOBALS['dracodesk_smtp_debug_log']) && is_array($GLOBALS['dracodesk_smtp_debug_log']) ? $GLOBALS['dracodesk_smtp_debug_log'] : array();
  return array_values($log);
}

function dracodesk_smtp_enabled(){
  return (int) dracodesk_get_smtp_option('enabled', 0) ? 1 : 0;
}

function dracodesk_smtp_active_engine(){
  $engine = (string) dracodesk_get_smtp_option('mail_engine', 'smtp');
  if ($engine !== 'gmail_api'){ return 'smtp'; }
  // Gmail API is a Pro engine. While no provider serves `gmail_api`, the stored
  // value is reported as SMTP so the free mailer never routes through a closed
  // door (the engine itself does not exist in the free package any more).
  if (function_exists('dracodesk_gmail_api_module_enabled')
    && !dracodesk_gmail_api_module_enabled()){
    return 'smtp';
  }
  return 'gmail_api';
}

function dracodesk_smtp_engine_is_smtp(){
  return dracodesk_smtp_active_engine() === 'smtp';
}

function dracodesk_smtp_get_from_email($fallback=''){
  $from_email = (string) dracodesk_get_smtp_option('from_email', '');
  $from_email = trim($from_email);
  if ($from_email !== '' && function_exists('is_email') && is_email($from_email)){
    return $from_email;
  }
  $user = (string) dracodesk_get_smtp_option('user', '');
  $user = trim($user);
  if ($user !== '' && function_exists('is_email') && is_email($user)){
    return $user;
  }
  $admin = (string) get_option('admin_email');
  $admin = trim($admin);
  if ($admin !== '' && function_exists('is_email') && is_email($admin)){
    return $admin;
  }
  $fallback = (string) $fallback;
  $fallback = trim($fallback);
  if ($fallback !== '' && function_exists('is_email') && is_email($fallback)){
    return $fallback;
  }
  return '';
}

function dracodesk_smtp_get_from_name($fallback=''){
  $from_name = (string) dracodesk_get_smtp_option('from_name', 'DracoDesk');
  $from_name = trim($from_name);
  if ($from_name !== '') return $from_name;
  $fallback = (string) $fallback;
  $fallback = trim($fallback);
  return $fallback !== '' ? $fallback : 'DracoDesk';
}

function dracodesk_phpmailer_init($phpmailer){
  $enabled = dracodesk_smtp_enabled();
  if (!$enabled){ return; }
  if (!dracodesk_smtp_engine_is_smtp()){ return; }
  $mail_service = (string) dracodesk_get_smtp_option('mail_service', 'custom');
  $host = dracodesk_get_smtp_option('host');
  $port = (int) dracodesk_get_smtp_option('port',0);
  $user = dracodesk_get_smtp_option('user');
  $from_name = dracodesk_get_smtp_option('from_name','DracoDesk');
  $enc = dracodesk_get_smtp_option('encryption','tls');
  $force_auth = false;

  if ($mail_service === 'gmail'){
    $host = 'smtp.gmail.com';
    $port = 587;
    $enc = 'tls';
    $force_auth = true;
  } elseif ($mail_service === 'outlook'){
    $host = 'smtp.office365.com';
    $port = 587;
    $enc = 'tls';
    $force_auth = true;
  }

  $auth = $force_auth ? 1 : ((int) dracodesk_get_smtp_option('auth', 1) ? 1 : 0);
  $pass = $auth ? dracodesk_get_smtp_password() : null;
  if (!$host || !$port){ return; }
  if ($auth && (!$user || !$pass)){
    return;
  }
  $phpmailer->isSMTP();
  $phpmailer->Host = $host;
  $phpmailer->Port = $port;
  $phpmailer->SMTPAuth = $auth ? true : false;
  if ($auth){
    $phpmailer->Username = $user;
    $phpmailer->Password = $pass;
  }
  if ($enc==='ssl'){ $phpmailer->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS; }
  elseif ($enc==='tls'){ $phpmailer->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS; }
  else { $phpmailer->SMTPSecure = false; }
  $from = dracodesk_smtp_get_from_email($phpmailer->From);
  $name = dracodesk_smtp_get_from_name($phpmailer->FromName);
  if ($from !== ''){
    $phpmailer->From = $from;
    $phpmailer->FromName = $name;
    $phpmailer->Sender = $from;
    $phpmailer->setFrom($from, $name, false);
  }

  if (!empty($GLOBALS['dracodesk_smtp_debug_enabled'])){
    $phpmailer->SMTPDebug = 2;
    $phpmailer->Debugoutput = function($str, $level){
      dracodesk_smtp_add_debug_line('['.(string)$level.'] '.(string)$str);
    };
  }
}

add_action('phpmailer_init','dracodesk_phpmailer_init');

add_filter('wp_mail_from', function($from){
  if (!function_exists('dracodesk_smtp_enabled') || !dracodesk_smtp_enabled()) return $from;
  if (function_exists('dracodesk_smtp_engine_is_smtp') && !dracodesk_smtp_engine_is_smtp()) return $from;
  $resolved = dracodesk_smtp_get_from_email($from);
  return $resolved !== '' ? $resolved : $from;
}, 9999, 1);

add_filter('wp_mail_from_name', function($name){
  if (!function_exists('dracodesk_smtp_enabled') || !dracodesk_smtp_enabled()) return $name;
  if (function_exists('dracodesk_smtp_engine_is_smtp') && !dracodesk_smtp_engine_is_smtp()) return $name;
  return dracodesk_smtp_get_from_name($name);
}, 9999, 1);

// ── Last outbound-mail failure (single slot, no log table) ──────────────
// Stores ONLY the last wp_mail_failed error (code + short message + time +
// counter). No recipient address is stored, so no customer PII accumulates.
// Single option, autoload=false, <1KB → no cleanup / cron needed.
function dracodesk_smtp_last_error_option(){
  return 'dracodesk_smtp_last_error';
}

function dracodesk_smtp_get_last_error(){
  $raw = get_option(dracodesk_smtp_last_error_option(), null);
  if (!is_array($raw)) return null;
  if (empty($raw['time']) || empty($raw['message'])) return null;
  return array(
    'time'    => (int) $raw['time'],
    'code'    => isset($raw['code']) ? (string) $raw['code'] : '',
    'message' => (string) $raw['message'],
    'count'   => isset($raw['count']) ? max(1, (int) $raw['count']) : 1,
  );
}

function dracodesk_smtp_clear_last_error(){
  delete_option(dracodesk_smtp_last_error_option());
}

function dracodesk_smtp_record_last_error($wp_error){
  if (!is_wp_error($wp_error)) return;
  // When the plugin's sending is off there is no plugin transport to report on:
  // a failure belongs to WordPress's own mail path. Stay out of it so disabling
  // SMTP really behaves as if the subsystem were not installed.
  if (!dracodesk_smtp_enabled()) return;
  $code = (string) $wp_error->get_error_code();
  $msg = (string) $wp_error->get_error_message();
  // Keep the message short and free of HTML / credentials.
  $msg = trim(wp_strip_all_tags($msg));
  if (function_exists('mb_substr')) $msg = mb_substr($msg, 0, 500);
  else $msg = substr($msg, 0, 500);
  if ($msg === '') $msg = 'Unknown mail error.';
  $prev = dracodesk_smtp_get_last_error();
  $count = $prev && isset($prev['count']) ? ((int) $prev['count'] + 1) : 1;
  // Overwrite: one slot only, never a growing list.
  update_option(dracodesk_smtp_last_error_option(), array(
    'time'    => time(),
    'code'    => sanitize_key($code) !== '' ? sanitize_key($code) : 'mail_failed',
    'message' => $msg,
    'count'   => $count,
  ), false);
}
add_action('wp_mail_failed', 'dracodesk_smtp_record_last_error', 10, 1);
