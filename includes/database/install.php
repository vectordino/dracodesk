<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_add_loyalty_new_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'loyalty_transactions';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));

  if (!$table_exists) return;

  $columns = array(
    'ref_type' => "ALTER TABLE %i ADD COLUMN ref_type VARCHAR(32) NULL",
    'ref_id' => "ALTER TABLE %i ADD COLUMN ref_id BIGINT(20) UNSIGNED NULL",
    'ref_key' => "ALTER TABLE %i ADD COLUMN ref_key VARCHAR(191) NULL",
    'meta' => "ALTER TABLE %i ADD COLUMN meta LONGTEXT NULL",
  );

  foreach($columns as $col => $alter_sql){
    $col_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
      DB_NAME,
      $table,
      $col
    ));
    if (!$col_exists){
      $wpdb->query($wpdb->prepare($alter_sql, $table)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $alter_sql is chosen from a fixed internal whitelist of ALTER statements; only the %i table identifier is substituted.
    }
  }

  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'uniq_ref_key'
  ));
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD UNIQUE KEY uniq_ref_key (ref_key)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_loyalty_points_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'loyalty_points';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $columns = array(
    'total_earned' => "ALTER TABLE %i ADD COLUMN total_earned BIGINT(20) NOT NULL DEFAULT 0",
    'total_redeemed' => "ALTER TABLE %i ADD COLUMN total_redeemed BIGINT(20) NOT NULL DEFAULT 0",
  );

  foreach($columns as $col => $alter_sql){
    $col_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
      DB_NAME,
      $table,
      $col
    ));
    if (!$col_exists){
      $wpdb->query($wpdb->prepare($alter_sql, $table)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $alter_sql is chosen from a fixed internal whitelist of ALTER statements; only the %i table identifier is substituted.
    }
  }
}

function dracodesk_add_loyalty_coupon_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'loyalty_transactions';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $columns = array(
    'coupon_code' => "ALTER TABLE %i ADD COLUMN coupon_code VARCHAR(64) NULL",
    'coupon_value' => "ALTER TABLE %i ADD COLUMN coupon_value DECIMAL(10,2) NULL",
    'coupon_is_used' => "ALTER TABLE %i ADD COLUMN coupon_is_used TINYINT(1) NOT NULL DEFAULT 0",
    'coupon_used_order_id' => "ALTER TABLE %i ADD COLUMN coupon_used_order_id BIGINT(20) UNSIGNED NULL",
    'coupon_used_at' => "ALTER TABLE %i ADD COLUMN coupon_used_at DATETIME NULL",
    'coupon_expires_at' => "ALTER TABLE %i ADD COLUMN coupon_expires_at DATETIME NULL",
  );

  foreach($columns as $col => $alter_sql){
    $col_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
      DB_NAME,
      $table,
      $col
    ));
    if (!$col_exists){
      $wpdb->query($wpdb->prepare($alter_sql, $table)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $alter_sql is chosen from a fixed internal whitelist of ALTER statements; only the %i table identifier is substituted.
    }
  }

  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'uniq_loyalty_coupon_code'
  ));
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD UNIQUE KEY uniq_loyalty_coupon_code (coupon_code)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }

  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_loyalty_coupon_customer'
  ));
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_loyalty_coupon_customer (customer_id, coupon_is_used)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}
function dracodesk_table_prefix(){
  global $wpdb;
  return $wpdb->prefix.'dracodesk_';
}
/**
 * Build the full array of CREATE TABLE SQL statements (all 28 tables).
 * Centralised so that essential vs background splits can reuse the same source.
 *
 * @return array{sql:array<int,string>,names:array<int,string>}
 */
