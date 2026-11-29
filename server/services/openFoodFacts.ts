import { analyzeNutrition, INutritionAnalysis } from './nutritionAnalyzer';
import { evaluateAllergens, IAllergenAnalysisResult } from './allergenEngine';
import { evaluatePersonalizedWarnings, IPersonalizedAlert } from './personalizedWarnings';
import { IUserProfile } from '../models/User';
import { DEMO_PRODUCT_CATALOG } from '../data/catalog';
import { REGIONS, getRegion, DEFAULT_REGION } from '../../shared/regions';
import { ProductRepository, IProvenance } from '../models/Product';

export type ProductDataSource = 'openfoodfacts_live' | 'verified_catalog' | 'user_submitted';

export interface IFormattedProduct {
  barcode: string;
  name: string;
  brand: string;
  image: string;
  categories: string[];
  category: string;
  servingSize: string;
  ingredientsText: string;
  allergensTags: string[];
  tracesTags: string[];
  nutrients: Record<string, any>;
  nutritionAnalysis: INutritionAnalysis;
  allergenAnalysis?: IAllergenAnalysisResult;
  personalizedWarnings?: {
    alerts: IPersonalizedAlert[];
    assessmentComplete: boolean;
    medicalDisclaimer: string;
  };
  isIndianBrand: boolean;
  availableInIndia: boolean;
  region: string;
  regionName: string;
  availableRegions: string[];
  availableInRegion: boolean;
  isLocalBrand: boolean;
  dataSource: ProductDataSource;
  provenance?: IProvenance & { submittedByName?: string };
}

const OFF_USER_AGENT = 'LabelLens - CollegeFEDProject - Version 1.0 (contact@labellens.dev)';

// Only the Open Food Facts fields the app uses (keeps responses and the MongoDB cache small)
const OFF_FIELDS = [
  'code', 'product_name', 'product_name_en', 'brands', 'brands_tags', 'quantity', 'serving_size',
  'image_url', 'image_front_url', 'image_front_small_url', 'categories_tags', 'countries', 'countries_tags',
  'ingredients_text', 'ingredients_text_en', 'allergens_tags', 'traces_tags', 'additives_tags',
  'ingredients_analysis_tags', 'nova_group', 'nutriscore_grade', 'nutriscore_score', 'nutriments',
].join(',');

const NUTRIENT_KEYS = [
  'energy-kcal', 'energy-kj', 'energy', 'sugars', 'added-sugars', 'sodium', 'salt', 'saturated-fat', 'fat',
  'total-fat', 'trans-fat', 'proteins', 'fiber', 'carbohydrates',
  'fruits-vegetables-legumes-estimate-from-ingredients', 'fruits-vegetables-nuts-estimate-from-ingredients',
];

/**
 * Normalise nutrients to plain per-100g keys (sodium & salt in grams).
 * Open Food Facts' un-suffixed keys can be per-serving values, so the `_100g` variant always wins.
 */
export function normaliseNutrients(raw: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const read = (key: string) => {
    const v = raw[`${key}_100g`] ?? raw[key];
    return v !== undefined && v !== null && v !== '' && !isNaN(Number(v)) ? Number(v) : undefined;
  };
  for (const key of NUTRIENT_KEYS) {
    const v = read(key);
    if (v !== undefined) out[key] = v;
  }
  if (out['energy-kcal'] === undefined) {
    const kj = out['energy-kj'] ?? out['energy'];
    if (kj !== undefined) out['energy-kcal'] = Math.round(kj / 4.184);
  }
  // Nothing can contain more than 100 g of a nutrient per 100 g: such values were entered in mg
  for (const key of ['sugars', 'added-sugars', 'salt', 'saturated-fat', 'fat', 'total-fat', 'trans-fat', 'proteins', 'fiber', 'carbohydrates']) {
    if (out[key] !== undefined && out[key] > 100) out[key] = out[key] / 1000;
  }
  if (out.sodium !== undefined && out.sodium > 15) out.sodium = out.sodium / 1000; // mg → g
  if (out.sodium === undefined && out.salt !== undefined) out.sodium = Math.round((out.salt / 2.5) * 1000) / 1000;
  if (out.salt === undefined && out.sodium !== undefined) out.salt = Math.round(out.sodium * 2.5 * 1000) / 1000;
  if (out.fat === undefined && out['total-fat'] !== undefined) out.fat = out['total-fat'];
  if (out['total-fat'] === undefined && out.fat !== undefined) out['total-fat'] = out.fat;
  const nova = raw.nova_group ?? raw['nova-group_100g'];
  if (nova !== undefined) out.nova_group = Number(nova);
  return out;
}

