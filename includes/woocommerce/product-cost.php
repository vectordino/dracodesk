<?php
/**
 * DracoDesk - Product Cost Field
 * 
 * إضافة حقل تكلفة المنتج في صفحة تعديل المنتج
 */

if (!defined('ABSPATH')) { exit; }

/**
 * طباعة أنماط حقل التكلفة مرة واحدة فقط.
 *
 * تتبع هوية لوحة DracoDesk التحريرية (ورق كريمي، حبر داكن، مرجاني/عسلي)
 * بدلًا من التدرّج البنفسجي القديم.
 */
function dracodesk_cost_field_styles() {
    static $printed = false;
    if ($printed) { return; }
    $printed = true;
    $css = <<<'CSS'
      .dd-cost-group {
        margin: 14px 0 0;
        padding: 14px 0 2px;
        border-top: 1px solid #E9DFC9;
      }
      .dd-cost-card {
        --clc-ink: #1C1815;
        --clc-paper: #FFFDF8;
        --clc-line: #E9DFC9;
        --clc-line-soft: #F0E6D0;
        --clc-edge: #CBBBA0;
        --clc-coral: #FF6B35;
        --clc-coral-deep: #C2451C;
        --clc-coral-soft: #FFE7DC;
        --clc-muted: #837A70;
        background: var(--clc-paper);
        border: 1px solid var(--clc-line);
        border-radius: 16px;
        box-shadow: 0 10px 26px -18px rgba(90, 50, 20, .34);
        padding: 16px 16px 14px;
        color: var(--clc-ink);
        font-family: 'Cairo', system-ui, -apple-system, 'Segoe UI', sans-serif;
      }
      .dd-cost-card__head {
        display: flex;
        align-items: center;
        gap: 12px;
        padding-bottom: 14px;
        border-bottom: 1px solid var(--clc-line-soft);
      }
      .dd-cost-card__ic {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: var(--clc-coral-soft);
        color: var(--clc-coral-deep);
        display: grid;
        place-items: center;
        flex: 0 0 auto;
      }
      .dd-cost-card__ic svg { width: 20px; height: 20px; display: block; }
      .dd-cost-card__titles { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
      .dd-cost-card__eyebrow {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9.5px;
        letter-spacing: .14em;
        text-transform: uppercase;
        color: var(--clc-muted);
        font-weight: 700;
      }
      .dd-cost-card__title {
        display: block;
        font-size: 16px;
        font-weight: 900;
        letter-spacing: -.02em;
        line-height: 1.3;
      }
      .dd-cost-card__sep { color: var(--clc-coral); margin: 0 7px; font-weight: 900; }
      .dd-cost-card__body { padding-top: 14px; }
      .dd-cost-card .form-field {
        margin: 0;
        padding: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .dd-cost-card .form-field label {
        display: block;
        flex: 1 1 auto;
        margin: 0;
        font-size: 12.5px;
        font-weight: 800;
        color: var(--clc-ink);
      }
      .dd-cost-card .form-field input.wc_input_price {
        flex: 1 1 100%;
        width: 100%;
        max-width: 100%;
        min-height: 42px;
        padding: 9px 12px;
        border: 1px solid var(--clc-edge);
        border-radius: 10px;
        background: #FFF;
        color: var(--clc-ink);
        font-family: inherit;
        font-weight: 800;
        font-size: 14px;
        box-shadow: none;
        line-height: 1.4;
        margin: 0;
      }
      .dd-cost-card .form-field input.wc_input_price:focus {
        border-color: var(--clc-coral);
        box-shadow: 0 0 0 3px rgba(255, 107, 53, .18);
        outline: none;
      }
      .dd-cost-card .woocommerce-help-tip { color: var(--clc-muted); margin: 0 4px 0 0; }
      .dd-cost-card__hint {
        margin: 10px 0 0;
        color: var(--clc-muted);
        font-size: 11.5px;
        line-height: 1.8;
      }
      /* حقول التباين (Variations): لمسة هوية خفيفة */
      .dd-cost-var-field label::after {
        content: "";
        display: inline-block;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #FF6B35;
        margin-inline-start: 6px;
        vertical-align: middle;
      }
      .dd-cost-var-field input.wc_input_price {
        border-color: #CBBBA0 !important;
        border-radius: 8px !important;
        box-shadow: none !important;
      }
      .dd-cost-var-field input.wc_input_price:focus {
        border-color: #FF6B35 !important;
        box-shadow: 0 0 0 2px rgba(255, 107, 53, .16) !important;
      }
CSS;
    if (function_exists('wp_register_style') && function_exists('wp_add_inline_style')) {
        wp_register_style('dracodesk-cost-field', false, array(), defined('DRACODESK_VERSION') ? DRACODESK_VERSION : false);
        wp_enqueue_style('dracodesk-cost-field');
        wp_add_inline_style('dracodesk-cost-field', $css);
    }
}

/**
 * إضافة حقل التكلفة في تبويب البيانات العامة للمنتج البسيط
 */
function dracodesk_add_cost_field() {
    dracodesk_cost_field_styles();

    $icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        . '<path d="M3 3v18h18"/>'
        . '<path d="M7 15l4-5 3 3 4-6"/>'
        . '</svg>';

    echo '<div class="options_group dd-cost-group">';
    echo '<div class="dd-cost-card">';

    echo '<div class="dd-cost-card__head">';
    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Hard-coded inline SVG icon.
    echo '<span class="dd-cost-card__ic">' . $icon . '</span>';
    echo '<div class="dd-cost-card__titles">';
    echo '<span class="dd-cost-card__eyebrow">' . esc_html__('Cost & profit', 'dracodesk') . '</span>';
    echo '<span class="dd-cost-card__title">DracoDesk<span class="dd-cost-card__sep" aria-hidden="true">-</span>' . esc_html__('Cost & Profit Management', 'dracodesk') . '</span>';
    echo '</div>';
    echo '</div>';

    echo '<div class="dd-cost-card__body">';

    woocommerce_wp_text_input(array(
        'id'          => '_cl_cost_price',
        'label'       => __('Cost price', 'dracodesk') . ' (' . get_woocommerce_currency_symbol() . ')',
        'desc_tip'    => true,
        'description' => __('Enter the product cost price to calculate net profit in statistics.', 'dracodesk'),
        'type'        => 'text',
        'data_type'   => 'price',
        'class'       => 'wc_input_price',
        'placeholder' => '0.00'
    ));

    echo '<p class="dd-cost-card__hint">' . esc_html__('Cost is calculated per unit and its total is subtracted from order revenue when calculating net profit.', 'dracodesk') . '</p>';

    echo '</div>';
    echo '</div>';
    echo '</div>';
}
add_action('woocommerce_product_options_pricing', 'dracodesk_add_cost_field');

/**
 * حفظ حقل التكلفة للمنتج البسيط
 */
function dracodesk_save_cost_field($post_id) {
    if (!current_user_can('edit_post', $post_id)) {
        return;
    }
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the product-save nonce upstream.
    if (isset($_POST['_cl_cost_price'])) {
        // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the product-save nonce upstream.
        $cost = wc_format_decimal(sanitize_text_field(wp_unslash($_POST['_cl_cost_price'])));
        update_post_meta($post_id, '_cl_cost_price', $cost);
    }
}
add_action('woocommerce_process_product_meta', 'dracodesk_save_cost_field');

/**
 * إضافة حقل التكلفة للمنتجات المتغيرة (Variations)
 */
function dracodesk_add_variation_cost_field($loop, $variation_data, $variation) {
    dracodesk_cost_field_styles();

    woocommerce_wp_text_input(array(
        'id'            => "_cl_cost_price_variation_{$loop}",
        'name'          => "_cl_cost_price_variation[{$loop}]",
        'value'         => get_post_meta($variation->ID, '_cl_cost_price', true),
        'label'         => __('Cost price', 'dracodesk') . ' (' . get_woocommerce_currency_symbol() . ')',
        'desc_tip'      => true,
        'description'   => __('Cost price for this variation', 'dracodesk'),
        'type'          => 'text',
        'data_type'     => 'price',
        'class'         => 'wc_input_price short',
        'wrapper_class' => 'form-row form-row-first dd-cost-var-field',
        'placeholder'   => '0.00'
    ));
}
add_action('woocommerce_variation_options_pricing', 'dracodesk_add_variation_cost_field', 10, 3);

/**
 * حفظ حقل التكلفة للمنتجات المتغيرة
 */
function dracodesk_save_variation_cost_field($variation_id, $loop) {
    if (!current_user_can('edit_post', $variation_id)) {
        return;
    }
    // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the variation-save nonce upstream.
    if (isset($_POST['_cl_cost_price_variation'][$loop])) {
        // phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the variation-save nonce upstream.
        $cost = wc_format_decimal(sanitize_text_field(wp_unslash($_POST['_cl_cost_price_variation'][$loop])));
        update_post_meta($variation_id, '_cl_cost_price', $cost);
    }
}
add_action('woocommerce_save_product_variation', 'dracodesk_save_variation_cost_field', 10, 2);

/**
 * الحصول على تكلفة المنتج مع التوافقية مع الإضافات الأخرى
 * 
 * @param int $product_id معرف المنتج
 * @param int $variation_id معرف التباين (اختياري)
 * @return float سعر التكلفة
 */
function dracodesk_get_product_cost($product_id, $variation_id = 0) {
    $id = $variation_id > 0 ? $variation_id : $product_id;
    
    // الأولوية الأولى: حقل DracoDesk
    $cost = get_post_meta($id, '_cl_cost_price', true);
    if ($cost !== '' && $cost !== null) {
        return (float) $cost;
    }
    
    // الأولوية الثانية: التوافق مع إضافات التكلفة الشهيرة
    // Cost of Goods for WooCommerce (SkyVerge)
    $cost = get_post_meta($id, '_wc_cog_cost', true);
    if ($cost !== '' && $cost !== null) {
        return (float) $cost;
    }
    
    // Cost of Goods Sold (COGS)
    $cost = get_post_meta($id, '_cost_of_goods_sold', true);
    if ($cost !== '' && $cost !== null) {
        return (float) $cost;
    }
    
    // WooCommerce Cost of Goods
    $cost = get_post_meta($id, '_cost', true);
    if ($cost !== '' && $cost !== null) {
        return (float) $cost;
    }
    
    // Product Cost Price
    $cost = get_post_meta($id, '_product_cost_price', true);
    if ($cost !== '' && $cost !== null) {
        return (float) $cost;
    }
    
    // الأولوية الثالثة: الافتراضي = 0
    return 0.0;
}

/**
 * حساب إجمالي التكلفة لعنصر في الطلب
 * 
 * @param WC_Order_Item_Product $item عنصر الطلب
 * @return float إجمالي التكلفة
 */
function dracodesk_get_order_item_cost($item) {
    $product_id = $item->get_product_id();
    $variation_id = $item->get_variation_id();
    $quantity = $item->get_quantity();
    if (method_exists($item, 'get_quantity_refunded')) {
        $quantity = max(0, $quantity - (int) $item->get_quantity_refunded());
    }
    
    $unit_cost = dracodesk_get_product_cost($product_id, $variation_id);
    
    return $unit_cost * $quantity;
}

/**
 * حساب إجمالي تكلفة الطلب
 * 
 * @param WC_Order $order الطلب
 * @return array ['total_cost' => float, 'has_cost_data' => bool]
 */
function dracodesk_get_order_total_cost($order) {
    $total_cost = 0.0;
    $has_cost_data = false;
    
    foreach ($order->get_items() as $item) {
        $product_id = $item->get_product_id();
        $variation_id = $item->get_variation_id();
        $quantity = $item->get_quantity();
        if (method_exists($item, 'get_quantity_refunded')) {
            $quantity = max(0, $quantity - (int) $item->get_quantity_refunded());
        }
        
        $unit_cost = dracodesk_get_product_cost($product_id, $variation_id);
        
        if ($unit_cost > 0) {
            $has_cost_data = true;
        }
        
        $total_cost += $unit_cost * $quantity;
    }
    
    return array(
        'total_cost'    => $total_cost,
        'has_cost_data' => $has_cost_data
    );
}
