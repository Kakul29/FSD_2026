/**
 * Evidence-based knowledge base of food additives (INS / E-numbers) and ingredients of concern.
 *
 * Risk levels reflect the current position of food-safety authorities and research bodies
 * (EFSA, WHO/JECFA, IARC, US FDA, FSSAI), not marketing claims:
 *   high     – banned in some jurisdictions, or classified carcinogen / strong regulatory concern
 *   moderate – regulators have flagged a specific concern (warning labels, 2B classification,
 *              unresolved re-evaluations, consistent human/animal study signals)
 *   low      – considered safe at permitted levels, but worth knowing (sensitivity, marker of
 *              ultra-processing, relevant for specific conditions)
 *   none     – no known concern at permitted levels
 */

export type RiskLevel = 'high' | 'moderate' | 'low' | 'none';

export interface IAdditiveInfo {
  code: string; // normalised, e.g. 'e621'
  name: string;
  function: string;
  risk: RiskLevel;
  summary: string;
  source: string;
}

const SOUTHAMPTON =
  "One of the 'Southampton six' colours linked to hyperactivity in some children (McCann et al., The Lancet 2007). Products containing it must carry the warning 'may have an adverse effect on activity and attention in children' in the EU.";
const SOUTHAMPTON_SRC = 'EFSA re-evaluation 2009; EU Regulation 1333/2008 Annex V';

const SWEETENER_WHO =
  'WHO (2023) recommends against using non-sugar sweeteners for weight control, citing possible long-term risks of type 2 diabetes and cardiovascular disease in observational studies.';

const SULPHITES =
  "Can trigger asthma attacks and allergy-like reactions in sensitive people. EFSA's 2022 re-evaluation found that intake by high consumers may exceed the safe margin of exposure.";

const PHOSPHATES =
  'EFSA (2019) set a group limit of 40 mg/kg body weight per day for phosphates. High phosphate intake is a particular concern for people with kidney disease.';

const EMULSIFIER_CVD =
  'Generally permitted, but a large French cohort study (NutriNet-Santé, BMJ 2023) linked higher intake of this emulsifier to increased cardiovascular disease risk. A causal link is not yet established.';

const GUT_EMULSIFIER =
  'Shown to disturb gut bacteria and promote low-grade intestinal inflammation in mice (Chassaing et al., Nature 2015); a 2022 controlled human trial found CMC altered gut microbiota (Gastroenterology 2022).';

