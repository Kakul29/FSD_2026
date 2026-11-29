export interface IUserProfile {
  allergies: string[];
  dietaryPreferences: string[];
  goals: string[];
  healthConditions: string[];
  region?: string;
}

export interface IUser {
  id: string;
  email: string;
  name: string;
  role?: 'user' | 'dietitian';
  credentials?: string;
  profile: IUserProfile;
  history?: IHistoryItem[];
  favorites?: IFavoriteItem[];
}

export interface IHistoryItem {
  barcode: string;
  name: string;
  brand: string;
  image?: string;
  healthScore?: number;
  viewedAt: string;
}

export interface IFavoriteItem {
  barcode: string;
  name: string;
  brand: string;
  image?: string;
  healthScore?: number;
  notes?: string;
  savedAt: string;
}

export interface IScoreComponent {
  label: string;
  points: number;
  reason: string;
  type: 'positive' | 'negative' | 'neutral';
}

export type RiskLevel = 'high' | 'moderate' | 'low' | 'none';

export interface IIngredientFinding {
  kind: 'additive' | 'ingredient';
  code?: string;
  name: string;
  function?: string;
  risk: RiskLevel;
  summary: string;
  source: string;
}

export interface IScoreDetail {
  label: string;
  value: string;
  points: number;
  kind: 'negative' | 'positive' | 'info';
  note?: string;
}

export interface IScorePillar {
  key: 'nutrition' | 'processing' | 'ingredients';
  label: string;
  weight: number;
  score: number;
  contribution: number;
  summary: string;
  details: IScoreDetail[];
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
  novaSource?: 'product_data' | 'estimated_from_ingredients' | 'unknown';
  positiveAttributes: string[];
  potentialConcerns: string[];
  nutriScore?: {
    points: number | null;
    grade: 'A' | 'B' | 'C' | 'D' | 'E' | null;
    kind: 'general' | 'beverage';
    officialGrade?: string | null;
  };
  pillars?: IScorePillar[];
  ingredientFindings?: IIngredientFinding[];
}

export type ProvenanceMethod = 'openfoodfacts' | 'off_name_match' | 'label_photo' | 'ai_web_lookup' | 'manual';

export interface IProvenance {
  method: ProvenanceMethod;
  note?: string;
  sources?: Array<{ title: string; url: string }>;
  matchedBarcode?: string;
  submittedByName?: string;
}

export interface IProductDraft {
  name: string;
  brand: string;
  category: string;
  servingSize: string;
  quantity?: string;
  ingredientsText: string;
  nutrients: Record<string, number>;
  allergensTags: string[];
  image?: string;
  additivesTags?: string[];
  nova_group?: number;
}

export interface IProductLookupResult {
  draft: IProductDraft;
  provenance: IProvenance;
  steps: Array<{ step: string; status: 'used' | 'no_result' | 'skipped' | 'failed'; detail: string }>;
  offCandidates: Array<{
    barcode: string;
    name: string;
    brand: string;
    image?: string;
    quantity?: string;
    hasIngredients: boolean;
    hasNutrition: boolean;
    matchScore: number;
  }>;
  aiAvailable: boolean;
  found: boolean;
  preview: IFormattedProduct;
}

export interface IAllergenMatch {
  allergen: string;
  foundIn: 'ingredients_explicit' | 'ingredients_synonym' | 'traces_warning' | 'allergen_tag';
  matchedTerm: string;
  explanation: string;
}

export interface IAllergenAnalysisResult {
  status: 'RED' | 'AMBER' | 'GREEN';
  title: string;
  matches: IAllergenMatch[];
  warnings: string[];
  disclaimer: string;
  isSafeForUser: boolean;
}

export interface IPersonalizedAlert {
  type: 'danger' | 'warning' | 'positive' | 'info';
  title: string;
  description: string;
  guidelineStandard: string;
  metric?: string;
  value?: number;
  threshold?: number;
}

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
  dataSource: 'openfoodfacts_live' | 'verified_catalog' | 'user_submitted';
  provenance?: IProvenance;
}

export interface IDietitianOpinion {
  verdict: 'everyday' | 'occasional' | 'rarely' | 'avoid';
  verdictLabel: string;
  summary: string;
  portionAdvice: string;
  pairingTips: string[];
  watchOuts: string[];
  goodFor: string[];
  source: 'ai' | 'rule_based';
  disclaimer: string;
}

export interface IAlternativeItem {
  product: IFormattedProduct;
  rank: number;
  whyBetter: string;
  tradeOffs: string[];
  scoreDifference: number;
  sugarDelta: number | null;
  sodiumDelta: number | null;
  proteinDelta: number | null;
  fibreDelta: number | null;
}

export interface IAlternativesResponse {
  targetProduct: IFormattedProduct;
  bestChoice: IFormattedProduct | null;
  alternatives: IAlternativeItem[];
  categoryName: string;
  totalFound: number;
  explanation: string;
}

export interface IDietitianReview {
  id: string;
  barcode: string;
  productName: string;
  brand: string;
  image?: string;
  dietitianId: string;
  dietitianName: string;
  credentials?: string;
  verdict: IDietitianOpinion['verdict'];
  rating: number;
  comment: string;
  suitableFor: string[];
  createdAt: string;
  updatedAt: string;
}