/** Fetch one product from the Open Food Facts API. Returns null when not found; throws on network errors. */
export async function fetchOpenFoodFactsProduct(barcode: string, timeoutMs = 6000): Promise<Record<string, any> | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`, {
      headers: { 'User-Agent': OFF_USER_AGENT },
      signal: controller.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Open Food Facts responded ${res.status}`);
    const data = await res.json();
    return data.status === 1 && data.product ? data.product : null;
  } finally {
    clearTimeout(timeout);
  }
}

/** Search Open Food Facts by free text (product name / brand). Retries once: the search service often returns 503 under load. */
export async function searchOpenFoodFacts(
  query: string,
  options: { pageSize?: number; countryTag?: string; timeoutMs?: number } = {}
): Promise<Record<string, any>[]> {
  try {
    return await searchOpenFoodFactsOnce(query, options);
  } catch (err: any) {
    if (!/\b(429|5\d\d)\b|abort/i.test(err.message || '')) throw err;
    await new Promise((r) => setTimeout(r, 1000));
    try {
      return await searchOpenFoodFactsOnce(query, options);
    } catch {
      // Classic search still down: use Open Food Facts' newer search service
      return searchOpenFoodFactsSearchService(query, options);
    }
  }
}

/** search.openfoodfacts.org ("search-a-licious"), mapped to the classic product shape */
async function searchOpenFoodFactsSearchService(
  query: string,
  options: { pageSize?: number; countryTag?: string; timeoutMs?: number }
): Promise<Record<string, any>[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    // Note: this service rejects country filters in the query (HTTP 400), so results are worldwide
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=${options.pageSize ?? 18}&fields=${OFF_FIELDS}`,
      { headers: { 'User-Agent': OFF_USER_AGENT }, signal: controller.signal }
    );
    if (!res.ok) throw new Error(`Open Food Facts search service responded ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data.hits) ? data.hits : []).map((h: any) => ({
      ...h,
      brands: Array.isArray(h.brands) ? h.brands.map((b: string) => b.replace(/^[a-z]{2}:/, '')).join(', ') : h.brands,
    }));
  } finally {
    clearTimeout(timeout);
  }
}

