<?php
if (!defined('ABSPATH')) { exit; }

/**
 * Background Database Setup Scheduler
 *
 * Implements the 3-layer activation strategy:
 *  1. Instant:   essential tables created synchronously on activation.
 *  2. Background: remaining tables created via wp_schedule_single_event().
 *  3. Fallback:   if WP-Cron is disabled or fails, a synchronous catch-up runs
 *                 on the next admin request so the plugin never stays broken.
 *
 * Completion is tracked via the option `dracodesk_db_setup_complete`:
 *   - 'no'  : setup pending (essential tables exist, background pending)
 *   - 'yes' : all tables created successfully
 * A lock option `dracodesk_db_setup_running` prevents concurrent executions.
 */

define('DRACODESK_SETUP_HOOK', 'dracodesk_setup_db');

/**
 * Schedule the background database setup event (idempotent).
 * Called from the activation hook and after upgrades.
 */
function dracodesk_schedule_background_setup(){
    if (!wp_next_scheduled(DRACODESK_SETUP_HOOK)) {
        // +1 second: defer to the next cron tick so activation returns immediately.
        wp_schedule_single_event(time() + 1, DRACODESK_SETUP_HOOK);
    }
}

/**
 * Unschedule the background setup event (used by deactivation).
 */
function dracodesk_unschedule_background_setup(){
    $timestamp = wp_next_scheduled(DRACODESK_SETUP_HOOK);
    if ($timestamp) {
        wp_unschedule_event($timestamp, DRACODESK_SETUP_HOOK);
    }
}

/**
 * Mark setup as pending (essential tables done, background not yet).
 */
function dracodesk_mark_setup_pending(){
    update_option('dracodesk_db_setup_complete', 'no');
    update_option('dracodesk_db_setup_started_at', time(), false);
    delete_option('dracodesk_db_setup_running');
    dracodesk_schedule_background_setup();
}

/**
 * Background task callback: creates the remaining tables + runs migrations.
 * Protected by a lock to prevent concurrent runs (e.g. overlapping cron + fallback).
 */
function dracodesk_run_background_setup(){
    // Already complete? nothing to do.
    if (get_option('dracodesk_db_setup_complete', 'no') === 'yes') {
        return;
    }

    if (dracodesk_setup_pending_seconds() === 0) {
        update_option('dracodesk_db_setup_started_at', time(), false);
    }

    // الجداول موجودة بالفعل (حالة قديمة/فشل سابق في الحالة فقط): لا داعي لإعادة التثبيت.
    if (dracodesk_db_setup_complete_raw()) {
        update_option('dracodesk_db_setup_complete', 'yes');
        delete_option('dracodesk_db_setup_started_at');
        return;
    }

    // Acquire lock (15 minute TTL to recover from a crashed process).
    $running = get_option('dracodesk_db_setup_running', '0');
    $running_ts = is_numeric($running) ? (int) $running : 0;
    $now = time();
    if ($running_ts && ($now - $running_ts) < 900 && ($now - $running_ts) > 0) {
        // Another process is within the lock window; skip this run.
        return;
    }
    update_option('dracodesk_db_setup_running', $now);

    try {
        dracodesk_install_db_background();
    } catch (Throwable $e) {
        // Release the lock so the next run can retry; do not mark complete.
        update_option('dracodesk_db_setup_running', '0');
        if (defined('WP_DEBUG') && WP_DEBUG) {
            dracodesk_debug_log('[DRACODESK SETUP] background setup failed: ' . $e->getMessage());
        }
        return;
    }

    // Verify completion via representative tables.
    $complete = dracodesk_db_setup_complete_raw();
    update_option('dracodesk_db_setup_running', '0');
    if ($complete) {
        update_option('dracodesk_db_setup_complete', 'yes');
        delete_option('dracodesk_db_setup_started_at');
        return;
    }

    $missing = dracodesk_setup_missing_tables();
    if (defined('WP_DEBUG') && WP_DEBUG) {
        dracodesk_debug_log('[DRACODESK SETUP] background setup incomplete; missing: ' . implode(',', $missing));
    }

    // صمّام أمان: لا نُبقي الواجهة محجوبة للأبد إذا كانت الجداول الأساسية موجودة.
    if (dracodesk_setup_pending_seconds() >= 300 && dracodesk_setup_essential_tables_exist()) {
        dracodesk_force_setup_complete('background-timeout');
    }
}
add_action(DRACODESK_SETUP_HOOK, 'dracodesk_run_background_setup');