function dracodesk_build_all_table_sql(){
  global $wpdb;
  $charset=$wpdb->get_charset_collate();
  $p=dracodesk_table_prefix();
  $sql=[];
  $sql[]="CREATE TABLE {$p}customers (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  name VARCHAR(191) NULL,\n"
    ."  email VARCHAR(191) NULL,\n"
    ."  phone VARCHAR(32) NULL,\n"
    ."  registration_ip VARCHAR(64) NULL,\n"
    ."  password_hash VARCHAR(255) NULL,\n"
    ."  wp_user_id BIGINT(20) UNSIGNED NULL,\n"
    ."  google_id VARCHAR(191) NULL,\n"
    ."  status VARCHAR(32) NOT NULL DEFAULT 'active',\n"
    ."  registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  language VARCHAR(5) NOT NULL DEFAULT 'ar',\n"
    ."  deletion_requested_at DATETIME NULL DEFAULT NULL,\n"
    ."  deletion_scheduled_at DATETIME NULL DEFAULT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_email (email),\n"
    ."  UNIQUE KEY uniq_phone (phone),\n"
    ."  UNIQUE KEY uniq_google_id (google_id),\n"
    ."  KEY idx_wp_user_id (wp_user_id),\n"
    ."  KEY idx_registered_at (registered_at),\n"
    ."  KEY idx_deletion_scheduled (deletion_scheduled_at)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}sessions (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  token VARCHAR(64) NOT NULL,\n"
    ."  remember TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  expires_at DATETIME NOT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_expires (expires_at),\n"
    ."  KEY idx_created (created_at),\n"
    ."  UNIQUE KEY uniq_token (token)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}messages (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  sender VARCHAR(16) NOT NULL,\n"
    ."  body TEXT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_customer_id (customer_id, id),\n"
    ."  KEY idx_created (created_at)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}message_attachments (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  message_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  attachment_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_message (message_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}coupons (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  code VARCHAR(64) NOT NULL,\n"
    ."  description VARCHAR(255) NOT NULL DEFAULT '',\n"
    ."  type VARCHAR(16) NOT NULL,\n"
    ."  value DECIMAL(10,2) NOT NULL,\n"
    ."  usage_mode VARCHAR(16) NOT NULL DEFAULT 'single',\n"
    ."  min_amount DECIMAL(10,2) NOT NULL DEFAULT 0,\n"
    ."  max_uses INT NULL,\n"
    ."  requires_login TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  starts_at DATETIME NULL,\n"
    ."  expires_at DATETIME NULL,\n"
    ."  status VARCHAR(16) NOT NULL DEFAULT 'active',\n"
    ."  status_reason VARCHAR(32) NOT NULL DEFAULT '',\n"
    ."  uses INT NOT NULL DEFAULT 0,\n"
    ."  customer_id BIGINT(20) UNSIGNED NULL,\n"
    ."  free_shipping TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  categories_restricted TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  allowed_categories TEXT NULL,\n"
    ."  excluded_categories TEXT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_code (code)\n"
    .") $charset;";

  $sql[]="CREATE TABLE {$p}coupon_customers (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  coupon_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_coupon_customer (coupon_id,customer_id),\n"
    ."  KEY idx_coupon (coupon_id),\n"
    ."  KEY idx_customer (customer_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}coupon_redemptions (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  coupon_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  customer_id BIGINT(20) UNSIGNED NULL,\n"
    ."  customer_email VARCHAR(190) NULL,\n"
    ."  order_id BIGINT(20) UNSIGNED NULL,\n"
    ."  used_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_coupon (coupon_id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_customer_email (customer_email),\n"
    ."  KEY idx_order (order_id),\n"
    ."  KEY idx_coupon_customer (coupon_id, customer_id),\n"
    ."  KEY idx_coupon_email (coupon_id, customer_email)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}loyalty_points (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  balance BIGINT(20) NOT NULL DEFAULT 0,\n"
    ."  total_earned BIGINT(20) NOT NULL DEFAULT 0,\n"
    ."  total_redeemed BIGINT(20) NOT NULL DEFAULT 0,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_customer (customer_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}loyalty_transactions (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  points BIGINT(20) NOT NULL,\n"
    ."  type VARCHAR(16) NOT NULL,\n"
    ."  note VARCHAR(255) NULL,\n"
    ."  ref_type VARCHAR(32) NULL,\n"
    ."  ref_id BIGINT(20) UNSIGNED NULL,\n"
    ."  ref_key VARCHAR(191) NULL,\n"
    ."  meta LONGTEXT NULL,\n"
    ."  coupon_code VARCHAR(64) NULL,\n"
    ."  coupon_value DECIMAL(10,2) NULL,\n"
    ."  coupon_is_used TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  coupon_used_order_id BIGINT(20) UNSIGNED NULL,\n"
    ."  coupon_used_at DATETIME NULL,\n"
    ."  coupon_expires_at DATETIME NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
."  PRIMARY KEY  (id),\n"
     ."  KEY idx_customer (customer_id),\n"
     ."  UNIQUE KEY uniq_ref_key (ref_key),\n"
     ."  UNIQUE KEY uniq_loyalty_coupon_code (coupon_code),\n"
     ."  KEY idx_loyalty_coupon_customer (customer_id, coupon_is_used),\n"
     ."  KEY idx_created_type (created_at, type)\n"
     .") $charset;";
  $sql[]="CREATE TABLE {$p}favorites (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  item_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  UNIQUE KEY uniq_item (customer_id,item_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}settings (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  name VARCHAR(128) NOT NULL,\n"
    ."  value LONGTEXT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_name (name)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}options (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  name VARCHAR(128) NOT NULL,\n"
    ."  value LONGTEXT NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_name (name)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}support_logs (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  sender_name VARCHAR(191) NULL,\n"
    ."  customer_id BIGINT(20) UNSIGNED NULL,\n"
    ."  email VARCHAR(191) NULL,\n"
    ."  ip VARCHAR(64) NULL,\n"
    ."  subject VARCHAR(191) NULL,\n"
    ."  message LONGTEXT NULL,\n"
    ."  is_read TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  read_at DATETIME NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer_created (customer_id, created_at),\n"
    ."  KEY idx_created (created_at),\n"
    ."  KEY idx_is_read (is_read)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}banned_customers (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  type VARCHAR(16) NOT NULL DEFAULT 'manual',\n"
    ."  reason VARCHAR(255) NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  expires_at DATETIME NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_customer (customer_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}banned_ips (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  ip VARCHAR(64) NOT NULL,\n"
    ."  type VARCHAR(16) NOT NULL DEFAULT 'auto',\n"
    ."  scope VARCHAR(16) NOT NULL DEFAULT 'auth_only',\n"
    ."  reason VARCHAR(255) NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  expires_at DATETIME NULL,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_ip (ip),\n"
    ."  KEY idx_type_expires (type, expires_at),\n"
    ."  KEY idx_scope_type_expires (scope, type, expires_at)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}license_domains (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  license_key VARCHAR(191) NOT NULL,\n"
    ."  domain VARCHAR(191) NOT NULL,\n"
    ."  status VARCHAR(16) NOT NULL,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_license_domain (license_key,domain)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}customer_notes (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  user_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  note TEXT NOT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_user (user_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}password_reset_codes (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NULL,\n"
    ."  email VARCHAR(191) NOT NULL,\n"
    ."  code_hash VARCHAR(255) NOT NULL,\n"
    ."  code_type VARCHAR(16) NOT NULL DEFAULT 'numeric',\n"
    ."  code_length TINYINT(3) UNSIGNED NOT NULL DEFAULT 6,\n"
    ."  attempts INT NOT NULL DEFAULT 0,\n"
    ."  request_ip VARCHAR(64) NULL,\n"
    ."  reset_token_hash VARCHAR(255) NULL,\n"
    ."  verified_at DATETIME NULL,\n"
    ."  expires_at DATETIME NOT NULL,\n"
    ."  consumed_at DATETIME NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_email_expires (email, expires_at),\n"
    ."  KEY idx_customer (customer_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}template_customizations (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  template_id VARCHAR(128) NOT NULL,\n"
    ."  customization_scope VARCHAR(64) NOT NULL DEFAULT 'full',\n"
    ."  data LONGTEXT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_template_id (template_id)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}tickets (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  title VARCHAR(255) NOT NULL,\n"
    ."  category VARCHAR(64) NOT NULL DEFAULT 'general',\n"
    ."  status VARCHAR(32) NOT NULL DEFAULT 'open',\n"
    ."  admin_last_seen_at DATETIME NULL,\n"
    ."  customer_last_seen_at DATETIME NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_status (status),\n"
    ."  KEY idx_customer_status (customer_id, status),\n"
    ."  KEY idx_created (created_at),\n"
    ."  KEY idx_status_created (status, created_at)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}ticket_messages (
"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  ticket_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  sender_type VARCHAR(16) NOT NULL,\n"
    ."  sender_id BIGINT(20) UNSIGNED NOT NULL DEFAULT 0,\n"
    ."  sender_name VARCHAR(191) NULL,\n"
    ."  body TEXT NULL,\n"
    ."  attachments TEXT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_ticket (ticket_id),\n"
    ."  KEY idx_ticket_created (ticket_id, created_at),\n"
    ."  KEY idx_ticket_sender_created (ticket_id, sender_type, created_at)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}staff_roles (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  name VARCHAR(100) NOT NULL,\n"
    ."  description TEXT NULL,\n"
    ."  permissions LONGTEXT NOT NULL,\n"
    ."  is_system TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_name (name)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}staff_assignments (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  wp_user_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  role_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  created_by BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_user (wp_user_id),\n"
    ."  KEY idx_role (role_id),\n"
    ."  KEY idx_created_by (created_by)\n"
    .") $charset;";
  $sql[]="CREATE TABLE {$p}staff_audit (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  staff_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  action VARCHAR(50) NOT NULL,\n"
    ."  target_type VARCHAR(50) NULL,\n"
    ."  target_id BIGINT(20) UNSIGNED NULL,\n"
    ."  details LONGTEXT NULL,\n"
    ."  ip_address VARCHAR(45) NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_staff (staff_id),\n"
    ."  KEY idx_action (action),\n"
    ."  KEY idx_target (target_type, target_id),\n"
    ."  KEY idx_created_at (created_at)\n"
    .") $charset;";
  // Smart Work-Shift System: Shifts table
  $sql[]="CREATE TABLE {$p}staff_shifts (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  user_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  started_at DATETIME NOT NULL,\n"
    ."  ended_at DATETIME NULL,\n"
    ."  break_started_at DATETIME NULL,\n"
    ."  break_ended_at DATETIME NULL,\n"
    ."  total_break_seconds INT UNSIGNED NOT NULL DEFAULT 0,\n"
    ."  total_work_seconds INT UNSIGNED NOT NULL DEFAULT 0,\n"
    ."  status VARCHAR(20) NOT NULL DEFAULT 'active',\n"
    ."  last_activity_at DATETIME NOT NULL,\n"
    ."  auto_closed TINYINT(1) NOT NULL DEFAULT 0,\n"
    ."  auto_close_note VARCHAR(255) NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_user_status (user_id, status),\n"
    ."  KEY idx_user_started (user_id, started_at),\n"
    ."  KEY idx_status_started (status, started_at),\n"
    ."  KEY idx_last_activity (last_activity_at)\n"
    .") $charset;";
  // Smart Work-Shift System: Activity logs table
  $sql[]="CREATE TABLE {$p}staff_activity_logs (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  user_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  shift_id BIGINT(20) UNSIGNED NULL,\n"
    ."  action_type VARCHAR(50) NOT NULL,\n"
    ."  entity_type VARCHAR(50) NULL,\n"
    ."  entity_id BIGINT(20) UNSIGNED NULL,\n"
    ."  description VARCHAR(255) NULL,\n"
    ."  metadata LONGTEXT NULL,\n"
    ."  ip_address VARCHAR(45) NULL,\n"
    ."  user_agent VARCHAR(255) NULL,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  KEY idx_user_created (user_id, created_at),\n"
    ."  KEY idx_shift (shift_id),\n"
    ."  KEY idx_action_type (action_type),\n"
    ."  KEY idx_entity (entity_type, entity_id),\n"
    ."  KEY idx_created_at (created_at)\n"
    .") $charset;";
  // Orders table for syncing WooCommerce orders
  $sql[]="CREATE TABLE {$p}orders (\n"
    ."  id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,\n"
    ."  woo_order_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  customer_id BIGINT(20) UNSIGNED NOT NULL,\n"
    ."  total DECIMAL(10,2) NOT NULL DEFAULT 0,\n"
    ."  status VARCHAR(32) NOT NULL DEFAULT 'pending',\n"
    ."  order_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n"
    ."  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n"
    ."  PRIMARY KEY  (id),\n"
    ."  UNIQUE KEY uniq_woo_order (woo_order_id),\n"
    ."  KEY idx_customer (customer_id),\n"
    ."  KEY idx_status (status),\n"
    ."  KEY idx_customer_status (customer_id, status),\n"
    ."  KEY idx_order_date (order_date)\n"
    .") $charset;";

  // Map each SQL statement to its base table name (for split logic).
  // NOTE: message_reads is created separately via dracodesk_create_message_reads_table()
  // (not via a $sql[] entry here), so it is intentionally excluded from $names.
  $names = array(
    'customers','sessions','messages','message_attachments','coupons',
    'coupon_customers','coupon_redemptions','loyalty_points','loyalty_transactions',
    'favorites','settings','options','support_logs','banned_customers','banned_ips',
    'license_domains','customer_notes','password_reset_codes','template_customizations',
    'tickets','ticket_messages','staff_roles','staff_assignments','staff_audit',
    'staff_shifts','staff_activity_logs','orders',
  );
  return array('sql' => $sql, 'names' => $names);
}

