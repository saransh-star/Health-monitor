import { RunnableLambda } from '@langchain/core/runnables';
import { validateMealAudit } from '../../guardrails.js';
import { getUserBiometrics } from '../../../mcp/biometricClient.js';

function computeHealthScore(foods, totals, clinicalBenchmarks) {
    let score = 7;
    const cal = Math.max(totals.totalCalories, 1);
    const proteinPct = ((totals.totalProtein * 4) / cal) * 100;
    const fatPct = ((totals.totalFat * 9) / cal) * 100;

    if (proteinPct >= 20) score += 1;
    if (totals.totalFiber >= 6) score += 1;
    if (fatPct > 45) score -= 1;

    let hasHighGi = false;
    let hasFried = false;
    foods.forEach((f) => {
        const lower = (f.name || '').toLowerCase();
        const b = clinicalBenchmarks[f.name];
        if (b?.glycemicIndex === 'High') hasHighGi = true;
        if (lower.includes('fried') || lower.includes('bhatura') || lower.includes('samosa') || lower.includes('poori')) {
            hasFried = true;
        }
    });

    if (hasHighGi) score -= 1;
    if (hasFried) score -= 1;

    return Math.max(1, Math.min(10, Math.round(score)));
}

function buildGuidance(totals, clinicalBenchmarks, biometrics) {
    const tips = [];
    const swaps = [];

    if (biometrics?.hba1c >= 5.7 || biometrics?.fasting_glucose >= 100) {
        tips.push(`With HbA1c ${biometrics.hba1c || 'elevated'}, pair carbohydrates with fiber and protein to blunt post-meal glucose spikes.`);
        swaps.push('Swap white rice or refined flour breads for whole-wheat phulka, millets (ragi/bajra), or extra dal.');
    }
    if (biometrics?.ldl_cholesterol >= 130) {
        tips.push(`LDL is ${biometrics.ldl_cholesterol} mg/dL — keep visible cooking fats and full-fat dairy moderate.`);
        swaps.push('Use grilled/steamed preparations or cold-pressed mustard/olive oil instead of butter or ghee gravies.');
    }
    if (biometrics?.blood_pressure_systolic >= 130) {
        tips.push('Watch hidden sodium in pickles, papads, and restaurant gravies to support blood pressure.');
    }

    const cal = Math.max(totals.totalCalories, 1);
    const proteinPct = ((totals.totalProtein * 4) / cal) * 100;

    if (tips.length === 0) {
        if (proteinPct < 15) {
            tips.push(`Protein is ${Math.round(proteinPct)}% of meal calories (${totals.totalProtein}g). Adding a protein anchor improves satiety.`);
        } else if (totals.totalFiber >= 6) {
            tips.push(`Strong ${totals.totalFiber}g dietary fiber supports steady energy and gut health.`);
        } else {
            tips.push('Balanced portion sizing; stay hydrated with 250–500ml water around your meal.');
        }
    }

    if (swaps.length === 0) {
        const highGiItem = Object.values(clinicalBenchmarks).find((b) => b.glycemicIndex === 'High');
        if (highGiItem) {
            swaps.push(`Pair ${highGiItem.benchmarkName} with raw salad or Greek yogurt/curd to lower overall glycemic load.`);
        } else {
            swaps.push('Add a side of cucumber/tomato salad or roasted chana for extra micronutrients and fiber.');
        }
    }

    return {
        weightLossTip: tips[0],
        healthierAlternative: swaps[0],
    };
}