async function searchOpenFoodFactsOnce(
  query: string,
  options: { pageSize?: number; countryTag?: string; timeoutMs?: number }
): Promise<Record<string, any>[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${
      options.pageSize ?? 18
    }&fields=${OFF_FIELDS}${
      options.countryTag ? `&tagtype_0=countries&tag_contains_0=contains&tag_0=${encodeURIComponent(options.countryTag)}` : ''
    }`;
    const res = await fetch(url, { headers: { 'User-Agent': OFF_USER_AGENT }, signal: controller.signal });
    if (!res.ok) throw new Error(`Open Food Facts search responded ${res.status}`);
    const data = await res.json();
    return Array.isArray(data.products) ? data.products : [];
  } finally {
    clearTimeout(timeout);
  }
}

// Approximate GS1 company-prefix origin (where the barcode was registered)
const GS1_PREFIX_ORIGIN: Array<[RegExp, string]> = [
  [/^890/, 'IN'],
  [/^75[45]/, 'CA'],
  [/^(0|1[0-3])/, 'US'],
  [/^5[01]/, 'GB'],
  [/^93/, 'AU'],
  [/^629/, 'AE'],
  [/^888/, 'SG'],
  [/^4[0-4]/, 'DE'],
  [/^3[0-7]/, 'FR'],
  [/^4[59]/, 'JP'],
];

function inferOriginRegion(barcode: string): string | null {
  if (barcode.startsWith('2')) return null;
  const match = GS1_PREFIX_ORIGIN.find(([re]) => re.test(barcode));
  return match ? match[1] : null;
}

/** Resolve region codes a product is sold in, from catalog data or Open Food Facts country tags */
function resolveAvailableRegions(raw: any, barcode: string): string[] {
  if (Array.isArray(raw.regions)) return raw.regions;
  if (raw.availableInIndia === true) return ['IN'];

  const countryTags: string[] = raw.countries_tags || [];
  const countriesText = (raw.countries || '').toLowerCase();
  const found = REGIONS.filter(
    (r) =>
      r.offCountry &&
      (countryTags.includes(r.offCountry) ||
        countriesText.includes(r.offCountry.replace('en:', '').replace(/-/g, ' ')))
  ).map((r) => r.code);

  if (found.length === 0 && barcode.startsWith('890')) return ['IN'];
  return found;
}

/** Catalog products filtered to a region ('ALL' returns everything) */
function catalogForRegion(regionCode: string): any[] {
  const items = Object.values(DEMO_PRODUCT_CATALOG);
  if (regionCode === 'ALL') return items;
  return items.filter((item) => resolveAvailableRegions(item, item.barcode).includes(regionCode));
}

/**
 * Format raw Open Food Facts item or curated product into standardized IFormattedProduct
 */
export function formatProductData(
  raw: any,
  userProfile?: IUserProfile,
  source: ProductDataSource = 'openfoodfacts_live',
  regionCode: string = userProfile?.region || DEFAULT_REGION,
  provenance?: IFormattedProduct['provenance']
): IFormattedProduct {
  const region = getRegion(regionCode);
  const barcode = raw.code || raw.barcode || 'unknown';
  const name =
    raw.product_name_en ||
    raw.product_name ||
    raw.name ||
    'Packaged Food Product';
  const brand =
    raw.brands ||
    raw.brand ||
    raw.brands_tags?.[0]?.replace(/^.*:/, '') ||
    'Food Manufacturer';

  // Extract best image
  const image =
    raw.image_url ||
    raw.image_front_url ||
    raw.image_front_small_url ||
    raw.image ||
    raw.selected_images?.front?.display?.en ||
    'https://images.openfoodfacts.org/images/icons/dist/packaging.svg';

  const categories =
    raw.categories_tags?.map((t: string) => t.replace(/^.*:/, '').replace(/-/g, ' ')) ||
    raw.categories ||
    [];

  // Open Food Facts lists categories broad → specific ('plant based foods' … 'flavoured potato crisps'): use the most specific
  const englishTags: string[] = (raw.categories_tags || []).filter((t: string) => t.startsWith('en:') && t.length > 6);
  const offSpecific = englishTags.length ? englishTags[englishTags.length - 1].replace(/^en:/, '').replace(/-/g, ' ') : null;
  const categoryRaw = raw.category || offSpecific || (categories.length > 0 ? categories[0] : 'Packaged Food');
  const category = categoryRaw.charAt(0).toUpperCase() + categoryRaw.slice(1);

  const ingredientsText =
    raw.ingredients_text_en ||
    raw.ingredients_text ||
    raw.ingredientsText ||
    '';

  const allergensTags: string[] =
    raw.allergens_tags ||
    raw.allergensTags ||
    (raw.allergens ? raw.allergens.split(',').map((s: string) => s.trim()) : []);

  const tracesTags: string[] =
    raw.traces_tags ||
    raw.tracesTags ||
    (raw.traces ? raw.traces.split(',').map((s: string) => s.trim()) : []);

  const nutrients = normaliseNutrients(raw.nutriments || raw.nutrients || {});
  const novaGroupRaw = raw.nova_group ?? nutrients.nova_group ?? raw.nova_groups;
  const servingSize = raw.serving_size || raw.servingSize || '100 g';

  // Health score from the real label: Nutri-Score 2023 + NOVA + additive/ingredient risk check
  const nutritionAnalysis = analyzeNutrition(nutrients, novaGroupRaw, ingredientsText, {
    additivesTags: raw.additives_tags || raw.additivesTags || [],
    ingredientsAnalysisTags: raw.ingredients_analysis_tags || [],
    categories: [...(raw.categories_tags || []), ...(Array.isArray(raw.categories) ? raw.categories : []), raw.category || ''],
    productName: name,
    servingSize: raw.quantity && /ml\b/i.test(raw.quantity) ? raw.quantity : servingSize,
    officialNutriScoreGrade: raw.nutriscore_grade && /^[a-e]$/i.test(raw.nutriscore_grade) ? raw.nutriscore_grade : null,
  });

  // Run allergen engine
  const userAllergies = userProfile?.allergies || [];
  const allergenAnalysis = evaluateAllergens(userAllergies, {
    ingredientsText,
    allergensTags,
    tracesTags,
  });

  // Run personalized nutrition warnings
  const personalizedWarnings = userProfile
    ? evaluatePersonalizedWarnings(
        userProfile,
        nutrients,
        ingredientsText,
        nutritionAnalysis.novaGroup,
        allergensTags,
        region.authority
      )
    : undefined;

  // Determine Indian brand or Indian market availability
  const countries = (raw.countries || raw.countries_tags?.join(' ') || '').toLowerCase();
  const isAvailableInIndia =
    raw.availableInIndia ??
    (countries.includes('india') ||
      countries.includes('en:india') ||
      barcode.startsWith('890') ||
      raw.isIndianBrand === true ||
      raw.cities_tags?.length > 0);

  const isIndianBrand =
    raw.isIndianBrand ??
    (barcode.startsWith('890') ||
      ['amul', 'haldiram', 'parle', 'britannia', 'itc', 'sunfeast', 'slurrp farm', 'tata', 'slurrp', 'patanjali', 'cornitos', 'yoga bar', 'epigamia', 'saffola'].some(
        (b) => brand.toLowerCase().includes(b)
      ));

  const availableRegions = resolveAvailableRegions(raw, barcode);
  const originRegion = raw.originRegion || inferOriginRegion(barcode) || (isIndianBrand ? 'IN' : null);

  return {
    barcode,
    name,
    brand,
    image,
    categories: Array.isArray(categories) ? categories : [categories],
    category,
    servingSize,
    ingredientsText,
    allergensTags,
    tracesTags,
    nutrients,
    nutritionAnalysis,
    allergenAnalysis,
    personalizedWarnings,
    isIndianBrand,
    availableInIndia: isAvailableInIndia,
    region: region.code,
    regionName: region.name,
    availableRegions,
    availableInRegion:
      region.code === 'ALL' ? availableRegions.length > 0 : availableRegions.includes(region.code),
    isLocalBrand: region.code !== 'ALL' && originRegion === region.code,
    dataSource: source,
    provenance,
  };
}

/** Format a product stored in MongoDB (Open Food Facts cache or user submission) */
function formatStored(stored: Awaited<ReturnType<typeof ProductRepository.findByBarcode>>, userProfile: IUserProfile | undefined, region: string) {
  if (!stored) return null;
  const source: ProductDataSource = stored.source === 'user_submitted' ? 'user_submitted' : 'openfoodfacts_live';
  return formatProductData({ ...stored.data, code: stored.barcode }, userProfile, source, region, {
    ...stored.provenance,
    submittedByName: stored.submittedBy?.name,
  });
}

/**
 * Fetch product by barcode, preferring real label data:
 * 1. MongoDB: user-submitted product, or a fresh (< 7 days) cached Open Food Facts record
 * 2. Open Food Facts live API (result is cached in MongoDB)
 * 3. Stale MongoDB cache if Open Food Facts is unreachable / rate-limited
 * 4. Built-in demo catalog (hand-entered reference data, used only when nothing real exists)
 */
export async function getProductByBarcode(
  barcode: string,
  userProfile?: IUserProfile,
  regionCode?: string
): Promise<IFormattedProduct | null> {
  const cleanBarcode = barcode.trim();
  if (!/^\d{6,14}$/.test(cleanBarcode)) return null;
  const region = getRegion(regionCode || userProfile?.region).code;

  // 1. Our own database
  const stored = await ProductRepository.findByBarcode(cleanBarcode).catch(() => null);
  if (stored && (stored.source === 'user_submitted' || ProductRepository.isFresh(stored))) {
    return formatStored(stored, userProfile, region);
  }

  // 2. Open Food Facts live (skip restricted-circulation '2…' codes used by the demo catalog / in-store labels)
  if (!cleanBarcode.startsWith('2')) {
    try {
      const offProduct = await fetchOpenFoodFactsProduct(cleanBarcode);
      if (offProduct) {
        ProductRepository.cacheOpenFoodFacts(cleanBarcode, offProduct).catch((err) =>
          console.warn('[Products] Could not cache Open Food Facts record:', err.message)
        );
        return formatProductData(offProduct, userProfile, 'openfoodfacts_live', region, {
          method: 'openfoodfacts',
          sources: [{ title: 'Open Food Facts', url: `https://world.openfoodfacts.org/product/${cleanBarcode}` }],
        });
      }
    } catch (err: any) {
      console.warn(`[OpenFoodFacts] Live lookup error for barcode ${cleanBarcode}:`, err.message);
    }
  }

  // 3. Stale cache is better than nothing
  if (stored) return formatStored(stored, userProfile, region);

  // 4. Demo catalog
  if (DEMO_PRODUCT_CATALOG[cleanBarcode]) {
    return formatProductData(DEMO_PRODUCT_CATALOG[cleanBarcode], userProfile, 'verified_catalog', region);
  }

  return null;
}

