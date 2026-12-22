<?php
if (!defined('ABSPATH')) { exit; }

$dracodesk_fav_ctx = isset($context) && is_array($context) ? $context : array();
$dracodesk_fav_button_id = isset($dracodesk_fav_ctx['button_id']) ? (string)$dracodesk_fav_ctx['button_id'] : '';
$dracodesk_fav_item_id = isset($dracodesk_fav_ctx['item_id']) ? (int)$dracodesk_fav_ctx['item_id'] : 0;
$dracodesk_fav_rest_url = isset($dracodesk_fav_ctx['rest_url']) ? esc_url_raw((string)$dracodesk_fav_ctx['rest_url']) : '';
$dracodesk_fav_wp_auth = !empty($dracodesk_fav_ctx['wp_auth']) ? '1' : '0';
$dracodesk_fav_labels = isset($dracodesk_fav_ctx['labels']) && is_array($dracodesk_fav_ctx['labels']) ? $dracodesk_fav_ctx['labels'] : array();

$dracodesk_fav_label_add = isset($dracodesk_fav_labels['add']) ? (string)$dracodesk_fav_labels['add'] : __('Add to favorites', 'dracodesk');
$dracodesk_fav_label_remove = isset($dracodesk_fav_labels['remove']) ? (string)$dracodesk_fav_labels['remove'] : __('Remove from favorites', 'dracodesk');
$dracodesk_fav_label_login_required = isset($dracodesk_fav_labels['login_required']) ? (string)$dracodesk_fav_labels['login_required'] : __('Sign in to add favorites', 'dracodesk');
$dracodesk_fav_msg_login_required = isset($dracodesk_fav_labels['login_required_toast']) ? (string)$dracodesk_fav_labels['login_required_toast'] : __('Please sign in first.', 'dracodesk');
$dracodesk_fav_msg_action_failed = isset($dracodesk_fav_labels['action_failed']) ? (string)$dracodesk_fav_labels['action_failed'] : __('Unable to complete the request.', 'dracodesk');
$dracodesk_fav_preview_mode = isset($dracodesk_fav_ctx['preview_mode']) ? sanitize_key((string)$dracodesk_fav_ctx['preview_mode']) : 'production';
if (!in_array($dracodesk_fav_preview_mode, array('production', 'static_preview', 'interactive_preview'), true)) {
  $dracodesk_fav_preview_mode = 'production';
}
$dracodesk_fav_initial_has = !empty($dracodesk_fav_ctx['initial_has']) ? '1' : '0';
$dracodesk_fav_initial_label = ($dracodesk_fav_initial_has === '1') ? $dracodesk_fav_label_remove : $dracodesk_fav_label_add;

