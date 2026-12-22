<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Support Tickets REST API
 * Provides endpoints for both customer and admin ticket management.
 * Includes: unread tracking, image attachments, auto-refresh support.
 */

// ─── Helper: parse attachments JSON ───
function dracodesk_ticket_parse_attachments($raw){
  if (empty($raw)) return array();
  $arr = json_decode((string)$raw, true);
  return is_array($arr) ? $arr : array();
}

// ─── Helper: robust JSON body parsing (fallback for get_json_params) ───
function dracodesk_ticket_get_json_body(WP_REST_Request $req){
  $body = $req->get_json_params();
  if (is_array($body) && !empty($body)) return $body;
  // Fallback: read raw input
  $raw = $req->get_body();
  if ($raw && is_string($raw)){
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) return $decoded;
  }
  return array();
}

/**
 * Per-customer rate limits for the ticket system.
 *
 * Limits are intentionally generous for a human and strict enough to stop a
 * script from filling the database or the uploads directory.
 *
 * @return array
 */
function dracodesk_ticket_rate_config(){
  return array(
    'new'    => array('hour' => 3, 'day' => 15),
    'reply'  => array('hour' => 30, 'day' => 200),
    'upload' => array('hour' => 10, 'day' => 30, 'bytes_day' => 20 * 1024 * 1024),
  );
}

/**
 * Check one ticket action for a customer and consume a slot when allowed.
 *
 * @param int    $cid
 * @param string $action new|reply|upload
 * @return array{blocked:bool,error?:string,retry_after?:int}
 */
function dracodesk_ticket_rate_check($cid, $action){
  if (!function_exists('dracodesk_rl_key') || !function_exists('get_transient') || !function_exists('set_transient')){
    return array('blocked' => false);
  }
  $cid = (int)$cid;
  if ($cid <= 0) return array('blocked' => false);
  $cfg = dracodesk_ticket_rate_config();
  if (!isset($cfg[$action])) return array('blocked' => false);
  $limits = $cfg[$action];

  $hour_key = dracodesk_rl_key('ticket_' . $action . '_hour', $cid);
  $day_key = dracodesk_rl_key('ticket_' . $action . '_day', $cid);
  $hour_count = (int) get_transient($hour_key);
  $day_count = (int) get_transient($day_key);

  if ($hour_count >= (int)$limits['hour']){
    return array('blocked' => true, 'error' => 'rate_limited', 'retry_after' => HOUR_IN_SECONDS);
  }
  if ($day_count >= (int)$limits['day']){
    return array('blocked' => true, 'error' => 'rate_limited', 'retry_after' => DAY_IN_SECONDS);
  }
  if ($action === 'upload' && !empty($limits['bytes_day'])){
    $bytes_key = dracodesk_rl_key('ticket_upload_bytes_day', $cid);
    $bytes = (int) get_transient($bytes_key);
    if ($bytes >= (int)$limits['bytes_day']){
      return array('blocked' => true, 'error' => 'rate_limited', 'retry_after' => DAY_IN_SECONDS);
    }
  }

  set_transient($hour_key, $hour_count + 1, HOUR_IN_SECONDS);
  set_transient($day_key, $day_count + 1, DAY_IN_SECONDS);
  return array('blocked' => false);
}

/**
 * Add successfully uploaded bytes to the customer's daily upload budget.
 *
 * @param int $cid
 * @param int $bytes
 * @return void
 */
function dracodesk_ticket_rate_add_bytes($cid, $bytes){
  if (!function_exists('dracodesk_rl_key') || !function_exists('get_transient') || !function_exists('set_transient')) return;
  $cid = (int)$cid;
  $bytes = max(0, (int)$bytes);
  if ($cid <= 0 || $bytes <= 0) return;
  $key = dracodesk_rl_key('ticket_upload_bytes_day', $cid);
  $current = (int) get_transient($key);
  set_transient($key, $current + $bytes, DAY_IN_SECONDS);
}

// ─── Customer Endpoints ───

