'use server';

import { auth } from '@clerk/nextjs/server';
import { sql, query, initDb } from './lib/db';
import { getEmbedding, formatVectorForPg } from './lib/ai/embeddings';
import { getLocalDateString } from './lib/dateUtils';

export { initDb };

const DEFAULT_PREFERENCES = {
    proteinTarget: 135,
    carbsTarget: 180,
    fatTarget: 50,
    fiberTarget: 30,
    hydrationTarget: 2500,
    dietaryPrefs: ['Indian Vegetarian'],
    mealReminders: true,
    hydrationReminders: true,
    goalProgressAlerts: true,
};

function getDefaultProfile() {
    return {
        name: 'Saransh',
        dailyCalorieTarget: 1800,
        currentWeight: 75,
        goalWeight: 70,
        height: 175,
        activityLevel: 'moderate',
        unit: 'kg',
        preferences: { ...DEFAULT_PREFERENCES },
    };
}

// ---------- Combined Fast Dashboard Bundle (1 roundtrip, 1 auth check) ----------
export async function getDashboardBundle(timezoneOffset = 0, targetDate = null) {
    const todayStr = getLocalDateString(new Date(), timezoneOffset);
    const effectiveDateStr = targetDate || todayStr;

    const { userId } = await auth();

    // Signed-out fallback (client uses guestStore for live localStorage CRUD)
    if (!userId) {
        return {
            profile: getDefaultProfile(),
            stats: {
                streak: 0,
                dailyMacros: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
                recentMeals: [],
                dateStr: effectiveDateStr,
            },
            weeklyStats: [],
            isGuest: true,
        };
    }

    try {
        const [profileRows, mealRows] = await Promise.all([
            sql`SELECT * FROM profiles WHERE user_id = ${userId}`,
            sql`
                SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
                FROM meals 
                WHERE user_id = ${userId} 
                AND timestamp >= NOW() - INTERVAL '35 days'
                ORDER BY timestamp DESC
            `,
        ]);

        const r = profileRows[0] || {};
        const profile = {
            name: r.name || 'Saransh',
            dailyCalorieTarget: r.daily_calorie_target || 1800,
            currentWeight: r.current_weight || 75,
            goalWeight: r.goal_weight || 70,
            height: r.height || 175,
            activityLevel: r.activity_level || 'moderate',
            unit: r.unit || 'kg',
            preferences: {
                ...DEFAULT_PREFERENCES,
                ...(r.preferences || {}),
            },
        };

        const getLocalMealDate = (timestamp) => {
            if (!timestamp) return null;
            return getLocalDateString(timestamp, timezoneOffset);
        };

        const meals = mealRows.map((row) => ({
            id: row.id,
            timestamp: row.utc_time ? row.utc_time.toISOString() : null,
            ...row.data,
        }));

        const targetDayMeals = meals.filter((m) => getLocalMealDate(m.timestamp) === effectiveDateStr);

        const dailyMacros = {
            calories: targetDayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0),
            protein: targetDayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0),
            carbs: targetDayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0),
            fat: targetDayMeals.reduce((s, m) => s + (m.totalFat || 0), 0),
            fiber: targetDayMeals.reduce((s, m) => s + (m.totalFiber || 0), 0),
        };

        let streak = 0;
        for (let i = 0; i <= 35; i++) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = getLocalDateString(d, timezoneOffset);

            const hasMeal = meals.some((m) => getLocalMealDate(m.timestamp) === dateStr);
            if (hasMeal) {
                streak++;
            } else if (i > 0) {
                break;
            }
        }

        const statsMap = {};
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = getLocalDateString(d, timezoneOffset);
            const shifted = new Date(d.getTime() - timezoneOffset * 60000);
            statsMap[dateStr] = {
                dateStr: shifted.toLocaleDateString('en-US', { weekday: 'short' }),
                fullDate: dateStr,
                calories: 0,
                protein: 0,
                carbs: 0,
                fat: 0,
                fiber: 0,
            };
        }

        meals.forEach((m) => {
            if (!m.timestamp) return;
            const dateStr = getLocalMealDate(m.timestamp);
            if (statsMap[dateStr]) {
                statsMap[dateStr].calories += m.totalCalories || 0;
                statsMap[dateStr].protein += m.totalProtein || 0;
                statsMap[dateStr].carbs += m.totalCarbs || 0;
                statsMap[dateStr].fat += m.totalFat || 0;
                statsMap[dateStr].fiber += m.totalFiber || 0;
            }
        });

        return {
            profile,
            stats: {
                streak,
                dailyMacros,
                recentMeals: targetDayMeals,
                dateStr: effectiveDateStr,
            },
            weeklyStats: Object.values(statsMap),
        };
    } catch (e) {
        if (e.message && e.message.includes('relation "profiles" does not exist')) {
            await initDb();
        }
        console.error('getDashboardBundle Error:', e);
        return {
            profile: getDefaultProfile(),
            stats: {
                streak: 0,
                dailyMacros: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
                recentMeals: [],
                dateStr: effectiveDateStr,
            },
            weeklyStats: [],
        };
    }
}