/**
 * الجداول التي يجب توفرها لاعتبار التجهيز مكتملاً.
 *
 * ملاحظة مهمة: لا نُدرج جداول نظام الموظفين هنا (staff_audit/staff_shifts)
 * لأن النظام موقوف حالياً؛ اشتراطها كان يجعل شاشة "جارٍ التجهيز" تبقى للأبد
 * إذا لم يُنشأ أحد جداولها لأي سبب.
 *
 * @return array<int,string>
 */
function dracodesk_setup_required_tables(){
    $tables = array('loyalty_transactions', 'tickets', 'coupons', 'orders');
    $tables = (array) apply_filters('dracodesk_setup_required_tables', $tables);
    return array_values(array_filter($tables, 'is_string'));
}

/**
 * @return array<int,string> أسماء الجداول المفقودة من قائمة الاكتمال.
 */
function dracodesk_setup_missing_tables(){
    if (!function_exists('dracodesk_table_exists')) {
        return array();
    }

    $missing = array();
    foreach (dracodesk_setup_required_tables() as $table) {
        if ($table !== '' && !dracodesk_table_exists($table)) {
            $missing[] = $table;
        }
    }
    return $missing;
}

/**
 * الجداول الأساسية التي لا يعمل الأدمِن بدونها إطلاقاً.
 */
function dracodesk_setup_essential_tables_exist(){
    if (!function_exists('dracodesk_table_exists')) {
        return false;
    }

    foreach (array('customers', 'settings', 'options', 'sessions') as $table) {
        if (!dracodesk_table_exists($table)) {
            return false;
        }
    }
    return true;
}

function dracodesk_setup_pending_seconds(){
    $started = (int) get_option('dracodesk_db_setup_started_at', 0);
    if ($started <= 0) {
        return 0;
    }
    return max(0, time() - $started);
}

/**
 * إنهاء التجهيز قسراً (بعد مهلة) حتى لا تبقى الواجهة محجوبة للأبد.
 * تُسجّل الجداول الناقصة إن كان WP_DEBUG مفعّلاً.
 */
function dracodesk_force_setup_complete(string $reason = ''){
    $missing = dracodesk_setup_missing_tables();
    update_option('dracodesk_db_setup_complete', 'yes');
    delete_option('dracodesk_db_setup_running');
    delete_option('dracodesk_db_setup_started_at');
    delete_option('dracodesk_db_setup_last_attempt');

    if (defined('WP_DEBUG') && WP_DEBUG) {
        dracodesk_debug_log('[DRACODESK SETUP] forced complete (' . $reason . '); missing: ' . implode(',', $missing));
    }
}

/**
 * Raw completion check (bypasses the option flag) used internally after setup.
 *
 * @return bool
 */
function dracodesk_db_setup_complete_raw(){
    if (!function_exists('dracodesk_table_exists')) {
        return false;
    }
    return dracodesk_setup_missing_tables() === array();
}

/**
 * Fallback layer: runs on admin pages (admin_init) to catch up the background
 * setup if WP-Cron is disabled or the scheduled event never fired.
 *
 * Executed only for users with manage_options to limit overhead, and only when
 * the setup is still pending. Uses the same lock as the cron path.
 */
