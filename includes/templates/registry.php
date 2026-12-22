<?php
/**
 * Template Registry System
 * نظام تسجيل القوالب
 * 
 * Manages all templates (core and add-ons) with dynamic loading support
 * يدير جميع القوالب (الأساسية والإضافات) مع دعم التحميل الديناميكي
 * 
 * @package DracoDesk
 * @since 1.0.0
 */

if (!defined('ABSPATH')) {
    exit;
}

class DracoDesk_Template_Registry {
    
    /**
     * All registered templates
     * جميع القوالب المسجلة
     * 
     * @var array
     */
    private static $templates = array();
    
    /**
     * Whether the registry has been initialized
     * هل تم تهيئة النظام
     * 
     * @var bool
     */
    private static $initialized = false;
    
    /**
     * Initialize the registry
     * تهيئة نظام التسجيل
     */
    public static function init() {
        if (self::$initialized) {
            return;
        }

        // يُرفع العلم قبل الـaction لا بعده:
        // أي مستهلك يستدعي get_template()/get_templates() من داخل
        // `dracodesk_register_templates` كان يعيد تشغيل init() إلى ما لا
        // نهاية (العلم ما زال false في منتصف التهيئة) ⇒ نفاد الذاكرة.
        self::$initialized = true;

        // Register core templates first
        // تسجيل القوالب الأساسية أولاً
        self::register_core_templates();

        // Allow Add-ons to register their templates
        // السماح للإضافات بتسجيل قوالبها
        do_action('dracodesk_register_templates', __CLASS__);

        // Validate all registered templates
        // التحقق من جميع القوالب المسجلة
        self::validate_templates();
    }
    