// ---------- Profile ----------
export async function getProfile() {
    const { userId } = await auth();
    if (!userId) {
        return getDefaultProfile();
    }

    try {
        const rows = await sql`SELECT * FROM profiles WHERE user_id = ${userId}`;
        if (rows.length === 0) {
            return getDefaultProfile();
        }
        const r = rows[0];
        return {
            name: r.name || 'Saransh',
            dailyCalorieTarget: r.daily_calorie_target || 1800,
            currentWeight: r.current_weight || 75,
            goalWeight: r.goal_weight || 70,
            height: r.height || 175,
            activityLevel: r.activity_level || 'moderate',
            unit: r.unit || 'kg',
            preferences: {
                ...DEFAULT_PREFERENCES,
                ...(r.preferences || {}),
            },
        };
    } catch (e) {
        if (e.message && e.message.includes('relation "profiles" does not exist')) {
            await initDb();
        } else {
            console.error('getProfile Error:', e);
        }
        return getDefaultProfile();
    }
}

export async function saveProfile(profile) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        const prefsJson = JSON.stringify({
            ...DEFAULT_PREFERENCES,
            ...(profile.preferences || {}),
        });

        await sql`
            INSERT INTO profiles (user_id, name, daily_calorie_target, current_weight, goal_weight, height, activity_level, unit, preferences)
            VALUES (
                ${userId}, ${profile.name || ''}, ${profile.dailyCalorieTarget || 1800}, 
                ${profile.currentWeight || 0}, ${profile.goalWeight || 0}, ${profile.height || 0}, 
                ${profile.activityLevel || 'moderate'}, ${profile.unit || 'kg'}, ${prefsJson}::jsonb
            )
            ON CONFLICT (user_id) DO UPDATE SET
                name = EXCLUDED.name,
                daily_calorie_target = EXCLUDED.daily_calorie_target,
                current_weight = EXCLUDED.current_weight,
                goal_weight = EXCLUDED.goal_weight,
                height = EXCLUDED.height,
                activity_level = EXCLUDED.activity_level,
                unit = EXCLUDED.unit,
                preferences = COALESCE(profiles.preferences, '{}'::jsonb) || EXCLUDED.preferences;
        `;
        return { success: true };
    } catch (e) {
        if (e.message && e.message.includes('column "preferences"')) {
            await initDb();
            return saveProfile(profile);
        }
        console.error('saveProfile Error:', e);
        return { success: false, error: e.message };
    }
}

// ---------- Meals ----------
export async function getAllMeals(limit = 100) {
    const { userId } = await auth();
    if (!userId) {
        return [];
    }

    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 200);

    try {
        const rows = await sql`
            SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
            FROM meals 
            WHERE user_id = ${userId} 
            ORDER BY timestamp DESC
            LIMIT ${safeLimit}
        `;
        return rows.map((r) => ({
            id: r.id,
            timestamp: r.utc_time ? r.utc_time.toISOString() : null,
            ...r.data,
        }));
    } catch (e) {
        console.error('getAllMeals Error:', e);
        return [];
    }
}