const synthesizerRunnable = RunnableLambda.from(async (state) => {
    const {
        decomposedItems = [],
        clinicalBenchmarks = {},
        candidateMeal,
        calibrationLogs = [],
        userId = null,
    } = state;

    let meal = candidateMeal;

    if (!meal) {
        const foods = decomposedItems.map((item) => {
            const b = clinicalBenchmarks[item.name];
            const g = item.estimatedGrams || 100;

            if (b && b.per100g) {
                const p = b.per100g;
                const protein = parseFloat(((p.protein * g) / 100).toFixed(1));
                const carbs = parseFloat(((p.carbs * g) / 100).toFixed(1));
                const fat = parseFloat(((p.fat * g) / 100).toFixed(1));
                const fiber = parseFloat(((p.fiber * g) / 100).toFixed(1));
                const calories = Math.round((p.calories * g) / 100);

                return {
                    name: item.name,
                    portion: item.portion,
                    calories,
                    protein,
                    carbs,
                    fat,
                    fiber,
                    clinicalBenchmark: {
                        source: b.source,
                        name: b.benchmarkName,
                        similarity: b.similarity,
                    },
                };
            }

            // Atwater-consistent fallback when item is not in IFCT/USDA catalog
            const protein = parseFloat((g * 0.06).toFixed(1));
            const carbs = parseFloat((g * 0.22).toFixed(1));
            const fat = parseFloat((g * 0.05).toFixed(1));
            const fiber = parseFloat((g * 0.02).toFixed(1));
            const calories = Math.round(protein * 4 + carbs * 4 + fat * 9);

            return {
                name: item.name,
                portion: item.portion,
                calories,
                protein,
                carbs,
                fat,
                fiber,
            };
        });

        const totalCalories = Math.round(foods.reduce((acc, f) => acc + (f.calories || 0), 0));
        const totalProtein = parseFloat(foods.reduce((acc, f) => acc + (f.protein || 0), 0).toFixed(1));
        const totalCarbs = parseFloat(foods.reduce((acc, f) => acc + (f.carbs || 0), 0).toFixed(1));
        const totalFat = parseFloat(foods.reduce((acc, f) => acc + (f.fat || 0), 0).toFixed(1));
        const totalFiber = parseFloat(foods.reduce((acc, f) => acc + (f.fiber || 0), 0).toFixed(1));

        const totals = { totalCalories, totalProtein, totalCarbs, totalFat, totalFiber };
        const biometrics = userId ? await getUserBiometrics(userId) : null;
        const guidance = buildGuidance(totals, clinicalBenchmarks, biometrics);
        const healthScore = computeHealthScore(foods, totals, clinicalBenchmarks);

        meal = {
            foods,
            ...totals,
            healthScore,
            ...guidance,
        };
    }

    const validationAudit = validateMealAudit(
        meal.foods,
        meal.totalCalories,
        meal.totalProtein,
        meal.totalCarbs,
        meal.totalFat
    );

    const groundedSources = Object.values(clinicalBenchmarks).map((b) => ({
        name: b.benchmarkName,
        source: b.source,
        similarity: b.similarity,
        caloriesPer100g: b.per100g.calories,
        servingUnit: b.servingUnit,
    }));

    const finalPayload = {
        foods: meal.foods,
        totalCalories: meal.totalCalories,
        totalProtein: meal.totalProtein,
        totalCarbs: meal.totalCarbs,
        totalFat: meal.totalFat,
        totalFiber: meal.totalFiber,
        healthScore: meal.healthScore,
        weightLossTip: meal.weightLossTip,
        healthierAlternative: meal.healthierAlternative,
        groundedSources,
        auditTrail: {
            isValid: validationAudit.isValid,
            confidenceScore: validationAudit.confidenceScore,
            atwaterVerified: validationAudit.isValid,
            densityVerified: validationAudit.itemAudits.every((a) => a.isDensityValid),
            mealVariancePercent: validationAudit.mealVariancePercent,
            calibrationLogs: calibrationLogs || [],
            warnings: validationAudit.warnings || [],
        },
    };

    return {
        candidateMeal: meal,
        validationAudit,
        finalPayload,
    };
});

/**
 * Node 3 & 5: Deterministic LangChain Synthesizer & Atwater Audit Assembler
 */
export async function synthesizerNode(state) {
    return synthesizerRunnable.invoke(state);
}