    /**
     * Register core templates
     * تسجيل القوالب الأساسية
     */
    private static function register_core_templates() {
        // Registration Forms - نماذج التسجيل
        self::register_template(array(
            'id'          => 'basic_registration',
            'name'        => __('Basic Glow Registration', 'dracodesk'),
            'name_ar'     => 'نموذج التسجيل Basic Glow',
            'type'        => 'registration_form',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/forms/AuthForm_basic/main',
            'preview'     => DRACODESK_URL . 'assets/previews/default-reg.webp',
            'description' => __('Modern elevated auth form with optional custom background', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        // The remaining four paid registration templates are registered from the
        // add-on through `dracodesk_register_templates` (source: addon).
        // Vitrine, Prime Gateway and Cobalt are free templates registered here (core).
        self::register_template(array(
            'id'          => 'vitrine_registration',
            'name'        => __('Vitrine Registration', 'dracodesk'),
            'name_ar'     => 'نموذج تسجيل Vitrine',
            'type'        => 'registration_form',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/forms/AuthForm_Vitrine/main',
            'description' => __('Marketing-focused registration form with slides', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        self::register_template(array(
            'id'          => 'prime_gateway_registration',
            'name'        => __('Prime Gateway Registration', 'dracodesk'),
            'name_ar'     => 'نموذج تسجيل Prime Gateway',
            'type'        => 'registration_form',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/forms/AuthForm_Prime_Gateway/main',
            'description' => __('Minimal centered auth form with a slate accent', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        self::register_template(array(
            'id'          => 'cobalt_registration',
            'name'        => __('Cobalt Registration', 'dracodesk'),
            'name_ar'     => 'نموذج تسجيل Cobalt',
            'type'        => 'registration_form',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/forms/AuthForm_Cobalt/main',
            'description' => __('Clean, minimal auth card with a blue accent', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        // Customer Dashboards - لوحات تحكم العملاء
        self::register_template(array(
            'id'          => 'default_dashboard',
            'name'        => __('Default Dashboard', 'dracodesk'),
            'name_ar'     => 'لوحة التحكم الافتراضية',
            'type'        => 'dashboard',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/customer/templates/default/Dashboard',
            'preview'     => DRACODESK_URL . 'assets/previews/default-dash.webp',
            'description' => __('Full-featured customer dashboard', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        self::register_template(array(
            'id'          => 'vellum',
            'name'        => __('Vellum Dashboard', 'dracodesk'),
            'name_ar'     => 'لوحة تحكم Vellum',
            'type'        => 'dashboard',
            'version'     => '1.0.0',
            'author'      => 'DracoDesk Team',
            'source'      => 'core',
            'js_module'   => 'src/customer/templates/Vellum/VellumDashboard',
            'preview'     => DRACODESK_URL . 'assets/previews/vellum-dash.webp',
            'description' => __('Paper-ledger light dashboard with flat ink tones and a deep-green accent', 'dracodesk'),
            'requires'    => array(
                'dracodesk_min' => '1.0.0'
            )
        ));

        // The paid dashboard templates (lumina/vellum/glass) moved to the add-on and
        // are registered there through `dracodesk_register_templates` (source:
        // addon); the free plugin keeps only the default.
    }
    
    /**
     * Public API: Register a template
     * واجهة عامة: تسجيل قالب
     * 
     * @param array $args Template arguments
     * @return bool|WP_Error True on success, WP_Error on failure
     */
    public static function register_template($args) {
        $defaults = array(
            'id'          => '',
            'name'        => '',
            'name_ar'     => '', // Arabic name
            'type'        => '', // registration_form, dashboard, add_to_cart
            'version'     => '1.0.0',
            'author'      => '',
            'source'      => 'addon', // 'core' or 'addon'
            'plugin_file' => '', // For Add-ons: __FILE__ of the add-on plugin
            'js_module'   => '', // For core: relative path in src/
            'js_url'      => '', // For Add-ons: full URL to JS file
            'css_url'     => '', // Optional: URL to CSS file
            'preview'     => '', // URL to preview image
            'description' => '',
            'requires'    => array(
                'dracodesk_min' => '1.0.0',
                'php_min'       => '7.4',
                'wp_min'        => '6.0'
            ),
            'tags'        => array(), // For filtering/searching
        );
        
        $template = wp_parse_args($args, $defaults);
        
        // Validation - التحقق
        if (empty($template['id']) || empty($template['name']) || empty($template['type'])) {
            return new WP_Error('invalid_template', __('Template ID, name, and type are required', 'dracodesk'));
        }
        
        // Check if already registered - التحقق من عدم التكرار
        if (isset(self::$templates[$template['id']])) {
            /* translators: %s: template ID */
            return new WP_Error('duplicate_template', sprintf(__('Template ID already registered: %s', 'dracodesk'), $template['id']));
        }
        
        // For core templates, ensure js_module is set
        // للقوالب الأساسية، التأكد من وجود js_module
        if ($template['source'] === 'core' && empty($template['js_module'])) {
            return new WP_Error('invalid_core_template', __('Core templates must have js_module defined', 'dracodesk'));
        }
        
        // For addon templates, ensure js_url is set
        // لقوالب الإضافات، التأكد من وجود js_url
        if ($template['source'] === 'addon' && empty($template['js_url']) && empty($template['plugin_file'])) {
            return new WP_Error('invalid_addon_template', __('Add-on templates must have js_url or plugin_file defined', 'dracodesk'));
        }
        
        // Add to registry - إضافة للسجل
        self::$templates[$template['id']] = $template;
        
        return true;
    }
    
    /**
     * Get all templates
     * الحصول على جميع القوالب
     * 
     * @param string|null $type Filter by type (optional)
     * @return array
     */
    public static function get_templates($type = null) {
        if (!self::$initialized) {
            self::init();
        }
        
        if ($type) {
            return array_filter(self::$templates, function($t) use ($type) {
                return $t['type'] === $type;
            });
        }
        
        return self::$templates;
    }
    
    /**
     * Get template by ID
     * الحصول على قالب بواسطة المعرف
     * 
     * @param string $id Template ID
     * @return array|null
     */
    public static function get_template($id) {
        if (!self::$initialized) {
            self::init();
        }
        
        return isset(self::$templates[$id]) ? self::$templates[$id] : null;
    }
    
    /**
     * Get active template for a type
     * الحصول على القالب النشط لنوع معين
     * 
     * @param string $type Template type
     * @return array|null
     */
    public static function get_active_template($type) {
        // Get template ID from interface settings
        // الحصول على معرف القالب من إعدادات الواجهة
        $template_id = '';
        
        if (function_exists('dracodesk_interface_get_settings')) {
            $settings = dracodesk_interface_get_settings();
            
            // Map type to settings key
            // ربط النوع بمفتاح الإعدادات
            $settings_key_map = array(
                'dashboard' => 'dashboard_template',
                'registration_form' => 'auth_template',
                'add_to_cart' => 'favorites_button_template'
            );
            
            $settings_key = isset($settings_key_map[$type]) ? $settings_key_map[$type] : '';
            
            if ($settings_key && isset($settings[$settings_key])) {
                $template_id = $settings[$settings_key];
            }
        }
        
        // If no template selected or template not found, use default
        // إذا لم يكن هناك قالب محدد أو القالب غير موجود، استخدم الافتراضي
        if (!$template_id) {
            $template_id = self::get_default_template_id($type);
        }
        
        $template = self::get_template($template_id);
        
        // If template not found, fallback to default
        // إذا لم يتم العثور على القالب، استخدم الافتراضي
        if (!$template) {
            $default_id = self::get_default_template_id($type);
            $template = self::get_template($default_id);
        }
        
        return $template;
    }
    
    /**
     * Get default template ID for a type
     * الحصول على معرف القالب الافتراضي لنوع معين
     * 
     * @param string $type Template type
     * @return string
     */
    private static function get_default_template_id($type) {
        $defaults = array(
            'registration_form' => 'basic_registration',
            'dashboard'         => 'default_dashboard',
            'add_to_cart'       => 'default_add_to_cart'
        );
        
        return isset($defaults[$type]) ? $defaults[$type] : '';
    }
    
    /**
     * Validate template requirements
     * التحقق من متطلبات القالب
     */
    private static function validate_templates() {
        foreach (self::$templates as $id => $template) {
            // Check DracoDesk version requirement
            // التحقق من متطلبات إصدار DracoDesk
            if (isset($template['requires']['dracodesk_min'])) {
                if (version_compare(DRACODESK_VERSION, $template['requires']['dracodesk_min'], '<')) {
                    unset(self::$templates[$id]);
                    continue;
                }
            }
            
            // Check PHP version - التحقق من إصدار PHP
            if (isset($template['requires']['php_min'])) {
                if (version_compare(PHP_VERSION, $template['requires']['php_min'], '<')) {
                    unset(self::$templates[$id]);
                    continue;
                }
            }
            
            // Check WordPress version - التحقق من إصدار WordPress
            if (isset($template['requires']['wp_min'])) {
                if (version_compare(get_bloginfo('version'), $template['requires']['wp_min'], '<')) {
                    unset(self::$templates[$id]);
                    continue;
                }
            }
            
            // For add-on templates, verify plugin is active
            // للقوالب الإضافية، التحقق من تفعيل الإضافة
            if ($template['source'] === 'addon' && !empty($template['plugin_file'])) {
                $plugin_basename = plugin_basename($template['plugin_file']);
                if (!is_plugin_active($plugin_basename)) {
                    unset(self::$templates[$id]);
                    continue;
                }
            }
        }
    }
    
    /**
     * Get template configuration for frontend
     * الحصول على إعدادات القالب للواجهة الأمامية
     * 
     * @param string $template_id Template ID
     * @return array
     */
    public static function get_template_config($template_id) {
        $template = self::get_template($template_id);
        if (!$template) {
            return array();
        }
        
        $config = array(
            'id'      => $template['id'],
            'name'    => $template['name'],
            'type'    => $template['type'],
            'source'  => $template['source'],
            'version' => $template['version']
        );
        
        // Core templates: use module path
        // القوالب الأساسية: استخدام مسار الوحدة
        if ($template['source'] === 'core') {
            $config['module'] = $template['js_module'];
        }
        // Add-on templates: use full URLs
        // قوالب الإضافات: استخدام الروابط الكاملة
        else if ($template['source'] === 'addon') {
            if (!empty($template['js_url'])) {
                $config['js_url'] = $template['js_url'];
            } else if (!empty($template['plugin_file'])) {
                // Construct URL from plugin file
                // إنشاء الرابط من ملف الإضافة
                $plugin_dir = plugin_dir_url($template['plugin_file']);
                $config['js_url'] = $plugin_dir . 'assets/dist/' . $template['js_module'];
            }
            
            if (!empty($template['css_url'])) {
                $config['css_url'] = $template['css_url'];
            }
        }
        
        return $config;
    }
}

// Initialize on init so template labels are translated only after WordPress has
// loaded translations. Add-ons hook `dracodesk_register_templates` during
// plugins_loaded, so their callbacks are already registered by the time this runs.
add_action('init', array('DracoDesk_Template_Registry', 'init'), 5);