if ($dracodesk_fav_button_id === '' || $dracodesk_fav_item_id <= 0 || $dracodesk_fav_rest_url === '') {
  return;
}
$dracodesk_fav_css = <<<'CSS'
  .dd-fav-liquid{display:inline-flex;flex-direction:column;align-items:center;gap:8px;border:0;background:transparent;padding:0;cursor:pointer;box-sizing:border-box;max-width:100%;vertical-align:middle;overflow:visible}
  .dd-fav-liquid__core{position:relative;width:64px;height:64px;border-radius:999px;border:1px solid #475569;background:#0f172a;overflow:hidden;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 2px 8px rgba(15,23,42,.65)}
  .dd-fav-liquid__fill{position:absolute;left:0;right:0;bottom:0;height:0;background:linear-gradient(180deg,#fb7185,#e11d48);transition:height .62s cubic-bezier(.25,.8,.25,1)}
  .dd-fav-liquid__wave{position:absolute;left:-8%;top:-5px;width:116%;height:9px;background:rgba(255,255,255,.4);border-radius:999px;opacity:0;animation:dd-fav-liquid-wave 1s ease-in-out infinite}
  .dd-fav-liquid[data-has="1"] .dd-fav-liquid__fill{height:100%}
  .dd-fav-liquid[data-has="1"] .dd-fav-liquid__wave{opacity:1}
  .dd-fav-liquid__icon{position:relative;z-index:1;color:#94a3b8;transition:color .3s ease}
  .dd-fav-liquid__icon svg{width:30px;height:30px}
  .dd-fav-liquid[data-has="1"] .dd-fav-liquid__icon{color:#fff}
  .dd-fav-liquid__label{font-size:11px;font-weight:800;color:#334155;line-height:1.1;text-align:center;max-width:120px}
  .dd-fav-liquid:disabled{opacity:.62;cursor:not-allowed}
  .dd-fav-liquid[aria-busy="true"]{cursor:progress}
  .dd-fav-liquid[data-preview-mode="static_preview"]{pointer-events:none}
  .dd-fav-liquid[data-preview-mode="static_preview"] *{animation:none!important;transition:none!important}
  @keyframes dd-fav-liquid-wave{0%,100%{transform:translateX(0) scaleY(1)}50%{transform:translateX(2px) scaleY(1.45)}}
CSS;
if ($dracodesk_fav_preview_mode !== 'production') {
  dracodesk_favorites_print_inline_css($dracodesk_fav_css);
} elseif (function_exists('wp_register_style') && function_exists('wp_add_inline_style')) {
  wp_register_style('dracodesk-favorites-liquid-style', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false);
  if (!wp_style_is('dracodesk-favorites-liquid-style', 'enqueued')) {
    wp_enqueue_style('dracodesk-favorites-liquid-style');
    wp_add_inline_style('dracodesk-favorites-liquid-style', $dracodesk_fav_css);
  }
}
?>

<button
  type="button"
  class="dd-fav-liquid"
  id="<?php echo esc_attr($dracodesk_fav_button_id); ?>"
  data-item-id="<?php echo (int)$dracodesk_fav_item_id; ?>"
  data-rest="<?php echo esc_attr($dracodesk_fav_rest_url); ?>"
  data-wp-auth="<?php echo esc_attr($dracodesk_fav_wp_auth); ?>"
  data-preview-mode="<?php echo esc_attr($dracodesk_fav_preview_mode); ?>"
  data-has="<?php echo esc_attr($dracodesk_fav_initial_has); ?>"
  aria-pressed="<?php echo $dracodesk_fav_initial_has === '1' ? 'true' : 'false'; ?>"
  title="<?php echo esc_attr($dracodesk_fav_initial_label); ?>"
  data-label-add="<?php echo esc_attr($dracodesk_fav_label_add); ?>"
  data-label-remove="<?php echo esc_attr($dracodesk_fav_label_remove); ?>"
  data-label-login-required="<?php echo esc_attr($dracodesk_fav_label_login_required); ?>"
  data-msg-login-required="<?php echo esc_attr($dracodesk_fav_msg_login_required); ?>"
  data-msg-action-failed="<?php echo esc_attr($dracodesk_fav_msg_action_failed); ?>"
>
  <span class="dd-fav-liquid__core">
    <span class="dd-fav-liquid__fill" aria-hidden="true">
      <span class="dd-fav-liquid__wave"></span>
    </span>
    <span class="dd-fav-liquid__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 21.3l-1.3-1.2C5.3 15.3 2 12.4 2 8.7a5.2 5.2 0 0 1 9.9-2.1 5.2 5.2 0 0 1 10.1 2.1c0 3.7-3.3 6.6-8.7 11.4L12 21.3z"/>
      </svg>
    </span>
  </span>
  <span class="dd-fav-liquid__label"><?php echo esc_html($dracodesk_fav_initial_label); ?></span>
</button>

<?php if ($dracodesk_fav_preview_mode !== 'static_preview') :
$dracodesk_fav_js = <<<'JS'
(function () {
  try {
    var button = document.getElementById(__DRACODESK_FAV_BUTTON_ID__);
    if (!button) return;

    var itemId = parseInt(button.getAttribute('data-item-id') || '0', 10);
    var restUrl = String(button.getAttribute('data-rest') || '');
    if (!itemId || !restUrl) return;
    if (restUrl.slice(-1) !== '/') restUrl += '/';

    var wpAuth = button.getAttribute('data-wp-auth') === '1';
    var labelEl = button.querySelector('.dd-fav-liquid__label');

    var labelAdd = button.getAttribute('data-label-add') || 'Add to favorites';
    var labelRemove = button.getAttribute('data-label-remove') || 'Remove from favorites';
    var labelLoginRequired = button.getAttribute('data-label-login-required') || 'Sign in to add favorites';
    var msgLoginRequired = button.getAttribute('data-msg-login-required') || 'Please sign in first.';
    var msgActionFailed = button.getAttribute('data-msg-action-failed') || 'Unable to complete the request.';
    var previewMode = String(button.getAttribute('data-preview-mode') || 'production');

    var token = null;
    try { token = localStorage.getItem('dracodesk_token'); } catch (err) { token = null; }

    var authOk = !!token || wpAuth;
    var fav = button.getAttribute('data-has') === '1';
    var gen = 0; // Optimistic generation: a server response may paint only if no newer click happened after it was sent.

    function getHeaders(includeJson) {
      var headers = includeJson ? { 'Content-Type': 'application/json' } : {};
      if (token) {
        headers['X-Customer-Token'] = token;
        headers['Authorization'] = 'Bearer ' + token;
      }
      return headers;
    }

    function setVisualState() {
      button.setAttribute('data-has', fav ? '1' : '0');
      if (labelEl) labelEl.textContent = fav ? labelRemove : labelAdd;
      button.setAttribute('title', fav ? labelRemove : labelAdd);
      button.setAttribute('aria-pressed', fav ? 'true' : 'false');
    }

    // Beautiful non-blocking toast (replaces the raw browser alert).
    // Self-contained: one shared root + one injected stylesheet per page.
    function ensureToastRoot() {
      var root = document.getElementById('dracodesk-fav-toast-root');
      if (root) return root;
      root = document.createElement('div');
      root.id = 'dracodesk-fav-toast-root';
      root.setAttribute('aria-live', 'polite');
      document.body.appendChild(root);
      if (!document.__dracodeskFavToastCss) {
        document.__dracodeskFavToastCss = true;
        var css = document.createElement('style');
        css.setAttribute('data-dracodesk-fav-toast', '1');
        css.textContent = '#dracodesk-fav-toast-root{position:fixed;inset-inline:0;bottom:24px;z-index:999999;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;padding:0 16px;box-sizing:border-box}'
          + '.dracodesk-fav-toast{display:flex;align-items:center;gap:10px;max-width:min(420px,calc(100vw - 32px));background:rgba(17,24,39,.96);color:#f9fafb;font-size:13.5px;font-weight:600;line-height:1.5;padding:11px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.12);box-shadow:0 18px 45px rgba(0,0,0,.35);box-sizing:border-box;text-align:center;animation:dracodesk-fav-toast-in .32s cubic-bezier(.2,.9,.3,1.15)}'
          + '.dracodesk-fav-toast.is-leaving{opacity:0;transform:translateY(8px);transition:opacity .3s ease,transform .3s ease}'
          + '.dracodesk-fav-toast__dot{width:8px;height:8px;border-radius:999px;background:#f87171;flex-shrink:0}'
          + '.dracodesk-fav-toast--login .dracodesk-fav-toast__dot{background:#60a5fa}'
          + '.dracodesk-fav-toast__text{overflow-wrap:anywhere}'
          + '@keyframes dracodesk-fav-toast-in{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:none}}'
          + '@media (prefers-reduced-motion:reduce){.dracodesk-fav-toast{animation:none}}';
        document.head.appendChild(css);
      }
      return root;
    }

    function toast(message, kind) {
      if (!message) return;
      try {
        var root = ensureToastRoot();
        while (root.children.length >= 3) root.removeChild(root.firstChild);
        var el = document.createElement('div');
        el.className = 'dracodesk-fav-toast dracodesk-fav-toast--' + (kind === 'login' ? 'login' : 'error');
        el.setAttribute('role', 'status');
        var dot = document.createElement('span');
        dot.className = 'dracodesk-fav-toast__dot';
        dot.setAttribute('aria-hidden', 'true');
        var txt = document.createElement('span');
        txt.className = 'dracodesk-fav-toast__text';
        txt.textContent = message;
        el.appendChild(dot);
        el.appendChild(txt);
        root.appendChild(el);
        setTimeout(function () {
          el.classList.add('is-leaving');
          setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
        }, 2800);
      } catch (e) {
        window.alert(message);
      }
    }

    function parseJsonSafe(response) {
      return response.json().catch(function () { return null; });
    }

    function setBusy(busy) {
      button.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    function hasSuccess(json) {
      return !!(json && json.success && json.data && typeof json.data.has !== 'undefined');
    }

    // Reconcile with server truth after a failed toggle (rare). Never fights newer clicks.
    function resync() {
      var g = gen;
      setBusy(true);
      fetch(restUrl + 'dracodesk/v1/customer/favorites/has/' + itemId, {
        credentials: 'include',
        headers: getHeaders(false),
      })
        .then(parseJsonSafe)
        .then(function (json) {
          if (g !== gen) return;
          if (hasSuccess(json)) {
            var serverFav = !!json.data.has;
            if (serverFav !== fav) {
              fav = serverFav;
              setVisualState();
            }
          }
        })
        .catch(function () {})
        .finally(function () {
          if (g === gen) setBusy(false);
        });
    }

    function sendToggle(myGen) {
      setBusy(true);
      fetch(restUrl + 'dracodesk/v1/customer/favorites/toggle', {
        method: 'POST',
        headers: getHeaders(true),
        credentials: 'include',
        body: JSON.stringify({ item_id: itemId }),
      })
        .then(parseJsonSafe)
        .then(function (json) {
          if (myGen !== gen) return; // superseded by a newer click; its response owns the UI
          if (hasSuccess(json)) {
            var serverFav = !!json.data.has;
            if (serverFav !== fav) {
              fav = serverFav;
              setVisualState();
            }
            setBusy(false);
            return;
          }
          // Failure of the latest click: roll back the optimistic paint, inform, resync.
          fav = !fav;
          setVisualState();
          setBusy(false);
          if (json && json.error === 'unauthorized') {
            toast(msgLoginRequired, 'login');
            return;
          }
          toast(msgActionFailed, 'error');
          resync();
        })
        .catch(function () {
          if (myGen !== gen) return;
          fav = !fav;
          setVisualState();
          setBusy(false);
          toast(msgActionFailed, 'error');
          resync();
        });
    }

    if (previewMode === 'interactive_preview') {
      setVisualState();
      button.disabled = false;
      button.addEventListener('click', function () {
        fav = !fav;
        setVisualState();
      });
      return;
    }

    if (!authOk) {
      button.disabled = true;
      button.setAttribute('aria-pressed', 'false');
      if (labelEl) labelEl.textContent = labelLoginRequired;
      button.setAttribute('title', labelLoginRequired);
      return;
    }

    // Initial truth, non-blocking: the button stays clickable and any user
    // click wins over this response.
    setBusy(true);
    fetch(restUrl + 'dracodesk/v1/customer/favorites/has/' + itemId, {
      credentials: 'include',
      headers: getHeaders(false),
    })
      .then(parseJsonSafe)
      .then(function (json) {
        if (gen !== 0) return;
        if (hasSuccess(json)) {
          fav = !!json.data.has;
          setVisualState();
          return;
        }
        if (json && json.error === 'unauthorized') {
          button.disabled = true;
          button.setAttribute('aria-pressed', 'false');
          if (labelEl) labelEl.textContent = labelLoginRequired;
          button.setAttribute('title', labelLoginRequired);
        }
      })
      .catch(function () {})
      .finally(function () {
        if (gen === 0) setBusy(false);
      });

    button.addEventListener('click', function () {
      if (button.disabled) {
        toast(msgLoginRequired, 'login');
        return;
      }

      // Optimistic: paint instantly, sync in background.
      fav = !fav;
      gen++;
      setVisualState();
      sendToggle(gen);
    });
  } catch (e) {}
})();
JS;
$dracodesk_fav_js = str_replace('__DRACODESK_FAV_BUTTON_ID__', wp_json_encode($dracodesk_fav_button_id), $dracodesk_fav_js);
if ($dracodesk_fav_preview_mode !== 'production') {
  wp_print_inline_script_tag($dracodesk_fav_js);
} elseif (function_exists('wp_register_script') && function_exists('wp_add_inline_script')) {
  wp_register_script('dracodesk-favorites-liquid-script', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false, true);
  wp_enqueue_script('dracodesk-favorites-liquid-script');
  wp_add_inline_script('dracodesk-favorites-liquid-script', $dracodesk_fav_js);
}
endif;
?>