/**
 * Essential tables that must exist immediately after activation to prevent
 * the plugin from crashing on every admin/REST request. These are queried on
 * (nearly) every request: settings/options loading, staff permissions checks,
 * security ban checks and core customer identity.
 *
 * Keep this list small (7 tables) so the synchronous activation stays fast.
 */
function dracodesk_essential_table_names(){
  return array(
    'customers',
    'settings',
    'options',
    'sessions',
    'staff_roles',
    'staff_assignments',
    'banned_ips',
  );
}

/**
 * Run dbDelta() only for the essential tables (instant activation step).
 * Also runs the migrations strictly required by essential tables (wp_user_id
 * and google_id columns on customers) so auth never breaks during the window.
 */
function dracodesk_install_db_essential(){
  global $wpdb;
  require_once ABSPATH.'wp-admin/includes/upgrade.php';
  $built = dracodesk_build_all_table_sql();
  $sql = $built['sql'];
  $names = $built['names'];
  $essential = dracodesk_essential_table_names();
  foreach ($names as $i => $name){
    if (in_array($name, $essential, true) && isset($sql[$i])){
      dbDelta($sql[$i]);
    }
  }
  // Essential columns for the customers table (auth safety window).
  dracodesk_add_wp_user_id_column();
  dracodesk_add_google_id_column();
  dracodesk_add_customer_registration_ip_column();
  dracodesk_add_account_deletion_columns();
}

