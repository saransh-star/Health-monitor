import { parsePortionGrams } from '../../guardrails.js';

/**
 * Node 4: Calibrator & Self-Correction
 * Snaps unverified or drifting food calculations to verified IFCT 2017 / USDA lab standards
 */
export async function calibratorNode(state) {
    const {
        candidateMeal,
        clinicalBenchmarks = {},
        validationAudit,
        iterationCount = 0,
        calibrationLogs = [],
    } = state;

    if (!candidateMeal || !Array.isArray(candidateMeal.foods)) {
        return { iterationCount: iterationCount + 1 };
    }

    const newLogs = [];
    const calibratedFoods = candidateMeal.foods.map((food) => {
        const benchmark = clinicalBenchmarks[food.name];
        const estimatedGrams = parsePortionGrams(food.portion, food.name);

        if (!benchmark || !benchmark.per100g) {
            return food;
        }

        const ref = benchmark.per100g;
        const expectedKcal = Math.round((ref.calories * estimatedGrams) / 100);
        const kcalDiff = Math.abs(food.calories - expectedKcal);
        const varianceRatio = food.calories > 0 ? kcalDiff / food.calories : 1;

        // If variance > 15% or physical density failed, calibrate to benchmark
        if (varianceRatio > 0.15 || food.calories / estimatedGrams > 9.0) {
            const calibratedKcal = expectedKcal;
            const calibratedProtein = parseFloat(((ref.protein * estimatedGrams) / 100).toFixed(1));
            const calibratedCarbs = parseFloat(((ref.carbs * estimatedGrams) / 100).toFixed(1));
            const calibratedFat = parseFloat(((ref.fat * estimatedGrams) / 100).toFixed(1));
            const calibratedFiber = parseFloat(((ref.fiber * estimatedGrams) / 100).toFixed(1));

            newLogs.push(
                `Calibrated "${food.name}": Adjusted from ${food.calories} kcal to ${calibratedKcal} kcal based on ${benchmark.source} (${ref.calories} kcal/100g, ${estimatedGrams}g portion).`
            );

            return {
                ...food,
                portion: food.portion.includes('g') ? food.portion : `${food.portion} (${estimatedGrams}g)`,
                calories: calibratedKcal,
                protein: calibratedProtein,
                carbs: calibratedCarbs,
                fat: calibratedFat,
                fiber: calibratedFiber,
                isCalibrated: true,
                clinicalBenchmark: {
                    source: benchmark.source,
                    name: benchmark.benchmarkName,
                    similarity: benchmark.similarity,
                },
            };
        }

        return {
            ...food,
            clinicalBenchmark: {
                source: benchmark.source,
                name: benchmark.benchmarkName,
                similarity: benchmark.similarity,
            },
        };
    });

    // Recompute meal totals from calibrated foods
    const totalCalories = Math.round(calibratedFoods.reduce((acc, f) => acc + (f.calories || 0), 0));
    const totalProtein = parseFloat(calibratedFoods.reduce((acc, f) => acc + (f.protein || 0), 0).toFixed(1));
    const totalCarbs = parseFloat(calibratedFoods.reduce((acc, f) => acc + (f.carbs || 0), 0).toFixed(1));
    const totalFat = parseFloat(calibratedFoods.reduce((acc, f) => acc + (f.fat || 0), 0).toFixed(1));
    const totalFiber = parseFloat(calibratedFoods.reduce((acc, f) => acc + (f.fiber || 0), 0).toFixed(1));

    return {
        candidateMeal: {
            ...candidateMeal,
            foods: calibratedFoods,
            totalCalories,
            totalProtein,
            totalCarbs,
            totalFat,
            totalFiber,
        },
        iterationCount: iterationCount + 1,
        calibrationLogs: newLogs,
    };
}
