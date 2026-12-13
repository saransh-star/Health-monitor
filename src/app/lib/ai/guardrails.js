/**
 * Deterministic Physical Guardrail & Biochemical Validator
 * NutriSnap Phase 2 - Grounded in ICMR-NIN & Atwater Factor System
 */

// Universal Atwater energy conversion factors (kcal per gram)
export const ATWATER_FACTORS = {
    PROTEIN: 4.0,
    CARBS: 4.0,
    FAT: 9.0,
    ALCOHOL: 7.0,
};

// Theoretical upper limit of caloric density (pure lipid fat = 9.0 kcal/g)
export const MAX_THEORETICAL_DENSITY = 9.0;

// Standard Indian household portion weights (in grams) based on ICMR-NIN & FSSAI
export const STANDARD_PORTION_GRAMS = {
    phulka: 35,
    roti: 35,
    chapati: 40,
    paratha: 65,
    naan: 90,
    poori: 30,
    bhatura: 75,
    idli: 40,
    dosa_plain: 80,
    dosa_masala: 170,
    katori_dal: 160,
    katori_sabzi: 150,
    katori_curd: 150,
    cup_rice: 150,
    paneer_serving: 100,
    soya_chunks_cooked: 150,
    samosa: 75,
    boiled_egg: 50,
};

/**
 * Parses portion string into estimated grams
 * @param {string} portionStr - e.g. "2 rotis", "1 bowl (180g)", "200g"
 * @param {string} foodName - Name of the food for culinary heuristics
 * @returns {number} Estimated weight in grams
 */