export async function saveMeal(meal, clientTimestamp) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        const timestamp = clientTimestamp || new Date().toISOString();
        const rows = await sql`
            INSERT INTO meals (user_id, data, timestamp)
            VALUES (${userId}, ${JSON.stringify(meal)}, ${timestamp})
            RETURNING id
        `;
        const mealId = rows[0].id;

        // Synchronous deterministic local embedding (0ms, no external API)
        try {
            const foodNames = meal.foods?.map((f) => f.name).filter(Boolean).join(', ') || 'meal';
            const summaryText = `${foodNames}. Calories: ${meal.totalCalories || 0} kcal, Protein: ${meal.totalProtein || 0}g, Carbs: ${meal.totalCarbs || 0}g, Fat: ${meal.totalFat || 0}g.`;
            const embeddingVector = await getEmbedding(summaryText);
            const pgVectorStr = formatVectorForPg(embeddingVector);

            await query(
                `INSERT INTO user_meal_embeddings (meal_id, user_id, summary_text, embedding, timestamp)
                 VALUES ($1, $2, $3, $4::vector, $5)
                 ON CONFLICT (meal_id) DO UPDATE SET summary_text = $3, embedding = $4::vector;`,
                [mealId, userId, summaryText, pgVectorStr, timestamp]
            );
        } catch (embedErr) {
            console.warn('Meal embedding warning:', embedErr.message);
        }

        return { success: true, id: mealId, timestamp };
    } catch (e) {
        console.error('saveMeal Error:', e);
        return { success: false, error: e.message };
    }
}

export async function deleteMeal(id) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        await sql`DELETE FROM user_meal_embeddings WHERE meal_id = ${id} AND user_id = ${userId}`;
        await sql`DELETE FROM meals WHERE id = ${id} AND user_id = ${userId}`;
        return { success: true };
    } catch (e) {
        console.error('deleteMeal Error:', e);
        return { success: false, error: e.message };
    }
}

