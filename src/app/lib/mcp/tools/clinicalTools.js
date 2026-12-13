import { query } from '../../db.js';
import { getUserBiometrics } from '../biometricClient.js';
import { runNutritionPipeline } from '../../ai/graph/workflow.js';
import { getEmbedding, formatVectorForPg } from '../../ai/embeddings.js';

export const clinicalToolsDefinitions = [
    {
        name: 'get_clinical_risk_audit',
        description: 'Correlates patient clinical blood biomarkers (HbA1c, fasting glucose, LDL, blood pressure) against logged dietary intake to produce a metabolic risk audit.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Number of past days of nutrition to evaluate (default: 7).',
                },
                userId: {
                    type: 'string',
                    description: 'Patient/user identifier.',
                },
            },
            required: [],
        },
    },
    {
        name: 'log_meal_from_external',
        description: 'Enables external clinical agents, medical bots, or desktop assistants to log meals into NutriSnap with automated IFCT RAG grounding and Atwater verification.',
        inputSchema: {
            type: 'object',
            properties: {
                mealDescription: {
                    type: 'string',
                    description: 'Natural language description of the meal (e.g., "2 parathas with curd and 1 cup chai").',
                },
                userId: {
                    type: 'string',
                    description: 'User ID identifier. If omitted, uses primary user.',
                },
            },
            required: ['mealDescription'],
        },
    },
];

/**
 * Tool Handler: get_clinical_risk_audit
 */
export async function handleGetClinicalRiskAudit(args = {}) {
    const days = Math.min(Math.max(parseInt(args.days, 10) || 7, 1), 30);
    const userId = args.userId;
    if (!userId) {
        throw new Error('userId is required for clinical risk audit');
    }

    // 1. Fetch user clinical biomarkers
    const biometrics = await getUserBiometrics(userId);

    // 2. Fetch logged meals over the evaluation window scoped strictly to userId
    const sql = `
        SELECT data, timestamp
        FROM meals
        WHERE user_id = $1
          AND timestamp >= CURRENT_DATE - ($2 || ' days')::interval
        ORDER BY timestamp DESC;
    `;
    const rows = await query(sql, [userId, days]);

    let totalCalories = 0;
    let totalFat = 0;
    let totalCarbs = 0;
    let mealCount = rows.length;
    const highGlycemicItems = [];
    const saturatedFatWatchlist = [];

    rows.forEach((row) => {
        const d = row.data || {};
        totalCalories += Number(d.totalCalories || d.calories) || 0;
        totalFat += Number(d.totalFat || d.fat) || 0;
        totalCarbs += Number(d.totalCarbs || d.carbs) || 0;

        const foods = d.foods || [];
        foods.forEach((f) => {
            const lowerName = (f.name || '').toLowerCase();
            // Glycemic watch
            if (lowerName.includes('naan') || lowerName.includes('rice') || lowerName.includes('sugar') || lowerName.includes('sweet') || lowerName.includes('halwa')) {
                highGlycemicItems.push(f.name);
            }
            // Saturated fat watch
            if (lowerName.includes('butter') || lowerName.includes('ghee') || lowerName.includes('paratha') || lowerName.includes('paneer') || lowerName.includes('poori')) {
                saturatedFatWatchlist.push(f.name);
            }
        });
    });

    const avgDailyCalories = mealCount > 0 ? Math.round(totalCalories / Math.min(days, Math.max(1, rows.length / 3))) : 0;
    const avgDailyFat = mealCount > 0 ? Math.round(totalFat / Math.min(days, Math.max(1, rows.length / 3))) : 0;

    // 3. Evaluate Clinical Risk Dimensions
    const riskDimensions = [];

    // Dimension A: Glycemic & Insulin Resistance Risk
    const hba1c = biometrics?.hba1c;
    const fastingGlucose = biometrics?.fasting_glucose;
    if (hba1c || fastingGlucose) {
        let glycemicRiskLevel = 'Low';
        let recommendation = 'Blood glucose markers are optimal. Maintain whole grain and high-fiber intake.';

        if ((hba1c && hba1c >= 6.5) || (fastingGlucose && fastingGlucose >= 126)) {
            glycemicRiskLevel = 'High (Diabetic Range)';
            recommendation = 'Restrict refined grains, maida, and white rice. Anchor carbohydrates to low-GI millets (Ragi, Bajra) and increase pulse fiber (IFCT guidelines).';
        } else if ((hba1c && hba1c >= 5.7) || (fastingGlucose && fastingGlucose >= 100)) {
            glycemicRiskLevel = 'Moderate (Prediabetes Range)';
            recommendation = 'Moderate meal glycemic loads. Avoid eating carbohydrates in isolation; pair with protein (dal, paneer) and raw salad to blunt glucose curves.';
        }

        riskDimensions.push({
            dimension: 'Glycemic & Insulin Control',
            biomarkerStatus: `HbA1c: ${hba1c ? `${hba1c}%` : 'N/A'}, Fasting Glucose: ${fastingGlucose ? `${fastingGlucose} mg/dL` : 'N/A'}`,
            riskLevel: glycemicRiskLevel,
            clinicalRecommendation: recommendation,
            flaggedItemsInDiet: highGlycemicItems.slice(0, 5),
        });
    }

    // Dimension B: Atherogenic & Cardiovascular Lipid Risk
    const ldl = biometrics?.ldl_cholesterol;
    if (ldl) {
        let lipidRiskLevel = 'Low';
        let recommendation = 'LDL cholesterol is within normal baseline (< 100 mg/dL). Continue healthy fat balance.';

        if (ldl >= 160) {
            lipidRiskLevel = 'High (Hypercholesterolemia)';
            recommendation = 'Strictly limit visible cooking fats to < 15-20g/day. Replace butter and hydrogenated fats with cold-pressed mustard oil or olive oil.';
        } else if (ldl >= 130) {
            lipidRiskLevel = 'Moderate (Borderline Elevated)';
            recommendation = 'Reduce frequency of deep-fried preparations (Poori, Pakoras) and heavy ghee gravies. Favor steamed or roasted alternatives.';
        }

        riskDimensions.push({
            dimension: 'Cardiovascular Lipid Risk',
            biomarkerStatus: `LDL Cholesterol: ${ldl} mg/dL (Target: < 100 mg/dL)`,
            riskLevel: lipidRiskLevel,
            clinicalRecommendation: recommendation,
            flaggedItemsInDiet: saturatedFatWatchlist.slice(0, 5),
        });
    }

    // Dimension C: Blood Pressure & Sodium Adherence
    const sbp = biometrics?.blood_pressure_systolic;
    const dbp = biometrics?.blood_pressure_diastolic;
    if (sbp || dbp) {
        let bpRiskLevel = 'Normal';
        let recommendation = 'Blood pressure is within standard range (< 120/80 mmHg).';

        if ((sbp && sbp >= 140) || (dbp && dbp >= 90)) {
            bpRiskLevel = 'Stage 2 Hypertension';
            recommendation = 'Strict sodium restriction (< 1,500 mg/day). Avoid papads, pickles, canned chutneys, and packaged seasonings.';
        } else if ((sbp && sbp >= 130) || (dbp && dbp >= 80)) {
            bpRiskLevel = 'Stage 1 Hypertension';
            recommendation = 'Moderate dietary sodium (< 2,000 mg/day). Increase dietary potassium through fresh spinach, coconut water, and lentils.';
        }

        riskDimensions.push({
            dimension: 'Hypertension & Sodium Sensitivity',
            biomarkerStatus: `Blood Pressure: ${sbp || 120}/${dbp || 80} mmHg`,
            riskLevel: bpRiskLevel,
            clinicalRecommendation: recommendation,
        });
    }

    return {
        auditPeriodDays: days,
        mealsEvaluated: mealCount,
        patientBiomarkersFound: Boolean(biometrics),
        dietarySummary: {
            averageDailyCalories: avgDailyCalories,
            averageDailyFatGrams: avgDailyFat,
        },
        riskDimensions,
        overallClinicalScore: riskDimensions.some((r) => r.riskLevel.includes('High')) ? 'High Risk — Clinical Review Suggested' : 'Moderate / Healthy Adherence',
    };
}