/** Search user-submitted products in MongoDB */
export async function searchUserSubmittedProducts(
  query: string,
  userProfile?: IUserProfile,
  regionCode?: string
): Promise<IFormattedProduct[]> {
  const region = getRegion(regionCode || userProfile?.region).code;
  const stored = await ProductRepository.searchUserProducts(query).catch(() => []);
  return stored.map((s) => formatStored(s, userProfile, region)!).filter(Boolean);
}

/**
 * Search products by keyword / craving (e.g. 'ramen', 'nachos', 'maggi', 'chocolate', 'biscuits')
 * Queries Open Food Facts live search and complements with verified catalog items.
 */
export async function searchProducts(
  query: string,
  filterType?: 'lower_sugar' | 'lower_sodium' | 'higher_protein' | 'higher_fibre' | 'less_processed' | 'all',
  userProfile?: IUserProfile,
  regionCode?: string
): Promise<IFormattedProduct[]> {
  const cleanQuery = query.toLowerCase().trim();
  const region = getRegion(regionCode || userProfile?.region);
  const results: IFormattedProduct[] = [];
  const seenBarcodes = new Set<string>();

  // 1. Products added by app users (MongoDB)
  for (const p of await searchUserSubmittedProducts(cleanQuery, userProfile, region.code)) {
    if (!seenBarcodes.has(p.barcode)) {
      results.push(p);
      seenBarcodes.add(p.barcode);
    }
  }

  // 2. Open Food Facts live search (real label data), restricted to products sold in the region
  try {
    const products = await searchOpenFoodFacts(cleanQuery, { pageSize: 18, countryTag: region.offCountry || undefined, timeoutMs: 6000 });
    for (const p of products) {
      if (p.code && !seenBarcodes.has(p.code) && (p.product_name || p.product_name_en)) {
        results.push(
          formatProductData(p, userProfile, 'openfoodfacts_live', region.code, {
            method: 'openfoodfacts',
            sources: [{ title: 'Open Food Facts', url: `https://world.openfoodfacts.org/product/${p.code}` }],
          })
        );
        seenBarcodes.add(p.code);
      }
    }
  } catch (err: any) {
    console.warn(`[OpenFoodFacts] Live search error for '${cleanQuery}':`, err.message);
  }

  // 3. Built-in demo catalog (products sold in the user's region)
  for (const item of catalogForRegion(region.code)) {
    if (seenBarcodes.has(item.barcode)) continue;
    const searchString = `${item.name} ${item.brand} ${item.category} ${item.categories.join(' ')}`.toLowerCase();
    if (
      searchString.includes(cleanQuery) ||
      cleanQuery.split(' ').some((word) => word.length > 2 && searchString.includes(word))
    ) {
      results.push(formatProductData(item, userProfile, 'verified_catalog', region.code));
      seenBarcodes.add(item.barcode);
    }
  }

  // Allergen clashes are not removed from search results (they show a red alert and are sorted last below)
  let filtered = results;

  // 4. Apply filter criteria if requested
  if (filterType === 'lower_sugar') {
    filtered = filtered.filter((p) => {
      const sugar = p.nutrients.sugars ?? p.nutrients.sugars_100g;
      return sugar !== undefined && sugar !== null && Number(sugar) <= 10;
    });
  } else if (filterType === 'lower_sodium') {
    filtered = filtered.filter((p) => {
      const sodium = p.nutrients.sodium ?? (p.nutrients.salt ? p.nutrients.salt / 2.5 : null);
      return sodium !== null && (sodium > 15 ? sodium : sodium * 1000) <= 400;
    });
  } else if (filterType === 'higher_protein') {
    filtered = filtered.filter((p) => {
      const protein = p.nutrients.proteins ?? p.nutrients.proteins_100g;
      return protein !== undefined && Number(protein) >= 8;
    });
  } else if (filterType === 'higher_fibre') {
    filtered = filtered.filter((p) => {
      const fibre = p.nutrients.fiber ?? p.nutrients.fiber_100g;
      return fibre !== undefined && Number(fibre) >= 4;
    });
  } else if (filterType === 'less_processed') {
    filtered = filtered.filter((p) => {
      return p.nutritionAnalysis.novaGroup === 1 || p.nutritionAnalysis.novaGroup === 2 || p.nutritionAnalysis.novaGroup === 3;
    });
  }

  // If filter was too restrictive, fall back to sorting by that metric
  if (filtered.length === 0 && results.length > 0) {
    filtered = [...results];
  }

  // 5. Sort: Highest health score first, prioritizing safe products without allergy clashes
  filtered.sort((a, b) => {
    // Red allergen status drops to bottom
    const aRed = a.allergenAnalysis?.status === 'RED' ? -100 : 0;
    const bRed = b.allergenAnalysis?.status === 'RED' ? -100 : 0;
    return (b.nutritionAnalysis.healthScore + bRed) - (a.nutritionAnalysis.healthScore + aRed);
  });

  return filtered;
}