function dracodesk_admin_fallback_setup(){
    if (!current_user_can('manage_options')) {
        return;
    }
    if (get_option('dracodesk_db_setup_complete', 'no') === 'yes') {
        return;
    }
    // زر الإصلاح اليدوي له معالجه المستقل؛ لا نكرر العمل.
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    if (isset($_GET['dracodesk_repair_setup'])) {
        return;
    }

    if (dracodesk_setup_pending_seconds() === 0) {
        update_option('dracodesk_db_setup_started_at', time(), false);
    }

    // الجداول موجودة بالفعل (حالة قديمة/فشل سابق في الحالة فقط): لا داعي لإعادة التثبيت.
    if (dracodesk_db_setup_complete_raw()) {
        update_option('dracodesk_db_setup_complete', 'yes');
        delete_option('dracodesk_db_setup_started_at');
        return;
    }
    // Only on the plugin's own admin pages OR dashboard (avoid running on every
    // admin-ajax call). This keeps the fallback lightweight and targeted.
    $screen = function_exists('get_current_screen') ? get_current_screen() : null;
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $on_plugin_page = isset($_GET['page']) && strpos(sanitize_key(wp_unslash((string) $_GET['page'])), 'dracodesk') === 0;
    if (!$on_plugin_page && $screen && $screen->base === 'dashboard') {
        // Allow on dashboard too, but nowhere else by default.
    } elseif (!$on_plugin_page) {
        return;
    }

    // Respect the lock window.
    $running = get_option('dracodesk_db_setup_running', '0');
    $running_ts = is_numeric($running) ? (int) $running : 0;
    $now = time();
    if ($running_ts && ($now - $running_ts) < 900 && ($now - $running_ts) > 0) {
        return; // Cron path is handling it.
    }
    update_option('dracodesk_db_setup_running', $now);

    try {
        dracodesk_install_db_background();
    } catch (Throwable $e) {
        update_option('dracodesk_db_setup_running', '0');
        if (defined('WP_DEBUG') && WP_DEBUG) {
            dracodesk_debug_log('[DRACODESK SETUP] fallback setup failed: ' . $e->getMessage());
        }
        return;
    }

    update_option('dracodesk_db_setup_running', '0');
    if (dracodesk_db_setup_complete_raw()) {
        update_option('dracodesk_db_setup_complete', 'yes');
        delete_option('dracodesk_db_setup_started_at');
        return;
    }

    $missing = dracodesk_setup_missing_tables();
    if (defined('WP_DEBUG') && WP_DEBUG) {
        dracodesk_debug_log('[DRACODESK SETUP] fallback setup incomplete; missing: ' . implode(',', $missing));
    }

    if (dracodesk_setup_pending_seconds() >= 300 && dracodesk_setup_essential_tables_exist()) {
        dracodesk_force_setup_complete('fallback-timeout');
    }
}
add_action('admin_init', 'dracodesk_admin_fallback_setup');

/**
 * Admin notice shown when the database setup is still in progress.
 */
function dracodesk_setup_in_progress_notice(){
    if (!current_user_can('manage_options')) {
        return;
    }
    if (get_option('dracodesk_db_setup_complete', 'no') === 'yes') {
        return;
    }
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $on_plugin_page = isset($_GET['page']) && strpos(sanitize_key(wp_unslash((string) $_GET['page'])), 'dracodesk') === 0;
    if (!$on_plugin_page) {
        return;
    }
    echo '<div class="notice notice-info dracodesk-setup-notice"><p>';
    echo esc_html__('The plugin database is being prepared in the background. Some sections may be temporarily unavailable. Setup will complete automatically in a moment.', 'dracodesk');
    echo '</p></div>';
}
add_action('admin_notices', 'dracodesk_setup_in_progress_notice');

/**
 * تنبيه عند اكتمال التجهيز مع بقاء جداول اختيارية ناقصة.
 * لا يحجب الواجهة، لكنه يمنح المدير زر إعادة محاولة.
 */
function dracodesk_setup_missing_notice(){
    if (!current_user_can('manage_options')) {
        return;
    }
    if (get_option('dracodesk_db_setup_complete', 'no') !== 'yes') {
        return;
    }

    $missing = dracodesk_setup_missing_tables();
    if ($missing === array()) {
        return;
    }

    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only request parameter; no state is changed.
    $on_plugin_page = isset($_GET['page']) && strpos(sanitize_key(wp_unslash((string) $_GET['page'])), 'dracodesk') === 0;
    if (!$on_plugin_page) {
        return;
    }

    $repair_url = wp_nonce_url(
        admin_url('admin.php?page=dracodesk&dracodesk_repair_setup=1'),
        'dracodesk_repair_setup'
    );

    echo '<div class="notice notice-warning"><p>';
    echo esc_html(sprintf(
        'بعض جداول الإضافة غير موجودة: %s. قد لا تعمل بعض الأقسام حتى تُنشأ.',
        implode(', ', $missing)
    ));
    echo '</p><p><a class="button" href="' . esc_url($repair_url) . '">إعادة محاولة إنشاء الجداول</a></p></div>';
}
add_action('admin_notices', 'dracodesk_setup_missing_notice');

/**
 * معالج زر إعادة المحاولة اليدوي (admin فقط، nonce محقّق).
 */
