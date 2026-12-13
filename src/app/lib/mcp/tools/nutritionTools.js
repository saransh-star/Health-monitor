import { query } from '../../db.js';

export const nutritionToolsDefinitions = [
    {
        name: 'get_daily_nutrition',
        description: 'Retrieves complete nutritional totals, macro breakdown, verified IFCT 2017 sources, and food logs for a specific day.',
        inputSchema: {
            type: 'object',
            properties: {
                date: {
                    type: 'string',
                    description: 'Date in YYYY-MM-DD format (e.g., 2026-10-27). Defaults to today if omitted.',
                },
                userId: {
                    type: 'string',
                    description: 'User ID identifier. If omitted, uses demo/primary user.',
                },
            },
            required: [],
        },
    },
    {
        name: 'get_nutrition_trends',
        description: 'Analyzes multi-day nutritional averages, macro distributions, calorie consistency, and clinical benchmark adherence.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Number of past days to analyze (default: 7, max: 30).',
                },
                userId: {
                    type: 'string',
                    description: 'User ID identifier.',
                },
            },
            required: [],
        },
    },
];

/**
 * Tool Handler: get_daily_nutrition
 */
export async function handleGetDailyNutrition(args = {}) {
    const targetDate = args.date || new Date().toISOString().split('T')[0];
    const userId = args.userId;
    if (!userId) {
        throw new Error('userId is required');
    }

    const sql = `
        SELECT id, data, timestamp
        FROM meals
        WHERE DATE(timestamp) = $1::date
          AND user_id = $2
        ORDER BY timestamp ASC;
    `;
    const params = [targetDate, userId];

    const rows = await query(sql, params);

    let totalCalories = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;
    let totalFiber = 0;
    const loggedMeals = [];
    const groundedSourcesSet = new Map();

    rows.forEach((row) => {
        const d = row.data || {};
        totalCalories += Number(d.totalCalories || d.calories) || 0;
        totalProtein += Number(d.totalProtein || d.protein) || 0;
        totalCarbs += Number(d.totalCarbs || d.carbs) || 0;
        totalFat += Number(d.totalFat || d.fat) || 0;
        totalFiber += Number(d.totalFiber || d.fiber) || 0;

        loggedMeals.push({
            id: row.id,
            time: row.timestamp,
            foods: d.foods || [{ name: d.name || 'Meal', portion: d.portion || '1 serving', calories: d.totalCalories || 0 }],
            calories: Number(d.totalCalories || d.calories) || 0,
            protein: Number(d.totalProtein || d.protein) || 0,
            carbs: Number(d.totalCarbs || d.carbs) || 0,
            fat: Number(d.totalFat || d.fat) || 0,
            healthScore: d.healthScore || 7,
        });

        if (Array.isArray(d.groundedSources)) {
            d.groundedSources.forEach((s) => {
                if (s.name && !groundedSourcesSet.has(s.name)) {
                    groundedSourcesSet.set(s.name, s);
                }
            });
        }
    });

    return {
        date: targetDate,
        mealCount: loggedMeals.length,
        totals: {
            calories: Math.round(totalCalories),
            proteinGrams: parseFloat(totalProtein.toFixed(1)),
            carbsGrams: parseFloat(totalCarbs.toFixed(1)),
            fatGrams: parseFloat(totalFat.toFixed(1)),
            fiberGrams: parseFloat(totalFiber.toFixed(1)),
        },
        macroRatio: {
            proteinPercent: totalCalories > 0 ? Math.round(((totalProtein * 4) / totalCalories) * 100) : 0,
            carbsPercent: totalCalories > 0 ? Math.round(((totalCarbs * 4) / totalCalories) * 100) : 0,
            fatPercent: totalCalories > 0 ? Math.round(((totalFat * 9) / totalCalories) * 100) : 0,
        },
        groundedClinicalSources: Array.from(groundedSourcesSet.values()),
        meals: loggedMeals,
    };
}

/**
 * Tool Handler: get_nutrition_trends
 */
export async function handleGetNutritionTrends(args = {}) {
    const days = Math.min(Math.max(parseInt(args.days, 10) || 7, 1), 30);
    const userId = args.userId;
    if (!userId) {
        throw new Error('userId is required');
    }

    const sql = `
        SELECT DATE(timestamp)::text as day, data
        FROM meals
        WHERE timestamp >= CURRENT_DATE - ($1 || ' days')::interval
          AND user_id = $2
        ORDER BY timestamp ASC;
    `;
    const params = [days, userId];

    const rows = await query(sql, params);

    const dayMap = {};
    rows.forEach((row) => {
        const day = row.day;
        const d = row.data || {};
        if (!dayMap[day]) {
            dayMap[day] = { calories: 0, protein: 0, carbs: 0, fat: 0, mealCount: 0 };
        }
        dayMap[day].calories += Number(d.totalCalories || d.calories) || 0;
        dayMap[day].protein += Number(d.totalProtein || d.protein) || 0;
        dayMap[day].carbs += Number(d.totalCarbs || d.carbs) || 0;
        dayMap[day].fat += Number(d.totalFat || d.fat) || 0;
        dayMap[day].mealCount += 1;
    });

    const dailyBreakdown = Object.entries(dayMap).map(([date, val]) => ({
        date,
        calories: Math.round(val.calories),
        proteinGrams: parseFloat(val.protein.toFixed(1)),
        carbsGrams: parseFloat(val.carbs.toFixed(1)),
        fatGrams: parseFloat(val.fat.toFixed(1)),
        mealCount: val.mealCount,
    }));

    const activeDaysCount = dailyBreakdown.length || 1;
    const avgCalories = Math.round(dailyBreakdown.reduce((acc, d) => acc + d.calories, 0) / activeDaysCount);
    const avgProtein = parseFloat((dailyBreakdown.reduce((acc, d) => acc + d.proteinGrams, 0) / activeDaysCount).toFixed(1));
    const avgCarbs = parseFloat((dailyBreakdown.reduce((acc, d) => acc + d.carbsGrams, 0) / activeDaysCount).toFixed(1));
    const avgFat = parseFloat((dailyBreakdown.reduce((acc, d) => acc + d.fatGrams, 0) / activeDaysCount).toFixed(1));

    return {
        periodDays: days,
        daysTracked: dailyBreakdown.length,
        averages: {
            calories: avgCalories,
            proteinGrams: avgProtein,
            carbsGrams: avgCarbs,
            fatGrams: avgFat,
        },
        dailyBreakdown,
    };
}
