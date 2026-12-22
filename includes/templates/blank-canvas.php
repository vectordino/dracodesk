<?php
/**
 * Blank Canvas Template for Customer Dashboard
 * 
 * This template provides a clean, isolated environment for the customer dashboard
 * without any theme interference (no headers, footers, sidebars, etc.)
 * 
 * @package DracoDesk
 */

// Security check
if (!defined('ABSPATH')) {
    exit;
}

?>
<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <?php
    $dracodesk_canvas_css = <<<'CSS'
        /* Reset body styles completely */
        html, body {
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            width: 100% !important;
            height: 100% !important;
            background: #ffffff !important;
        }

        /* Ensure the app container takes full screen */
        #dracodesk-customer-app {
            width: 100vw !important;
            height: 100vh !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: auto !important;
        }

        /* Hide WordPress admin bar if visible */
        #wpadminbar {
            display: none !important;
        }

        /* Remove any theme-specific elements that might leak through */
        body > *:not(#dracodesk-customer-app):not(script):not(style) {
            display: none !important;
        }
CSS;
    wp_register_style('dracodesk-blank-canvas', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false);
    wp_enqueue_style('dracodesk-blank-canvas');
    wp_add_inline_style('dracodesk-blank-canvas', $dracodesk_canvas_css);
    wp_head();
    ?>
</head>
<body class="dracodesk-blank-canvas">
    <?php
    // Execute the shortcode to render the dashboard
    echo do_shortcode('[dracodesk_customer_dashboard]');
    ?>
    <?php wp_footer(); ?>
</body>
</html>
