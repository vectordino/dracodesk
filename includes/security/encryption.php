<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_locate_wp_config_path(){
  $candidates = array(
    ABSPATH . 'wp-config.php',
    dirname(ABSPATH) . '/wp-config.php',
  );
  foreach($candidates as $p){
    if (is_string($p) && $p !== '' && file_exists($p) && is_readable($p)){
      return $p;
    }
  }
  return null;
}

function dracodesk_wp_config_has_enc_key(){
  $path = dracodesk_locate_wp_config_path();
  if (!$path) return false;
  $contents = @file_get_contents($path);
  if (!is_string($contents) || $contents === '') return false;
  return preg_match('/define\s*\(\s*[\"\']DRACODESK_ENC_KEY[\"\']\s*,/i', $contents) ? true : false;
}

function dracodesk_get_encryption_key(){
  if (defined('DRACODESK_ENC_KEY')){
    $k = (string) DRACODESK_ENC_KEY;
    if ($k !== '') return $k;
  }

  $consts = array(
    'AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY',
    'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT',
  );
  $material = '';
  foreach ($consts as $c){
    if (defined($c)){
      $material .= (string) constant($c);
    }
  }
  if ($material !== ''){
    return 'cl_' . hash('sha256', $material);
  }

  $consts = array('DB_NAME', 'DB_USER', 'DB_HOST', 'DB_PASSWORD', 'WP_SITEURL');
  $material = '';
  foreach ($consts as $c){
    if (defined($c)){
      $material .= (string) constant($c);
    }
  }
  return 'cl_' . hash('sha256', $material);
}

function dracodesk_get_encryption_key_source(){
  if (defined('DRACODESK_ENC_KEY') && (string)DRACODESK_ENC_KEY !== ''){
    return 'wp-config';
  }
  return 'salts';
}
