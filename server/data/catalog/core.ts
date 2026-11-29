/**
 * Hand-entered reference data for popular products sold in India (demo catalog).
 * Used only when a barcode isn't in MongoDB or Open Food Facts. Values are approximate.
 */
export const CORE_CATALOG: Record<string, any> = {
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
