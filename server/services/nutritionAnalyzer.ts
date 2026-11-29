import { analyzeIngredients, estimateNovaGroup, IIngredientFinding } from './ingredientAnalyzer';
import { RISK_PENALTY } from '../data/additiveRisks';

export type { IIngredientFinding } from './ingredientAnalyzer';

export interface IScoreComponent {
  label: string;
  points: number; // contribution to the 0-100 score (negative for caps)
  reason: string;
  type: 'positive' | 'negative' | 'neutral';
}

export interface IScoreDetail {
  label: string;
  value: string;
  points: number; // Nutri-Score points, or score deduction for additives
  kind: 'negative' | 'positive' | 'info';
  note?: string;
}

export interface IScorePillar {
  key: 'nutrition' | 'processing' | 'ingredients';
  label: string;
  weight: number; // max contribution to the final score
  score: number; // 0-100 sub-score
  contribution: number; // weight * score / 100, rounded
  summary: string;
  details: IScoreDetail[];
}

export interface INutriScoreResult {
  points: number | null;
  grade: 'A' | 'B' | 'C' | 'D' | 'E' | null;
  kind: 'general' | 'beverage';
  officialGrade?: string | null; // grade published by Open Food Facts, for cross-checking
}

export interface INutritionAnalysis {
  healthScore: number;
  healthScoreGrade: 'A' | 'B' | 'C' | 'D' | 'E';
  scoreBreakdown: IScoreComponent[];
  calculationFormula: string;
  dataCompleteness: 'high' | 'moderate' | 'low';
  missingDataNotes: string[];
  novaGroup: number | null;
  novaDescription: string;
  novaSource: 'product_data' | 'estimated_from_ingredients' | 'unknown';
  positiveAttributes: string[];
  potentialConcerns: string[];
  nutriScore: INutriScoreResult;
  pillars: IScorePillar[];
  ingredientFindings: IIngredientFinding[];
}

export interface IAnalysisContext {
  additivesTags?: string[];
  ingredientsAnalysisTags?: string[];
  categories?: string[];
  productName?: string;
  servingSize?: string;
  officialNutriScoreGrade?: string | null;
}

// ---------------------------------------------------------------------------
// Nutri-Score 2023 point tables (Santé publique France, updated algorithm 2023)
// Points = number of thresholds strictly exceeded.
// ---------------------------------------------------------------------------
const GENERAL = {
  energyKj: [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350],
  sugars: [3.4, 6.8, 10, 14, 17, 20, 24, 27, 31, 34, 37, 41, 44, 48, 51],
  satFat: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  salt: Array.from({ length: 20 }, (_, i) => Math.round((i + 1) * 0.2 * 10) / 10),
  protein: [2.4, 4.8, 7.2, 9.6, 12, 14, 17],
  fibre: [3.0, 4.1, 5.2, 6.3, 7.4],
};
const BEVERAGE = {
  energyKj: [30, 90, 150, 210, 240, 270, 300, 330, 360, 390],
  sugars: [0.5, 2, 3.5, 5, 6, 7, 8, 9, 10, 11],
  protein: [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0],
};

const pointsFor = (value: number, thresholds: number[]) => thresholds.filter((t) => value > t).length;

const fvlPoints = (pct: number, beverage: boolean) => {
  if (beverage) return pct > 80 ? 6 : pct > 60 ? 4 : pct > 40 ? 2 : 0;
  return pct > 80 ? 5 : pct > 60 ? 2 : pct > 40 ? 1 : 0;
};

const generalGrade = (p: number) => (p <= 0 ? 'A' : p <= 2 ? 'B' : p <= 10 ? 'C' : p <= 18 ? 'D' : 'E');
const beverageGrade = (p: number) => (p <= 2 ? 'B' : p <= 6 ? 'C' : p <= 9 ? 'D' : 'E');

