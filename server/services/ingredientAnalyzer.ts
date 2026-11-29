import {
  ADDITIVES,
  INGREDIENT_CONCERNS,
  RiskLevel,
  lookupAdditive,
  normaliseAdditiveCode,
} from '../data/additiveRisks';

export interface IIngredientFinding {
  kind: 'additive' | 'ingredient';
  code?: string; // e.g. 'E621'
  name: string;
  function?: string;
  risk: RiskLevel;
  summary: string;
  source: string;
}

export interface IIngredientContext {
  ingredientsText?: string;
  additivesTags?: string[]; // Open Food Facts tags, e.g. ['en:e627', 'en:e631']
  ingredientsAnalysisTags?: string[]; // e.g. ['en:palm-oil']
  categories?: string[];
  productName?: string;
}

// Additives frequently written by name instead of code on Indian / international labels
const NAMED_ADDITIVES: Array<[RegExp, string]> = [
  [/monosodium glutamate|\bmsg\b/, 'e621'],
  [/disodium guanylate/, 'e627'],
  [/disodium inosinate/, 'e631'],
  [/disodium (?:5'?-?)?ribonucleotides/, 'e635'],
  [/aspartame/, 'e951'],
  [/sucralose/, 'e955'],
  [/acesulfame/, 'e950'],
  [/saccharin/, 'e954'],
  [/cyclamate/, 'e952'],
  [/neotame/, 'e961'],
  [/steviol|stevia/, 'e960'],
  [/tartrazine/, 'e102'],
  [/sunset yellow/, 'e110'],
  [/carmoisine|azorubine/, 'e122'],
  [/ponceau/, 'e124'],
  [/allura red/, 'e129'],
  [/erythrosine/, 'e127'],
  [/titanium dioxide/, 'e171'],
  [/sodium benzoate/, 'e211'],
  [/potassium sorbate/, 'e202'],
  [/sodium (?:meta)?bisulph?fite|sodium metabisulph?fite/, 'e223'],
  [/sulph?fur dioxide/, 'e220'],
  [/sodium nitrite/, 'e250'],
  [/potassium nitrite/, 'e249'],
  [/sodium nitrate/, 'e251'],
  [/carrageenan/, 'e407'],
  [/polysorbate ?80/, 'e433'],
  [/carboxymethyl ?cellulose|cellulose gum/, 'e466'],
  [/mono- ?and di-?glycerides|monoglycerides/, 'e471'],
  [/\btbhq\b|tert-?butyl ?hydroquinone/, 'e319'],
  [/\bbha\b|butylated hydroxyanisole/, 'e320'],
  [/\bbht\b|butylated hydroxytoluene/, 'e321'],
  [/phosphoric acid/, 'e338'],
  [/sorbitol/, 'e420'],
  [/maltitol/, 'e965'],
  [/xylitol/, 'e967'],
  [/caramel colou?r.*(?:iv|class iv|150d)|class iv caramel/, 'e150d'],
];

/**
 * Extracts INS / E-number additive codes from free-text ingredient declarations.
 * Handles 'INS 621', 'E621', 'E 150d', 'Thickeners (508, 412)', 'Raising agents [INS 503(ii), 500(ii)]'.
 */
export function extractAdditiveCodes(ingredientsText: string): Set<string> {
  const codes = new Set<string>();
  const text = ingredientsText.toLowerCase();

  // 1. Explicitly prefixed codes: INS 621 / E621 / E-150d
  for (const m of text.matchAll(/\b(?:ins|e)\s?-?(\d{3,4})\s?([a-e])?(?:\s?\((?:i{1,3}|iv|vi?)\))?(?![\d%])/g)) {
    const code = normaliseAdditiveCode(`e${m[1]}${m[2] || ''}`);
    if (code) codes.add(code);
  }

  // 2. Bare numbers inside functional-class brackets: 'Flavour enhancers (627, 631)'
  for (const m of text.matchAll(/(?<![\d.])(\d{3,4})([a-e])?(?:\s?\((?:i{1,3}|iv|vi?)\))?(?!\s?\d|\.\d|\s?%|\s?(?:g\b|mg|kcal|kj|ml|mcg|µg|iu))/g)) {
    const code = normaliseAdditiveCode(`e${m[1]}${m[2] || ''}`);
    // Only accept bare numbers that are known additive codes, to avoid catching weights/years
    if (code && ADDITIVES[code]) codes.add(code);
  }

  // 3. Additives written by name
  for (const [pattern, code] of NAMED_ADDITIVES) {
    if (pattern.test(text)) codes.add(code);
  }

  return codes;
}

/**
 * Remove marketing claims that mention an ingredient only to say it's absent,
 * e.g. 'Zero Maida, Zero Palm Oil, No MSG, Not fried, Gluten free, Free from preservatives'.
 */
export function stripNegatedClaims(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[,.;:(\[])\s*(?:zero|no|without|free from|free of|not|contains no|does not contain)\b[^,.;:()\[\]]*/g, '$1 ')
    .replace(/[^,.;:()\[\]]*\b(?:-|\s)free\b(?=\s*(?:[,.;:)\]]|$))/g, ' ');
}

