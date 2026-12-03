import { GoogleGenAI } from '@google/genai';
import { normaliseNutrients, searchOpenFoodFacts, fetchOpenFoodFactsProduct } from './openFoodFacts';
import { IProvenance, ProvenanceMethod } from '../models/Product';

/**
 * "Add a product" pipeline for barcodes that aren't in Open Food Facts or our database.
 * Finds the real ingredients & nutrition table, in order of reliability:
 *   1. Label photos taken by the user  → read by Gemini vision (exact pack, most reliable)
 *   2. Same product on Open Food Facts → matched by name/brand (real data, different barcode/pack size)
 *   3. AI web lookup                   → Gemini + Google Search grounding, with cited sources (must be verified)
 * The user always reviews/edits the draft before it is saved.
 */

export interface IProductDraft {
  name: string;
  brand: string;
  category: string;
  servingSize: string;
  quantity?: string;
  ingredientsText: string;
  nutrients: Record<string, number>; // per 100g, plain keys (energy-kcal, sugars, saturated-fat, fat, salt, sodium, proteins, fiber, carbohydrates, trans-fat)
  allergensTags: string[];
  image?: string;
  additivesTags?: string[];
  nova_group?: number;
}

export interface IOffCandidate {
  barcode: string;
  name: string;
  brand: string;
  image?: string;
  quantity?: string;
  hasIngredients: boolean;
  hasNutrition: boolean;
  matchScore: number;
}

export interface ILookupResult {
  draft: IProductDraft;
  provenance: IProvenance;
  steps: Array<{ step: string; status: 'used' | 'no_result' | 'skipped' | 'failed'; detail: string }>;
  offCandidates: IOffCandidate[];
  aiAvailable: boolean;
  found: boolean;
}

// Flash-Lite by default: on Google's free tier the newest full Flash model allows only ~20 requests a day,
// while Flash-Lite models have far larger quotas and stay fast when demand is high.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// Tried in order when a model is overloaded (503), out of quota (429), too slow, or retired (404).
const GEMINI_FALLBACK_MODELS = [
  GEMINI_MODEL,
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
].filter((m, i, all) => all.indexOf(m) === i);

export function getGeminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key !== 'MY_GEMINI_API_KEY' ? key : null;
}

const isTransientOrRetired = (err: any) =>
  err?.name === 'AbortError' ||
  err?.name === 'TimeoutError' ||
  /\b(503|429|404|UNAVAILABLE|RESOURCE_EXHAUSTED|NOT_FOUND|overloaded|high demand|aborted|timed? ?out)\b/i.test(String(err?.message || err));

const isTimeout = (err: any) => err?.name === 'AbortError' || err?.name === 'TimeoutError' || /aborted/i.test(String(err?.message));

/**
 * generateContent with resilience, inside one total time budget so the request always finishes before
 * Vercel's function time limit (a request cut off by Vercel shows the user a 504 instead of any fallback).
 * The preferred model may use up to ~55% of the budget (one quick retry after a 503/429, none after a
 * timeout — a slow model won't be faster a second later); the fallback models share what's left.
 * Throws the last error if every model fails or the budget runs out.
 */
export async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  budgetMs = 20_000
) {
  const deadline = Date.now() + budgetMs;
  let lastError: any = new Error('AI request timed out');
  for (const [i, model] of GEMINI_FALLBACK_MODELS.entries()) {
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 2_000) throw lastError; // not enough time left for a useful answer
      const attemptMs = i === 0 ? Math.min(remaining, Math.round(budgetMs * 0.55)) : remaining;
      try {
        return await ai.models.generateContent({
          ...params,
          model,
          config: { ...params.config, abortSignal: AbortSignal.timeout(attemptMs) },
        });
      } catch (err: any) {
        lastError = err;
        if (!isTransientOrRetired(err)) throw err;
        // No retry after a timeout or an exhausted quota (429): neither recovers a second later
        if (isTimeout(err) || /\b429\b|RESOURCE_EXHAUSTED/.test(String(err?.message))) break;
        if (attempt === 0 && i === 0) await new Promise((r) => setTimeout(r, 1000));
      }
    }
    console.warn(`[Gemini] ${model} unavailable, trying next model`);
  }
  throw lastError;
}

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);

