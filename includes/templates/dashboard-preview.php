<?php
if (!defined('ABSPATH')) {
    exit;
}

$dracodesk_preview_template_id = isset($GLOBALS['dracodesk_dashboard_preview_template_id']) ? (string) $GLOBALS['dracodesk_dashboard_preview_template_id'] : 'default_dashboard';
$dracodesk_preview_template = class_exists('DracoDesk_Template_Registry') ? DracoDesk_Template_Registry::get_template($dracodesk_preview_template_id) : null;
$title = is_array($dracodesk_preview_template) && !empty($dracodesk_preview_template['name']) ? (string) $dracodesk_preview_template['name'] : __('Dashboard Preview', 'dracodesk');
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title><?php echo esc_html($title); ?></title>
    <?php
    $dracodesk_canvas_css = <<<'CSS'
        html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            min-height: 100% !important;
            background: #f8fafc !important;
        }
        body.dracodesk-dashboard-preview {
            overflow-x: hidden !important;
            overflow-y: auto !important;
        }
        #dracodesk-customer-app {
            width: 100% !important;
            min-height: 100vh !important;
            margin: 0 !important;
            padding: 0 !important;
        }
        #wpadminbar {
            display: none !important;
        }
CSS;
    wp_register_style('dracodesk-dashboard-preview-canvas', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false);
    wp_enqueue_style('dracodesk-dashboard-preview-canvas');
    wp_add_inline_style('dracodesk-dashboard-preview-canvas', $dracodesk_canvas_css);
    wp_head();
    ?>
</head>
<body class="dracodesk-dashboard-preview">
    <div
        id="dracodesk-customer-app"
        data-dashboard-preview="1"
        data-template-id="<?php echo esc_attr($dracodesk_preview_template_id); ?>"
    ></div>
    <?php wp_footer(); ?>
</body>
</html>