/** Piecewise-linear interpolation through anchor points (x ascending) */
function interpolate(x: number, anchors: Array<[number, number]>): number {
  if (x <= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    const [x1, y1] = anchors[i];
    const [x0, y0] = anchors[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return anchors[anchors.length - 1][1];
}

// Anchors align Nutri-Score grade boundaries with this app's grade boundaries (A≥80, B≥65, C≥45, D≥30)
const GENERAL_ANCHORS: Array<[number, number]> = [[-15, 100], [0, 80], [2, 65], [10, 45], [18, 30], [35, 0]];
const BEVERAGE_ANCHORS: Array<[number, number]> = [[-6, 100], [2, 65], [6, 45], [9, 30], [25, 0]];

const BEVERAGE_CATEGORY = /\b(beverages?|drinks?|sodas?|juices?|nectars?|soft drinks?|waters?|milks?|lassi|buttermilk|chaas|smoothies?|iced teas?|energy drinks?|colas?)\b/i;

function isBeverage(categories: string[], servingSize?: string): boolean {
  const cats = categories
    .map((c) => c.toLowerCase().replace(/^en:/, '').replace(/-/g, ' '))
    // 'plant based foods and beverages' is a top-level bucket that also contains crisps etc.
    .filter((c) => !/foods and beverages/.test(c));
  // Spoonable dairy and fats are foods, even when filed under a "Dairy & Milks" style bucket
  if (cats.some((c) => /yog(h)?urt|curd|dahi|cheese|paneer|butter|ghee|cream|dessert|spread/.test(c))) return false;
  if (cats.some((c) => BEVERAGE_CATEGORY.test(c) && !/powder|mix|leaf|leaves|instant|concentrate|spread|chocolate/.test(c))) return true;
  return /\d\s*ml\b/i.test(servingSize || '') && !cats.some((c) => /sauce|ketchup|oil|syrup|honey|dressing/.test(c));
}

const NOVA_DESCRIPTIONS: Record<number, string> = {
  1: 'NOVA 1: Unprocessed or minimally processed food (whole ingredients, fresh, dried or pasteurised)',
  2: 'NOVA 2: Processed culinary ingredient (oils, butter, sugar, salt used in home cooking)',
  3: 'NOVA 3: Processed food (whole foods with added salt, sugar or oil, e.g. cheese, canned foods)',
  4: 'NOVA 4: Ultra-processed food (industrial formulation with additives such as flavour enhancers, emulsifiers or sweeteners)',
};
const NOVA_SCORE: Record<number, number> = { 1: 100, 2: 85, 3: 60, 4: 20 };

/**
 * Health Score (0-100) built only from the product's real label data:
 *   60% Nutrition quality – official Nutri-Score 2023 algorithm on the per-100g nutrition table
 *   20% Processing level  – NOVA group (from Open Food Facts, or estimated from the ingredients list)
 *   20% Ingredients & additives – each additive/ingredient checked against EFSA, WHO, IARC & FDA evaluations
 * A product containing a high-concern ingredient (e.g. trans fat, titanium dioxide, nitrites) is capped at 40.
 */
export function analyzeNutrition(
  nutrients: Record<string, any>,
  novaGroupRaw?: number | string | null,
  ingredientsText?: string,
  context: IAnalysisContext = {}
): INutritionAnalysis {
  const missingDataNotes: string[] = [];
  const positiveAttributes: string[] = [];
  const potentialConcerns: string[] = [];

  const num = (key: string): number | null => {
    const val = nutrients[`${key}_100g`] ?? nutrients[key];
    return val !== undefined && val !== null && val !== '' && !isNaN(Number(val)) ? Number(val) : null;
  };

  const kcal = num('energy-kcal');
  const energyKj = num('energy-kj') ?? (kcal !== null ? kcal * 4.184 : num('energy'));
  const sugars = num('sugars');
  const satFat = num('saturated-fat');
  let sodiumG = num('sodium');
  if (sodiumG !== null && sodiumG > 15) sodiumG = sodiumG / 1000; // value given in mg
  const salt = num('salt') ?? (sodiumG !== null ? sodiumG * 2.5 : null);
  const protein = num('proteins');
  const fibre = num('fiber');
  const fvl =
    num('fruits-vegetables-legumes-estimate-from-ingredients') ??
    num('fruits-vegetables-nuts-estimate-from-ingredients') ??
    0;

  // ---------------- Ingredient findings & NOVA ----------------
  const ingredientFindings = analyzeIngredients({
    ingredientsText,
    additivesTags: context.additivesTags,
    ingredientsAnalysisTags: context.ingredientsAnalysisTags,
    categories: context.categories,
    productName: context.productName,
  });

  let novaGroup: number | null = null;
  let novaSource: INutritionAnalysis['novaSource'] = 'unknown';
  const novaParsed = Number(novaGroupRaw);
  if (novaGroupRaw !== undefined && novaGroupRaw !== null && novaGroupRaw !== '' && [1, 2, 3, 4].includes(novaParsed)) {
    novaGroup = novaParsed;
    novaSource = 'product_data';
  } else if (ingredientsText) {
    novaGroup = estimateNovaGroup(ingredientsText, ingredientFindings);
    novaSource = novaGroup ? 'estimated_from_ingredients' : 'unknown';
  }

  // ---------------- Pillar 1: Nutri-Score 2023 ----------------
  const beverage = isBeverage(context.categories || [], context.servingSize);
  const T = beverage ? { ...GENERAL, ...BEVERAGE } : GENERAL;
  const negativesKnown = [energyKj, sugars, satFat, salt].filter((v) => v !== null).length;

  if (energyKj === null) missingDataNotes.push('Energy (calories) is not declared');
  if (sugars === null) missingDataNotes.push('Sugars per 100g are not declared');
  if (satFat === null) missingDataNotes.push('Saturated fat is not declared');
  if (salt === null) missingDataNotes.push('Salt / sodium is not declared');
  if (protein === null) missingDataNotes.push('Protein is not declared');
  if (fibre === null) missingDataNotes.push('Dietary fibre is not declared (counted as 0 points, as in the official Nutri-Score)');

  const nutritionDetails: IScoreDetail[] = [];
  let nutriPoints: number | null = null;
  let nutritionScore = 50;
  let nutritionSummary: string;

  const hasSweetener = ingredientFindings.some((f) => f.function?.toLowerCase().includes('sweetener') && f.code !== 'E420' && f.code !== 'E965');

  if (negativesKnown >= 3) {
    const ePts = energyKj !== null ? pointsFor(energyKj, T.energyKj) : 0;
    const sPts = sugars !== null ? pointsFor(sugars, T.sugars) : 0;
    const fPts = satFat !== null ? pointsFor(satFat, GENERAL.satFat) : 0;
    const saPts = salt !== null ? pointsFor(salt, GENERAL.salt) : 0;
    const swPts = beverage && hasSweetener ? 4 : 0;
    const N = ePts + sPts + fPts + saPts + swPts;

    const pPts = protein !== null ? pointsFor(protein, T.protein) : 0;
    const fiPts = fibre !== null ? pointsFor(fibre, GENERAL.fibre) : 0;
    const vPts = fvlPoints(fvl, beverage);
    const proteinCounted = beverage || N < 11 || vPts >= 5;
    const P = (proteinCounted ? pPts : 0) + fiPts + vPts;

    nutriPoints = N - P;
    const grade = (beverage ? beverageGrade(nutriPoints) : generalGrade(nutriPoints)) as INutriScoreResult['grade'];
    nutritionScore = Math.round(interpolate(nutriPoints, beverage ? BEVERAGE_ANCHORS : GENERAL_ANCHORS));
    nutritionSummary = `Nutri-Score ${grade} (${nutriPoints} points, ${beverage ? 'beverage' : 'general food'} algorithm 2023)`;

    const maxE = T.energyKj.length;
    nutritionDetails.push(
      { label: 'Energy', value: energyKj !== null ? `${Math.round(energyKj / 4.184)} kcal` : 'not declared', points: -ePts, kind: ePts > 0 ? 'negative' : 'info', note: `${ePts}/${maxE} negative points` },
      { label: 'Sugars', value: sugars !== null ? `${sugars} g` : 'not declared', points: -sPts, kind: sPts > 0 ? 'negative' : 'info', note: `${sPts}/${T.sugars.length} negative points` },
      { label: 'Saturated fat', value: satFat !== null ? `${satFat} g` : 'not declared', points: -fPts, kind: fPts > 0 ? 'negative' : 'info', note: `${fPts}/10 negative points` },
      { label: 'Salt', value: salt !== null ? `${Math.round(salt * 100) / 100} g` : 'not declared', points: -saPts, kind: saPts > 0 ? 'negative' : 'info', note: `${saPts}/20 negative points` }
    );
    if (swPts) nutritionDetails.push({ label: 'Non-sugar sweeteners', value: 'present', points: -4, kind: 'negative', note: 'Beverage rule: +4 negative points' });
    nutritionDetails.push(
      { label: 'Protein', value: protein !== null ? `${protein} g` : 'not declared', points: proteinCounted ? pPts : 0, kind: pPts > 0 && proteinCounted ? 'positive' : 'info', note: proteinCounted ? `${pPts}/7 positive points` : `${pPts} points not counted (negative points ≥ 11)` },
      { label: 'Fibre', value: fibre !== null ? `${fibre} g` : 'not declared', points: fiPts, kind: fiPts > 0 ? 'positive' : 'info', note: `${fiPts}/5 positive points` },
      { label: 'Fruit, vegetables & legumes', value: `${Math.round(fvl)}%`, points: vPts, kind: vPts > 0 ? 'positive' : 'info', note: `${vPts} positive points` }
    );
  } else {
    nutritionSummary = 'Nutrition table incomplete — a neutral 50/100 is used until the label data is added';
    missingDataNotes.unshift('Not enough nutrition data to calculate the Nutri-Score; nutrition counted as neutral (50/100)');
  }

  // ---------------- Pillar 2: Processing (NOVA) ----------------
  const processingScore = novaGroup ? NOVA_SCORE[novaGroup] : 50;
  const novaDescription = novaGroup
    ? NOVA_DESCRIPTIONS[novaGroup]
    : 'Processing level could not be determined (no ingredients list available)';
  if (!novaGroup) missingDataNotes.push('Processing level unknown; counted as neutral (50/100)');

  // ---------------- Pillar 3: Ingredients & additives ----------------
  let ingredientScore = 100;
  const ingredientDetails: IScoreDetail[] = [];
  for (const f of ingredientFindings) {
    const penalty = RISK_PENALTY[f.risk];
    ingredientScore -= penalty;
    if (penalty > 0) {
      ingredientDetails.push({
        label: f.code ? `${f.code} ${f.name}` : f.name,
        value: `${f.risk} concern`,
        points: -penalty,
        kind: 'negative',
        note: f.source,
      });
    }
  }
  ingredientScore = Math.max(0, ingredientScore);
  const hasIngredientData = Boolean(ingredientsText?.trim()) || (context.additivesTags?.length ?? 0) > 0;
  if (!hasIngredientData) {
    ingredientScore = 50;
    missingDataNotes.push('Ingredients list not available; additive check counted as neutral (50/100)');
  }
  const harmless = ingredientFindings.filter((f) => f.risk === 'none').length;
  if (harmless > 0) {
    ingredientDetails.push({ label: `${harmless} additive${harmless > 1 ? 's' : ''} with no known concern`, value: 'none', points: 0, kind: 'info' });
  }

  // ---------------- Combine ----------------
  const pillars: IScorePillar[] = [
    {
      key: 'nutrition',
      label: 'Nutrition quality',
      weight: 60,
      score: nutritionScore,
      contribution: Math.round((nutritionScore * 60) / 100),
      summary: nutritionSummary,
      details: nutritionDetails,
    },
    {
      key: 'processing',
      label: 'Processing level',
      weight: 20,
      score: processingScore,
      contribution: Math.round((processingScore * 20) / 100),
      summary: novaGroup
        ? `NOVA ${novaGroup}${novaSource === 'estimated_from_ingredients' ? ' (estimated from ingredients)' : ' (from product data)'}`
        : 'Unknown',
      details: [],
    },
    {
      key: 'ingredients',
      label: 'Ingredients & additives',
      weight: 20,
      score: ingredientScore,
      contribution: Math.round((ingredientScore * 20) / 100),
      summary: hasIngredientData
        ? `${ingredientFindings.filter((f) => f.risk !== 'none').length} ingredient(s) of concern found`
        : 'No ingredients list',
      details: ingredientDetails,
    },
  ];

  const scoreBreakdown: IScoreComponent[] = pillars.map((p) => ({
    label: `${p.label} (${p.weight}%)`,
    points: p.contribution,
    reason: `${p.summary} → ${p.score}/100`,
    type: p.score >= 65 ? 'positive' : p.score < 45 ? 'negative' : 'neutral',
  }));

  let healthScore = pillars.reduce((sum, p) => sum + p.contribution, 0);
  const highRisk = ingredientFindings.filter((f) => f.risk === 'high');
  if (highRisk.length > 0 && healthScore > 40) {
    scoreBreakdown.push({
      label: 'High-concern ingredient cap',
      points: 40 - healthScore,
      reason: `Contains ${highRisk.map((f) => f.name).join(', ')} — score capped at 40`,
      type: 'negative',
    });
    healthScore = 40;
  }
  healthScore = Math.max(0, Math.min(100, healthScore));

  const healthScoreGrade: INutritionAnalysis['healthScoreGrade'] =
    healthScore >= 80 ? 'A' : healthScore >= 65 ? 'B' : healthScore >= 45 ? 'C' : healthScore >= 30 ? 'D' : 'E';

  // ---------------- Highlights (FSSAI / UK FOP / WHO thresholds per 100g) ----------------
  const solidOrLiquid = beverage ? { sugarHigh: 11.25, satHigh: 2.5, saltHigh: 0.75 } : { sugarHigh: 22.5, satHigh: 5, saltHigh: 1.5 };
  if (protein !== null && protein >= 12) positiveAttributes.push(`High in protein (${protein}g / 100g)`);
  else if (protein !== null && protein >= 6) positiveAttributes.push(`Source of protein (${protein}g / 100g)`);
  if (fibre !== null && fibre >= 6) positiveAttributes.push(`High in fibre (${fibre}g / 100g)`);
  else if (fibre !== null && fibre >= 3) positiveAttributes.push(`Source of fibre (${fibre}g / 100g)`);
  if (sugars !== null && sugars <= (beverage ? 2.5 : 5)) positiveAttributes.push(`Low in sugar (${sugars}g / 100g)`);
  if (salt !== null && salt <= 0.3) positiveAttributes.push(`Low in salt (${Math.round(salt * 100) / 100}g / 100g)`);
  if (satFat !== null && satFat <= 1.5) positiveAttributes.push(`Low in saturated fat (${satFat}g / 100g)`);
  if (novaGroup === 1) positiveAttributes.push('Minimally processed (NOVA 1)');
  if (hasIngredientData && ingredientFindings.every((f) => f.risk === 'none')) positiveAttributes.push('No additives or ingredients of concern');
  if (ingredientsText && /millet|whole ?wheat|whole ?grain|ragi|oats|jowar|bajra|quinoa|brown rice/i.test(ingredientsText)) {
    positiveAttributes.push('Contains whole grains / millets');
  }

  if (sugars !== null && sugars > solidOrLiquid.sugarHigh) potentialConcerns.push(`High sugar (${sugars}g / 100g)`);
  if (salt !== null && salt > solidOrLiquid.saltHigh) potentialConcerns.push(`High salt (${Math.round(salt * 100) / 100}g / 100g)`);
  if (satFat !== null && satFat > solidOrLiquid.satHigh) potentialConcerns.push(`High saturated fat (${satFat}g / 100g)`);
  const transFat = num('trans-fat');
  if (transFat !== null && transFat > 0.2) potentialConcerns.push(`Contains trans fat (${transFat}g / 100g)`);
  if (kcal !== null && kcal > 500) potentialConcerns.push(`Very energy-dense (${Math.round(kcal)} kcal / 100g)`);
  if (novaGroup === 4) potentialConcerns.push('Ultra-processed food (NOVA 4)');
  for (const f of ingredientFindings) {
    if (f.risk === 'high' || f.risk === 'moderate') potentialConcerns.push(`${f.code ? f.code + ' ' : ''}${f.name}`);
  }

  const coreKnown = [energyKj, sugars, satFat, salt, protein, fibre].filter((v) => v !== null).length;
  const dataCompleteness: INutritionAnalysis['dataCompleteness'] =
    coreKnown >= 5 && hasIngredientData ? 'high' : coreKnown >= 3 ? 'moderate' : 'low';

  return {
    healthScore,
    healthScoreGrade,
    scoreBreakdown,
    calculationFormula:
      'Score = 60% Nutri-Score 2023 nutrition quality + 20% NOVA processing level + 20% ingredient & additive safety (capped at 40 if a high-concern ingredient is present)',
    dataCompleteness,
    missingDataNotes,
    novaGroup,
    novaDescription,
    novaSource,
    positiveAttributes,
    potentialConcerns,
    nutriScore: {
      points: nutriPoints,
      grade: nutriPoints === null ? null : ((beverage ? beverageGrade(nutriPoints) : generalGrade(nutriPoints)) as INutriScoreResult['grade']),
      kind: beverage ? 'beverage' : 'general',
      officialGrade: context.officialNutriScoreGrade ? context.officialNutriScoreGrade.toUpperCase() : null,
    },
    pillars,
    ingredientFindings,
  };
}