/**
 * Run dbDelta() for the remaining (background) tables plus all migrations.
 * Safe to run repeatedly (dbDelta is idempotent; migrations guard existence).
 */
function dracodesk_install_db_background(){
  global $wpdb;
  require_once ABSPATH.'wp-admin/includes/upgrade.php';
  $built = dracodesk_build_all_table_sql();
  $sql = $built['sql'];
  // Re-run all (idempotent) to repair any partial state, then create the rest.
  foreach ($sql as $q){ dbDelta($q); }

  // Add composite indexes for performance optimization
  dracodesk_add_coupon_redemptions_indexes();
  dracodesk_add_coupons_indexes();
  dracodesk_add_coupon_redemptions_used_at_index();
  dracodesk_add_performance_indexes();

  // Add new columns for existing installations
  dracodesk_add_coupon_new_columns();
  dracodesk_add_coupons_status_reason_column();
  dracodesk_add_loyalty_new_columns();
  dracodesk_add_loyalty_points_columns();
  dracodesk_add_loyalty_coupon_columns();
  dracodesk_add_customer_registration_ip_column();
  dracodesk_add_support_logs_sender_name_column();
  dracodesk_add_support_logs_read_columns();
  dracodesk_add_banned_ips_scope_column();
  dracodesk_add_banned_ips_indexes();
  dracodesk_add_ticket_seen_columns();
  dracodesk_add_ticket_messages_attachments_column();
  dracodesk_add_banned_customers_type_column();
  dracodesk_add_ticket_assigned_to_column();
  dracodesk_add_ticket_return_columns();
  dracodesk_add_staff_shifts_tables();
  dracodesk_add_chat_conversation_assignment_columns();
  dracodesk_create_message_reads_table();
  dracodesk_add_google_id_column();
  dracodesk_remove_loyalty_sync_unique_constraint();
  dracodesk_add_account_deletion_columns();
}