function similarity(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  ta.forEach((t) => tb.has(t) && common++);
  return common / Math.max(ta.size, 1);
}

const emptyDraft = (name: string, brand: string): IProductDraft => ({
  name,
  brand,
  category: '',
  servingSize: '',
  ingredientsText: '',
  nutrients: {},
  allergensTags: [],
});

/** Map an AI-extracted nutrition object (camelCase) to our per-100g nutrient keys */
function nutrientsFromAi(n: any): Record<string, number> {
  if (!n || typeof n !== 'object') return {};
  const map: Record<string, string> = {
    energyKcal: 'energy-kcal',
    sugars: 'sugars',
    addedSugars: 'added-sugars',
    saturatedFat: 'saturated-fat',
    totalFat: 'fat',
    transFat: 'trans-fat',
    proteins: 'proteins',
    fiber: 'fiber',
    carbohydrates: 'carbohydrates',
    salt: 'salt',
  };
  const out: Record<string, number> = {};
  for (const [from, to] of Object.entries(map)) {
    const v = n[from];
    if (v !== null && v !== undefined && v !== '' && !isNaN(Number(v))) out[to] = Number(v);
  }
  if (n.sodiumMg !== null && n.sodiumMg !== undefined && !isNaN(Number(n.sodiumMg))) out.sodium = Number(n.sodiumMg) / 1000;
  return normaliseNutrients(out);
}

const AI_PRODUCT_SHAPE = `{
  "productName": string | null,
  "brand": string | null,
  "category": string | null,            // e.g. "Biscuits", "Potato chips", "Instant noodles"
  "quantity": string | null,            // net weight / volume of the pack, e.g. "200 g"
  "servingSize": string | null,         // e.g. "30 g"
  "ingredientsText": string | null,     // the full ingredients list exactly as printed, including INS/E numbers
  "allergens": string[],                // e.g. ["wheat", "milk", "soy"] from the "Contains" statement
  "nutritionPer100g": {                 // per 100 g (or 100 ml). Use null for anything not shown.
    "energyKcal": number | null, "carbohydrates": number | null, "sugars": number | null,
    "addedSugars": number | null, "proteins": number | null, "totalFat": number | null,
    "saturatedFat": number | null, "transFat": number | null, "fiber": number | null,
    "sodiumMg": number | null, "salt": number | null
  }
}`;