export function parsePortionGrams(portionStr = '', foodName = '') {
    if (!portionStr || typeof portionStr !== 'string') return 100;

    const lowerPortion = portionStr.toLowerCase();
    const lowerName = (foodName || '').toLowerCase();

    // 1. Direct grams in parentheses or text (e.g., "(180g)", "200g", "150 grams")
    const gramMatch = lowerPortion.match(/(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/);
    if (gramMatch && gramMatch[1]) {
        const grams = parseFloat(gramMatch[1]);
        if (!isNaN(grams) && grams > 0) return grams;
    }

    // 2. Quantity count extraction (e.g. "2 rotis", "3 pieces", "1 bowl")
    const countMatch = lowerPortion.match(/^(\d+(?:\.\d+)?)/);
    const count = countMatch ? parseFloat(countMatch[1]) : 1;

    if (lowerName.includes('roti') || lowerName.includes('phulka') || lowerName.includes('chapati')) {
        return Math.round(count * (STANDARD_PORTION_GRAMS.phulka || 35));
    }
    if (lowerName.includes('paratha')) {
        return Math.round(count * (STANDARD_PORTION_GRAMS.paratha || 65));
    }
    if (lowerName.includes('idli')) {
        return Math.round(count * (STANDARD_PORTION_GRAMS.idli || 40));
    }
    if (lowerName.includes('poori') || lowerName.includes('puri')) {
        return Math.round(count * (STANDARD_PORTION_GRAMS.poori || 30));
    }
    if (lowerName.includes('dosa')) {
        const unitGrams = lowerName.includes('masala')
            ? STANDARD_PORTION_GRAMS.dosa_masala
            : STANDARD_PORTION_GRAMS.dosa_plain;
        return Math.round(count * unitGrams);
    }
    if (lowerPortion.includes('katori') || lowerPortion.includes('bowl') || lowerPortion.includes('cup')) {
        return Math.round(count * 160);
    }
    if (lowerPortion.includes('plate')) {
        return Math.round(count * 300);
    }
    if (lowerPortion.includes('tablespoon') || lowerPortion.includes('tbsp')) {
        return Math.round(count * 15);
    }
    if (lowerPortion.includes('teaspoon') || lowerPortion.includes('tsp')) {
        return Math.round(count * 5);
    }

    return 100;
}

/**
 * Validates a single food item against physical and biochemical laws
 * @param {Object} foodItem - { name, portion, calories, protein, carbs, fat, fiber }
 * @returns {Object} Validation audit report
 */
export function validateFoodItem(foodItem) {
    const {
        name = 'Food',
        portion = '',
        calories = 0,
        protein = 0,
        carbs = 0,
        fat = 0,
        fiber = 0,
    } = foodItem;

    const estimatedGrams = parsePortionGrams(portion, name);
    const warnings = [];

    // 1. Atwater Formula Check: 4P + 4C + 9F
    const atwaterKcal = (protein * ATWATER_FACTORS.PROTEIN) +
                        (carbs * ATWATER_FACTORS.CARBS) +
                        (fat * ATWATER_FACTORS.FAT);
    
    // Variance threshold: 12% allowance for fiber/ash deductions
    const variance = Math.abs(calories - atwaterKcal);
    const variancePercent = calories > 0 ? (variance / calories) * 100 : 0;
    const isAtwaterValid = variancePercent <= 12.0;

    if (!isAtwaterValid && calories > 20) {
        warnings.push(`Atwater math discrepancy: reported ${calories} kcal vs calculated ${Math.round(atwaterKcal)} kcal (${variancePercent.toFixed(1)}% variance).`);
    }

    // 2. Physical Caloric Density Check (< 9.0 kcal/g)
    const density = estimatedGrams > 0 ? calories / estimatedGrams : 0;
    const isDensityValid = density <= MAX_THEORETICAL_DENSITY;

    if (!isDensityValid) {
        warnings.push(`Physically impossible caloric density: ${density.toFixed(2)} kcal/g exceeds maximum lipid ceiling (9.0 kcal/g).`);
    } else if (density > 4.5 && !name.toLowerCase().includes('oil') && !name.toLowerCase().includes('ghee') && !name.toLowerCase().includes('butter')) {
        warnings.push(`Unusually high density for cooked food: ${density.toFixed(2)} kcal/g.`);
    }

    // 3. Invisible Fat / Cooking Medium Sanity
    const lowerName = name.toLowerCase();
    const isSautéedOrCurry = lowerName.includes('tadka') || lowerName.includes('curry') || lowerName.includes('masala') || lowerName.includes('paratha');
    if (isSautéedOrCurry && fat < 1.0 && estimatedGrams >= 100) {
        warnings.push(`Cooking medium unaccounted for: ${name} typically retains visible/invisible cooking fat.`);
    }

    return {
        foodName: name,
        estimatedGrams,
        reportedKcal: calories,
        atwaterKcal: Math.round(atwaterKcal),
        variancePercent: parseFloat(variancePercent.toFixed(1)),
        isAtwaterValid,
        isDensityValid,
        densityKcalPerGram: parseFloat(density.toFixed(2)),
        isValid: isAtwaterValid && isDensityValid,
        warnings,
    };
}

/**
 * Validates the entire meal and all constituent items
 * @param {Array} foods - Array of food items
 * @param {number} totalCalories
 * @param {number} totalProtein
 * @param {number} totalCarbs
 * @param {number} totalFat
 * @returns {Object} Comprehensive meal audit
 */
export function validateMealAudit(foods = [], totalCalories = 0, totalProtein = 0, totalCarbs = 0, totalFat = 0) {
    const itemAudits = foods.map((f) => validateFoodItem(f));
    const allValid = itemAudits.every((a) => a.isValid);

    // Meal level Atwater check
    const mealAtwaterKcal = (totalProtein * ATWATER_FACTORS.PROTEIN) +
                           (totalCarbs * ATWATER_FACTORS.CARBS) +
                           (totalFat * ATWATER_FACTORS.FAT);
    const mealVariance = Math.abs(totalCalories - mealAtwaterKcal);
    const mealVariancePercent = totalCalories > 0 ? (mealVariance / totalCalories) * 100 : 0;
    const mealAtwaterValid = mealVariancePercent <= 10.0;

    // Collect all warnings
    const allWarnings = itemAudits.flatMap((a) => a.warnings);
    if (!mealAtwaterValid && totalCalories > 50) {
        allWarnings.push(`Meal total variance: reported ${totalCalories} kcal vs computed ${Math.round(mealAtwaterKcal)} kcal.`);
    }

    // Calculate confidence score (100% max, drops with variances and missing benchmarks)
    let confidenceScore = 100;
    if (!mealAtwaterValid) confidenceScore -= 15;
    itemAudits.forEach((a) => {
        if (!a.isAtwaterValid) confidenceScore -= 10;
        if (!a.isDensityValid) confidenceScore -= 20;
    });
    confidenceScore = Math.max(30, Math.min(100, confidenceScore));

    return {
        isValid: allValid && mealAtwaterValid,
        needsCorrection: !allValid || !mealAtwaterValid,
        confidenceScore,
        mealVariancePercent: parseFloat(mealVariancePercent.toFixed(1)),
        itemAudits,
        warnings: allWarnings,
        atwaterTotal: Math.round(mealAtwaterKcal),
    };
}
