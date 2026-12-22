/**
 * Feature flags for order tracking custom stages.
 *
 * Custom tracking stages (shipped, out_for_delivery) are now enabled in both the
 * customer-facing UI and the admin order status selector. These stages update
 * DracoDesk's tracking meta ONLY and never change the WooCommerce order status
 * (see dracodesk_wc_update_order_tracking_stage in the backend).
 *
 * The backend logic, REST API, database columns and migrations remain intact
 * and untouched. This flag only controls the VISUAL presentation.
 */

export const CUSTOM_TRACKING_STAGES_ENABLED = true;

/**
 * Identifiers of the custom (non-WooCommerce-core) tracking stages that are
 * gated by the feature flag above. Keep in sync with backend stage definitions.
 */
export const CUSTOM_TRACKING_STAGE_IDS = ['shipped', 'out_for_delivery'] as const;

export type CustomTrackingStageId = (typeof CUSTOM_TRACKING_STAGE_IDS)[number];

/**
 * Returns true when a given stage id is a custom tracking stage that is
 * currently disabled in the UI.
 */
export function isCustomTrackingStageHidden(stageId: string | null | undefined): boolean {
  if (CUSTOM_TRACKING_STAGES_ENABLED) return false;
  if (!stageId) return false;
  return (CUSTOM_TRACKING_STAGE_IDS as readonly string[]).includes(String(stageId).trim());
}