/**
 * Backwards-compatible full installer. Runs the complete (essential + background)
 * setup synchronously. Kept for third-party callers, tests, and as a safety net.
 * New activation flow should prefer dracodesk_install_db_essential() plus the
 * background scheduler instead.
 */
function dracodesk_install_db(){
  dracodesk_install_db_essential();
  dracodesk_install_db_background();
}

/**
 * Check whether a specific DracoDesk table exists in the current database.
 *
 * @param string $table Base table name without prefix (e.g. 'customers')
 * @return bool
 */
function dracodesk_table_exists($table){
  global $wpdb;
  $table = preg_replace('/[^a-zA-Z0-9_]/', '', (string) $table);
  if ($table === '') { return false; }
  $full = dracodesk_table_prefix() . $table;
  $found = $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $full));
  return ($found === $full);
}

/**
 * Check whether the full database setup has completed (background tables present).
 * Verifies a small representative subset of background tables rather than all 28
 * for performance. Caches result in a static to avoid repeated SHOW TABLES calls
 * within the same request.
 *
 * @return bool
 */
function dracodesk_db_setup_complete(){
  static $cache = null;
  if ($cache !== null){ return $cache; }
  // Fast path: the completion flag is the source of truth once set.
  $flag = get_option('dracodesk_db_setup_complete', null);
  if ($flag === 'yes'){
    $cache = true;
    return true;
  }
  // Verify representative background tables actually exist (defensive: in case the
  // flag was set but a later migration failed, or flag was deleted manually).
  // لا نُدرج جداول الموظفين: النظام موقوف ولا يجب أن يحجب الجاهزية.
  $checks = function_exists('dracodesk_setup_required_tables')
    ? dracodesk_setup_required_tables()
    : array('loyalty_transactions','tickets','coupons','orders');
  $complete = true;
  foreach ($checks as $t){
    if (!dracodesk_table_exists($t)){
      $complete = false;
      break;
    }
  }
  if ($complete && $flag === null){
    // Tables exist but flag missing (e.g. upgraded from pre-split version): set it.
    update_option('dracodesk_db_setup_complete','yes');
  }
  $cache = $complete;
  return $complete;
}

/**
 * Add composite indexes to coupon_redemptions table for performance
 * This is safe to run multiple times (checks if index exists first)
 */
function dracodesk_add_coupon_redemptions_indexes(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'coupon_redemptions';
  
  // Check if table exists
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  
  if (!$table_exists) return;
  
  // Add composite index for coupon_id + customer_id
  $index_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_coupon_customer'
  ));
  
  if (!$index_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_coupon_customer (coupon_id, customer_id)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add composite index for coupon_id + customer_email
  $index_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_coupon_email'
  ));
  
  if (!$index_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_coupon_email (coupon_id, customer_email)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Add indexes to coupons table for performance (status, expires_at, customer_id).
 * Safe to run multiple times (checks if each index exists first).
 */
function dracodesk_add_coupons_indexes(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'coupons';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $indexes = array(
    'idx_status'      => 'ALTER TABLE %i ADD KEY idx_status (status)',
    'idx_expires_at'  => 'ALTER TABLE %i ADD KEY idx_expires_at (expires_at)',
    'idx_customer_id' => 'ALTER TABLE %i ADD KEY idx_customer_id (customer_id)',
  );
  foreach ($indexes as $name => $sql){
    $index_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
      DB_NAME,
      $table,
      $name
    ));
    if (!$index_exists){
      $wpdb->query($wpdb->prepare($sql, $table)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $sql is chosen from a fixed internal whitelist of ALTER statements; only the %i table identifier is substituted.
    }
  }
}

/**
 * Add index on coupon_redemptions.used_at for period-based statistics queries.
 * Safe to run multiple times (checks if index exists first).
 */
function dracodesk_add_coupon_redemptions_used_at_index(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'coupon_redemptions';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $index_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_used_at'
  ));
  if (!$index_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_used_at (used_at)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Does a DracoDesk table have a given column?
 *
 * Some endpoints used to run two `information_schema` queries on every request
 * to stay compatible with pre-migration installs. The answer only changes when
 * the plugin DB version changes, so it is cached in an autoloaded option.
 *
 * @param string $table  Full table name (with prefix).
 * @param string $column Column name.
 * @return bool
 */
function dracodesk_table_has_column($table, $column){
  static $cache = null;
  $version = defined('DRACODESK_DB_VERSION') ? (string) DRACODESK_DB_VERSION : '';
  if (!is_array($cache)){
    $cached = get_option('dracodesk_table_columns');
    if (is_array($cached) && isset($cached['v'], $cached['columns']) && is_array($cached['columns']) && (string) $cached['v'] === $version){
      $cache = $cached['columns'];
    } else {
      $cache = array();
      update_option('dracodesk_table_columns', array('v' => $version, 'columns' => $cache), true);
    }
  }
  $key = $table . '::' . $column;
  if (array_key_exists($key, $cache)){ return (bool) $cache[$key]; }
  global $wpdb;
  $exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    $column
  )) ? true : false;
  $cache[$key] = $exists;
  update_option('dracodesk_table_columns', array('v' => $version, 'columns' => $cache), true);
  return $exists;
}