/**
 * Tool Handler: log_meal_from_external
 */
export async function handleLogMealFromExternal(args = {}) {
    const { mealDescription, userId } = args;

    if (!userId) {
        throw new Error('userId is required');
    }
    if (!mealDescription) {
        throw new Error('mealDescription is required');
    }

    // 1. Run through LangGraph clinical verification pipeline
    const verifiedNutrition = await runNutritionPipeline(mealDescription, 'text', userId);

    // 2. Persist to meals table
    const sql = `
        INSERT INTO meals (user_id, data, timestamp)
        VALUES ($1, $2::jsonb, NOW())
        RETURNING id, data, timestamp;
    `;
    const rows = await query(sql, [userId, JSON.stringify(verifiedNutrition)]);
    const savedMeal = rows[0];

    // 3. Generate embedding and insert into user_meal_embeddings for semantic search
    try {
        const foodNames = (verifiedNutrition.foods || []).map((f) => f.name).join(', ');
        const summaryText = `${foodNames}. Calories: ${verifiedNutrition.totalCalories} kcal. Protein: ${verifiedNutrition.totalProtein}g. Carbs: ${verifiedNutrition.totalCarbs}g. Fat: ${verifiedNutrition.totalFat}g.`;
        const embedding = await getEmbedding(summaryText);
        const pgVectorStr = formatVectorForPg(embedding);

        await query(
            `INSERT INTO user_meal_embeddings (meal_id, user_id, summary_text, embedding, timestamp)
             VALUES ($1, $2, $3, $4::vector, NOW())
             ON CONFLICT (meal_id) DO NOTHING;`,
            [savedMeal.id, userId, summaryText, pgVectorStr]
        );
    } catch (embErr) {
        console.warn('External meal embedding warning:', embErr.message);
    }

    return {
        success: true,
        mealId: savedMeal.id,
        loggedAt: savedMeal.timestamp,
        verifiedNutrition,
    };
}