function dracodesk_handle_manual_setup_repair(){
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Nonce is verified below with check_admin_referer().
    if (!isset($_GET['dracodesk_repair_setup'])) {
        return;
    }
    if (!current_user_can('manage_options')) {
        return;
    }
    check_admin_referer('dracodesk_repair_setup');

    dracodesk_install_db_background();

    if (dracodesk_db_setup_complete_raw()) {
        update_option('dracodesk_db_setup_complete', 'yes');
        delete_option('dracodesk_db_setup_started_at');
        delete_option('dracodesk_db_setup_last_attempt');
    }

    wp_safe_redirect(admin_url('admin.php?page=dracodesk'));
    exit;
}
add_action('admin_init', 'dracodesk_handle_manual_setup_repair');

/**
 * REST endpoint: GET /dracodesk/v1/setup-status
 * Returns the current DB setup state so the React admin can render the
 * "preparing" screen instead of erroring out.
 */
/**
 * يفحص ملفات PHP المحمّلة (النواة + الإضافة) بحثاً عن BOM في بدايتها.
 * BOM قبل <?php يُطبع في كل استجابة ويكسر JSON.
 *
 * @return array<int,string>
 */
function dracodesk_find_bom_files(){
    $roots = array();
    if (defined('DRACODESK_PATH')) {
        $roots[] = (string) DRACODESK_PATH;
    }
    if (defined('DRACODESK_ADDON_PATH')) {
        $roots[] = (string) DRACODESK_ADDON_PATH;
    }

    $found = array();
    foreach ($roots as $root) {
        if ($root === '' || !is_dir($root)) {
            continue;
        }

        try {
            $iterator = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
                RecursiveIteratorIterator::LEAVES_ONLY
            );
        } catch (\Throwable $e) {
            continue;
        }

        $normalized_root = rtrim(str_replace('\\', '/', $root), '/');
        foreach ($iterator as $file) {
            if (!$file instanceof \SplFileInfo || !$file->isFile()) {
                continue;
            }
            if (strtolower($file->getExtension()) !== 'php') {
                continue;
            }

            $normalized = str_replace('\\', '/', $file->getPathname());
            if (
                strpos($normalized, '/release/') !== false
                || strpos($normalized, '/vendor/') !== false
                || strpos($normalized, '/node_modules/') !== false
            ) {
                continue;
            }

            $head = file_get_contents($file->getPathname(), false, null, 0, 3);
            if (!is_string($head)) {
                continue;
            }

            if ($head === "\xEF\xBB\xBF") {
                $found[] = str_replace($normalized_root, '', $normalized);
            }
        }
    }

    return array_values(array_unique($found));
}

/**
 * بيانات تشخيصية شاملة لشاشة التجهيز (بدون أي أسرار).
 * تُعاد فقط للمدير وعند طلب diagnostic=1.
 *
 * @return array<string,mixed>
 */
function dracodesk_setup_diagnostic(){
    global $wpdb;

    $table_names = array(
        'customers', 'settings', 'options', 'sessions',
        'loyalty_transactions', 'tickets', 'coupons', 'orders',
        'staff_roles', 'staff_assignments', 'staff_audit', 'staff_shifts', 'staff_activity_logs',
        'messages', 'support_logs',
    );

    $tables = array();
    foreach ($table_names as $table) {
        $tables[$table] = function_exists('dracodesk_table_exists')
            ? (bool) dracodesk_table_exists($table)
            : null;
    }

    $flags = function_exists('dracodesk_core_feature_flags') ? dracodesk_core_feature_flags() : array();

    return array(
        'generated_at' => current_time('mysql'),
        'versions' => array(
            'plugin' => defined('DRACODESK_VERSION') ? (string) DRACODESK_VERSION : '',
            'db_constant' => defined('DRACODESK_DB_VERSION') ? (string) DRACODESK_DB_VERSION : '',
            'db_option' => (string) get_option('dracodesk_db_version', ''),
            'wordpress' => (string) get_bloginfo('version'),
            'php' => PHP_VERSION,
        ),
        'setup' => array(
            'complete_option' => (string) get_option('dracodesk_db_setup_complete', 'no'),
            'complete_raw' => dracodesk_db_setup_complete_raw(),
            'required_tables' => dracodesk_setup_required_tables(),
            'missing_tables' => dracodesk_setup_missing_tables(),
            'essential_tables_exist' => dracodesk_setup_essential_tables_exist(),
            'started_at' => (int) get_option('dracodesk_db_setup_started_at', 0),
            'pending_seconds' => dracodesk_setup_pending_seconds(),
            'running_lock' => (string) get_option('dracodesk_db_setup_running', '0'),
            'last_attempt' => (int) get_option('dracodesk_db_setup_last_attempt', 0),
            'next_cron_event' => function_exists('wp_next_scheduled') ? wp_next_scheduled(DRACODESK_SETUP_HOOK) : null,
            'disable_wp_cron' => defined('DISABLE_WP_CRON') ? (bool) DISABLE_WP_CRON : false,
            'alternate_wp_cron' => defined('ALTERNATE_WP_CRON') ? (bool) ALTERNATE_WP_CRON : false,
            'doing_cron' => defined('DOING_CRON') ? (bool) DOING_CRON : false,
        ),
        'tables' => $tables,
        'staff' => array(
            'beta_defined' => defined('DRACODESK_STAFF_BETA') ? (bool) DRACODESK_STAFF_BETA : false,
            'module_active' => function_exists('dracodesk_staff_module_active')
                ? (bool) dracodesk_staff_module_active()
                : null,
            'flags' => array(
                'staff_roles' => isset($flags['staff_roles']) ? (int) $flags['staff_roles'] : null,
                'staff_shifts' => isset($flags['staff_shifts']) ? (int) $flags['staff_shifts'] : null,
            ),
        ),
        'environment' => array(
            'sodium' => function_exists('sodium_crypto_sign_verify_detached'),
            'openssl' => extension_loaded('openssl'),
            'db_last_error' => isset($wpdb->last_error) ? (string) $wpdb->last_error : '',
            'bom_files' => dracodesk_find_bom_files(),
        ),
    );
}