const isPotatoSnack = (ctx: IIngredientContext) => {
  const haystack = `${(ctx.categories || []).join(' ')} ${ctx.productName || ''}`.toLowerCase();
  return /crisp|chips|fries|wafers?\b|french fr/.test(haystack) || /fried potato|potato chips|potato crisps/.test((ctx.ingredientsText || '').toLowerCase());
};

const RISK_ORDER: Record<RiskLevel, number> = { high: 0, moderate: 1, low: 2, none: 3 };

/**
 * Identify every additive and ingredient of concern in a product, using
 * Open Food Facts structured tags where available plus label-text parsing.
 */
export function analyzeIngredients(ctx: IIngredientContext): IIngredientFinding[] {
  const text = stripNegatedClaims(ctx.ingredientsText || '');
  const findings: IIngredientFinding[] = [];

  // --- Additives ---
  const codes = new Set<string>();
  for (const tag of ctx.additivesTags || []) {
    const code = normaliseAdditiveCode(tag);
    if (code) codes.add(code);
  }
  if (text) extractAdditiveCodes(text).forEach((c) => codes.add(c));

  for (const code of codes) {
    const info = lookupAdditive(code);
    if (info) {
      findings.push({
        kind: 'additive',
        code: info.code.toUpperCase(),
        name: info.name,
        function: info.function,
        risk: info.risk,
        summary: info.summary,
        source: info.source,
      });
    } else {
      findings.push({
        kind: 'additive',
        code: code.toUpperCase(),
        name: `Additive ${code.toUpperCase()}`,
        risk: 'none',
        summary: 'Permitted food additive; not in our risk database, so no specific concern is flagged.',
        source: 'Codex Alimentarius INS list',
      });
    }
  }

  // --- Ingredient-level concerns ---
  const hasPalmTag = (ctx.ingredientsAnalysisTags || []).includes('en:palm-oil');
  for (const concern of INGREDIENT_CONCERNS) {
    let matched = text ? concern.pattern.test(text) : false;
    if (concern.key === 'palm_oil' && hasPalmTag) matched = true;
    if (concern.key === 'acrylamide') matched = matched && isPotatoSnack(ctx);
    if (!matched) continue;
    findings.push({
      kind: 'ingredient',
      name: concern.name,
      risk: concern.risk,
      summary: concern.summary,
      source: concern.source,
    });
  }

  return findings.sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk]);
}

// Markers of industrial ultra-processing used in the NOVA classification (Monteiro et al., 2019)
const NOVA4_TEXT_MARKERS =
  /maltodextrin|hydroly[sz]ed|protein isolate|invert (?:sugar|syrup)|glucose syrup|fructose syrup|corn syrup|liquid glucose|dextrose|hydrogenated|interesterified|flavou?r enhancer|flavou?ring|artificial flavou?r|nature identical|emulsifier|sweetener|colou?r \(|modified starch|thickener|stabili[sz]er|humectant|anti-?caking/;
const NOVA4_ADDITIVE_FUNCTIONS = /flavour enhancer|emulsifier|sweetener|thickener|colour|glazing|humectant|anti-foaming|modified|carrier/i;

/**
 * Estimate the NOVA processing group from the ingredients list when Open Food Facts hasn't classified it.
 * Returns null when there is no ingredient information at all.
 */
export function estimateNovaGroup(ingredientsText: string, findings: IIngredientFinding[]): number | null {
  const text = stripNegatedClaims(ingredientsText).trim();
  if (!text) return null;

  const hasUltraAdditive = findings.some(
    (f) => f.kind === 'additive' && f.function && NOVA4_ADDITIVE_FUNCTIONS.test(f.function) && f.code !== 'E322'
  );
  if (hasUltraAdditive || NOVA4_TEXT_MARKERS.test(text)) return 4;

  const ingredientCount = text.split(/,(?![^()]*\))/).filter((s) => s.trim()).length;
  const culinary = /\b(?:oil|ghee|butter|sugar|salt|honey|jaggery|vinegar)\b/;
  if (ingredientCount <= 1 && culinary.test(text)) return 2;
  if (culinary.test(text) || /preservative|acidity regulator/.test(text)) return 3;
  return 1;
}