// ---------- Deterministic Macro & Keyword Food Diary Search ----------
export async function searchMealsSemantically(queryText, limit = 20) {
    const { userId } = await auth();
    if (!userId) return [];

    if (!queryText || !queryText.trim()) {
        return getAllMeals(limit);
    }

    const q = queryText.trim().toLowerCase();

    try {
        // Check macro intent filters first
        if (q.includes('high protein') || q.includes('protein')) {
            const rows = await sql`
                SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
                FROM meals
                WHERE user_id = ${userId}
                  AND (COALESCE((data->>'totalProtein')::float, 0) >= 20 OR data::text ILIKE ${'%' + q + '%'})
                ORDER BY COALESCE((data->>'totalProtein')::float, 0) DESC, timestamp DESC
                LIMIT ${limit}
            `;
            if (rows.length > 0) {
                return rows.map((r) => ({ id: r.id, ...r.data, timestamp: r.utc_time ? r.utc_time.toISOString() : null }));
            }
        }

        if (q.includes('low carb') || q.includes('keto')) {
            const rows = await sql`
                SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
                FROM meals
                WHERE user_id = ${userId}
                  AND COALESCE((data->>'totalCarbs')::float, 999) <= 25
                ORDER BY timestamp DESC
                LIMIT ${limit}
            `;
            if (rows.length > 0) {
                return rows.map((r) => ({ id: r.id, ...r.data, timestamp: r.utc_time ? r.utc_time.toISOString() : null }));
            }
        }

        if (q.includes('high fiber') || q.includes('fiber')) {
            const rows = await sql`
                SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
                FROM meals
                WHERE user_id = ${userId}
                  AND COALESCE((data->>'totalFiber')::float, 0) >= 6
                ORDER BY COALESCE((data->>'totalFiber')::float, 0) DESC
                LIMIT ${limit}
            `;
            if (rows.length > 0) {
                return rows.map((r) => ({ id: r.id, ...r.data, timestamp: r.utc_time ? r.utc_time.toISOString() : null }));
            }
        }

        if (q.includes('low calorie') || q.includes('light')) {
            const rows = await sql`
                SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
                FROM meals
                WHERE user_id = ${userId}
                  AND COALESCE((data->>'totalCalories')::float, 9999) <= 400
                ORDER BY COALESCE((data->>'totalCalories')::float, 0) ASC
                LIMIT ${limit}
            `;
            if (rows.length > 0) {
                return rows.map((r) => ({ id: r.id, ...r.data, timestamp: r.utc_time ? r.utc_time.toISOString() : null }));
            }
        }

        // Case-insensitive text match
        const textMatches = await sql`
            SELECT id, data, timestamp AT TIME ZONE 'UTC' as utc_time
            FROM meals
            WHERE user_id = ${userId}
              AND data::text ILIKE ${'%' + q + '%'}
            ORDER BY timestamp DESC
            LIMIT ${limit}
        `;
        if (textMatches.length > 0) {
            return textMatches.map((r) => ({
                id: r.id,
                ...r.data,
                timestamp: r.utc_time ? r.utc_time.toISOString() : null,
            }));
        }

        // Fallback to local vector similarity over user_meal_embeddings
        const queryVector = await getEmbedding(q);
        const pgVectorStr = formatVectorForPg(queryVector);
        const rows = await query(
            `SELECT m.id, m.data, m.timestamp AT TIME ZONE 'UTC' as utc_time,
                    ROUND((1 - (ume.embedding <=> $2::vector))::numeric, 3) as similarity
             FROM meals m
             JOIN user_meal_embeddings ume ON m.id = ume.meal_id
             WHERE m.user_id = $1
               AND (1 - (ume.embedding <=> $2::vector)) >= 0.30
             ORDER BY ume.embedding <=> $2::vector ASC
             LIMIT $3`,
            [userId, pgVectorStr, limit]
        );

        return (rows || []).map((r) => ({
            id: r.id,
            ...r.data,
            timestamp: r.utc_time ? r.utc_time.toISOString() : null,
            similarity: Number(r.similarity),
        }));
    } catch (e) {
        console.error('searchMealsSemantically Error:', e);
        return [];
    }
}

// ---------- Weight ----------
export async function getWeightHistory() {
    const { userId } = await auth();
    if (!userId) return [];

    try {
        const rows = await sql`
            SELECT id, weight, date AT TIME ZONE 'UTC' as date 
            FROM weights 
            WHERE user_id = ${userId} 
            ORDER BY date ASC
            LIMIT 100
        `;
        return rows.map((r) => ({
            id: r.id,
            weight: r.weight,
            date: r.date ? r.date.toISOString().split('T')[0] : null,
        }));
    } catch (e) {
        console.error('getWeightHistory Error:', e);
        return [];
    }
}

export async function saveWeight(entry) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        const dateToSave = entry.date || getLocalDateString(new Date(), entry.timezoneOffset ?? 0);

        const rows = await sql`
            INSERT INTO weights (user_id, weight, date)
            VALUES (${userId}, ${entry.weight}, ${dateToSave})
            RETURNING id
        `;
        return { success: true, id: rows[0].id, date: dateToSave };
    } catch (e) {
        console.error('saveWeight Error:', e);
        return { success: false, error: e.message };
    }
}

export async function deleteWeight(id) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        await sql`DELETE FROM weights WHERE id = ${id} AND user_id = ${userId}`;
        return { success: true };
    } catch (e) {
        console.error('deleteWeight Error:', e);
        return { success: false, error: e.message };
    }
}

export async function getDashboardStats(timezoneOffset = 0, targetDate = null) {
    const bundle = await getDashboardBundle(timezoneOffset, targetDate);
    return bundle.stats;
}