function parseJsonLoose(text: string): any {
  const cleaned = text.replace(/^[\s\S]*?```(?:json)?/i, '').replace(/```[\s\S]*$/, '');
  try {
    return JSON.parse(cleaned.trim() || text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
    throw new Error('AI response was not valid JSON');
  }
}

function draftFromAi(parsed: any, fallbackName: string, fallbackBrand: string): IProductDraft {
  return {
    name: (typeof parsed.productName === 'string' && parsed.productName) || fallbackName,
    brand: (typeof parsed.brand === 'string' && parsed.brand) || fallbackBrand,
    category: typeof parsed.category === 'string' ? parsed.category : '',
    quantity: typeof parsed.quantity === 'string' ? parsed.quantity : undefined,
    servingSize: typeof parsed.servingSize === 'string' ? parsed.servingSize : '',
    ingredientsText: typeof parsed.ingredientsText === 'string' ? parsed.ingredientsText : '',
    nutrients: nutrientsFromAi(parsed.nutritionPer100g),
    allergensTags: Array.isArray(parsed.allergens)
      ? parsed.allergens.filter((a: any) => typeof a === 'string').map((a: string) => `en:${a.toLowerCase().trim().replace(/\s+/g, '-')}`)
      : [],
  };
}

/** 1. Read ingredients + nutrition table from photos of the pack */
export async function extractFromLabelPhotos(
  images: Array<{ mimeType: string; data: string }>,
  hint: { name: string; brand: string }
): Promise<IProductDraft | null> {
  const apiKey = getGeminiKey();
  if (!apiKey || images.length === 0) return null;
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are reading photos of a packaged food label (the user says it is "${hint.name}" by "${hint.brand}").
Transcribe ONLY what is printed on the pack. Do not guess or use outside knowledge.
- ingredientsText: copy the full ingredients list verbatim (keep percentages and INS/E numbers).
- nutritionPer100g: use the "per 100 g / 100 ml" column. If only a per-serving column is printed AND the serving weight is printed, convert to per 100 g. Otherwise use null.
- If something is not visible or not legible, use null.
Respond with JSON only, matching:
${AI_PRODUCT_SHAPE}`;

  const response = await generateWithFallback(ai, {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }, ...images.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.data } }))],
      },
    ],
    config: { responseMimeType: 'application/json', temperature: 0 },
  });

  const parsed = parseJsonLoose(response.text || '{}');
  const draft = draftFromAi(parsed, hint.name, hint.brand);
  return draft.ingredientsText || Object.keys(draft.nutrients).length > 0 ? draft : null;
}

/** 2. Find the same product on Open Food Facts by name + brand */
export async function findOnOpenFoodFacts(
  name: string,
  brand: string,
  countryTag?: string
): Promise<{ best: (IOffCandidate & { raw: any }) | null; candidates: IOffCandidate[] }> {
  const query = `${brand} ${name}`.trim();
  let products = await searchOpenFoodFacts(query, { pageSize: 12, countryTag, timeoutMs: 7000 });
  if (products.length === 0 && countryTag) products = await searchOpenFoodFacts(query, { pageSize: 12, timeoutMs: 7000 });

  const scored = products
    .filter((p) => p.code && (p.product_name || p.product_name_en))
    .map((p) => {
      const pName = p.product_name_en || p.product_name || '';
      const pBrand = p.brands || '';
      const nameSim = similarity(name, pName);
      const brandSim = brand ? similarity(brand, pBrand) : 0.5;
      const nutr = normaliseNutrients(p.nutriments || {});
      const hasNutrition = ['energy-kcal', 'sugars', 'saturated-fat', 'salt'].filter((k) => nutr[k] !== undefined).length >= 3;
      const hasIngredients = Boolean((p.ingredients_text_en || p.ingredients_text || '').trim());
      const matchScore = Math.round((nameSim * 0.7 + brandSim * 0.3) * 100) / 100;
      return {
        barcode: String(p.code),
        name: pName,
        brand: pBrand,
        image: p.image_front_small_url || p.image_front_url || p.image_url,
        quantity: p.quantity,
        hasIngredients,
        hasNutrition,
        matchScore,
        raw: p,
      };
    })
    .sort((a, b) => b.matchScore + (b.hasIngredients ? 0.1 : 0) + (b.hasNutrition ? 0.1 : 0) - (a.matchScore + (a.hasIngredients ? 0.1 : 0) + (a.hasNutrition ? 0.1 : 0)));

  const best = scored.find((c) => c.matchScore >= 0.6 && (c.hasIngredients || c.hasNutrition)) || null;
  // Search results can be partial (the fallback search service omits nutrition): load the full record by barcode
  if (best && (!best.hasNutrition || !best.hasIngredients)) {
    const full = await fetchOpenFoodFactsProduct(best.barcode).catch(() => null);
    if (full) {
      best.raw = { ...best.raw, ...full };
      best.hasNutrition = Object.keys(normaliseNutrients(full.nutriments || {})).length >= 3;
      best.hasIngredients = Boolean((full.ingredients_text_en || full.ingredients_text || '').trim());
    }
  }
  return { best, candidates: scored.slice(0, 5).map(({ raw, ...c }) => c) };
}

/** Turn an Open Food Facts product into a draft */
export function draftFromOff(raw: any, fallbackName: string, fallbackBrand: string): IProductDraft {
  return {
    name: fallbackName || raw.product_name_en || raw.product_name,
    brand: fallbackBrand || raw.brands || '',
    // Most specific English category tag; skip junk/foreign-language tags like 'xx:bis'
    category:
      [...(raw.categories_tags || [])]
        .reverse()
        .find((t: string) => t.startsWith('en:') && t.length > 6)
        ?.replace(/^en:/, '')
        .replace(/-/g, ' ')
        .replace(/^./, (c: string) => c.toUpperCase()) || '',
    servingSize: raw.serving_size || '',
    quantity: raw.quantity,
    ingredientsText: raw.ingredients_text_en || raw.ingredients_text || '',
    nutrients: normaliseNutrients(raw.nutriments || {}),
    allergensTags: raw.allergens_tags || [],
    image: raw.image_front_url || raw.image_url,
    additivesTags: raw.additives_tags || [],
    nova_group: raw.nova_group,
  };
}

/** 3. Ask Gemini to look the product up on the web, grounded with Google Search */
export async function aiWebLookup(
  name: string,
  brand: string,
  barcode: string,
  regionName: string
): Promise<{ draft: IProductDraft; sources: Array<{ title: string; url: string }> } | null> {
  const apiKey = getGeminiKey();
  if (!apiKey) return null;
  const ai = new GoogleGenAI({ apiKey });

  const prompt = `Find the official ingredients list and nutrition facts for this packaged food product:
Product: "${name}"
Brand: "${brand}"
Barcode (EAN): ${barcode}
Market: ${regionName}

Search the manufacturer's website, retailer listings (e.g. BigBasket, Amazon, Blinkit, Swiggy Instamart, JioMart) or Open Food Facts.
Rules:
- Only report values you actually found in a source. Never estimate or invent numbers. Use null when not found.
- Nutrition must be per 100 g (or per 100 ml). Convert from per-serving only if the serving weight is stated.
- Copy the ingredients list as written on the pack, including INS/E numbers.
Respond with a single JSON object only (no prose), matching:
${AI_PRODUCT_SHAPE}`;

  const response = await generateWithFallback(ai, {
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], temperature: 0 },
  }, 22_000); // whole "Add a product" lookup must fit in the 60 s function limit

  const parsed = parseJsonLoose(response.text || '{}');
  const draft = draftFromAi(parsed, name, brand);
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources = chunks
    .map((c: any) => ({ title: c.web?.title || c.web?.domain || 'Web source', url: c.web?.uri || '' }))
    .filter((s: any) => s.url)
    .slice(0, 6);

  if (!draft.ingredientsText && Object.keys(draft.nutrients).length === 0) return null;
  return { draft, sources };
}

/** Fill empty fields of `base` from `extra` */
function mergeDrafts(base: IProductDraft, extra: IProductDraft): IProductDraft {
  return {
    ...base,
    category: base.category || extra.category,
    servingSize: base.servingSize || extra.servingSize,
    quantity: base.quantity || extra.quantity,
    ingredientsText: base.ingredientsText || extra.ingredientsText,
    nutrients: { ...extra.nutrients, ...base.nutrients },
    allergensTags: base.allergensTags.length ? base.allergensTags : extra.allergensTags,
    image: base.image || extra.image,
    additivesTags: base.additivesTags?.length ? base.additivesTags : extra.additivesTags,
  };
}

const isComplete = (d: IProductDraft) =>
  Boolean(d.ingredientsText) && ['energy-kcal', 'sugars', 'saturated-fat', 'salt'].every((k) => d.nutrients[k] !== undefined);

export async function lookupProductDetails(input: {
  barcode: string;
  name: string;
  brand: string;
  images: Array<{ mimeType: string; data: string }>;
  countryTag?: string;
  regionName: string;
}): Promise<ILookupResult> {
  const steps: ILookupResult['steps'] = [];
  const aiAvailable = Boolean(getGeminiKey());
  let draft = emptyDraft(input.name, input.brand);
  let method: ProvenanceMethod = 'manual';
  let note = '';
  let sources: Array<{ title: string; url: string }> = [];
  let matchedBarcode: string | undefined;

  // 1. Label photos
  if (input.images.length > 0) {
    if (!aiAvailable) {
      steps.push({ step: 'Read label photos', status: 'skipped', detail: 'GEMINI_API_KEY is not configured on the server' });
    } else {
      try {
        const fromPhotos = await extractFromLabelPhotos(input.images, input);
        if (fromPhotos) {
          draft = fromPhotos;
          method = 'label_photo';
          note = 'Ingredients and nutrition read from photos of the pack.';
          steps.push({ step: 'Read label photos', status: 'used', detail: 'Ingredients and nutrition table read from your photos' });
        } else {
          steps.push({ step: 'Read label photos', status: 'no_result', detail: 'Could not read an ingredients list or nutrition table from the photos' });
        }
      } catch (err: any) {
        steps.push({ step: 'Read label photos', status: 'failed', detail: err.message });
      }
    }
  }

  // 2. Open Food Facts name match
  let offCandidates: IOffCandidate[] = [];
  if (!isComplete(draft)) {
    try {
      const { best, candidates } = await findOnOpenFoodFacts(input.name, input.brand, input.countryTag);
      offCandidates = candidates;
      if (best) {
        const offDraft = draftFromOff(best.raw, input.name, input.brand);
        draft = method === 'manual' ? offDraft : mergeDrafts(draft, offDraft);
        if (method === 'manual') {
          method = 'off_name_match';
          note = `Copied from "${best.name}" (${best.brand}) on Open Food Facts, barcode ${best.barcode}${best.quantity ? `, ${best.quantity} pack` : ''}.`;
          matchedBarcode = best.barcode;
        }
        sources.push({ title: `Open Food Facts: ${best.name}`, url: `https://world.openfoodfacts.org/product/${best.barcode}` });
        steps.push({ step: 'Search Open Food Facts', status: 'used', detail: `Matched "${best.name}" by ${best.brand}` });
      } else {
        steps.push({
          step: 'Search Open Food Facts',
          status: 'no_result',
          detail: candidates.length ? 'Similar products found, but none confidently matched' : 'No similar products found',
        });
      }
    } catch (err: any) {
      steps.push({ step: 'Search Open Food Facts', status: 'failed', detail: err.message });
    }
  }

  // 3. AI web lookup
  if (!isComplete(draft)) {
    if (!aiAvailable) {
      steps.push({ step: 'AI web lookup', status: 'skipped', detail: 'GEMINI_API_KEY is not configured on the server' });
    } else {
      try {
        const web = await aiWebLookup(input.name, input.brand, input.barcode, input.regionName);
        if (web) {
          draft = method === 'manual' ? web.draft : mergeDrafts(draft, web.draft);
          if (method === 'manual') {
            method = 'ai_web_lookup';
            note = 'Found by an AI web search. Please check it against the pack before saving.';
          }
          sources = [...sources, ...web.sources];
          steps.push({ step: 'AI web lookup', status: 'used', detail: `Found details on ${web.sources.length} web source(s)` });
        } else {
          steps.push({ step: 'AI web lookup', status: 'no_result', detail: 'No reliable ingredients or nutrition found online' });
        }
      } catch (err: any) {
        steps.push({ step: 'AI web lookup', status: 'failed', detail: err.message });
      }
    }
  }

  const found = Boolean(draft.ingredientsText) || Object.keys(draft.nutrients).length > 0;
  if (!found) note = 'Nothing found automatically. Enter the details from the pack, or add photos of the label.';

  return {
    draft,
    provenance: { method, note, sources, matchedBarcode },
    steps,
    offCandidates,
    aiAvailable,
    found,
  };
}