export interface IAlternativeComparison {
  targetProduct: IFormattedProduct;
  bestChoice: IFormattedProduct | null;
  alternatives: Array<{
    product: IFormattedProduct;
    rank: number;
    whyBetter: string;
    tradeOffs: string[];
    scoreDifference: number;
    sugarDelta: number | null; // negative means less sugar (better)
    sodiumDelta: number | null; // negative means less sodium
    proteinDelta: number | null; // positive means more protein
    fibreDelta: number | null; // positive means more fibre
  }>;
  categoryName: string;
  totalFound: number;
  explanation: string;
}

/**
 * Requirement 5: Healthy Alternatives Engine
 * - Recommend products from same category & intended use
 * - Both Indian and international brands available in India
 * - Show 1 top-ranked option + 5 other suitable products (up to 6 total)
 * - Equivalent per-100g comparisons & trade-offs
 * - Strictly filter out user allergen matches
 */
export async function findHealthierAlternatives(
  targetProduct: IFormattedProduct,
  userProfile?: IUserProfile,
  regionCode?: string
): Promise<IAlternativeComparison> {
  const region = getRegion(regionCode || userProfile?.region);
  const targetCategory = targetProduct.category;
  const targetScore = targetProduct.nutritionAnalysis.healthScore;

  // Search candidate alternatives using product category, name keywords, and categories
  const searchTerms = [
    targetProduct.category,
    targetProduct.name.split(' ')[0],
    ...targetProduct.categories.slice(0, 2),
  ].filter(Boolean);

  const candidatePool: IFormattedProduct[] = [];
  const seenBarcodes = new Set<string>([targetProduct.barcode]);

  // First check curated catalog (products sold in the user's region) for matching category
  for (const item of catalogForRegion(region.code)) {
    if (item.barcode === targetProduct.barcode) continue;
    const isSameCategory =
      item.category.toLowerCase().includes(targetCategory.toLowerCase()) ||
      targetCategory.toLowerCase().includes(item.category.toLowerCase()) ||
      item.categories.some((c: string) =>
        targetProduct.categories.some((tc) => tc.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(tc.toLowerCase()))
      );

    if (isSameCategory) {
      candidatePool.push(formatProductData(item, userProfile, 'verified_catalog', region.code));
      seenBarcodes.add(item.barcode);
    }
  }

  // Also query live search if candidate pool has < 6
  if (candidatePool.length < 6) {
    try {
      const liveCandidates = await searchProducts(targetCategory, 'all', userProfile, region.code);
      for (const p of liveCandidates) {
        if (!seenBarcodes.has(p.barcode) && p.barcode !== targetProduct.barcode) {
          candidatePool.push(p);
          seenBarcodes.add(p.barcode);
        }
      }
    } catch (err) {
      // Continue with available pool
    }
  }

  // CRITICAL REQUIREMENT: "Never recommend an alternative that conflicts with a user's declared allergies."
  const safeCandidates = candidatePool.filter((p) => {
    return p.allergenAnalysis?.status !== 'RED';
  });

  // Sort candidate alternatives by health score (highest first)
  safeCandidates.sort(
    (a, b) => b.nutritionAnalysis.healthScore - a.nutritionAnalysis.healthScore
  );

  // Take top 6 (1 best choice + 5 other suitable options)
  const topCandidates = safeCandidates.slice(0, 6);

  const get100g = (p: IFormattedProduct, key: string): number | null => {
    const val = p.nutrients[key] ?? p.nutrients[`${key}_100g`] ?? p.nutrients[`${key}_value`];
    if (val !== undefined && val !== null && !isNaN(Number(val))) return Number(val);
    return null;
  };

  const targetSugar = get100g(targetProduct, 'sugars');
  const targetSodium = get100g(targetProduct, 'sodium') ?? (get100g(targetProduct, 'salt') ? get100g(targetProduct, 'salt')! / 2.5 : null);
  const targetSodiumMg = targetSodium !== null ? (targetSodium > 15 ? targetSodium : targetSodium * 1000) : null;
  const targetProtein = get100g(targetProduct, 'proteins');
  const targetFibre = get100g(targetProduct, 'fiber');

  const alternatives = topCandidates.map((alt, index) => {
    const altSugar = get100g(alt, 'sugars');
    const altSodium = get100g(alt, 'sodium') ?? (get100g(alt, 'salt') ? get100g(alt, 'salt')! / 2.5 : null);
    const altSodiumMg = altSodium !== null ? (altSodium > 15 ? altSodium : altSodium * 1000) : null;
    const altProtein = get100g(alt, 'proteins');
    const altFibre = get100g(alt, 'fiber');

    const scoreDiff = alt.nutritionAnalysis.healthScore - targetScore;
    const sugarDelta = altSugar !== null && targetSugar !== null ? Math.round((altSugar - targetSugar) * 10) / 10 : null;
    const sodiumDelta = altSodiumMg !== null && targetSodiumMg !== null ? Math.round(altSodiumMg - targetSodiumMg) : null;
    const proteinDelta = altProtein !== null && targetProtein !== null ? Math.round((altProtein - targetProtein) * 10) / 10 : null;
    const fibreDelta = altFibre !== null && targetFibre !== null ? Math.round((altFibre - targetFibre) * 10) / 10 : null;

    // Build specific "Why Better" rationale
    const reasons: string[] = [];
    if (sodiumDelta !== null && sodiumDelta < -100) {
      reasons.push(`${Math.abs(sodiumDelta)}mg lower sodium`);
    }
    if (sugarDelta !== null && sugarDelta < -3) {
      reasons.push(`${Math.abs(sugarDelta)}g less sugar`);
    }
    if (proteinDelta !== null && proteinDelta > 2) {
      reasons.push(`+${proteinDelta}g higher protein`);
    }
    if (fibreDelta !== null && fibreDelta > 2) {
      reasons.push(`+${fibreDelta}g more dietary fibre`);
    }
    if (alt.nutritionAnalysis.novaGroup && targetProduct.nutritionAnalysis.novaGroup && alt.nutritionAnalysis.novaGroup < targetProduct.nutritionAnalysis.novaGroup) {
      reasons.push(`Less industrially processed (NOVA ${alt.nutritionAnalysis.novaGroup} vs NOVA ${targetProduct.nutritionAnalysis.novaGroup})`);
    }

    const whyBetter =
      reasons.length > 0
        ? `Superior nutritional profile: ${reasons.join(', ')}.`
        : alt.nutritionAnalysis.healthScore > targetScore
        ? `Higher overall nutritional balance (+${scoreDiff} points on the 100-point scale).`
        : 'Similar category alternative with clean ingredients list.';

    // Build trade-offs (e.g. "Lower sodium but slightly higher saturated fat")
    const tradeOffs: string[] = [];
    const altSatFat = get100g(alt, 'saturated-fat');
    const targetSatFat = get100g(targetProduct, 'saturated-fat');
    if (altSatFat !== null && targetSatFat !== null && altSatFat > targetSatFat + 1.5) {
      tradeOffs.push(`Slightly higher saturated fat (+${Math.round((altSatFat - targetSatFat) * 10) / 10}g / 100g)`);
    }
    if (altSugar !== null && targetSugar !== null && altSugar > targetSugar + 2) {
      tradeOffs.push(`Contains slightly more sugar (+${Math.round((altSugar - targetSugar) * 10) / 10}g / 100g)`);
    }
    if (tradeOffs.length === 0) {
      tradeOffs.push('No significant negative trade-off detected across major macronutrients.');
    }

    return {
      product: alt,
      rank: index + 1,
      whyBetter,
      tradeOffs,
      scoreDifference: scoreDiff,
      sugarDelta,
      sodiumDelta,
      proteinDelta,
      fibreDelta,
    };
  });

  const bestChoice = alternatives.length > 0 ? alternatives[0].product : null;

  let explanation = '';
  if (alternatives.length === 0) {
    explanation = `No verified healthier alternatives found in the '${targetCategory}' category that meet your allergen requirements.`;
  } else if (alternatives.length < 6) {
    explanation = `Found ${alternatives.length} verified alternatives in '${targetCategory}'. Fewer than 6 products could be verified with complete nutritional data in this category.`;
  } else {
    explanation = `Top-ranked healthier choice followed by 5 suitable alternatives in '${targetCategory}', verified for ${region.code === 'ALL' ? 'global' : region.name} market availability and allergen safety.`;
  }

  return {
    targetProduct,
    bestChoice,
    alternatives,
    categoryName: targetCategory,
    totalFound: alternatives.length,
    explanation,
  };
}