function dracodesk_register_setup_status_route(){
    register_rest_route('dracodesk/v1', '/setup-status', array(
        'methods' => 'GET',
        'permission_callback' => function () {
            return dracodesk_admin_permission_check();
        },
        'callback' => function (WP_REST_Request $request) {
            $complete = (get_option('dracodesk_db_setup_complete', 'no') === 'yes');

            if (!$complete) {
                if (dracodesk_setup_pending_seconds() === 0) {
                    update_option('dracodesk_db_setup_started_at', time(), false);
                }

                // إن كانت الجداول موجودة فعلاً (الحالة مجرد علم قديم)، أنهِ فوراً بلا إعادة تثبيت.
                if (dracodesk_db_setup_complete_raw()) {
                    update_option('dracodesk_db_setup_complete', 'yes');
                    delete_option('dracodesk_db_setup_started_at');
                    $complete = true;
                }

                // طلبات REST لا تُشغّل admin_init، لذلك نسمح بمحاولة إصلاح
                // واحدة كل 60 ثانية أثناء عرض شاشة التجهيز بدل الاعتماد على الكرون.
                $last_attempt = (int) get_option('dracodesk_db_setup_last_attempt', 0);
                if (!$complete && (time() - $last_attempt) > 60) {
                    update_option('dracodesk_db_setup_last_attempt', time(), false);

                    // لا ننتظر 15 دقيقة إذا كانت المحاولة السابقة قد تعطّلت.
                    $running = (int) get_option('dracodesk_db_setup_running', 0);
                    if ($running > 0 && (time() - $running) > 120) {
                        delete_option('dracodesk_db_setup_running');
                    }

                    dracodesk_run_background_setup();
                    $complete = (get_option('dracodesk_db_setup_complete', 'no') === 'yes');
                }

                // صمّام أمان: لا نُبقي الواجهة محجوبة للأبد.
                if (!$complete && dracodesk_setup_pending_seconds() >= 300 && dracodesk_setup_essential_tables_exist()) {
                    dracodesk_force_setup_complete('status-timeout');
                    $complete = true;
                }
            }

            $data = array(
                'complete' => $complete,
                'setup_complete' => $complete, // alias for clarity
                'missing_tables' => dracodesk_setup_missing_tables(),
                'pending_seconds' => dracodesk_setup_pending_seconds(),
            );

            // تشخيص اختياري للمدير فقط: لا يزيد حجم الاستطلاع العادي.
            if ((string) $request->get_param('diagnostic') !== '' && current_user_can('manage_options')) {
                $data['diagnostic'] = dracodesk_setup_diagnostic();
            }

            return new WP_REST_Response(array(
                'success' => true,
                'data' => $data,
            ), 200);
        },
    ));
}
add_action('rest_api_init', 'dracodesk_register_setup_status_route');