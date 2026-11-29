/**
 * Built-in demo catalog: hand-entered, approximate product data.
 * Most barcodes here are placeholders (starting with '2'), not real pack barcodes.
 * Real scans use MongoDB and Open Food Facts first; this is only a fallback / search filler.
 */
import { CORE_CATALOG } from './core';
import { REGIONAL_CATALOG } from './regional';

export const DEMO_PRODUCT_CATALOG: Record<string, any> = {
  ...CORE_CATALOG,
  ...REGIONAL_CATALOG,
};