function dracodesk_register_customer_tickets_rest(){

  // List customer's tickets
  register_rest_route('dracodesk/v1','/customer/tickets',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      global $wpdb; $p = dracodesk_table_prefix();

      $status_raw = $req->get_param('status');
      $status = is_string($status_raw) ? sanitize_key($status_raw) : '';
      $where = $wpdb->prepare("WHERE t.customer_id = %d", $cid);
      if ($status && in_array($status, array('open','in_progress','resolved','closed'), true)){
        $where .= $wpdb->prepare(" AND t.status = %s", $status);
      }

      $tickets_sql = "SELECT t.*, 
          (SELECT COUNT(*) FROM %i tm WHERE tm.ticket_id = t.id) as message_count,
          (SELECT tm2.body FROM %i tm2 WHERE tm2.ticket_id = t.id ORDER BY tm2.created_at DESC LIMIT 1) as last_message,
          (SELECT tm3.sender_type FROM %i tm3 WHERE tm3.ticket_id = t.id ORDER BY tm3.created_at DESC LIMIT 1) as last_sender_type,
          (SELECT COUNT(*) FROM %i tm4 WHERE tm4.ticket_id = t.id AND tm4.sender_type = 'admin' AND tm4.created_at > COALESCE(t.customer_last_seen_at, '1970-01-01')) as unread_count
        FROM %i t 
        " . $where . "
        ORDER BY t.updated_at DESC
        LIMIT 100";
      $tickets = $wpdb->get_results($wpdb->prepare($tickets_sql, $p . 'ticket_messages', $p . 'ticket_messages', $p . 'ticket_messages', $p . 'ticket_messages', $p . 'tickets'), ARRAY_A); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $tickets_sql is this fixed SELECT plus $where, which is built with $wpdb->prepare() and matching values.

      $out = array();
      foreach($tickets as $t){
        $out[] = array(
          'id' => (int)$t['id'],
          'title' => (string)$t['title'],
          'category' => (string)$t['category'],
          'status' => (string)$t['status'],
          'created_at' => dracodesk_api_datetime_iso($t['created_at'], 'local'),
          'updated_at' => dracodesk_api_datetime_iso($t['updated_at'], 'local'),
          'message_count' => (int)$t['message_count'],
          'last_message' => $t['last_message'] ? mb_substr((string)$t['last_message'], 0, 120) : '',
          'last_sender_type' => (string)($t['last_sender_type'] ?? ''),
          'unread_count' => (int)($t['unread_count'] ?? 0),
        );
      }

      return new WP_REST_Response(array('success'=>true,'data'=>$out),200);
    }
  ));

  // Customer unread tickets count
  register_rest_route('dracodesk/v1','/customer/tickets/unread',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);

      global $wpdb; $p = dracodesk_table_prefix();

      // Count tickets that have admin messages newer than customer_last_seen_at
      $count = (int)$wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(DISTINCT t.id) FROM %i t
         INNER JOIN %i tm ON tm.ticket_id = t.id AND tm.sender_type = 'admin'
         WHERE t.customer_id = %d AND t.status NOT IN ('closed')
         AND tm.created_at > COALESCE(t.customer_last_seen_at, '1970-01-01')", $p . 'tickets', $p . 'ticket_messages', $cid
      ));

      return new WP_REST_Response(array('success'=>true,'data'=>array('count'=>$count)),200);
    }
  ));

  // Create a new ticket
  register_rest_route('dracodesk/v1','/customer/tickets',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      $body = dracodesk_ticket_get_json_body($req);
      foreach (array('title','message','category') as $field){
        if (array_key_exists($field, $body) && !is_string($body[$field])){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_input'),400);
        }
      }
      $title = sanitize_text_field(dracodesk_input_string(isset($body['title']) ? $body['title'] : ''));
      $category = sanitize_key(dracodesk_input_string(isset($body['category']) ? $body['category'] : 'general'));
      $message = sanitize_textarea_field(dracodesk_input_string(isset($body['message']) ? $body['message'] : ''));
      $title = mb_substr($title, 0, 200);
      $message = mb_substr($message, 0, 5000);

      if ($title === '' || mb_strlen($title) < 3){
        return new WP_REST_Response(array('success'=>false,'error'=>'title_too_short'),400);
      }
      if ($message === '' || mb_strlen($message) < 5){
        return new WP_REST_Response(array('success'=>false,'error'=>'message_too_short'),400);
      }
      if (!in_array($category, array('general','technical','billing'), true)){
        $category = 'general';
      }

      $rate = dracodesk_ticket_rate_check($cid, 'new');
      if (!empty($rate['blocked'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited','retry_after'=>(int)$rate['retry_after']),429);
      }

      global $wpdb; $p = dracodesk_table_prefix();
      $now = current_time('mysql');

      $customer = $wpdb->get_row($wpdb->prepare("SELECT name, email FROM %i WHERE id = %d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
      $customer_name = $customer ? (string)$customer['name'] : '';

      $wpdb->insert($p.'tickets', array(
        'customer_id' => $cid,
        'title' => $title,
        'category' => $category,
        'status' => 'open',
        'customer_last_seen_at' => $now,
        'created_at' => $now,
        'updated_at' => $now,
      ), array('%d','%s','%s','%s','%s','%s','%s'));

      $ticket_id = (int)$wpdb->insert_id;
      if (!$ticket_id){
        return new WP_REST_Response(array('success'=>false,'error'=>'db_error','detail'=>$wpdb->last_error),500);
      }

      $wpdb->insert($p.'ticket_messages', array(
        'ticket_id' => $ticket_id,
        'sender_type' => 'customer',
        'sender_id' => $cid,
        'sender_name' => $customer_name,
        'body' => $message,
        'created_at' => $now,
      ), array('%d','%s','%d','%s','%s','%s'));

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => $ticket_id,
        'title' => $title,
        'category' => $category,
        'status' => 'open',
        'created_at' => $now,
      )),201);
    }
  ));

  // Get single ticket with messages (customer) — also marks as seen
  register_rest_route('dracodesk/v1','/customer/tickets/(?P<id>\d+)',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);

      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM %i WHERE id = %d AND customer_id = %d LIMIT 1", $p . 'tickets', $tid, $cid
      ), ARRAY_A);

      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }

      // Mark as seen by customer
      $now = current_time('mysql');
      $wpdb->update($p.'tickets', array('customer_last_seen_at'=>$now), array('id'=>$tid), array('%s'), array('%d'));

      $messages = $wpdb->get_results($wpdb->prepare(
        "SELECT * FROM %i WHERE ticket_id = %d ORDER BY created_at ASC", $p . 'ticket_messages', $tid
      ), ARRAY_A);

      $msgs = array();
      foreach($messages as $m){
        $msgs[] = array(
          'id' => (int)$m['id'],
          'sender_type' => (string)$m['sender_type'],
          'sender_id' => (int)$m['sender_id'],
          'sender_name' => (string)$m['sender_name'],
          'body' => (string)$m['body'],
          'attachments' => dracodesk_ticket_parse_attachments($m['attachments'] ?? ''),
          'created_at' => dracodesk_api_datetime_iso($m['created_at'], 'local'),
        );
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => (int)$ticket['id'],
        'title' => (string)$ticket['title'],
        'category' => (string)$ticket['category'],
        'status' => (string)$ticket['status'],
        'created_at' => dracodesk_api_datetime_iso($ticket['created_at'], 'local'),
        'updated_at' => dracodesk_api_datetime_iso($ticket['updated_at'], 'local'),
        'messages' => $msgs,
      )),200);
    }
  ));

  // Reply to a ticket (customer) — supports attachments
  register_rest_route('dracodesk/v1','/customer/tickets/(?P<id>\d+)/reply',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);
      if (dracodesk_customer_ban_blocks_sessions($cid)) return new WP_REST_Response(array('success'=>false,'error'=>'banned'),403);

      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare(
        "SELECT * FROM %i WHERE id = %d AND customer_id = %d LIMIT 1", $p . 'tickets', $tid, $cid
      ), ARRAY_A);

      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }

      if (in_array($ticket['status'], array('resolved','closed'), true)){
        return new WP_REST_Response(array('success'=>false,'error'=>'ticket_closed'),400);
      }

      $body = dracodesk_ticket_get_json_body($req);
      if (array_key_exists('message', $body) && !is_string($body['message'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_input'),400);
      }
      $message = sanitize_textarea_field(dracodesk_input_string(isset($body['message']) ? $body['message'] : ''));
      $message = mb_substr($message, 0, 5000);
      $attachments_raw = isset($body['attachments']) && is_array($body['attachments']) ? $body['attachments'] : array();

      // Sanitize attachments
      $attachments = array();
      foreach(array_slice($attachments_raw, 0, 5) as $att){
        if (is_array($att) && !empty($att['url'])){
          $attachments[] = array('id'=>(int)($att['id']??0),'url'=>esc_url_raw((string)$att['url']));
        }
      }

      if (($message === '' || mb_strlen($message) < 2) && empty($attachments)){
        return new WP_REST_Response(array('success'=>false,'error'=>'message_too_short'),400);
      }

      $last_key = 'dracodesk_ticket_reply_last_' . $cid;
      $last_reply = (int) get_transient($last_key);
      if ($last_reply > 0 && (time() - $last_reply) < 2){
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited','retry_after'=>2),429);
      }
      $rate = dracodesk_ticket_rate_check($cid, 'reply');
      if (!empty($rate['blocked'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited','retry_after'=>(int)$rate['retry_after']),429);
      }
      set_transient($last_key, time(), 10);

      $customer = $wpdb->get_row($wpdb->prepare("SELECT name FROM %i WHERE id = %d LIMIT 1", $p . 'customers', $cid), ARRAY_A);
      $customer_name = $customer ? (string)$customer['name'] : '';
      $now = current_time('mysql');

      $insert_data = array(
        'ticket_id' => $tid,
        'sender_type' => 'customer',
        'sender_id' => $cid,
        'sender_name' => $customer_name,
        'body' => $message,
        'created_at' => $now,
      );
      $insert_fmt = array('%d','%s','%d','%s','%s','%s');

      if (!empty($attachments)){
        $insert_data['attachments'] = wp_json_encode($attachments);
        $insert_fmt[] = '%s';
      }

      $wpdb->insert($p.'ticket_messages', $insert_data, $insert_fmt);
      $msg_id = (int)$wpdb->insert_id;

      // Update ticket timestamp + mark customer seen
      $wpdb->update($p.'tickets', array('updated_at'=>$now,'customer_last_seen_at'=>$now), array('id'=>$tid), array('%s','%s'), array('%d'));

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => $msg_id,
        'sender_type' => 'customer',
        'sender_name' => $customer_name,
        'body' => $message,
        'attachments' => $attachments,
        'created_at' => $now,
      )),201);
    }
  ));

  // Upload images for ticket (customer)
  register_rest_route('dracodesk/v1','/customer/tickets/upload',array(
    'methods'=>'POST',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      $cid = dracodesk_customer_req_customer_id_from_request($req);
      if (!$cid) return new WP_REST_Response(array('success'=>false,'error'=>'not_authenticated'),401);

      $rate = dracodesk_ticket_rate_check($cid, 'upload');
      if (!empty($rate['blocked'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'rate_limited','retry_after'=>(int)$rate['retry_after']),429);
      }

      $files = $req->get_file_params();
      $items = isset($files['images']) ? $files['images'] : array();
      if (empty($items) || empty($items['name'])){ return new WP_REST_Response(array('success'=>false,'error'=>'no_files'),400); }

      // Normalize to array of files
      if (is_array($items['name'])){
        $count = min(count($items['name']), 5);
        $file_list = array();
        for ($i = 0; $i < $count; $i++){
          $file_list[] = array(
            'name'=>$items['name'][$i],'type'=>$items['type'][$i],
            'tmp_name'=>$items['tmp_name'][$i],'error'=>$items['error'][$i],'size'=>$items['size'][$i]
          );
        }
      } else {
        $file_list = array($items);
      }

      require_once ABSPATH.'wp-admin/includes/file.php';
      require_once ABSPATH.'wp-admin/includes/image.php';

      $allowed_ext = array('jpg','jpeg','png','gif','webp');
      $allowed_types = array('image/jpeg','image/png','image/gif','image/webp');
      $max_size = 5 * 1024 * 1024; // 5MB

      $wp_user_id = 0;
      if (function_exists('dracodesk_get_wp_user_id_for_customer')){
        $wp_user_id = (int)dracodesk_get_wp_user_id_for_customer($cid);
      }
      $uid = $wp_user_id > 0 ? $wp_user_id : get_current_user_id();

      $result = array();
      foreach($file_list as $f){
        if (empty($f['tmp_name']) || !empty($f['error'])) continue;
        if ((int)$f['size'] > $max_size) continue;
        $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
        $type = isset($f['type']) ? strtolower($f['type']) : '';
        if (!in_array($ext,$allowed_ext,true) && !in_array($type,$allowed_types,true)) continue;
        $upload = wp_handle_upload($f, array('test_form'=>false));
        if (isset($upload['error'])) continue;
        $filetype = wp_check_filetype(basename($upload['file']), null);
        $attachment = array('post_mime_type'=>$filetype['type'],'post_title'=>preg_replace('/\.[^.]+$/','',basename($upload['file'])),'post_status'=>'inherit','post_author'=>$uid);
        $attach_id = wp_insert_attachment($attachment, $upload['file']);
        if (!$attach_id) continue;
        update_post_meta($attach_id, 'dracodesk_ticket_upload', 1);
        update_post_meta($attach_id, 'dracodesk_ticket_customer_id', (int)$cid);
        $attach_data = wp_generate_attachment_metadata($attach_id, $upload['file']);
        if ($attach_data) wp_update_attachment_metadata($attach_id, $attach_data);
        $url = wp_get_attachment_url($attach_id);
        if ($url){
          $result[] = array('id'=>$attach_id,'url'=>$url);
          dracodesk_ticket_rate_add_bytes($cid, (int)$f['size']);
        }
      }
      if (empty($result)){ return new WP_REST_Response(array('success'=>false,'error'=>'upload_failed'),400); }
      return new WP_REST_Response(array('success'=>true,'attachments'=>$result),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_register_customer_tickets_rest');


// ─── Helper: check if current user is WP admin ───
function dracodesk_ticket_is_admin(){
  $uid = get_current_user_id();
  return is_super_admin($uid) || current_user_can('manage_options');
}

/**
 * Whether the current staff user may view, reply to, change status of, or
 * delete a ticket. Administrators may manage every ticket; staff may only
 * handle unassigned tickets or tickets assigned to themselves.
 *
 * @param array $ticket Ticket row containing assigned_to.
 * @return bool
 */
function dracodesk_ticket_current_user_can_access($ticket){
  if (dracodesk_ticket_is_admin()){
    return true;
  }
  $assigned_to = is_array($ticket) && isset($ticket['assigned_to']) ? (int) $ticket['assigned_to'] : 0;
  return $assigned_to === 0 || $assigned_to === get_current_user_id();
}

// ─── Helper: format ticket row for API response ───
function dracodesk_ticket_format_row($t){
  $assigned_name = '';
  $assigned_to = isset($t['assigned_to']) ? (int)$t['assigned_to'] : 0;
  if ($assigned_to > 0){
    $u = get_user_by('id', $assigned_to);
    if ($u) $assigned_name = $u->display_name ?: $u->user_login;
  }
  return array(
    'id' => (int)$t['id'],
    'customer_id' => (int)$t['customer_id'],
    'customer_name' => (string)($t['customer_name'] ?? ''),
    'customer_email' => (string)($t['customer_email'] ?? ''),
    'title' => (string)$t['title'],
    'category' => (string)$t['category'],
    'status' => (string)$t['status'],
    'assigned_to' => $assigned_to,
    'assigned_name' => $assigned_name,
    'returned_by' => isset($t['returned_by']) ? (int)$t['returned_by'] : 0,
    'returned_by_name' => (string)($t['returned_by_name'] ?? ''),
    'returned_reason' => (string)($t['returned_reason'] ?? ''),
    'returned_at' => !empty($t['returned_at']) ? dracodesk_api_datetime_iso($t['returned_at'], 'local') : null,
    'created_at' => dracodesk_api_datetime_iso($t['created_at'], 'local'),
    'updated_at' => dracodesk_api_datetime_iso($t['updated_at'], 'local'),
    'message_count' => (int)($t['message_count'] ?? 0),
    'last_message' => isset($t['last_message']) && $t['last_message'] ? mb_substr((string)$t['last_message'], 0, 120) : '',
    'last_sender_type' => (string)($t['last_sender_type'] ?? ''),
    'unread_count' => (int)($t['unread_count'] ?? 0),
  );
}

// ─── Admin Endpoints ───

function dracodesk_register_admin_tickets_rest(){

  // List tickets (admin) — supports assignment filtering
  // ?scope=unassigned|mine|all (default: unassigned for staff, all for admin)
  register_rest_route('dracodesk/v1','/admin/tickets',array(
    'methods'=>'GET',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.view'),
    'callback'=>function(WP_REST_Request $req){
      global $wpdb; $p = dracodesk_table_prefix();

      $is_admin = dracodesk_ticket_is_admin();
      $current_uid = get_current_user_id();

      $status_raw = $req->get_param('status');
      $status = is_string($status_raw) ? sanitize_key($status_raw) : '';
      $category = sanitize_key((string)$req->get_param('category'));
      $search = sanitize_text_field(trim((string)$req->get_param('search')));
      $scope = sanitize_key((string)$req->get_param('scope'));
      $page = max(1, (int)$req->get_param('page'));
      $per_page = 20;
      $offset = ($page - 1) * $per_page;

      $where = "WHERE 1=1";
      $params = array();

      // Scope filtering based on role
      if ($is_admin){
        // Admin can see everything; scope filters are optional
        if ($scope === 'unassigned'){
          $where .= " AND (t.assigned_to IS NULL OR t.assigned_to = 0)";
        } elseif ($scope === 'mine'){
          $where .= " AND t.assigned_to = %d";
          $params[] = $current_uid;
        }
        // scope=all or empty => no assignment filter
      } else {
        // Staff member: can only see unassigned or own tickets
        if ($scope === 'mine'){
          $where .= " AND t.assigned_to = %d";
          $params[] = $current_uid;
        } elseif ($scope === 'all'){
          // Staff requesting 'all' => show unassigned + own
          $where .= " AND (t.assigned_to IS NULL OR t.assigned_to = 0 OR t.assigned_to = %d)";
          $params[] = $current_uid;
        } else {
          // Default for staff: unassigned
          $where .= " AND (t.assigned_to IS NULL OR t.assigned_to = 0)";
        }
      }

      if ($status && in_array($status, array('open','in_progress','resolved','closed'), true)){
        $where .= " AND t.status = %s";
        $params[] = $status;
      }
      if ($category && in_array($category, array('general','technical','billing'), true)){
        $where .= " AND t.category = %s";
        $params[] = $category;
      }
      if ($search !== ''){
        $like = '%'.$wpdb->esc_like($search).'%';
        $where .= " AND (t.title LIKE %s OR c.name LIKE %s OR c.email LIKE %s)";
        $params[] = $like;
        $params[] = $like;
        $params[] = $like;
      }

      $count_sql = "SELECT COUNT(*) FROM %i t LEFT JOIN %i c ON c.id = t.customer_id " . $where;
      $total = (int)$wpdb->get_var($wpdb->prepare($count_sql, $p . 'tickets', $p . 'customers', ...$params)); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- $count_sql is a fixed COUNT/JOIN plus $where, whose %d/%s predicates have matching values in $params.

      $list_sql = "SELECT t.*, c.name as customer_name, c.email as customer_email,
        (SELECT COUNT(*) FROM %i tm WHERE tm.ticket_id = t.id) as message_count,
        (SELECT tm2.body FROM %i tm2 WHERE tm2.ticket_id = t.id ORDER BY tm2.created_at DESC LIMIT 1) as last_message,
        (SELECT tm3.sender_type FROM %i tm3 WHERE tm3.ticket_id = t.id ORDER BY tm3.created_at DESC LIMIT 1) as last_sender_type,
        (SELECT COUNT(*) FROM %i tm4 WHERE tm4.ticket_id = t.id AND tm4.sender_type = 'customer' AND tm4.created_at > COALESCE(t.admin_last_seen_at, '1970-01-01')) as unread_count
        FROM %i t
        LEFT JOIN %i c ON c.id = t.customer_id
        " . $where . "
        ORDER BY t.updated_at DESC
        LIMIT %d OFFSET %d";
      
      $list_params = $params;
      $list_params[] = $per_page;
      $list_params[] = $offset;

      $tickets = $wpdb->get_results($wpdb->prepare( // phpcs:ignore PluginCheck.Security.DirectDB.UnescapedDBParameter -- $list_sql is a fixed SELECT/JOIN plus $where, whose %d/%s predicates have matching values in $list_params.
        $list_sql, // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- $list_sql is a fixed SELECT/JOIN plus $where, whose %d/%s predicates have matching values in $list_params.
        $p . 'ticket_messages',
        $p . 'ticket_messages',
        $p . 'ticket_messages',
        $p . 'ticket_messages',
        $p . 'tickets',
        $p . 'customers',
        ...$list_params
      ), ARRAY_A);

      $out = array();
      foreach($tickets as $t){
        $out[] = dracodesk_ticket_format_row($t);
      }

      return new WP_REST_Response(array(
        'success'=>true,
        'data'=>$out,
        'total'=>$total,
        'page'=>$page,
        'per_page'=>$per_page,
        'total_pages'=>(int)ceil($total / $per_page),
        'is_admin'=>$is_admin,
        'current_user_id'=>$current_uid,
      ),200);
    }
  ));

  // Admin unread tickets count (for nav badge)
  register_rest_route('dracodesk/v1','/admin/tickets/unread',array(
    'methods'=>'GET',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.view'),
    'callback'=>function(WP_REST_Request $req){
      global $wpdb; $p = dracodesk_table_prefix();

      $count = (int)$wpdb->get_var(
        $wpdb->prepare("SELECT COUNT(DISTINCT t.id) FROM %i t
         INNER JOIN %i tm ON tm.ticket_id = t.id AND tm.sender_type = 'customer'
         WHERE t.status NOT IN ('closed')
         AND tm.created_at > COALESCE(t.admin_last_seen_at, '1970-01-01')", $p . 'tickets', $p . 'ticket_messages')
      );

      return new WP_REST_Response(array('success'=>true,'data'=>array('count'=>$count)),200);
    }
  ));

  // Get single ticket with messages (admin) — also marks as seen
  // Staff can only view unassigned tickets or tickets assigned to them
  register_rest_route('dracodesk/v1','/admin/tickets/(?P<id>\d+)',array(
    'methods'=>'GET',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.view'),
    'callback'=>function(WP_REST_Request $req){
      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare(
        "SELECT t.*, c.name as customer_name, c.email as customer_email
        FROM %i t
        LEFT JOIN %i c ON c.id = t.customer_id
        WHERE t.id = %d LIMIT 1", $p . 'tickets', $p . 'customers', $tid
      ), ARRAY_A);

      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }

      // Access control: staff can only see unassigned or own tickets.
      $assigned_to = (int)($ticket['assigned_to'] ?? 0);
      if (!dracodesk_ticket_current_user_can_access($ticket)){
        return new WP_REST_Response(array('success'=>false,'error'=>'access_denied'),403);
      }

      // Mark as seen by admin
      $now = current_time('mysql');
      $wpdb->update($p.'tickets', array('admin_last_seen_at'=>$now), array('id'=>$tid), array('%s'), array('%d'));

      $messages = $wpdb->get_results($wpdb->prepare(
        "SELECT * FROM %i WHERE ticket_id = %d ORDER BY created_at ASC", $p . 'ticket_messages', $tid
      ), ARRAY_A);

      $msgs = array();
      foreach($messages as $m){
        $msgs[] = array(
          'id' => (int)$m['id'],
          'sender_type' => (string)$m['sender_type'],
          'sender_id' => (int)$m['sender_id'],
          'sender_name' => (string)$m['sender_name'],
          'body' => (string)$m['body'],
          'attachments' => dracodesk_ticket_parse_attachments($m['attachments'] ?? ''),
          'created_at' => dracodesk_api_datetime_iso($m['created_at'], 'local'),
        );
      }

      $assigned_name = '';
      if ($assigned_to > 0){
        $u = get_user_by('id', $assigned_to);
        if ($u) $assigned_name = $u->display_name ?: $u->user_login;
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => (int)$ticket['id'],
        'customer_id' => (int)$ticket['customer_id'],
        'customer_name' => (string)($ticket['customer_name'] ?? ''),
        'customer_email' => (string)($ticket['customer_email'] ?? ''),
        'title' => (string)$ticket['title'],
        'category' => (string)$ticket['category'],
        'status' => (string)$ticket['status'],
        'assigned_to' => $assigned_to,
        'assigned_name' => $assigned_name,
        'returned_by' => isset($ticket['returned_by']) ? (int)$ticket['returned_by'] : 0,
        'returned_by_name' => (string)($ticket['returned_by_name'] ?? ''),
        'returned_reason' => (string)($ticket['returned_reason'] ?? ''),
        'returned_at' => !empty($ticket['returned_at']) ? dracodesk_api_datetime_iso($ticket['returned_at'], 'local') : null,
        'created_at' => dracodesk_api_datetime_iso($ticket['created_at'], 'local'),
        'updated_at' => dracodesk_api_datetime_iso($ticket['updated_at'], 'local'),
        'messages' => $msgs,
      )),200);
    }
  ));

  // Reply to ticket (admin) — supports attachments
  register_rest_route('dracodesk/v1','/admin/tickets/(?P<id>\d+)/reply',array(
    'methods'=>'POST',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.reply'),
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }

      // Check for active shift (staff only - admin bypass)
      if (function_exists('dracodesk_staff_has_active_shift')) {
        if (!dracodesk_staff_has_active_shift()) {
          return new WP_REST_Response(dracodesk_get_shift_required_error(), 403);
        }
      }

      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare("SELECT * FROM %i WHERE id = %d LIMIT 1", $p . 'tickets', $tid), ARRAY_A);
      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }
      if (!dracodesk_ticket_current_user_can_access($ticket)){
        return new WP_REST_Response(array('success'=>false,'error'=>'access_denied'),403);
      }

      $body = dracodesk_ticket_get_json_body($req);
      if (array_key_exists('message', $body) && !is_string($body['message'])){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_input'),400);
      }
      $message = sanitize_textarea_field(dracodesk_input_string(isset($body['message']) ? $body['message'] : ''));
      $attachments_raw = isset($body['attachments']) && is_array($body['attachments']) ? $body['attachments'] : array();

      $attachments = array();
      foreach(array_slice($attachments_raw, 0, 5) as $att){
        if (is_array($att) && !empty($att['url'])){
          $attachments[] = array('id'=>(int)($att['id']??0),'url'=>esc_url_raw((string)$att['url']));
        }
      }

      if (($message === '' || mb_strlen($message) < 2) && empty($attachments)){
        return new WP_REST_Response(array('success'=>false,'error'=>'message_too_short'),400);
      }

      $user = wp_get_current_user();
      $admin_name = $user->display_name ? $user->display_name : $user->user_login;
      $now = current_time('mysql');

      $insert_data = array(
        'ticket_id' => $tid,
        'sender_type' => 'admin',
        'sender_id' => (int)$user->ID,
        'sender_name' => $admin_name,
        'body' => $message,
        'created_at' => $now,
      );
      $insert_fmt = array('%d','%s','%d','%s','%s','%s');

      if (!empty($attachments)){
        $insert_data['attachments'] = wp_json_encode($attachments);
        $insert_fmt[] = '%s';
      }

      $wpdb->insert($p.'ticket_messages', $insert_data, $insert_fmt);
      $msg_id = (int)$wpdb->insert_id;

      // Update ticket: mark as in_progress if open, update seen
      $update_data = array('updated_at' => $now, 'admin_last_seen_at' => $now);
      if ($ticket['status'] === 'open'){
        $update_data['status'] = 'in_progress';
      }
      $wpdb->update($p.'tickets', $update_data, array('id'=>$tid), null, array('%d'));

      // Log activity
      if (function_exists('dracodesk_log_staff_activity')) {
        dracodesk_log_staff_activity(
          (int)$user->ID,
          'ticket_reply',
          'ticket',
          $tid,
          sprintf('Replied to ticket #%d', $tid),
          array('ticket_id' => $tid, 'message_id' => $msg_id, 'message_length' => mb_strlen($message))
        );
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => $msg_id,
        'sender_type' => 'admin',
        'sender_name' => $admin_name,
        'body' => $message,
        'attachments' => $attachments,
        'created_at' => $now,
        'ticket_status' => isset($update_data['status']) ? $update_data['status'] : $ticket['status'],
      )),201);
    }
  ));

  // Upload images for ticket (admin)
  register_rest_route('dracodesk/v1','/admin/tickets/upload',array(
    'methods'=>'POST',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.reply'),
    'callback'=>function(WP_REST_Request $req){
      // Check for active shift (staff only - admin bypass)
      if (function_exists('dracodesk_staff_has_active_shift')) {
        if (!dracodesk_staff_has_active_shift()) {
          return new WP_REST_Response(dracodesk_get_shift_required_error(), 403);
        }
      }

      $files = $req->get_file_params();
      $items = isset($files['images']) ? $files['images'] : array();
      if (empty($items) || empty($items['name'])){ return new WP_REST_Response(array('success'=>false,'error'=>'no_files'),400); }

      if (is_array($items['name'])){
        $count = min(count($items['name']), 5);
        $file_list = array();
        for ($i = 0; $i < $count; $i++){
          $file_list[] = array(
            'name'=>$items['name'][$i],'type'=>$items['type'][$i],
            'tmp_name'=>$items['tmp_name'][$i],'error'=>$items['error'][$i],'size'=>$items['size'][$i]
          );
        }
      } else {
        $file_list = array($items);
      }

      require_once ABSPATH.'wp-admin/includes/file.php';
      require_once ABSPATH.'wp-admin/includes/image.php';

      $allowed_ext = array('jpg','jpeg','png','gif','webp');
      $allowed_types = array('image/jpeg','image/png','image/gif','image/webp');
      $max_size = 5 * 1024 * 1024;
      $uid = get_current_user_id();

      $result = array();
      foreach($file_list as $f){
        if (empty($f['tmp_name']) || !empty($f['error'])) continue;
        if ((int)$f['size'] > $max_size) continue;
        $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
        $type = isset($f['type']) ? strtolower($f['type']) : '';
        if (!in_array($ext,$allowed_ext,true) && !in_array($type,$allowed_types,true)) continue;
        $upload = wp_handle_upload($f, array('test_form'=>false));
        if (isset($upload['error'])) continue;
        $filetype = wp_check_filetype(basename($upload['file']), null);
        $attachment = array('post_mime_type'=>$filetype['type'],'post_title'=>preg_replace('/\.[^.]+$/','',basename($upload['file'])),'post_status'=>'inherit','post_author'=>$uid);
        $attach_id = wp_insert_attachment($attachment, $upload['file']);
        if (!$attach_id) continue;
        update_post_meta($attach_id, 'dracodesk_ticket_upload', 1);
        $attach_data = wp_generate_attachment_metadata($attach_id, $upload['file']);
        if ($attach_data) wp_update_attachment_metadata($attach_id, $attach_data);
        $url = wp_get_attachment_url($attach_id);
        if ($url) $result[] = array('id'=>$attach_id,'url'=>$url);
      }
      if (empty($result)){ return new WP_REST_Response(array('success'=>false,'error'=>'upload_failed'),400); }
      return new WP_REST_Response(array('success'=>true,'attachments'=>$result),200);
    }
  ));

  // Update ticket status (admin)
  register_rest_route('dracodesk/v1','/admin/tickets/(?P<id>\d+)/status',array(
    'methods'=>'POST',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.update_status'),
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }

      // Check for active shift (staff only - admin bypass)
      if (function_exists('dracodesk_staff_has_active_shift')) {
        if (!dracodesk_staff_has_active_shift()) {
          return new WP_REST_Response(dracodesk_get_shift_required_error(), 403);
        }
      }

      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare("SELECT * FROM %i WHERE id = %d LIMIT 1", $p . 'tickets', $tid), ARRAY_A);
      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }
      if (!dracodesk_ticket_current_user_can_access($ticket)){
        return new WP_REST_Response(array('success'=>false,'error'=>'access_denied'),403);
      }

      $body = dracodesk_ticket_get_json_body($req);
      $new_status = isset($body['status']) ? sanitize_key((string)$body['status']) : '';
      if (!in_array($new_status, array('open','in_progress','resolved','closed'), true)){
        return new WP_REST_Response(array('success'=>false,'error'=>'invalid_status'),400);
      }

      $now = current_time('mysql');
      $wpdb->update($p.'tickets', array('status'=>$new_status,'updated_at'=>$now), array('id'=>$tid), array('%s','%s'), array('%d'));

      // Log activity for resolved or closed tickets
      $current_uid = get_current_user_id();
      if ($new_status === 'resolved' && function_exists('dracodesk_log_staff_activity')) {
        dracodesk_log_staff_activity(
          $current_uid,
          'ticket_resolved',
          'ticket',
          $tid,
          sprintf('Ticket #%d marked as resolved', $tid),
          array('ticket_id' => $tid, 'previous_status' => $ticket['status'], 'new_status' => $new_status)
        );
      } elseif ($new_status === 'closed' && function_exists('dracodesk_log_staff_activity')) {
        dracodesk_log_staff_activity(
          $current_uid,
          'ticket_closed',
          'ticket',
          $tid,
          sprintf('Ticket #%d closed', $tid),
          array('ticket_id' => $tid, 'previous_status' => $ticket['status'], 'new_status' => $new_status)
        );
      }

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'id' => $tid,
        'status' => $new_status,
        'updated_at' => $now,
      )),200);
    }
  ));

  // Delete ticket (admin)
  register_rest_route('dracodesk/v1','/admin/tickets/(?P<id>\d+)',array(
    'methods'=>'DELETE',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.delete'),
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }

      $tid = (int)$req->get_param('id');
      global $wpdb; $p = dracodesk_table_prefix();

      $ticket = $wpdb->get_row($wpdb->prepare("SELECT id, assigned_to FROM %i WHERE id = %d LIMIT 1", $p . 'tickets', $tid), ARRAY_A);
      if (!$ticket){
        return new WP_REST_Response(array('success'=>false,'error'=>'not_found'),404);
      }
      if (!dracodesk_ticket_current_user_can_access($ticket)){
        return new WP_REST_Response(array('success'=>false,'error'=>'access_denied'),403);
      }

      $wpdb->delete($p.'ticket_messages', array('ticket_id'=>$tid), array('%d'));
      $wpdb->delete($p.'tickets', array('id'=>$tid), array('%d'));

      return new WP_REST_Response(array('success'=>true),200);
    }
  ));

  // Ticket stats (admin)
  register_rest_route('dracodesk/v1','/admin/tickets/stats',array(
    'methods'=>'GET',
    'permission_callback'=>dracodesk_rest_permission_check('tickets.view'),
    'callback'=>function(WP_REST_Request $req){
      global $wpdb; $p = dracodesk_table_prefix();

      $total = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i", $p . 'tickets'));
      $open = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE status = 'open'", $p . 'tickets'));
      $in_progress = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE status = 'in_progress'", $p . 'tickets'));
      $resolved = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE status = 'resolved'", $p . 'tickets'));
      $closed = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE status = 'closed'", $p . 'tickets'));
      $unassigned = (int)$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM %i WHERE (assigned_to IS NULL OR assigned_to = 0)", $p . 'tickets'));

      return new WP_REST_Response(array('success'=>true,'data'=>array(
        'total' => $total,
        'open' => $open,
        'in_progress' => $in_progress,
        'resolved' => $resolved,
        'closed' => $closed,
        'unassigned' => $unassigned,
      )),200);
    }
  ));

}
add_action('rest_api_init','dracodesk_register_admin_tickets_rest');
