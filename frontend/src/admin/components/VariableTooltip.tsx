import React from 'react'
import { Info } from 'lucide-react'
import { t } from '../../shared/i18n'

interface VariableTooltipProps {
  variable: string
  description: string
}

export function VariableTooltip({ variable, description }: VariableTooltipProps) {
  return (
    <div className="dd-group dd-relative dd-inline-block">
      <code 
        onClick={() => navigator.clipboard.writeText(variable)} 
        className="dd-px-2 dd-py-1 dd-bg-white dd-border dd-border-blue-300 dd-rounded dd-text-xs dd-text-blue-700 hover:dd-bg-blue-100 dd-cursor-pointer dd-transition dd-inline-flex dd-items-center dd-gap-1"
        title={t('admin.variable.click_to_copy', 'Click to copy')}
      >
        {variable}
        <Info className="dd-w-3 dd-h-3 dd-text-blue-500" />
      </code>
      <div className="dd-hidden group-hover:dd-block dd-absolute dd-bottom-full dd-left-0 dd-mb-2 dd-px-3 dd-py-2 dd-bg-gray-900 dd-text-white dd-text-xs dd-rounded dd-shadow-lg dd-whitespace-nowrap dd-z-10">
        {description}
        <div className="dd-absolute dd-top-full dd-left-4 dd-w-2 dd-h-2 dd-bg-gray-900 dd-transform dd-rotate-45 dd--mt-1"></div>
      </div>
    </div>
  )
}

// Variable descriptions map
export const VARIABLE_DESCRIPTIONS: Record<string, string> = {
  // Variable descriptions map
  '{customer_name}': t('admin.variable.customer_name', 'Customer full name'),
  '{customer_email}': t('admin.variable.customer_email', 'Customer email'),
  '{customer_phone}': t('admin.variable.customer_phone', 'Customer phone number'),
  
  // Variable descriptions map
  '{order_id}': t('admin.variable.order_id', 'Unique order ID'),
  '{order_date}': t('admin.variable.order_date', 'Order date'),
  '{order_time}': t('admin.variable.order_time', 'Order time'),
  '{order_status}': t('admin.variable.order_status', 'Current order status'),
  '{old_status}': t('admin.variable.old_status', 'Previous order status'),
  
  // Variable descriptions map
  '{order_items}': t('admin.variable.order_items', 'Order items list in HTML format'),
  '{order_items_count}': t('admin.variable.order_items_count', 'Number of items in the order'),
  '{cart_items}': t('admin.variable.cart_items', 'Cart items list in HTML format'),
  '{cart_items_count}': t('admin.variable.cart_items_count', 'Number of items in the cart'),
  '{subtotal_amount}': t('admin.variable.subtotal_amount', 'Subtotal before shipping and taxes'),
  '{shipping_amount}': t('admin.variable.shipping_amount', 'Shipping cost'),
  '{tax_amount}': t('admin.variable.tax_amount', 'Tax amount'),
  '{discount_amount}': t('admin.variable.discount_amount', 'Discount amount'),
  '{total_amount}': t('admin.variable.total_amount', 'Final total amount'),
  '{cart_total}': t('admin.variable.cart_total', 'Cart total amount'),
  
  // Variable descriptions map
  '{payment_method}': t('admin.variable.payment_method', 'Selected payment method'),
  '{shipping_method}': t('admin.variable.shipping_method', 'Selected shipping method'),
  '{shipping_summary}': t('admin.variable.shipping_summary', 'Shipping address summary in HTML format'),
  '{billing_summary}': t('admin.variable.billing_summary', 'Billing address summary in HTML format'),
  '{tracking_url}': t('admin.variable.tracking_url', 'Order tracking URL'),
  '{order_notes}': t('admin.variable.order_notes', 'Order notes'),
  
  // Variable descriptions map
  '{site_name}': t('admin.variable.site_name', 'Site name'),
  '{site_url}': t('admin.variable.site_url', 'Main site URL'),
  '{site_logo}': t('admin.variable.site_logo', 'Site logo in HTML format'),
  '{support_email}': t('admin.variable.support_email', 'Support email'),
  '{support_phone}': t('admin.variable.support_phone', 'Support phone number'),
  
  // Variable descriptions map
  '{current_year}': t('admin.variable.current_year', 'Current year'),
  '{current_date}': t('admin.variable.current_date', 'Current date'),
  '{days_passed}': t('admin.variable.days_passed', 'Days since cart abandonment'),
  
  // Variable descriptions map
  '{cart_url}': t('admin.variable.cart_url', 'Cart URL'),
  '{checkout_url}': t('admin.variable.checkout_url', 'Checkout URL')
}

