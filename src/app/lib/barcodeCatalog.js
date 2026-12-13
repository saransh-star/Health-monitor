import { Document } from '@langchain/core/documents';
import { validateMealAudit } from './ai/guardrails.js';

/**
 * Curated Offline Packaged Food & Barcode Catalog (24 Indian & Global Staples)
 * Sources: FSSAI Label Declarations & USDA Branded Foods. Zero external API calls.
 */
export const BARCODE_CATALOG = [
    {
        barcode: '8901262010016',
        name: 'Amul Taaza Toned Milk',
        brand: 'Amul',
        category: 'Dairy',
        servingSizeGrams: 250,
        servingLabel: '1 glass (250ml)',
        per100g: { calories: 58, protein: 3.0, carbs: 4.7, fat: 3.0, fiber: 0, sugar: 4.7, sodiumMg: 45 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: ['Milk'],
        ingredientsSummary: 'Pasteurized Toned Milk (3.0% fat, 8.5% SNF)',
        swapBarcode: null,
        healthierTip: 'Clean single-ingredient dairy protein with balanced calcium.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901262150019',
        name: 'Amul Fresh Malai Paneer',
        brand: 'Amul',
        category: 'Dairy & Protein',
        servingSizeGrams: 100,
        servingLabel: '100g cube serving',
        per100g: { calories: 296, protein: 18.0, carbs: 4.5, fat: 23.0, fiber: 0, sugar: 1.5, sodiumMg: 35 },
        nutriScore: 'B',
        novaGroup: 1,
        allergens: ['Milk'],
        ingredientsSummary: 'Milk Solids, Citric Acid',
        swapBarcode: '8908005471015',
        healthierTip: 'High protein vegetarian anchor; grill or air-fry instead of deep-frying.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8908005471015',
        name: 'Epigamia Natural Greek Yogurt',
        brand: 'Epigamia',
        category: 'Dairy & Protein',
        servingSizeGrams: 90,
        servingLabel: '1 cup (90g)',
        per100g: { calories: 74, protein: 8.5, carbs: 4.4, fat: 2.5, fiber: 0, sugar: 4.0, sodiumMg: 42 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: ['Milk'],
        ingredientsSummary: 'Pasteurized Skimmed Milk, Milk Solids, Active Probiotic Cultures',
        swapBarcode: null,
        healthierTip: 'High protein-to-calorie ratio with zero added sugar.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901491101837',
        name: "Lay's India's Magic Masala Chips",
        brand: "Lay's",
        category: 'Packaged Snacks',
        servingSizeGrams: 50,
        servingLabel: '1 medium pack (50g)',
        per100g: { calories: 536, protein: 6.5, carbs: 53.0, fat: 33.0, fiber: 4.2, sugar: 2.5, sodiumMg: 790 },
        nutriScore: 'D',
        novaGroup: 4,
        allergens: ['Soy (trace)', 'Milk Solids'],
        ingredientsSummary: 'Potato, Edible Vegetable Oil (Palmolein), Spices, Salt, Sugar, Flavor Enhancers (627, 631)',
        swapBarcode: '8908007173016',
        healthierTip: 'High refined fat & sodium (NOVA 4). Swap for roasted chana or a high-protein bar.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901058851458',
        name: 'Maggi 2-Minute Masala Noodles',
        brand: 'Nestle Maggi',
        category: 'Instant Meals',
        servingSizeGrams: 70,
        servingLabel: '1 single pack (70g dry)',
        per100g: { calories: 427, protein: 8.2, carbs: 63.5, fat: 15.7, fiber: 3.6, sugar: 2.1, sodiumMg: 1230 },
        nutriScore: 'D',
        novaGroup: 4,
        allergens: ['Wheat (Gluten)', 'Soy'],
        ingredientsSummary: 'Refined Wheat Flour (Maida), Palm Oil, Salt, Spice Mix, Thickeners, Flavor Enhancers',
        swapBarcode: '8901725121112',
        healthierTip: 'High sodium & refined maida (NOVA 4). Pair with boiled eggs/peas or swap for Masala Oats.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8906090570015',
        name: 'Pintola All Natural Peanut Butter (Unsweetened)',
        brand: 'Pintola',
        category: 'Nut Butters',
        servingSizeGrams: 32,
        servingLabel: '2 tbsp (32g)',
        per100g: { calories: 625, protein: 30.0, carbs: 16.0, fat: 49.0, fiber: 9.0, sugar: 3.5, sodiumMg: 12 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: ['Peanuts'],
        ingredientsSummary: '100% Roasted Peanuts (Zero added sugar, zero hydrogenated oil)',
        swapBarcode: null,
        healthierTip: 'Clean single-ingredient healthy fats and plant protein.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8908007173016',
        name: 'Yoga Bar 20g Protein Bar (Chocolate Fudge)',
        brand: 'Yoga Bar',
        category: 'Protein & Fitness',
        servingSizeGrams: 60,
        servingLabel: '1 bar (60g)',
        per100g: { calories: 368, protein: 33.3, carbs: 35.0, fat: 10.5, fiber: 10.0, sugar: 6.5, sodiumMg: 195 },
        nutriScore: 'B',
        novaGroup: 3,
        allergens: ['Milk (Whey)', 'Almonds', 'Peanuts'],
        ingredientsSummary: 'Whey Protein Isolate, Almonds, Dates, Cocoa, Chicory Root Fiber',
        swapBarcode: null,
        healthierTip: '20g protein & 6g fiber per bar; strong snack alternative to fried chips.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901063010215',
        name: 'Britannia 100% Whole Wheat Bread',
        brand: 'Britannia',
        category: 'Bakery & Breads',
        servingSizeGrams: 50,
        servingLabel: '2 slices (50g)',
        per100g: { calories: 252, protein: 9.2, carbs: 47.0, fat: 3.0, fiber: 6.2, sugar: 3.5, sodiumMg: 420 },
        nutriScore: 'A',
        novaGroup: 3,
        allergens: ['Wheat (Gluten)'],
        ingredientsSummary: 'Whole Wheat Flour (Atta), Yeast, Edible Vegetable Oil, Salt, Sugar',
        swapBarcode: null,
        healthierTip: 'Good whole-grain base; pair with eggs or unsweetened peanut butter.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901491100519',
        name: 'Quaker Rolled Oats',
        brand: 'Quaker',
        category: 'Breakfast Cereals',
        servingSizeGrams: 40,
        servingLabel: '1 bowl (40g dry)',
        per100g: { calories: 380, protein: 12.5, carbs: 66.0, fat: 7.0, fiber: 10.0, sugar: 1.0, sodiumMg: 6 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: ['Oats (May contain wheat)'],
        ingredientsSummary: '100% Wholegrain Rolled Oats',
        swapBarcode: null,
        healthierTip: 'Rich in beta-glucan soluble fiber for LDL & glycemic control.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901764012273',
        name: 'Coca-Cola Original Taste',
        brand: 'Coca-Cola',
        category: 'Beverages',
        servingSizeGrams: 330,
        servingLabel: '1 can (330ml)',
        per100g: { calories: 44, protein: 0, carbs: 10.9, fat: 0, fiber: 0, sugar: 10.6, sodiumMg: 10 },
        nutriScore: 'E',
        novaGroup: 4,
        allergens: [],
        ingredientsSummary: 'Carbonated Water, Sugar, Caramel Color (150d), Phosphoric Acid, Caffeine',
        swapBarcode: '8901262200011',
        healthierTip: '35g liquid sugar per can with zero satiety. Swap for spiced buttermilk or green tea.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901058000290',
        name: 'Nescafe Classic Black Coffee',
        brand: 'Nescafe',
        category: 'Beverages',
        servingSizeGrams: 2,
        servingLabel: '1 cup black (2g powder)',
        per100g: { calories: 240, protein: 12.0, carbs: 45.0, fat: 0.5, fiber: 0, sugar: 0, sodiumMg: 30 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: [],
        ingredientsSummary: '100% Pure Soluble Coffee Granules',
        swapBarcode: null,
        healthierTip: 'Virtually zero calories when brewed black without sugar.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8904063251015',
        name: "Haldiram's Aloo Bhujia",
        brand: "Haldiram's",
        category: 'Packaged Snacks',
        servingSizeGrams: 40,
        servingLabel: '1 small bowl (40g)',
        per100g: { calories: 565, protein: 10.5, carbs: 44.0, fat: 38.5, fiber: 4.5, sugar: 2.0, sodiumMg: 840 },
        nutriScore: 'E',
        novaGroup: 4,
        allergens: ['Peanuts (trace)'],
        ingredientsSummary: 'Potato, Edible Vegetable Oil, Tepary Beans Flour, Gram Flour, Salt, Spices',
        swapBarcode: '8906116950017',
        healthierTip: 'Very calorie-dense (38.5g fat/100g) and high sodium. Keep portions strictly measured.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901725121112',
        name: 'Saffola Classic Masala Oats',
        brand: 'Saffola',
        category: 'Instant Meals',
        servingSizeGrams: 38,
        servingLabel: '1 cup (38g dry)',
        per100g: { calories: 375, protein: 10.2, carbs: 64.5, fat: 8.2, fiber: 8.8, sugar: 2.8, sodiumMg: 720 },
        nutriScore: 'B',
        novaGroup: 3,
        allergens: ['Oats', 'Soy'],
        ingredientsSummary: 'Wholegrain Oats (72%), Dehydrated Vegetables, Spices, Salt',
        swapBarcode: '8901491100519',
        healthierTip: 'Much higher fiber than instant noodles; add roasted peanuts or paneer for extra protein.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8906116950017',
        name: 'The Whole Truth Dark Cocoa Protein Bar',
        brand: 'The Whole Truth',
        category: 'Protein & Fitness',
        servingSizeGrams: 52,
        servingLabel: '1 bar (52g)',
        per100g: { calories: 379, protein: 28.8, carbs: 36.5, fat: 13.5, fiber: 7.7, sugar: 14.0, sodiumMg: 85 },
        nutriScore: 'B',
        novaGroup: 3,
        allergens: ['Milk (Whey)', 'Almonds', 'Cashews'],
        ingredientsSummary: 'Dates, Whey Protein, Cocoa, Almonds, Cashews (No artificial sweeteners)',
        swapBarcode: null,
        healthierTip: 'Clean-label snack with 15g protein and zero artificial preservatives.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8904043901015',
        name: 'Tata Sampann Unpolished Toor Dal',
        brand: 'Tata Sampann',
        category: 'Pulses & Staples',
        servingSizeGrams: 60,
        servingLabel: '1 bowl cooked (~60g dry)',
        per100g: { calories: 343, protein: 22.3, carbs: 57.6, fat: 1.7, fiber: 15.0, sugar: 2.0, sodiumMg: 15 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: [],
        ingredientsSummary: '100% Unpolished Pigeon Pea Lentils',
        swapBarcode: null,
        healthierTip: 'High plant protein & prebiotic fiber; cook with minimal tempering oil.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901262050012',
        name: 'Amul Pasteurised Butter',
        brand: 'Amul',
        category: 'Fats & Spreads',
        servingSizeGrams: 10,
        servingLabel: '1 tbsp (10g)',
        per100g: { calories: 722, protein: 0.5, carbs: 0.5, fat: 80.0, fiber: 0, sugar: 0.5, sodiumMg: 830 },
        nutriScore: 'E',
        novaGroup: 2,
        allergens: ['Milk'],
        ingredientsSummary: 'Milk Fat, Common Salt',
        swapBarcode: '8906090570015',
        healthierTip: 'Very high saturated fat (80g/100g). Measure strictly or swap for nut butter.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901030865213',
        name: 'Kissan Fresh Tomato Ketchup',
        brand: 'Kissan',
        category: 'Condiments',
        servingSizeGrams: 15,
        servingLabel: '1 tbsp (15g)',
        per100g: { calories: 132, protein: 1.2, carbs: 31.5, fat: 0.2, fiber: 0.8, sugar: 26.5, sodiumMg: 980 },
        nutriScore: 'D',
        novaGroup: 4,
        allergens: [],
        ingredientsSummary: 'Water, Tomato Paste, Sugar, Salt, Acetic Acid, Spices',
        swapBarcode: null,
        healthierTip: 'High added sugar (26.5g/100g) & sodium. Use fresh mint-coriander chutney instead.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901491502016',
        name: 'Tropicana 100% Orange Juice',
        brand: 'Tropicana',
        category: 'Beverages',
        servingSizeGrams: 200,
        servingLabel: '1 glass (200ml)',
        per100g: { calories: 45, protein: 0.7, carbs: 10.5, fat: 0, fiber: 0.2, sugar: 9.2, sodiumMg: 5 },
        nutriScore: 'C',
        novaGroup: 1,
        allergens: [],
        ingredientsSummary: 'Reconstituted 100% Orange Juice',
        swapBarcode: '8904004400120',
        healthierTip: 'Fruit juice lacks whole-fruit fiber; eat a whole orange to blunt glucose spikes.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8906067020017',
        name: 'MuscleBlaze Biozyme Performance Whey',
        brand: 'MuscleBlaze',
        category: 'Protein & Fitness',
        servingSizeGrams: 36,
        servingLabel: '1 scoop (36g)',
        per100g: { calories: 382, protein: 69.4, carbs: 11.1, fat: 5.5, fiber: 1.5, sugar: 4.0, sodiumMg: 260 },
        nutriScore: 'A',
        novaGroup: 4,
        allergens: ['Milk (Whey)', 'Soy Lecithin'],
        ingredientsSummary: 'Whey Protein Concentrate, Whey Isolate, Cocoa, Digestive Enzymes',
        swapBarcode: null,
        healthierTip: '25g fast-absorbing protein per scoop (~138 kcal); ideal post-workout.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901058847352',
        name: 'Nestle Munch Chocolate Wafer',
        brand: 'Nestle',
        category: 'Confectionery',
        servingSizeGrams: 18,
        servingLabel: '1 bar (18g)',
        per100g: { calories: 505, protein: 5.2, carbs: 64.5, fat: 25.0, fiber: 1.8, sugar: 41.0, sodiumMg: 145 },
        nutriScore: 'E',
        novaGroup: 4,
        allergens: ['Wheat (Gluten)', 'Milk', 'Soy'],
        ingredientsSummary: 'Sugar, Refined Wheat Flour, Hydrogenated Vegetable Fat, Cocoa Solids',
        swapBarcode: '8906116950017',
        healthierTip: '41g sugar per 100g with palm oil. Swap for a clean cocoa protein bar.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901719110016',
        name: 'Parle-G Original Gluco Biscuits',
        brand: 'Parle',
        category: 'Biscuits & Bakery',
        servingSizeGrams: 28,
        servingLabel: '4 biscuits (28g)',
        per100g: { calories: 451, protein: 6.5, carbs: 78.2, fat: 12.5, fiber: 1.5, sugar: 25.5, sodiumMg: 280 },
        nutriScore: 'D',
        novaGroup: 4,
        allergens: ['Wheat (Gluten)', 'Milk (trace)'],
        ingredientsSummary: 'Refined Wheat Flour (Maida), Sugar, Edible Vegetable Oil, Invert Syrup',
        swapBarcode: '8901063010215',
        healthierTip: 'High glycemic refined flour + sugar. Pair tea with roasted makhana or whole-wheat toast.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8906010500016',
        name: 'Paper Boat Aamras',
        brand: 'Paper Boat',
        category: 'Beverages',
        servingSizeGrams: 200,
        servingLabel: '1 pouch (200ml)',
        per100g: { calories: 72, protein: 0.3, carbs: 17.5, fat: 0, fiber: 0.4, sugar: 15.8, sodiumMg: 12 },
        nutriScore: 'D',
        novaGroup: 4,
        allergens: [],
        ingredientsSummary: 'Water, Mango Pulp (45%), Sugar, Citric Acid',
        swapBarcode: '8901262200011',
        healthierTip: '31g sugar per 200ml pouch. Opt for whole mango slices or spiced buttermilk.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8904004400120',
        name: 'Organic India Classic Tulsi Green Tea',
        brand: 'Organic India',
        category: 'Beverages',
        servingSizeGrams: 2,
        servingLabel: '1 tea bag (2g)',
        per100g: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodiumMg: 0 },
        nutriScore: 'A',
        novaGroup: 1,
        allergens: [],
        ingredientsSummary: 'Organic Green Tea, Krishna Tulsi, Rama Tulsi, Vana Tulsi',
        swapBarcode: null,
        healthierTip: 'Zero-calorie antioxidant beverage supporting metabolic health.',
        source: 'FSSAI / Verified Label DB',
    },
    {
        barcode: '8901262200011',
        name: 'Amul Masti Spiced Buttermilk (Chaas)',
        brand: 'Amul',
        category: 'Beverages & Dairy',
        servingSizeGrams: 200,
        servingLabel: '1 tetra pack (200ml)',
        per100g: { calories: 34, protein: 1.5, carbs: 2.5, fat: 2.0, fiber: 0, sugar: 2.0, sodiumMg: 190 },
        nutriScore: 'A',
        novaGroup: 3,
        allergens: ['Milk'],
        ingredientsSummary: 'Toned Curd, Water, Salt, Spices (Cumin, Ginger, Coriander)',
        swapBarcode: null,
        healthierTip: '68 kcal refreshing probiotic drink — great replacement for sugary sodas.',
        source: 'FSSAI / Verified Label DB',
    },
];

// Wrap packaged catalog in LangChain Documents for unified retrieval
const CATALOG_DOCUMENTS = BARCODE_CATALOG.map((item) => ({
    doc: new Document({
        pageContent: `${item.barcode} ${item.name} ${item.brand} ${item.category} ${item.ingredientsSummary}`,
        metadata: { ...item },
    }),
    searchLower: `${item.barcode} ${item.name} ${item.brand} ${item.category}`.toLowerCase(),
}));

export function normalizeBarcode(code) {
    return String(code || '').replace(/[^0-9A-Za-z]/g, '').trim();
}

export function lookupBarcode(code) {
    const clean = normalizeBarcode(code);
    if (!clean) return null;
    return BARCODE_CATALOG.find((item) => item.barcode === clean) || null;
}

export function searchPackagedProducts(query, limit = 8) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return BARCODE_CATALOG.slice(0, limit);

    const tokens = q.split(/\s+/).filter(Boolean);
    return CATALOG_DOCUMENTS
        .map((entry) => {
            let score = 0;
            if (entry.doc.metadata.barcode.startsWith(q)) score += 10;
            for (const tok of tokens) {
                if (entry.searchLower.includes(tok)) score += 2;
            }
            return { item: entry.doc.metadata, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.item);
}

export function getHealthierSwap(product) {
    if (!product?.swapBarcode) return null;
    return lookupBarcode(product.swapBarcode);
}

/**
 * Scales a packaged product to `grams`, runs Atwater physics audit, and computes clinical flags.
 */
export function buildPackagedMealPayload(product, grams = null, biometrics = null) {
    const targetGrams = Math.max(1, Math.round(grams || product.servingSizeGrams || 100));
    const factor = targetGrams / 100;
    const p = product.per100g;

    const calories = Math.round(p.calories * factor);
    const protein = parseFloat((p.protein * factor).toFixed(1));
    const carbs = parseFloat((p.carbs * factor).toFixed(1));
    const fat = parseFloat((p.fat * factor).toFixed(1));
    const fiber = parseFloat((p.fiber * factor).toFixed(1));
    const sugarGrams = parseFloat(((p.sugar || 0) * factor).toFixed(1));
    const sodiumMg = Math.round((p.sodiumMg || 0) * factor);

    const portionStr =
        targetGrams === product.servingSizeGrams
            ? product.servingLabel
            : `${targetGrams}g (${(targetGrams / product.servingSizeGrams).toFixed(1)}x serving)`;

    const foods = [
        {
            name: product.name,
            portion: portionStr,
            calories,
            protein,
            carbs,
            fat,
            fiber,
            clinicalBenchmark: {
                source: product.source,
                name: `${product.brand} • Barcode ${product.barcode}`,
                similarity: 100,
            },
        },
    ];

    const validationAudit = validateMealAudit(foods, calories, protein, carbs, fat);

    // Nutri-Score baseline -> 1-10 Health Score
    const nutriScoreMap = { A: 9, B: 8, C: 6, D: 4, E: 2 };
    let healthScore = nutriScoreMap[product.nutriScore] || 6;
    if (protein >= 15) healthScore = Math.min(10, healthScore + 1);
    if (sugarGrams > 15) healthScore = Math.max(1, healthScore - 1);

    const flags = [];
    if (sugarGrams >= 15) flags.push({ label: `High Sugar (${sugarGrams}g)`, severity: 'high' });
    if (sodiumMg >= 600) flags.push({ label: `High Sodium (${sodiumMg}mg)`, severity: 'high' });
    if (product.novaGroup === 4) flags.push({ label: 'Ultra-Processed (NOVA 4)', severity: 'medium' });
    if (biometrics?.hba1c >= 5.7 && sugarGrams >= 10) {
        flags.push({ label: `Glycemic Alert (HbA1c ${biometrics.hba1c}%)`, severity: 'high' });
    }
    if (biometrics?.blood_pressure_systolic >= 130 && sodiumMg >= 400) {
        flags.push({ label: 'BP Sodium Caution', severity: 'high' });
    }

    const swapProduct = getHealthierSwap(product);

    return {
        foods,
        totalCalories: calories,
        totalProtein: protein,
        totalCarbs: carbs,
        totalFat: fat,
        totalFiber: fiber,
        healthScore,
        weightLossTip: product.healthierTip,
        healthierAlternative: swapProduct
            ? `Switch to ${swapProduct.name} (${swapProduct.per100g.calories} kcal/100g, Nutri-Score ${swapProduct.nutriScore}).`
            : 'Portion-control this item and pair with whole fiber or lean protein.',
        groundedSources: [
            {
                name: `${product.name} (${product.brand})`,
                source: product.source,
                similarity: 100,
                caloriesPer100g: p.calories,
                servingUnit: product.servingLabel,
            },
        ],
        auditTrail: {
            isValid: validationAudit.isValid,
            confidenceScore: validationAudit.confidenceScore,
            atwaterVerified: validationAudit.isValid,
            densityVerified: validationAudit.itemAudits.every((a) => a.isDensityValid),
            mealVariancePercent: validationAudit.mealVariancePercent,
            calibrationLogs: [],
            warnings: validationAudit.warnings || [],
        },
        packagedMeta: {
            barcode: product.barcode,
            brand: product.brand,
            category: product.category,
            servingSizeGrams: product.servingSizeGrams,
            currentGrams: targetGrams,
            servingLabel: product.servingLabel,
            nutriScore: product.nutriScore,
            novaGroup: product.novaGroup,
            allergens: product.allergens || [],
            ingredientsSummary: product.ingredientsSummary,
            sugarGrams,
            sodiumMg,
            flags,
            healthierSwap: swapProduct
                ? {
                      barcode: swapProduct.barcode,
                      name: swapProduct.name,
                      brand: swapProduct.brand,
                      nutriScore: swapProduct.nutriScore,
                      caloriesPer100g: swapProduct.per100g.calories,
                      proteinPer100g: swapProduct.per100g.protein,
                  }
                : null,
        },
    };
}