// ---------- Analytics ----------
export async function getWeeklyStats(timezoneOffset = 0, days = 7) {
    const { userId } = await auth();
    const safeDays = Math.min(Math.max(parseInt(days, 10) || 7, 7), 90);

    if (!userId) {
        return [];
    }

    try {
        const rows = await sql`
            SELECT data, timestamp AT TIME ZONE 'UTC' as utc_time
            FROM meals 
            WHERE user_id = ${userId} 
            AND timestamp >= NOW() - (${safeDays} || ' days')::INTERVAL
            ORDER BY timestamp ASC
        `;

        const statsMap = {};
        for (let i = safeDays - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = getLocalDateString(d, timezoneOffset);
            const shifted = new Date(d.getTime() - timezoneOffset * 60000);
            const shortDateStr = safeDays <= 14
                ? shifted.toLocaleDateString('en-US', { weekday: 'short' })
                : shifted.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });

            statsMap[dateStr] = {
                dateStr: shortDateStr,
                fullDate: dateStr,
                calories: 0,
                protein: 0,
                carbs: 0,
                fat: 0,
                fiber: 0,
            };
        }

        rows.forEach((r) => {
            if (!r.utc_time) return;
            const dateStr = getLocalDateString(r.utc_time, timezoneOffset);

            if (statsMap[dateStr]) {
                statsMap[dateStr].calories += r.data.totalCalories || 0;
                statsMap[dateStr].protein += r.data.totalProtein || 0;
                statsMap[dateStr].carbs += r.data.totalCarbs || 0;
                statsMap[dateStr].fat += r.data.totalFat || 0;
                statsMap[dateStr].fiber += r.data.totalFiber || 0;
            }
        });

        return Object.values(statsMap);
    } catch (e) {
        console.error('getWeeklyStats Error:', e);
        return [];
    }
}

// ---------- Clinical Biometrics & Wearable Telemetry (Strict userId isolation) ----------
const EMPTY_BIOMETRICS = {
    hba1c: '',
    fasting_glucose: '',
    ldl_cholesterol: '',
    blood_pressure_systolic: '',
    blood_pressure_diastolic: '',
    activity_level: 'moderate',
};

const EMPTY_ACTIVITY = {
    active_calories_burned: 0,
    step_count: 0,
    sleep_hours: 7.5,
    resting_heart_rate: 68,
};

export async function getUserBiometricProfile() {
    const { userId } = await auth();
    if (!userId) return { ...EMPTY_BIOMETRICS };

    try {
        const { getUserBiometrics } = await import('./lib/db/biometricDb.js');
        const data = await getUserBiometrics(userId);
        return data || { ...EMPTY_BIOMETRICS };
    } catch (e) {
        console.error('getUserBiometricProfile Error:', e);
        return { ...EMPTY_BIOMETRICS };
    }
}

export async function saveUserBiometricProfile(biometrics) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    try {
        const { upsertUserBiometrics } = await import('./lib/db/biometricDb.js');
        await upsertUserBiometrics(userId, biometrics);
        return { success: true };
    } catch (e) {
        console.error('saveUserBiometricProfile Error:', e);
        return { success: false, error: e.message };
    }
}

export async function getTodayActivityBiometrics(timezoneOffset = 0) {
    const { userId } = await auth();
    if (!userId) return { ...EMPTY_ACTIVITY };

    const todayStr = getLocalDateString(new Date(), timezoneOffset);
    try {
        const { getDailyBiometrics } = await import('./lib/db/biometricDb.js');
        const data = await getDailyBiometrics(userId, todayStr);
        return data || { ...EMPTY_ACTIVITY };
    } catch (e) {
        console.error('getTodayActivityBiometrics Error:', e);
        return { ...EMPTY_ACTIVITY };
    }
}

export async function saveTodayActivityBiometrics(activityData, timezoneOffset = 0) {
    const { userId } = await auth();
    if (!userId) return { success: true, localOnly: true };

    const todayStr = getLocalDateString(new Date(), timezoneOffset);
    try {
        const { upsertDailyBiometrics } = await import('./lib/db/biometricDb.js');
        await upsertDailyBiometrics(userId, todayStr, activityData);
        return { success: true };
    } catch (e) {
        console.error('saveTodayActivityBiometrics Error:', e);
        return { success: false, error: e.message };
    }
}
