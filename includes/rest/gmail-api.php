<?php
if (!defined('ABSPATH')) { exit; }

function dracodesk_gmail_api_page($ok, $title_en, $title_ar, $desc_en, $desc_ar){
  status_header($ok ? 200 : 400);
  nocache_headers();
  header('Content-Type: text/html; charset=UTF-8');
  $border = $ok ? '#10b981' : '#e11d48';
  $icon = $ok ? '&#10004;' : '&#10006;';
  // Standalone OAuth popup response. This document does not run through
  // wp_head()/wp_footer(), so wp_enqueue_* cannot reach it; the postMessage
  // hand-off is part of the popup contract and must stay in this response. The
  // script itself is emitted through WordPress's inline-script API, not a
  // hand-written <script> tag.
  $close_js = 'document.getElementById("dracodesk-gmail-close").addEventListener("click",function(){window.close();});'
    . 'setTimeout(function(){try{window.opener&&window.opener.postMessage({type:"dracodesk_gmail_oauth",ok:' . ($ok ? 'true' : 'false') . '},"*")}catch(e){}},300);';
  echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    .'<title>' . esc_html($title_en) . '</title></head>'
    .'<body style="margin:0;font-family:Segoe UI,Tahoma,Arial,sans-serif;background:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;">'
    .'<div style="background:#fff;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.08);max-width:460px;width:92%;padding:36px;text-align:center;">'
    .'<div style="width:56px;height:56px;line-height:56px;margin:0 auto 18px;border-radius:50%;font-size:26px;color:#fff;background:' . esc_attr($border) . ';">' . wp_kses_post($icon) . '</div>'
    .'<h1 style="font-size:19px;color:#0f172a;margin:0 0 10px;" dir="ltr">' . esc_html($title_en) . '</h1>'
    .'<p style="font-size:14px;color:#475569;line-height:1.7;margin:0 0 14px;" dir="ltr">' . esc_html($desc_en) . '</p>'
    .'<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;">'
    .'<h1 style="font-size:19px;color:#0f172a;margin:0 0 10px;" dir="rtl">' . esc_html($title_ar) . '</h1>'
    .'<p style="font-size:14px;color:#475569;line-height:1.9;margin:0;" dir="rtl">' . esc_html($desc_ar) . '</p>'
    .'<button id="dracodesk-gmail-close" style="margin-top:24px;background:#4f46e5;color:#fff;border:none;border-radius:10px;padding:12px 28px;font-size:14px;font-weight:bold;cursor:pointer;">Close / إغلاق</button>'
    .'</div>';
  wp_print_inline_script_tag($close_js);
  echo '</body></html>';
  exit;
}

/**
 * The free core keeps the routes, the permission check, the nonce, the OAuth
 * state/rate-limit shell and the result page. The BRAIN behind them — building
 * the authorize URL, exchanging the code and storing tokens — is answered by
 * the paid add-on. No add-on answer = no door: the route replies `module_locked`
 * instead of falling back to a local implementation.
 */
function dracodesk_gmail_api_register_routes(){

  register_rest_route('dracodesk/v1','/admin/gmail/status',array(
    'methods'=>'GET',
    'permission_callback'=>'dracodesk_rest_admin_permission',
    'callback'=>function(WP_REST_Request $req){
      return new WP_REST_Response(array('success'=>true,'data'=>dracodesk_gmail_api_payload_fragment()),200);
    }
  ));

  register_rest_route('dracodesk/v1','/admin/gmail/authorize-url',array(
    'methods'=>'POST',
    'permission_callback'=>'dracodesk_rest_admin_permission',
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }
      if (!dracodesk_gmail_api_module_enabled()){
        return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
      }
      if (!function_exists('dracodesk_addon_gmail_api_authorize_url')){
        return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
      }

      $result = dracodesk_addon_gmail_api_authorize_url();
      if ($result instanceof WP_REST_Response){
        return $result;
      }
      if (is_wp_error($result)){
        return $result;
      }
      return new WP_REST_Response(array('success'=>false,'error'=>'module_locked'),403);
    }
  ));

  // Public OAuth redirect endpoint (Google sends the administrator's browser
  // here without a REST nonce). It returns no account data: the add-on validates
  // its own single-use OAuth state and the stored owner's manage_options
  // capability before it exchanges the code or stores any token.
  register_rest_route('dracodesk/v1','/gmail/callback',array(
    'methods'=>'GET',
    'permission_callback'=>'__return_true',
    'callback'=>function(WP_REST_Request $req){
      if (!dracodesk_gmail_api_module_enabled() || !function_exists('dracodesk_addon_gmail_api_handle_callback')){
        dracodesk_gmail_api_page(false,
          'Gmail API is a Pro feature',
          'Gmail API ميزة مدفوعة',
          'Activate your DracoDesk licence to connect Gmail and send mail through Google\'s official API.',
          'قم بتفعيل ترخيص DracoDesk لتتمكن من ربط Gmail والإرسال عبر واجهة Google الرسمية.'
        );
      }
      // The add-on validates the state, exchanges the code, stores the tokens
      // and renders the free result page (which exits).
      dracodesk_addon_gmail_api_handle_callback();
      dracodesk_gmail_api_page(false,
        'Authorization could not be completed',
        'تعذر إكمال التفويض',
        'The authorization handler returned without a result. Please try again from the plugin settings page.',
        'لم يُرجع معالج التفويض نتيجة. حاول مجددًا من صفحة الإعدادات في الإضافة.'
      );
    }
  ));

  register_rest_route('dracodesk/v1','/admin/gmail/disconnect',array(
    'methods'=>'POST',
    'permission_callback'=>'dracodesk_rest_admin_permission',
    'callback'=>function(WP_REST_Request $req){
      if (function_exists('dracodesk_rest_check_nonce')){
        if (!dracodesk_rest_check_nonce()){
          return new WP_REST_Response(array('success'=>false,'error'=>'invalid_nonce'),403);
        }
      }
      // Cleanup stays free: revoking the Google grant must never require a licence.
      dracodesk_gmail_api_disconnect();
      return new WP_REST_Response(array('success'=>true,'data'=>dracodesk_gmail_api_payload_fragment()),200);
    }
  ));
}
add_action('rest_api_init','dracodesk_gmail_api_register_routes');