const entries: IAdditiveInfo[] = [
  // ---------- Colours ----------
  { code: 'e100', name: 'Curcumin (turmeric)', function: 'Colour', risk: 'none', summary: 'Natural colour from turmeric.', source: 'EFSA 2010' },
  { code: 'e101', name: 'Riboflavin (vitamin B2)', function: 'Colour', risk: 'none', summary: 'Vitamin B2 used as a yellow colour.', source: 'EFSA 2013' },
  { code: 'e102', name: 'Tartrazine', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e104', name: 'Quinoline yellow', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e110', name: 'Sunset yellow FCF', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e122', name: 'Carmoisine (azorubine)', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e124', name: 'Ponceau 4R', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e129', name: 'Allura red AC', function: 'Colour', risk: 'moderate', summary: SOUTHAMPTON, source: SOUTHAMPTON_SRC },
  { code: 'e127', name: 'Erythrosine', function: 'Colour', risk: 'moderate', summary: 'Linked to thyroid tumours in high-dose animal studies; the US FDA revoked its authorisation for use in food in January 2025.', source: 'US FDA 2025' },
  { code: 'e132', name: 'Indigo carmine', function: 'Colour', risk: 'low', summary: 'Synthetic colour; considered safe at permitted levels.', source: 'EFSA 2014' },
  { code: 'e133', name: 'Brilliant blue FCF', function: 'Colour', risk: 'low', summary: 'Synthetic colour; considered safe at permitted levels.', source: 'EFSA 2010' },
  { code: 'e150a', name: 'Plain caramel', function: 'Colour', risk: 'none', summary: 'Caramelised sugar colour.', source: 'EFSA 2011' },
  { code: 'e150c', name: 'Ammonia caramel', function: 'Colour', risk: 'moderate', summary: 'Can contain 4-methylimidazole (4-MEI), classified as possibly carcinogenic to humans (IARC Group 2B).', source: 'IARC Monograph 101 (2013); EFSA 2011' },
  { code: 'e150d', name: 'Sulphite ammonia caramel', function: 'Colour', risk: 'moderate', summary: 'Used in colas; can contain 4-methylimidazole (4-MEI), classified as possibly carcinogenic to humans (IARC Group 2B).', source: 'IARC Monograph 101 (2013); EFSA 2011' },
  { code: 'e160a', name: 'Carotenes', function: 'Colour', risk: 'none', summary: 'Natural orange colour (provitamin A).', source: 'EFSA 2012' },
  { code: 'e160b', name: 'Annatto', function: 'Colour', risk: 'low', summary: 'Natural colour; rare allergic reactions reported.', source: 'EFSA 2016' },
  { code: 'e160c', name: 'Paprika extract', function: 'Colour', risk: 'none', summary: 'Natural colour from paprika.', source: 'EFSA 2015' },
  { code: 'e162', name: 'Beetroot red', function: 'Colour', risk: 'none', summary: 'Natural colour from beetroot.', source: 'EFSA 2015' },
  { code: 'e163', name: 'Anthocyanins', function: 'Colour', risk: 'none', summary: 'Natural colours from fruits and vegetables.', source: 'EFSA 2013' },
  { code: 'e170', name: 'Calcium carbonate', function: 'Colour / mineral', risk: 'none', summary: 'Chalk; also a calcium source.', source: 'EFSA 2011' },
  { code: 'e171', name: 'Titanium dioxide', function: 'Colour (whitener)', risk: 'high', summary: 'EFSA (2021) concluded it can no longer be considered safe as a food additive because genotoxicity could not be ruled out. Banned in food in the EU since 2022.', source: 'EFSA Journal 2021;19(5):6585' },

  // ---------- Preservatives ----------
  { code: 'e200', name: 'Sorbic acid', function: 'Preservative', risk: 'low', summary: 'Considered safe at permitted levels.', source: 'EFSA 2019' },
  { code: 'e202', name: 'Potassium sorbate', function: 'Preservative', risk: 'low', summary: 'Considered safe at permitted levels; rare skin sensitivity.', source: 'EFSA 2019' },
  { code: 'e210', name: 'Benzoic acid', function: 'Preservative', risk: 'low', summary: 'Can form trace benzene with vitamin C; may worsen symptoms in people sensitive to aspirin.', source: 'EFSA 2016' },
  { code: 'e211', name: 'Sodium benzoate', function: 'Preservative', risk: 'moderate', summary: 'Can react with vitamin C (ascorbic acid) in soft drinks to form small amounts of benzene, a known human carcinogen. Linked with hyperactivity in children in combination with azo colours (Lancet 2007).', source: 'EFSA 2016; US FDA benzene in beverages survey' },
  { code: 'e212', name: 'Potassium benzoate', function: 'Preservative', risk: 'low', summary: 'Same concern as sodium benzoate regarding benzene formation with vitamin C.', source: 'EFSA 2016' },
  { code: 'e220', name: 'Sulphur dioxide', function: 'Preservative', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e221', name: 'Sodium sulphite', function: 'Preservative', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e222', name: 'Sodium bisulphite', function: 'Preservative', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e223', name: 'Sodium metabisulphite', function: 'Preservative / dough conditioner', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e224', name: 'Potassium metabisulphite', function: 'Preservative', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e228', name: 'Potassium bisulphite', function: 'Preservative', risk: 'moderate', summary: SULPHITES, source: 'EFSA Journal 2022;20(11):7594' },
  { code: 'e249', name: 'Potassium nitrite', function: 'Preservative (cured meat)', risk: 'high', summary: 'Nitrites form cancer-causing nitrosamines. IARC classifies processed meat as carcinogenic (Group 1) and ingested nitrite under nitrosating conditions as probably carcinogenic (Group 2A).', source: 'IARC Monographs 94 & 114; EFSA 2017' },
  { code: 'e250', name: 'Sodium nitrite', function: 'Preservative (cured meat)', risk: 'high', summary: 'Nitrites form cancer-causing nitrosamines. IARC classifies processed meat as carcinogenic (Group 1) and ingested nitrite under nitrosating conditions as probably carcinogenic (Group 2A).', source: 'IARC Monographs 94 & 114; EFSA 2017' },
  { code: 'e251', name: 'Sodium nitrate', function: 'Preservative', risk: 'moderate', summary: 'Converted to nitrite in the body and in food; contributes to nitrosamine formation in cured meats.', source: 'EFSA 2017; IARC Monograph 94' },
  { code: 'e252', name: 'Potassium nitrate', function: 'Preservative', risk: 'moderate', summary: 'Converted to nitrite in the body and in food; contributes to nitrosamine formation in cured meats.', source: 'EFSA 2017; IARC Monograph 94' },
  { code: 'e260', name: 'Acetic acid (vinegar)', function: 'Acidity regulator', risk: 'none', summary: 'Vinegar acid.', source: 'JECFA' },
  { code: 'e270', name: 'Lactic acid', function: 'Acidity regulator', risk: 'none', summary: 'Naturally produced by fermentation.', source: 'JECFA' },
  { code: 'e280', name: 'Propionic acid', function: 'Preservative', risk: 'low', summary: 'Considered safe at permitted levels.', source: 'EFSA 2014' },
  { code: 'e281', name: 'Sodium propionate', function: 'Preservative', risk: 'low', summary: 'Considered safe at permitted levels.', source: 'EFSA 2014' },
  { code: 'e282', name: 'Calcium propionate', function: 'Preservative (bread)', risk: 'low', summary: 'Considered safe at permitted levels; a small human study (Science Translational Medicine 2019) suggested effects on insulin and glucagon that need further research.', source: 'EFSA 2014; Tirosh et al. 2019' },
  { code: 'e290', name: 'Carbon dioxide', function: 'Carbonation', risk: 'none', summary: 'Gas used for fizz.', source: 'JECFA' },
  { code: 'e296', name: 'Malic acid', function: 'Acidity regulator', risk: 'none', summary: 'Fruit acid.', source: 'JECFA' },

  // ---------- Antioxidants ----------
  { code: 'e300', name: 'Ascorbic acid (vitamin C)', function: 'Antioxidant', risk: 'none', summary: 'Vitamin C.', source: 'EFSA 2015' },
  { code: 'e301', name: 'Sodium ascorbate', function: 'Antioxidant', risk: 'none', summary: 'Form of vitamin C.', source: 'EFSA 2015' },
  { code: 'e306', name: 'Tocopherols (vitamin E)', function: 'Antioxidant', risk: 'none', summary: 'Vitamin E.', source: 'EFSA 2015' },
  { code: 'e307', name: 'Alpha-tocopherol', function: 'Antioxidant', risk: 'none', summary: 'Vitamin E.', source: 'EFSA 2015' },
  { code: 'e310', name: 'Propyl gallate', function: 'Antioxidant', risk: 'low', summary: 'Synthetic antioxidant; can cause skin sensitisation; low acceptable daily intake.', source: 'EFSA 2014' },
  { code: 'e319', name: 'TBHQ (tert-butylhydroquinone)', function: 'Antioxidant (oils, fried snacks)', risk: 'moderate', summary: 'Synthetic petroleum-derived antioxidant with a low acceptable daily intake (0.7 mg/kg body weight). Animal and cell studies suggest possible effects on the immune system.', source: 'EFSA 2004; EWG analysis of US EPA ToxCast data (2021)' },
  { code: 'e320', name: 'BHA (butylated hydroxyanisole)', function: 'Antioxidant', risk: 'moderate', summary: 'Classified as possibly carcinogenic to humans (IARC Group 2B) based on animal studies.', source: 'IARC Monograph 40; EFSA 2011' },
  { code: 'e321', name: 'BHT (butylated hydroxytoluene)', function: 'Antioxidant', risk: 'low', summary: 'Synthetic antioxidant; EFSA lowered its acceptable daily intake to 0.25 mg/kg in 2012. Evidence of harm at normal intakes is limited.', source: 'EFSA 2012' },
  { code: 'e322', name: 'Lecithins', function: 'Emulsifier', risk: 'none', summary: 'Usually from soy or sunflower. Soy lecithin is relevant for soy allergy.', source: 'EFSA 2017' },
  { code: 'e325', name: 'Sodium lactate', function: 'Acidity regulator', risk: 'none', summary: 'Salt of lactic acid.', source: 'JECFA' },
  { code: 'e330', name: 'Citric acid', function: 'Acidity regulator', risk: 'none', summary: 'Fruit acid found in citrus.', source: 'JECFA' },
  { code: 'e331', name: 'Sodium citrates', function: 'Acidity regulator', risk: 'none', summary: 'Salt of citric acid.', source: 'JECFA' },
  { code: 'e332', name: 'Potassium citrates', function: 'Acidity regulator', risk: 'none', summary: 'Salt of citric acid.', source: 'JECFA' },
  { code: 'e334', name: 'Tartaric acid', function: 'Acidity regulator', risk: 'none', summary: 'Fruit acid from grapes.', source: 'JECFA' },
  { code: 'e338', name: 'Phosphoric acid', function: 'Acidity regulator (colas)', risk: 'low', summary: 'Gives colas their tang. High intake from colas has been associated with lower bone mineral density in women (Tucker et al., Am J Clin Nutr 2006). ' + PHOSPHATES, source: 'EFSA 2019; Tucker et al. 2006' },
  { code: 'e339', name: 'Sodium phosphates', function: 'Acidity regulator', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },
  { code: 'e340', name: 'Potassium phosphates', function: 'Acidity regulator', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },
  { code: 'e341', name: 'Calcium phosphates', function: 'Anti-caking / mineral', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },

  // ---------- Thickeners, stabilisers, emulsifiers ----------
  { code: 'e400', name: 'Alginic acid', function: 'Thickener', risk: 'none', summary: 'Seaweed-derived fibre.', source: 'EFSA 2017' },
  { code: 'e401', name: 'Sodium alginate', function: 'Thickener', risk: 'none', summary: 'Seaweed-derived fibre.', source: 'EFSA 2017' },
  { code: 'e406', name: 'Agar', function: 'Gelling agent', risk: 'none', summary: 'Seaweed-derived fibre.', source: 'EFSA 2016' },
  { code: 'e407', name: 'Carrageenan', function: 'Thickener', risk: 'moderate', summary: 'Associated with intestinal inflammation in animal studies. EFSA (2018) noted significant data gaps and set only a temporary acceptable daily intake.', source: 'EFSA Journal 2018;16(4):5238' },
  { code: 'e407a', name: 'Processed eucheuma seaweed', function: 'Thickener', risk: 'low', summary: 'Related to carrageenan; same EFSA data-gap caveats.', source: 'EFSA 2018' },
  { code: 'e410', name: 'Locust bean gum', function: 'Thickener', risk: 'none', summary: 'Plant fibre from carob seeds.', source: 'EFSA 2017' },
  { code: 'e412', name: 'Guar gum', function: 'Thickener', risk: 'none', summary: 'Plant fibre from guar beans.', source: 'EFSA 2017' },
  { code: 'e414', name: 'Gum arabic', function: 'Thickener', risk: 'none', summary: 'Plant gum (acacia).', source: 'EFSA 2017' },
  { code: 'e415', name: 'Xanthan gum', function: 'Thickener', risk: 'none', summary: 'Fermentation-derived fibre.', source: 'EFSA 2017' },
  { code: 'e418', name: 'Gellan gum', function: 'Thickener', risk: 'none', summary: 'Fermentation-derived fibre.', source: 'EFSA 2018' },
  { code: 'e420', name: 'Sorbitol', function: 'Sweetener / humectant', risk: 'low', summary: 'Sugar alcohol; can cause bloating and a laxative effect in larger amounts.', source: 'EFSA 2011' },
  { code: 'e421', name: 'Mannitol', function: 'Sweetener', risk: 'low', summary: 'Sugar alcohol; laxative effect in larger amounts.', source: 'EFSA 2011' },
  { code: 'e422', name: 'Glycerol', function: 'Humectant', risk: 'none', summary: 'Considered safe at permitted levels.', source: 'EFSA 2017' },
  { code: 'e433', name: 'Polysorbate 80', function: 'Emulsifier', risk: 'moderate', summary: GUT_EMULSIFIER, source: 'Chassaing et al., Nature 2015' },
  { code: 'e440', name: 'Pectin', function: 'Gelling agent', risk: 'none', summary: 'Fruit fibre.', source: 'EFSA 2017' },
  { code: 'e442', name: 'Ammonium phosphatides', function: 'Emulsifier (chocolate)', risk: 'none', summary: 'Considered safe at permitted levels.', source: 'EFSA 2016' },
  { code: 'e450', name: 'Diphosphates', function: 'Raising agent / stabiliser', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },
  { code: 'e451', name: 'Triphosphates', function: 'Stabiliser / humectant', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },
  { code: 'e452', name: 'Polyphosphates', function: 'Stabiliser', risk: 'low', summary: PHOSPHATES, source: 'EFSA Journal 2019;17(6):5674' },
  { code: 'e460', name: 'Cellulose', function: 'Bulking agent', risk: 'low', summary: EMULSIFIER_CVD, source: 'Sellem et al., BMJ 2023;382:e076058' },
  { code: 'e466', name: 'Carboxymethyl cellulose (CMC)', function: 'Thickener / emulsifier', risk: 'moderate', summary: GUT_EMULSIFIER, source: 'Chassaing et al., Nature 2015; Gastroenterology 2022' },
  { code: 'e471', name: 'Mono- and diglycerides of fatty acids', function: 'Emulsifier', risk: 'low', summary: EMULSIFIER_CVD, source: 'Sellem et al., BMJ 2023;382:e076058' },
  { code: 'e472e', name: 'DATEM', function: 'Emulsifier', risk: 'low', summary: EMULSIFIER_CVD, source: 'Sellem et al., BMJ 2023;382:e076058' },
  { code: 'e476', name: 'Polyglycerol polyricinoleate (PGPR)', function: 'Emulsifier (chocolate)', risk: 'none', summary: 'Used to reduce cocoa butter; EFSA (2017) found no safety concern.', source: 'EFSA 2017' },
  { code: 'e481', name: 'Sodium stearoyl lactylate', function: 'Emulsifier', risk: 'none', summary: 'Considered safe at permitted levels.', source: 'EFSA 2013' },
  { code: 'e482', name: 'Calcium stearoyl lactylate', function: 'Emulsifier', risk: 'none', summary: 'Considered safe at permitted levels.', source: 'EFSA 2013' },

  // ---------- Raising agents, minerals, anti-caking ----------
  { code: 'e500', name: 'Sodium carbonates (baking soda)', function: 'Raising agent', risk: 'none', summary: 'Baking soda.', source: 'JECFA' },
  { code: 'e501', name: 'Potassium carbonates', function: 'Acidity regulator', risk: 'none', summary: 'Mineral salt.', source: 'JECFA' },
  { code: 'e503', name: 'Ammonium carbonates', function: 'Raising agent', risk: 'none', summary: 'Decomposes during baking.', source: 'JECFA' },
  { code: 'e504', name: 'Magnesium carbonates', function: 'Anti-caking', risk: 'none', summary: 'Mineral salt.', source: 'JECFA' },
  { code: 'e508', name: 'Potassium chloride', function: 'Thickener / salt substitute', risk: 'none', summary: 'Mineral salt; relevant only for people on potassium-restricted diets.', source: 'JECFA' },
  { code: 'e509', name: 'Calcium chloride', function: 'Firming agent', risk: 'none', summary: 'Mineral salt.', source: 'JECFA' },
  { code: 'e551', name: 'Silicon dioxide', function: 'Anti-caking', risk: 'low', summary: 'EFSA (2018) found no indication of toxicity but called for better data on nano-sized particles.', source: 'EFSA 2018' },

  // ---------- Flavour enhancers ----------
  { code: 'e620', name: 'Glutamic acid', function: 'Flavour enhancer', risk: 'low', summary: 'EFSA (2017) set a group acceptable daily intake of 30 mg/kg for glutamates.', source: 'EFSA Journal 2017;15(7):4910' },
  { code: 'e621', name: 'Monosodium glutamate (MSG)', function: 'Flavour enhancer', risk: 'low', summary: 'Generally considered safe; EFSA (2017) set a group limit of 30 mg/kg body weight per day, which high consumers of savoury snacks can exceed. Adds sodium, and some people report sensitivity.', source: 'EFSA Journal 2017;15(7):4910' },
  { code: 'e627', name: 'Disodium guanylate', function: 'Flavour enhancer', risk: 'low', summary: 'Usually used together with MSG or yeast extract to intensify savoury taste. It is a purine, so people with gout are advised to limit it.', source: 'JECFA; EFSA 2015' },
  { code: 'e631', name: 'Disodium inosinate', function: 'Flavour enhancer', risk: 'low', summary: 'Usually used together with MSG or yeast extract to intensify savoury taste. It is a purine, so people with gout are advised to limit it.', source: 'JECFA; EFSA 2015' },
  { code: 'e635', name: 'Disodium 5′-ribonucleotides', function: 'Flavour enhancer', risk: 'low', summary: 'Combination of E627 and E631; intensifies savoury taste. A purine source relevant for gout.', source: 'JECFA; EFSA 2015' },

  // ---------- Glazing, misc ----------
  { code: 'e900', name: 'Dimethylpolysiloxane', function: 'Anti-foaming agent', risk: 'low', summary: 'Silicone used in frying oils; considered safe at permitted levels.', source: 'EFSA 2020' },
  { code: 'e903', name: 'Carnauba wax', function: 'Glazing agent', risk: 'none', summary: 'Plant wax.', source: 'EFSA 2012' },
  { code: 'e904', name: 'Shellac', function: 'Glazing agent', risk: 'none', summary: 'Insect-derived resin (not vegan).', source: 'JECFA' },
  { code: 'e920', name: 'L-cysteine', function: 'Flour treatment agent', risk: 'none', summary: 'Amino acid.', source: 'JECFA' },

  // ---------- Sweeteners ----------
  { code: 'e950', name: 'Acesulfame K', function: 'Artificial sweetener', risk: 'moderate', summary: SWEETENER_WHO, source: 'WHO Guideline on non-sugar sweeteners (2023)' },
  { code: 'e951', name: 'Aspartame', function: 'Artificial sweetener', risk: 'moderate', summary: 'Classified as possibly carcinogenic to humans (IARC Group 2B, July 2023); JECFA kept the acceptable daily intake at 40 mg/kg. ' + SWEETENER_WHO + ' Must be avoided by people with phenylketonuria.', source: 'IARC & JECFA joint assessment (2023); WHO NSS guideline (2023)' },
  { code: 'e952', name: 'Cyclamate', function: 'Artificial sweetener', risk: 'moderate', summary: 'Banned as a food additive in the USA since 1969. ' + SWEETENER_WHO, source: 'US FDA; WHO NSS guideline (2023)' },
  { code: 'e954', name: 'Saccharin', function: 'Artificial sweetener', risk: 'moderate', summary: SWEETENER_WHO, source: 'WHO Guideline on non-sugar sweeteners (2023)' },
  { code: 'e955', name: 'Sucralose', function: 'Artificial sweetener', risk: 'moderate', summary: SWEETENER_WHO + ' A 2023 laboratory study found that sucralose-6-acetate, a compound formed from sucralose, damaged DNA in human cells (Schiffman et al., J Toxicol Environ Health B 2023).', source: 'WHO NSS guideline (2023); Schiffman et al. 2023' },
  { code: 'e960', name: 'Steviol glycosides (stevia)', function: 'Sweetener', risk: 'low', summary: 'Plant-derived sweetener considered safe (EFSA acceptable daily intake 4 mg/kg). WHO 2023 guidance on non-sugar sweeteners still applies.', source: 'EFSA 2010; WHO NSS guideline (2023)' },
  { code: 'e961', name: 'Neotame', function: 'Artificial sweetener', risk: 'moderate', summary: SWEETENER_WHO, source: 'WHO Guideline on non-sugar sweeteners (2023)' },
  { code: 'e962', name: 'Aspartame-acesulfame salt', function: 'Artificial sweetener', risk: 'moderate', summary: 'Contains aspartame (IARC Group 2B, 2023). ' + SWEETENER_WHO, source: 'IARC & JECFA (2023); WHO NSS guideline (2023)' },
  { code: 'e965', name: 'Maltitol', function: 'Sweetener', risk: 'low', summary: 'Sugar alcohol; laxative effect in larger amounts.', source: 'EFSA 2011' },
  { code: 'e967', name: 'Xylitol', function: 'Sweetener', risk: 'low', summary: 'Sugar alcohol; laxative effect in larger amounts. A 2024 study (European Heart Journal) linked high blood xylitol to cardiovascular events.', source: 'EFSA 2011; Witkowski et al., Eur Heart J 2024' },

  // ---------- Modified starches & others ----------
  { code: 'e1100', name: 'Amylase', function: 'Enzyme', risk: 'none', summary: 'Enzyme used in baking.', source: 'JECFA' },
  { code: 'e1404', name: 'Oxidised starch', function: 'Thickener', risk: 'low', summary: 'Industrially modified starch; no specific toxicity at normal intake, but a marker of ultra-processed food.', source: 'EFSA 2017' },
  { code: 'e1412', name: 'Distarch phosphate', function: 'Thickener', risk: 'low', summary: 'Industrially modified starch; no specific toxicity at normal intake, but a marker of ultra-processed food.', source: 'EFSA 2017' },
  { code: 'e1422', name: 'Acetylated distarch adipate', function: 'Thickener', risk: 'low', summary: 'Industrially modified starch; no specific toxicity at normal intake, but a marker of ultra-processed food.', source: 'EFSA 2017' },
  { code: 'e1442', name: 'Hydroxypropyl distarch phosphate', function: 'Thickener', risk: 'low', summary: 'Industrially modified starch; no specific toxicity at normal intake, but a marker of ultra-processed food.', source: 'EFSA 2017' },
  { code: 'e1450', name: 'Starch sodium octenyl succinate', function: 'Emulsifier', risk: 'low', summary: 'Industrially modified starch; no specific toxicity at normal intake, but a marker of ultra-processed food.', source: 'EFSA 2017' },
  { code: 'e1520', name: 'Propylene glycol', function: 'Carrier / humectant', risk: 'low', summary: 'Considered safe at permitted levels.', source: 'EFSA 2018' },
];

export const ADDITIVES: Record<string, IAdditiveInfo> = Object.fromEntries(entries.map((e) => [e.code, e]));

/** Normalise 'en:e322i', 'INS 322(i)', 'E-322', '322' → 'e322' (keeps letter suffix like e150d / e472e) */
export function normaliseAdditiveCode(raw: string): string | null {
  const m = raw
    .toLowerCase()
    .replace(/^en:/, '')
    .match(/(?:e|ins)?\s*-?\s*(\d{3,4})\s*([a-e])?/);
  if (!m) return null;
  const num = Number(m[1]);
  if (num < 100 || num > 1600) return null;
  const withSuffix = `e${m[1]}${m[2] || ''}`;
  if (ADDITIVES[withSuffix]) return withSuffix;
  return `e${m[1]}`;
}

export function lookupAdditive(code: string): IAdditiveInfo | undefined {
  return ADDITIVES[code];
}

// ---------- Ingredient-level concerns (not E-numbers) ----------

export interface IIngredientConcern {
  key: string;
  name: string;
  risk: RiskLevel;
  summary: string;
  source: string;
  /** Matches the lower-cased ingredients text */
  pattern: RegExp;
}

export const INGREDIENT_CONCERNS: IIngredientConcern[] = [
  {
    key: 'trans_fat',
    name: 'Partially hydrogenated oil / vanaspati (industrial trans fat)',
    risk: 'high',
    summary:
      'Industrial trans fats raise LDL ("bad") cholesterol, lower HDL and increase heart disease risk. WHO calls for their elimination, and FSSAI has limited trans fat to 2% of total fat since 2022.',
    source: 'WHO REPLACE action package (2018); FSSAI notification 2021',
    pattern: /partially hydrogenated|hydrogenated (?:vegetable )?(?:oil|fat)|vanaspati/,
  },
  {
    key: 'acrylamide',
    name: 'Fried / baked potato (acrylamide)',
    risk: 'moderate',
    summary:
      'Acrylamide forms when potatoes are fried or baked at high temperature. EFSA (2015) concluded it potentially increases the risk of cancer for consumers of all ages; IARC classifies it as probably carcinogenic (Group 2A).',
    source: 'EFSA Journal 2015;13(6):4104; IARC Monograph 60',
    // Matched only for potato crisps/chips/fries (see ingredientAnalyzer)
    pattern: /potato/,
  },
  {
    key: 'palm_oil',
    name: 'Palm oil / palmolein',
    risk: 'low',
    summary:
      'About 50% saturated fat. Refined palm oil also contains the highest levels of the process contaminants glycidyl esters and 3-MCPD among vegetable oils, which EFSA flagged as a health concern.',
    source: 'EFSA Journal 2016;14(5):4426',
    pattern: /palm(?:olein| oil| fat|\b)|palmolein/,
  },
  {
    key: 'hydrolysed_protein',
    name: 'Hydrolysed vegetable protein',
    risk: 'low',
    summary:
      'Acid-hydrolysed vegetable protein is a flavour booster that can contain 3-MCPD, a process contaminant for which EFSA set a tolerable daily intake.',
    source: 'EFSA Journal 2018;16(1):5083',
    pattern: /hydroly[sz]ed (?:vegetable |groundnut |soy |plant )?protein/,
  },
  {
    key: 'maltodextrin',
    name: 'Maltodextrin',
    risk: 'low',
    summary: 'Rapidly digested starch with a very high glycemic index; a common marker of ultra-processed food.',
    source: 'NOVA classification (Monteiro et al., 2019)',
    pattern: /maltodextrin/,
  },
  {
    key: 'sugar_syrup',
    name: 'Added sugar syrups',
    risk: 'low',
    summary:
      'Invert sugar, glucose or fructose syrups are added sugars. WHO recommends keeping free sugars below 10% of daily energy (ideally below 5%).',
    source: 'WHO Guideline: Sugars intake for adults and children (2015)',
    pattern: /invert (?:sugar|syrup)|glucose[- ]fructose syrup|high[- ]fructose corn syrup|corn syrup|glucose syrup|liquid glucose|fructose syrup/,
  },
  {
    key: 'refined_flour',
    name: 'Refined wheat flour (maida)',
    risk: 'low',
    summary:
      'Most of the grain’s fibre, vitamins and minerals are removed during refining, so it is digested quickly and raises blood sugar faster than whole-grain flour.',
    source: 'WHO / ICMR-NIN Dietary Guidelines for Indians (2024)',
    pattern: /refined wheat flour|\bmaida\b|refined flour/,
  },
  {
    key: 'artificial_flavour',
    name: 'Added flavourings',
    risk: 'low',
    summary:
      'Flavourings imitate natural taste. Not a known hazard at permitted levels, but a typical marker of ultra-processed food.',
    source: 'NOVA classification (Monteiro et al., 2019)',
    pattern: /artificial flavou?r|nature[- ]identical flavou?r|flavouring substances|added flavou?r/,
  },
];

export const RISK_PENALTY: Record<RiskLevel, number> = {
  high: 40,
  moderate: 15,
  low: 5,
  none: 0,
};
