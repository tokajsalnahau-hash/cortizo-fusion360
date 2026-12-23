/**
 * Synchronized schema validation constants & runtime payload sanitizers
 * mirrored verbatim from firebase-blueprint.json and firestore.rules.
 */

export const SCHEMA_ID_PATTERN = '^[a-zA-Z0-9_\\-]+$';
export const SCHEMA_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const SCHEMA_LIMITS = {
  ID_MAX_LEN: 128,
  UID_MIN_LEN: 6,
  DISPLAY_NAME_MAX_LEN: 120,
  COMPANY_NAME_MAX_LEN: 120,
  PROJECT_NAME_MAX_LEN: 120,
  CLIENT_NAME_MAX_LEN: 120,
  PRESET_NAME_MAX_LEN: 100,
  WIDTH_MM_MIN: 1800,
  WIDTH_MM_MAX: 12000,
  DEPTH_MM_MIN: 1200,
  DEPTH_MM_MAX: 6500,
  WING_WIDTH_MM_MIN: 1200,
  WING_WIDTH_MM_MAX: 6000,
  WING_DEPTH_MM_MIN: 1200,
  WING_DEPTH_MM_MAX: 5000,
  CHAMFER_WIDTH_MM_MIN: 400,
  CHAMFER_WIDTH_MM_MAX: 3000,
  CHAMFER_DEPTH_MM_MIN: 400,
  CHAMFER_DEPTH_MM_MAX: 3000,
  FRONT_HEIGHT_MM_MIN: 1800,
  FRONT_HEIGHT_MM_MAX: 4000,
  RIDGE_HEIGHT_MM_MIN: 2000,
  RIDGE_HEIGHT_MM_MAX: 4800,
  RAFTER_COUNT_MIN: 2,
  RAFTER_COUNT_MAX: 18,
  SASH_COUNT_MIN: 2,
  SASH_COUNT_MAX: 6,
  MARGIN_PERCENT_MIN: 0,
  MARGIN_PERCENT_MAX: 100,
  VAT_PERCENT_MIN: 0,
  VAT_PERCENT_MAX: 25,
  PRICING_ALU_MIN: 100,
  PRICING_ALU_MAX: 2000,
  PRICING_GLASS_MIN: 1000,
  PRICING_GLASS_MAX: 15000,
  PRICING_SASH_MIN: 1000,
  PRICING_SASH_MAX: 35000,
  PRICING_HW_BASE_MIN: 2000,
  PRICING_HW_BASE_MAX: 60000,
  PRICING_FAB_BASE_MIN: 5000,
  PRICING_FAB_BASE_MAX: 150000,
  PRICING_INSTALL_M2_MIN: 500,
  PRICING_INSTALL_M2_MAX: 15000,
} as const;

export const ALLOWED_FOOTPRINT_SHAPES = ['rectangle', 'l-shape', 'angled'] as const;
export const ALLOWED_FINISHES = ['ral-7016', 'anodized', 'ral-9016', 'woodgrain'] as const;
export const ALLOWED_GLASS_TYPES = ['triple-vsg', 'double-vsg'] as const;
export const ALLOWED_SNOW_ZONES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;
export const ALLOWED_CURRENCIES = ['CZK', 'EUR'] as const;
export const ALLOWED_PROJECT_STATUSES = ['draft', 'quoted', 'approved'] as const;

export type ProjectStatus = (typeof ALLOWED_PROJECT_STATUSES)[number];
export type QuoteCurrency = (typeof ALLOWED_CURRENCIES)[number];

export interface CompanyPricingConfig {
  readonly aluminumRateCzkPerKg: number;
  readonly roofGlassTripleRateCzkPerM2: number;
  readonly roofGlassDoubleRateCzkPerM2: number;
  readonly wallGlassTripleRateCzkPerM2: number;
  readonly wallGlassDoubleRateCzkPerM2: number;
  readonly sliderSashRateCzk: number;
  readonly hardwareBaseCzk: number;
  readonly fabricationBaseCzk: number;
  readonly installRateCzkPerM2: number;
}

export const DEFAULT_COMPANY_PRICING: CompanyPricingConfig = {
  aluminumRateCzkPerKg: 295,
  roofGlassTripleRateCzkPerM2: 4650,
  roofGlassDoubleRateCzkPerM2: 3450,
  wallGlassTripleRateCzkPerM2: 3550,
  wallGlassDoubleRateCzkPerM2: 2650,
  sliderSashRateCzk: 6800,
  hardwareBaseCzk: 14500,
  fabricationBaseCzk: 28000,
  installRateCzkPerM2: 2450,
};

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeString(value: unknown, maxLen: number, fallback: string): string {
  const str = typeof value === 'string' ? value.trim() : '';
  if (str.length === 0) return fallback.slice(0, maxLen);
  return str.slice(0, maxLen);
}

export function isValidEntityId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= SCHEMA_LIMITS.ID_MAX_LEN &&
    SCHEMA_ID_REGEX.test(id)
  );
}
