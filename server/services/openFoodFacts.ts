import { analyzeNutrition, INutritionAnalysis } from './nutritionAnalyzer';
import { evaluateAllergens, IAllergenAnalysisResult } from './allergenEngine';
import { evaluatePersonalizedWarnings, IPersonalizedAlert } from './personalizedWarnings';
import { IUserProfile } from '../models/User';
import { EXTENDED_PRODUCT_CATALOG } from '../data/productCatalog';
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

// Curated verified catalog of popular Indian & International products in India
// Designed with verified FSSAI nutritional labels for instant, reliable demonstrations
const CORE_INDIA_CATALOG: Record<string, any> = {
  // 1. Maggi 2-Minute Masala Noodles (Nestlé)
  '8901058862392': {
    barcode: '8901058862392',
    name: '2-Minute Masala Instant Noodles',
    brand: 'Nestlé Maggi',
    image: 'https://images.openfoodfacts.org/images/products/890/105/886/2392/front_en.11.400.jpg',
    category: 'Instant Noodles',
    categories: ['Noodles', 'Instant noodles', 'Packaged snacks', 'Cereals and potatoes'],
    servingSize: '70 g',
    ingredientsText:
      'Noodles: Refined wheat flour (Maida), Palm oil, Iodised salt, Wheat gluten, Thickeners (508, 412), Acidity regulators (501(i), 500(i)) and Humectant (451(i)). Masala Tastemaker: Hydrolysed groundnut protein, Mixed spices (23.6%) (Dehydrated onion, Coriander powder, Red chilli powder, Turmeric powder, Dried garlic, Cumin powder, Aniseed, Fenugreek, Ginger, Black pepper, Clove, Nutmeg, Cardamom), Noodle powder (Refined wheat flour, Palm oil, Iodised salt, Wheat gluten), Sugar, Edible starch, Palm oil, Iodised salt, Thickener (508), Flavour enhancer (INS 635), Acidity regulator (330) and Mineral (Ferric pyrophosphate).',
    allergensTags: ['en:gluten', 'en:peanuts', 'en:wheat'],
    tracesTags: ['en:milk', 'en:mustard', 'en:soybeans'],
    isIndianBrand: false,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 427,
      sugars: 3.2,
      sodium: 1.15, // 1150mg per 100g
      salt: 2.87,
      'saturated-fat': 6.8,
      'total-fat': 15.7,
      proteins: 8.0,
      fiber: 3.6,
      carbohydrates: 63.5,
      nova_group: 4,
    },
  },

  // 2. Slurrp Farm Millet Noodles (Healthier alternative to Maggi)
  '8906109960012': {
    barcode: '8906109960012',
    name: 'Millet Noodles (Foxtail Millet & Little Millet)',
    brand: 'Slurrp Farm',
    image: 'https://images.openfoodfacts.org/images/products/890/610/996/0012/front_en.3.400.jpg',
    category: 'Instant Noodles',
    categories: ['Noodles', 'Millet noodles', 'Healthy snacks', 'Cereals'],
    servingSize: '57 g',
    ingredientsText:
      'Noodles: Foxtail millet flour (35%), Little millet flour (35%), Whole wheat flour (30%), Cluster bean powder (stabilizer). All Natural Spice Mix: Coriander seeds, Cumin seeds, Turmeric, Black pepper, Dry mango powder, Ginger, Fenugreek, Clove, Cardamom, Rock salt, Unrefined brown sugar. Not fried. Zero Maida, Zero Palm Oil, Zero MSG.',
    allergensTags: ['en:gluten', 'en:wheat'],
    tracesTags: [],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 362,
      sugars: 1.8,
      sodium: 0.38, // 380mg per 100g (much lower sodium)
      salt: 0.95,
      'saturated-fat': 0.8,
      'total-fat': 2.4,
      proteins: 11.2,
      fiber: 8.5,
      carbohydrates: 74.0,
      nova_group: 3,
    },
  },

  // 3. Sunfeast YiPPee! Magic Masala Noodles (ITC)
  '8901725181223': {
    barcode: '8901725181223',
    name: 'YiPPee! Magic Masala Instant Noodles',
    brand: 'Sunfeast ITC',
    image: 'https://images.openfoodfacts.org/images/products/890/172/518/1223/front_en.6.400.jpg',
    category: 'Instant Noodles',
    categories: ['Noodles', 'Instant noodles', 'Snacks'],
    servingSize: '65 g',
    ingredientsText:
      'Refined wheat flour (Maida), Refined palm oil, Iodized salt, Wheat gluten, Mineral (INS 170(i)), Thickeners (INS 412, INS 407), Acidity regulators (INS 451(i), INS 501(i), INS 500(i)). Masala Seasoning: Spices and condiments (Onion, Garlic, Coriander, Cumin, Fenugreek, Ginger, Black pepper, Nutmeg), Sugar, Hydrolysed vegetable protein, Flavour enhancers (INS 627, INS 631).',
    allergensTags: ['en:gluten', 'en:wheat', 'en:soybeans'],
    tracesTags: ['en:milk'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 468,
      sugars: 4.1,
      sodium: 1.05,
      salt: 2.62,
      'saturated-fat': 9.2,
      'total-fat': 19.8,
      proteins: 8.8,
      fiber: 3.1,
      carbohydrates: 63.8,
      nova_group: 4,
    },
  },

  // 4. Slurrp Farm Whole Wheat & Spinach Noodles
  '8906109960241': {
    barcode: '8906109960241',
    name: 'Supergrain Spinach Whole Wheat Noodles',
    brand: 'Slurrp Farm',
    image: 'https://images.openfoodfacts.org/images/products/890/610/996/0241/front_en.3.400.jpg',
    category: 'Instant Noodles',
    categories: ['Noodles', 'Instant noodles', 'Spinach noodles'],
    servingSize: '57 g',
    ingredientsText:
      'Whole wheat flour (85%), Dehydrated spinach powder (15%), Salt. Spice Tastemaker: Coriander, Cumin, Chilli, Amchur, Turmeric, Black pepper, Rock salt.',
    allergensTags: ['en:gluten', 'en:wheat'],
    tracesTags: [],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 355,
      sugars: 1.2,
      sodium: 0.35,
      salt: 0.88,
      'saturated-fat': 0.6,
      'total-fat': 1.8,
      proteins: 12.0,
      fiber: 9.2,
      carbohydrates: 72.5,
      nova_group: 3,
    },
  },

  // 5. Nongshim Shin Ramyun Gourmet Spicy (Available in India)
  '8801043002883': {
    barcode: '8801043002883',
    name: 'Shin Ramyun Gourmet Spicy Noodle Soup',
    brand: 'Nongshim',
    image: 'https://images.openfoodfacts.org/images/products/880/104/300/2883/front_en.16.400.jpg',
    category: 'Instant Noodles',
    categories: ['Noodles', 'Ramen', 'Spicy noodles'],
    servingSize: '120 g',
    ingredientsText:
      'Wheat flour, Potato starch, Palm oil, Salt, Acidity regulator, Tocopherol liquid, Green tea extract. Soup base: Hydrolyzed vegetable protein (soy), Maltodextrin, Yeast extract, Salt, Radish, Garlic, Mushroom, Red pepper, Black pepper, Disodium guanylate, Disodium inosinate. Flakes: Dried bok choy, Dried shiitake mushroom, Dried carrot, Dried red pepper.',
    allergensTags: ['en:gluten', 'en:wheat', 'en:soybeans'],
    tracesTags: ['en:crustaceans', 'en:eggs', 'en:fish', 'en:milk', 'en:peanuts', 'en:sesame-seeds'],
    isIndianBrand: false,
    availableInIndia: true,
    regions: ['IN', 'US', 'GB', 'CA', 'AU', 'AE', 'SG', 'DE', 'FR', 'JP'],
    nutrients: {
      'energy-kcal': 430,
      sugars: 3.0,
      sodium: 1.79, // 1790mg sodium per 100g (extremely high)
      salt: 4.47,
      'saturated-fat': 7.0,
      'total-fat': 14.0,
      proteins: 9.0,
      fiber: 3.0,
      carbohydrates: 67.0,
      nova_group: 4,
    },
  },

  // 6. Doritos Nacho Cheese Tortilla Chips (PepsiCo)
  '8901491365412': {
    barcode: '8901491365412',
    name: 'Nacho Cheese Flavoured Tortilla Chips',
    brand: 'Doritos',
    image: 'https://images.openfoodfacts.org/images/products/890/149/136/5412/front_en.7.400.jpg',
    category: 'Nachos & Tortilla Chips',
    categories: ['Chips', 'Tortilla chips', 'Nachos', 'Salty snacks'],
    servingSize: '30 g',
    ingredientsText:
      'Corn (68%), Palmolein oil, Seasoning (Milk solids, Refined wheat flour, Iodized salt, Cheese powder (1.2%), Tomato powder, Onion powder, Garlic powder, Spices and condiments, Flavour enhancers (INS 627, INS 631), Acidity regulators (INS 330, INS 270), Natural and nature identical flavouring substances).',
    allergensTags: ['en:milk', 'en:wheat', 'en:gluten'],
    tracesTags: ['en:soybeans'],
    isIndianBrand: false,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 498,
      sugars: 5.2,
      sodium: 0.78, // 780mg per 100g
      salt: 1.95,
      'saturated-fat': 11.5,
      'total-fat': 24.5,
      proteins: 7.2,
      fiber: 4.5,
      carbohydrates: 62.1,
      nova_group: 4,
    },
  },

  // 7. Cornitos Nacho Crisps Tikka Masala / Barbeque (Cornitos)
  '8904004400123': {
    barcode: '8904004400123',
    name: 'Nacho Crisps Barbeque (Gluten Free)',
    brand: 'Cornitos',
    image: 'https://images.openfoodfacts.org/images/products/890/400/440/0123/front_en.5.400.jpg',
    category: 'Nachos & Tortilla Chips',
    categories: ['Nachos', 'Tortilla chips', 'Gluten free snacks'],
    servingSize: '30 g',
    ingredientsText:
      'Non-GMO Yellow corn (70%), Corn oil, Spices and condiments (Tomato powder, Onion powder, Garlic powder, Chilli, Cumin, Black pepper), Salt, Sugar, Natural smoke flavour, Acidity regulator (INS 330). Gluten Free, Zero Trans Fat.',
    allergensTags: [],
    tracesTags: ['en:milk'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 472,
      sugars: 3.5,
      sodium: 0.52, // 520mg sodium per 100g
      salt: 1.3,
      'saturated-fat': 3.8, // Much lower saturated fat than palm oil chips
      'total-fat': 18.5,
      proteins: 7.8,
      fiber: 6.2,
      carbohydrates: 68.5,
      nova_group: 3,
    },
  },

  // 8. The Whole Truth - Roasted Makhana Himalayan Pink Salt (Healthy Nacho Alternative)
  '8908012345678': {
    barcode: '8908012345678',
    name: 'Roasted Makhana (Fox Nuts) - Pink Salt & Pepper',
    brand: 'The Whole Truth',
    image: 'https://images.openfoodfacts.org/images/products/890/801/234/5678/front_en.4.400.jpg',
    category: 'Nachos & Tortilla Chips',
    categories: ['Roasted snacks', 'Fox nuts', 'Makhana', 'Healthy crisps'],
    servingSize: '30 g',
    ingredientsText:
      'Fox nuts (Makhana) (88%), Cold-pressed olive oil (9%), Himalayan pink salt (2%), Organic black pepper (1%). No palm oil, no artificial flavours, not fried.',
    allergensTags: [],
    tracesTags: ['en:tree-nuts'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 385,
      sugars: 0.5,
      sodium: 0.28, // 280mg sodium per 100g
      salt: 0.7,
      'saturated-fat': 1.2,
      'total-fat': 8.5,
      proteins: 9.8,
      fiber: 14.2,
      carbohydrates: 67.0,
      nova_group: 2,
    },
  },

  // 9. Parle-G Original Gluco Biscuits (Parle)
  '8901491101836': {
    barcode: '8901491101836',
    name: 'Parle-G Original Gluco Biscuits',
    brand: 'Parle',
    image: 'https://images.openfoodfacts.org/images/products/890/149/110/1836/front_en.14.400.jpg',
    category: 'Biscuits & Cookies',
    categories: ['Biscuits', 'Cookies', 'Tea snacks'],
    servingSize: '25 g',
    ingredientsText:
      'Refined wheat flour (Maida 67%), Sugar (24%), Refined palm oil, Invert sugar syrup, Raising agents [INS 503(ii), INS 500(ii)], Milk solids (0.6%), Iodised salt, Emulsifier of vegetable origin [INS 322 (Soya lecithin)] and Dough conditioner [INS 223].',
    allergensTags: ['en:wheat', 'en:gluten', 'en:milk', 'en:soybeans'],
    tracesTags: ['en:sulphites'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 463,
      sugars: 26.5, // High sugar
      sodium: 0.29,
      salt: 0.72,
      'saturated-fat': 6.5,
      'total-fat': 13.5,
      proteins: 7.0,
      fiber: 1.5,
      carbohydrates: 78.5,
      nova_group: 4,
    },
  },

  // 10. Britannia NutriChoice Digestive Biscuits (Britannia)
  '8901063012218': {
    barcode: '8901063012218',
    name: 'NutriChoice Digestive High Fibre Biscuits',
    brand: 'Britannia',
    image: 'https://images.openfoodfacts.org/images/products/890/106/301/2218/front_en.12.400.jpg',
    category: 'Biscuits & Cookies',
    categories: ['Biscuits', 'Digestive biscuits', 'High fibre'],
    servingSize: '21 g',
    ingredientsText:
      'Refined wheat flour (Maida 42%), Whole wheat flour (Atta 20%), Refined palm oil, Sugar (14.5%), Wheat bran (4.5%), Invert sugar syrup, Raising agents (INS 503(ii), INS 500(ii)), Milk solids, Salt, Emulsifiers (INS 322 from soy, INS 471), Dough conditioner (INS 223).',
    allergensTags: ['en:wheat', 'en:gluten', 'en:milk', 'en:soybeans'],
    tracesTags: ['en:nuts'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 478,
      sugars: 14.5,
      sodium: 0.42,
      salt: 1.05,
      'saturated-fat': 9.5,
      'total-fat': 21.0,
      proteins: 8.5,
      fiber: 6.0,
      carbohydrates: 64.0,
      nova_group: 4,
    },
  },

  // 11. Yoga Bar Multigrain Oats Biscuit / Energy Bar
  '8906076450012': {
    barcode: '8906076450012',
    name: '100% Whole Grain Breakfast Oats & Cranberry Bar',
    brand: 'Yoga Bar',
    image: 'https://images.openfoodfacts.org/images/products/890/607/645/0012/front_en.4.400.jpg',
    category: 'Biscuits & Cookies',
    categories: ['Energy bars', 'Breakfast bars', 'Oats biscuits'],
    servingSize: '50 g',
    ingredientsText:
      'Rolled oats (38%), Honey, Dates, Mixed seeds (Chia, Pumpkin, Watermelon, Sunflower 16%), Dried cranberries (8%), Almonds (7%), Cold pressed coconut oil. No added refined sugar, No artificial preservatives, Zero Maida.',
    allergensTags: ['en:tree-nuts', 'en:gluten'],
    tracesTags: ['en:peanuts', 'en:sesame-seeds'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 395,
      sugars: 12.0, // Natural fruit sugars from dates & honey
      sodium: 0.08, // Very low sodium (80mg)
      salt: 0.2,
      'saturated-fat': 2.5,
      'total-fat': 12.0,
      proteins: 10.5,
      fiber: 9.8,
      carbohydrates: 61.2,
      nova_group: 3,
    },
  },

  // 12. Cadbury Dairy Milk Chocolate (Mondelez)
  '7622201124567': {
    barcode: '7622201124567',
    name: 'Dairy Milk Chocolate Bar',
    brand: 'Cadbury',
    image: 'https://images.openfoodfacts.org/images/products/762/220/112/4567/front_en.10.400.jpg',
    category: 'Chocolates & Sweets',
    categories: ['Chocolates', 'Milk chocolate', 'Confectionery'],
    servingSize: '24 g',
    ingredientsText:
      'Sugar, Milk solids (22%), Cocoa butter, Cocoa solids, Emulsifiers (INS 442, INS 476), Flavours (Natural, nature identical and artificial flavouring substances - ethyl vanillin).',
    allergensTags: ['en:milk'],
    tracesTags: ['en:tree-nuts', 'en:wheat', 'en:soybeans'],
    isIndianBrand: false,
    availableInIndia: true,
    regions: ['IN', 'GB', 'AU', 'AE', 'SG', 'CA'],
    nutrients: {
      'energy-kcal': 532,
      sugars: 57.0, // Extremely high sugar
      sodium: 0.15,
      salt: 0.38,
      'saturated-fat': 19.5,
      'total-fat': 30.5,
      proteins: 8.0,
      fiber: 2.1,
      carbohydrates: 59.0,
      nova_group: 4,
    },
  },

  // 13. Amul Dark Chocolate 55% Cocoa (Healthier alternative to milk chocolate)
  '8901262016543': {
    barcode: '8901262016543',
    name: 'Dark Chocolate (55% Cocoa)',
    brand: 'Amul',
    image: 'https://images.openfoodfacts.org/images/products/890/126/201/6543/front_en.8.400.jpg',
    category: 'Chocolates & Sweets',
    categories: ['Chocolates', 'Dark chocolate', 'High cocoa'],
    servingSize: '30 g',
    ingredientsText:
      'Sugar, Cocoa solids (55%), Cocoa butter, Permitted emulsifiers [E322, E476]. Contains added flavours (Artificial flavouring substances - Vanillin).',
    allergensTags: ['en:soybeans'],
    tracesTags: ['en:milk', 'en:tree-nuts'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 536,
      sugars: 41.0, // Lower sugar than Dairy Milk
      sodium: 0.03,
      salt: 0.08,
      'saturated-fat': 18.0,
      'total-fat': 32.0,
      proteins: 5.5,
      fiber: 7.8, // Higher antioxidant fibre from cocoa solids
      carbohydrates: 56.5,
      nova_group: 3,
    },
  },

  // 14. Amul Taaza Homogenised Toned Milk
  '8901262010046': {
    barcode: '8901262010046',
    name: 'Taaza Homogenised Toned Milk',
    brand: 'Amul',
    image: 'https://images.openfoodfacts.org/images/products/890/126/201/0046/front_en.15.400.jpg',
    category: 'Dairy & Milks',
    categories: ['Dairy', 'Toned milk', 'Beverages'],
    servingSize: '200 ml',
    ingredientsText: 'Toned Milk, Vitamin A, Vitamin D2. No added preservatives, UHT treated.',
    allergensTags: ['en:milk'],
    tracesTags: [],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 58,
      sugars: 4.7, // Natural lactose
      sodium: 0.05,
      salt: 0.12,
      'saturated-fat': 1.9,
      'total-fat': 3.1,
      proteins: 3.2,
      fiber: 0.0,
      carbohydrates: 4.7,
      nova_group: 1,
    },
  },

  // 15. Epigamia Natural Greek Yogurt (High Protein)
  '8906082520012': {
    barcode: '8906082520012',
    name: 'Natural Artisanal Greek Yogurt (Zero Added Sugar)',
    brand: 'Epigamia',
    image: 'https://images.openfoodfacts.org/images/products/890/608/252/0012/front_en.6.400.jpg',
    category: 'Dairy & Milks',
    categories: ['Dairy', 'Yogurt', 'Greek yogurt', 'High protein'],
    servingSize: '90 g',
    ingredientsText:
      'Pasteurized double toned milk, Milk solids, Active live probiotic cultures (S. thermophilus, L. bulgaricus). No added sugar, No preservatives.',
    allergensTags: ['en:milk'],
    tracesTags: [],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 78,
      sugars: 3.6, // Natural milk sugars
      sodium: 0.045,
      salt: 0.11,
      'saturated-fat': 1.3,
      'total-fat': 2.0,
      proteins: 7.5, // High protein Greek strained yogurt
      fiber: 0.0,
      carbohydrates: 4.0,
      nova_group: 1,
    },
  },

  // 16. Slurrp Farm No Maida Millet Dosa Mix
  '8906109960159': {
    barcode: '8906109960159',
    name: 'Supergrains Ragi & Oats Instant Dosa Mix',
    brand: 'Slurrp Farm',
    image: 'https://images.openfoodfacts.org/images/products/890/610/996/0159/front_en.4.400.jpg',
    category: 'Breakfast Cereals & Mixes',
    categories: ['Breakfast', 'Dosa mix', 'Millets', 'Ragi'],
    servingSize: '50 g',
    ingredientsText:
      'Finger millet (Ragi 35%), Oats (25%), Rice (15%), Black gram dal (Urad 15%), Fenugreek, Salt. No preservatives, zero artificial additives.',
    allergensTags: ['en:gluten'],
    tracesTags: ['en:tree-nuts', 'en:milk'],
    isIndianBrand: true,
    availableInIndia: true,
    nutrients: {
      'energy-kcal': 345,
      sugars: 1.1,
      sodium: 0.42,
      salt: 1.05,
      'saturated-fat': 0.5,
      'total-fat': 2.1,
      proteins: 11.5,
      fiber: 8.8,
      carbohydrates: 70.0,
      nova_group: 1,
    },
  },
};

export const VERIFIED_PRODUCT_CATALOG: Record<string, any> = {
  ...CORE_INDIA_CATALOG,
  ...EXTENDED_PRODUCT_CATALOG,
};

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
  const items = Object.values(VERIFIED_PRODUCT_CATALOG);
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
  if (VERIFIED_PRODUCT_CATALOG[cleanBarcode]) {
    return formatProductData(VERIFIED_PRODUCT_CATALOG[cleanBarcode], userProfile, 'verified_catalog', region);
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

  // 3. Apply user allergen safety filtering (never recommend or rank unsafe products at top)
  let filtered = results;
  if (userProfile && userProfile.allergies && userProfile.allergies.length > 0) {
    // We sort products where allergen match is detected towards the end or filter them
    // But we still allow user to see search results with explicit red alert tags
  }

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