/**
 * Add the reporting indexes used by the admin screens.
 *
 * Runs once per DB version (the upgrade routine schedules it). Every index is
 * guarded by information_schema, so repeated runs are a cheap no-op and old
 * installs that are missing a table/column are skipped instead of erroring.
 */
function dracodesk_add_performance_indexes(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $definitions = array(
    array($p . 'customers', 'idx_registered_at', 'registered_at'),
    array($p . 'sessions', 'idx_created', 'created_at'),
    array($p . 'messages', 'idx_created', 'created_at'),
    array($p . 'messages', 'idx_customer_id', 'customer_id, id'),
    array($p . 'loyalty_transactions', 'idx_created_type', 'created_at, type'),
    array($p . 'support_logs', 'idx_customer_created', 'customer_id, created_at'),
    array($p . 'support_logs', 'idx_created', 'created_at'),
    array($p . 'support_logs', 'idx_is_read', 'is_read'),
    array($p . 'tickets', 'idx_created', 'created_at'),
    array($p . 'tickets', 'idx_status_created', 'status, created_at'),
    array($p . 'ticket_messages', 'idx_ticket_sender_created', 'ticket_id, sender_type, created_at'),
  );
  // tickets.assigned_to is added by its own column migration; index it only
  // once that column is present.
  $has_assigned = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $p . 'tickets',
    'assigned_to'
  ));
  if ($has_assigned){
    $definitions[] = array($p . 'tickets', 'idx_assigned', 'assigned_to');
  }

  foreach ($definitions as $definition){
    $table   = $definition[0];
    $index   = $definition[1];
    $columns = $definition[2];
    $table_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
      DB_NAME,
      $table
    ));
    if (!$table_exists){ continue; }
    $index_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
      DB_NAME,
      $table,
      $index
    ));
    if ($index_exists){ continue; }
    // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery.SchemaChange, PluginCheck.Security.DirectDB.UnescapedDBParameter -- Index name and column list come from the fixed whitelist above; only the table identifier is passed to prepare().
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY " . $index . " (" . $columns . ")", $table));
  }
}

/**
 * Add new columns to coupons table for existing installations
 * This is safe to run multiple times (checks if column exists first)
 */
function dracodesk_add_coupon_new_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'coupons';
  
  // Check if table exists
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  
  if (!$table_exists) return;
  
  // Check and add free_shipping column
  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'free_shipping'
  ));
  
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN free_shipping TINYINT(1) NOT NULL DEFAULT 0 AFTER customer_id", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Check and add categories_restricted column
  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'categories_restricted'
  ));
  
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN categories_restricted TINYINT(1) NOT NULL DEFAULT 0 AFTER free_shipping", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Check and add allowed_categories column
  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'allowed_categories'
  ));
  
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN allowed_categories TEXT NULL AFTER categories_restricted", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Check and add excluded_categories column
  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'excluded_categories'
  ));
  
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN excluded_categories TEXT NULL AFTER allowed_categories", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Add the status_reason column.
 *
 * Why a migration and not only the CREATE TABLE: an existing {prefix}coupons
 * table may predate this column, and the guard reads it on every status write.
 * Like every other column migration in this file it is guarded by
 * information_schema, so running it repeatedly is a no-op.
 *
 * Values: '' (none) or a legacy reason string kept for backward compatibility.
 * New installs never write a plan-limit reason; coupons are unlimited.
 */
function dracodesk_add_coupons_status_reason_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'coupons';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'status_reason'
  ));
  if ($column_exists) return;

  $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN status_reason VARCHAR(32) NOT NULL DEFAULT '' AFTER status", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
}

/**
 * Add registration_ip column for existing installations.
 */
function dracodesk_add_customer_registration_ip_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'customers';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'registration_ip'
  ));
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN registration_ip VARCHAR(64) NULL AFTER phone", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Add sender_name column for support_logs (store submitted name from support form).
 */
function dracodesk_add_support_logs_sender_name_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'support_logs';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'sender_name'
  ));
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN sender_name VARCHAR(191) NULL AFTER id", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Add is_read and read_at columns for support_logs (track read state for admin badge).
 * Safe to run multiple times (checks each column existence first).
 */
function dracodesk_add_support_logs_read_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'support_logs';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $has_is_read = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'is_read'
  ));
  if (!$has_is_read){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN is_read TINYINT(1) NOT NULL DEFAULT 0 AFTER message", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }

  $has_read_at = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'read_at'
  ));
  if (!$has_read_at){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN read_at DATETIME NULL AFTER is_read", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }

  $has_idx = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_is_read'
  ));
  if (!$has_idx){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD INDEX idx_is_read (is_read)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Ensure banned_ips cleanup index exists.
 */
function dracodesk_add_banned_ips_indexes(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'banned_ips';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_type_expires'
  ));
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_type_expires (type, expires_at)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }

  $scope_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'scope'
  ));
  if ($scope_exists){
    $idx_scope_exists = $wpdb->get_var($wpdb->prepare(
      "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
      DB_NAME,
      $table,
      'idx_scope_type_expires'
    ));
    if (!$idx_scope_exists){
      $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_scope_type_expires (scope, type, expires_at)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    }
  }
}

/**
 * Add scope column for banned_ips and migrate legacy rows.
 * Legacy behavior treated manual as site-wide and auto as auth-only.
 */
function dracodesk_add_banned_ips_scope_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'banned_ips';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $column_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'scope'
  ));
  if (!$column_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN scope VARCHAR(16) NULL AFTER type", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    // Migrate legacy semantics.
    $wpdb->query($wpdb->prepare("UPDATE %i SET scope='site_wide' WHERE scope IS NULL AND type='manual'", $table));
    $wpdb->query($wpdb->prepare("UPDATE %i SET scope='auth_only' WHERE scope IS NULL", $table));
    $wpdb->query($wpdb->prepare("ALTER TABLE %i MODIFY COLUMN scope VARCHAR(16) NOT NULL DEFAULT 'auth_only'", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_ticket_seen_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'tickets';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table
  ));
  if (!$table_exists) return;
  $col1 = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'admin_last_seen_at'
  ));
  if (!$col1){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN admin_last_seen_at DATETIME NULL AFTER status", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  $col2 = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'customer_last_seen_at'
  ));
  if (!$col2){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN customer_last_seen_at DATETIME NULL AFTER admin_last_seen_at", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_banned_customers_type_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'banned_customers';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table
  ));
  if (!$table_exists) return;
  $col = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'type'
  ));
  if (!$col){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN type VARCHAR(16) NOT NULL DEFAULT 'manual' AFTER customer_id", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_ticket_messages_attachments_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'ticket_messages';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table
  ));
  if (!$table_exists) return;
  $col = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'attachments'
  ));
  if (!$col){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN attachments TEXT NULL AFTER body", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_ticket_assigned_to_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'tickets';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table
  ));
  if (!$table_exists) return;
  $col = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'assigned_to'
  ));
  if (!$col){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN assigned_to BIGINT(20) UNSIGNED NULL DEFAULT NULL AFTER status", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_assigned_to (assigned_to)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_ticket_return_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'tickets';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table
  ));
  if (!$table_exists) return;
  $col = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME, $table, 'returned_by'
  ));
  if (!$col){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN returned_by BIGINT(20) UNSIGNED NULL DEFAULT NULL AFTER assigned_to", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN returned_by_name VARCHAR(255) NULL DEFAULT NULL AFTER returned_by", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN returned_reason TEXT NULL AFTER returned_by_name", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN returned_at DATETIME NULL AFTER returned_reason", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_staff_shifts_tables(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $charset=$wpdb->get_charset_collate();
  require_once ABSPATH.'wp-admin/includes/upgrade.php';
  
  // Create staff_shifts table if not exists
  $table_shifts = $p . 'staff_shifts';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table_shifts
  ));
  if (!$table_exists){
    $sql="CREATE TABLE {$table_shifts} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      started_at DATETIME NOT NULL,
      ended_at DATETIME NULL,
      break_started_at DATETIME NULL,
      break_ended_at DATETIME NULL,
      total_break_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      total_work_seconds INT UNSIGNED NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'active',
      last_activity_at DATETIME NOT NULL,
      auto_closed TINYINT(1) NOT NULL DEFAULT 0,
      auto_close_note VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY  (id),
      KEY idx_user_status (user_id, status),
      KEY idx_user_started (user_id, started_at),
      KEY idx_status_started (status, started_at),
      KEY idx_last_activity (last_activity_at)
    ) $charset;";
    dbDelta($sql);
  }
  
  // Create staff_activity_logs table if not exists
  $table_logs = $p . 'staff_activity_logs';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table_logs
  ));
  if (!$table_exists){
    $sql="CREATE TABLE {$table_logs} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      shift_id BIGINT(20) UNSIGNED NULL,
      action_type VARCHAR(50) NOT NULL,
      entity_type VARCHAR(50) NULL,
      entity_id BIGINT(20) UNSIGNED NULL,
      description VARCHAR(255) NULL,
      metadata LONGTEXT NULL,
      ip_address VARCHAR(45) NULL,
      user_agent VARCHAR(255) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY  (id),
      KEY idx_user_created (user_id, created_at),
      KEY idx_shift (shift_id),
      KEY idx_action_type (action_type),
      KEY idx_entity (entity_type, entity_id),
      KEY idx_created_at (created_at)
    ) $charset;";
    dbDelta($sql);
  }
}

/**
 * Add chat conversation assignment columns to messages table
 * This tracks which staff member is assigned to each customer's conversation
 */
function dracodesk_add_chat_conversation_assignment_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'messages';
  
  // Check if table exists
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  
  if (!$table_exists) return;
  
  // Add assigned_to column (staff user ID assigned to this conversation)
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'assigned_to'
  ));
  
  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN assigned_to BIGINT(20) UNSIGNED NULL DEFAULT NULL AFTER created_at", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add assigned_at column (when the assignment was made)
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'assigned_at'
  ));
  
  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN assigned_at DATETIME NULL DEFAULT NULL AFTER assigned_to", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add conversation_status column: 'new', 'assigned', 'closed'
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'conversation_status'
  ));
  
  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN conversation_status VARCHAR(16) NOT NULL DEFAULT 'new' AFTER assigned_at", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_conversation_status (conversation_status)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add closed_at column (when the conversation was marked as closed)
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'closed_at'
  ));
  
  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN closed_at DATETIME NULL DEFAULT NULL AFTER conversation_status", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }

  // Add closed_by column (which WordPress user marked the conversation as solved)
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'closed_by'
  ));
  
  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN closed_by BIGINT(20) UNSIGNED NULL DEFAULT NULL AFTER closed_at", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add index for efficient querying by assignment
  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_assigned_to'
  ));
  
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_assigned_to (assigned_to)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  
  // Add composite index for querying conversations by customer + status
  $idx_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = %s AND table_name = %s AND index_name = %s",
    DB_NAME,
    $table,
    'idx_customer_status'
  ));
  
  if (!$idx_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_customer_status (customer_id, conversation_status)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Create message reads table for unified read status tracking
 * When assigned agent reads messages, they appear read for all managers too
 */
function dracodesk_create_message_reads_table(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $charset = $wpdb->get_charset_collate();
  
  $table_reads = $p . 'message_reads';
  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME, $table_reads
  ));
  
  if (!$table_exists){
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $sql="CREATE TABLE {$table_reads} (
      id BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
      message_id BIGINT(20) UNSIGNED NOT NULL,
      user_id BIGINT(20) UNSIGNED NOT NULL,
      read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY  (id),
      UNIQUE KEY idx_message_user (message_id, user_id),
      KEY idx_message_id (message_id),
      KEY idx_user_id (user_id),
      KEY idx_read_at (read_at)
    ) $charset;";
    dbDelta($sql);
  }
}

/**
 * Drop uniq_sync from loyalty_transactions.
 *
 * uniq_sync (customer_id, ref_type(10)) was introduced for one purpose: to let the old
 * data-sync writer store exactly ONE reconciliation row per customer (ref_type='sync'),
 * so that repeated syncs could not double-count in the charts. That writer no longer
 * exists — the sync now derives loyalty_points from loyalty_transactions and does not
 * insert a transaction at all — so the index has no remaining legitimate consumer.
 *
 * While it was present it silently disabled the rest of the ledger, because ref_type is a
 * generic attribution column and this index made its first 10 characters unique per
 * customer. Every later row for the same customer collided:
 *   hooks.php       ref_type='order'          -> only the FIRST order award ever stored
 *   hooks.php       ref_type='order_reversal' -> only the FIRST reversal ever stored
 *   ledger.php      ref_type='loyalty_coupon' -> only the FIRST coupon redemption
 *   rest/loyalty.php ref_type='admin'        -> only the FIRST manual adjustment
 * Each of those writes then returned insert_failed from dracodesk_loyalty_add_transaction().
 *
 * uniq_ref_key is deliberately kept: that is the constraint that makes
 * dracodesk_loyalty_add_transaction() idempotent via its ref_key check.
 * Dropping a UNIQUE index only relaxes a constraint, so this cannot corrupt data.
 */
function dracodesk_remove_loyalty_sync_unique_constraint(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'loyalty_transactions';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $index_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.statistics
     WHERE table_schema = %s
     AND table_name = %s
     AND index_name = %s",
    DB_NAME,
    $table,
    'uniq_sync'
  ));
  if (!$index_exists) return;

  $wpdb->query($wpdb->prepare("ALTER TABLE %i DROP INDEX uniq_sync", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
}

/**
 * Add wp_user_id column to customers table for WordPress authentication integration
 */
function dracodesk_add_wp_user_id_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'customers';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  // Check if column exists
  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns 
     WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'wp_user_id'
  ));

  if (!$col_exists){
    // Add wp_user_id column for WordPress user linkage
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN wp_user_id BIGINT(20) UNSIGNED NULL AFTER password_hash", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    // Add index for faster lookups
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_wp_user_id (wp_user_id)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

function dracodesk_add_google_id_column(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'customers';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $col_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.columns 
     WHERE table_schema = %s AND table_name = %s AND column_name = %s",
    DB_NAME,
    $table,
    'google_id'
  ));

  if (!$col_exists){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN google_id VARCHAR(191) NULL AFTER wp_user_id", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD UNIQUE KEY uniq_google_id (google_id)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}

/**
 * Add account-deletion scheduling columns to the customers table.
 * Guarded: only runs when columns are missing (idempotent for existing installs).
 */
function dracodesk_add_account_deletion_columns(){
  global $wpdb;
  $p = dracodesk_table_prefix();
  $table = $p . 'customers';

  $table_exists = $wpdb->get_var($wpdb->prepare(
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));
  if (!$table_exists) return;

  $cols = $wpdb->get_col($wpdb->prepare(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = %s AND table_name = %s",
    DB_NAME,
    $table
  ));

  if (!in_array('deletion_requested_at', (array)$cols, true)){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN deletion_requested_at DATETIME NULL DEFAULT NULL AFTER language", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
  if (!in_array('deletion_scheduled_at', (array)$cols, true)){
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD COLUMN deletion_scheduled_at DATETIME NULL DEFAULT NULL AFTER deletion_requested_at", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
    $wpdb->query($wpdb->prepare("ALTER TABLE %i ADD KEY idx_deletion_scheduled (deletion_scheduled_at)", $table)); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Upgrade-only migration: the column/index existence is checked via information_schema first; dbDelta handles table creation.
  }
}
