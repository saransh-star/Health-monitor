import { query } from '../db.js';

/**
 * Retrieves the user's clinical blood biomarkers & metabolic baseline
 * @param {string} userId
 * @returns {Promise<Object|null>}
 */
export async function getUserBiometrics(userId) {
    if (!userId) return null;
    const sql = `
        SELECT 
            user_id,
            hba1c::float as hba1c,
            fasting_glucose_mg_dl::float as fasting_glucose,
            ldl_cholesterol_mg_dl::float as ldl_cholesterol,
            blood_pressure_systolic,
            blood_pressure_diastolic,
            activity_level,
            updated_at
        FROM user_biometric_profiles
        WHERE user_id = $1
        LIMIT 1;
    `;
    const rows = await query(sql, [userId]);
    return rows[0] || null;
}

/**
 * Creates or updates user clinical blood biomarkers
 * @param {string} userId
 * @param {Object} data
 */
export async function upsertUserBiometrics(userId, data = {}) {
    if (!userId) throw new Error('User ID required');

    const sql = `
        INSERT INTO user_biometric_profiles (
            user_id,
            hba1c,
            fasting_glucose_mg_dl,
            ldl_cholesterol_mg_dl,
            blood_pressure_systolic,
            blood_pressure_diastolic,
            activity_level,
            updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            hba1c = EXCLUDED.hba1c,
            fasting_glucose_mg_dl = EXCLUDED.fasting_glucose_mg_dl,
            ldl_cholesterol_mg_dl = EXCLUDED.ldl_cholesterol_mg_dl,
            blood_pressure_systolic = EXCLUDED.blood_pressure_systolic,
            blood_pressure_diastolic = EXCLUDED.blood_pressure_diastolic,
            activity_level = EXCLUDED.activity_level,
            updated_at = NOW()
        RETURNING *;
    `;

    const values = [
        userId,
        data.hba1c ? parseFloat(data.hba1c) : null,
        data.fasting_glucose ? parseFloat(data.fasting_glucose) : null,
        data.ldl_cholesterol ? parseFloat(data.ldl_cholesterol) : null,
        data.blood_pressure_systolic ? parseInt(data.blood_pressure_systolic, 10) : null,
        data.blood_pressure_diastolic ? parseInt(data.blood_pressure_diastolic, 10) : null,
        data.activity_level || 'moderate',
    ];

    const rows = await query(sql, values);
    return rows[0];
}

/**
 * Fetches wearable daily energy expenditure for a specific date
 * @param {string} userId
 * @param {string} date - 'YYYY-MM-DD'
 */
export async function getDailyBiometrics(userId, date) {
    if (!userId || !date) return null;
    const sql = `
        SELECT 
            user_id,
            date::text,
            active_calories_burned,
            step_count,
            sleep_hours::float as sleep_hours,
            resting_heart_rate,
            source,
            created_at
        FROM daily_biometrics
        WHERE user_id = $1 AND date = $2::date
        LIMIT 1;
    `;
    const rows = await query(sql, [userId, date]);
    return rows[0] || null;
}

/**
 * Upserts wearable activity telemetry (steps, active burn)
 * @param {string} userId
 * @param {string} date - 'YYYY-MM-DD'
 * @param {Object} data
 */
export async function upsertDailyBiometrics(userId, date, data = {}) {
    if (!userId || !date) throw new Error('User ID and date required');

    const sql = `
        INSERT INTO daily_biometrics (
            user_id,
            date,
            active_calories_burned,
            step_count,
            sleep_hours,
            resting_heart_rate,
            source,
            created_at
        ) VALUES ($1, $2::date, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (user_id, date) DO UPDATE SET
            active_calories_burned = EXCLUDED.active_calories_burned,
            step_count = EXCLUDED.step_count,
            sleep_hours = EXCLUDED.sleep_hours,
            resting_heart_rate = EXCLUDED.resting_heart_rate,
            source = EXCLUDED.source
        RETURNING *;
    `;

    const values = [
        userId,
        date,
        data.active_calories_burned ? parseInt(data.active_calories_burned, 10) : 0,
        data.step_count ? parseInt(data.step_count, 10) : 0,
        data.sleep_hours ? parseFloat(data.sleep_hours) : null,
        data.resting_heart_rate ? parseInt(data.resting_heart_rate, 10) : null,
        data.source || 'manual',
    ];

    const rows = await query(sql, values);
    return rows[0];
}

/**
 * Fetches recent biometric history
 * @param {string} userId
 * @param {number} days
 */
export async function getRecentBiometrics(userId, days = 7) {
    if (!userId) return [];
    const sql = `
        SELECT 
            date::text,
            active_calories_burned,
            step_count,
            sleep_hours::float as sleep_hours,
            resting_heart_rate,
            source
        FROM daily_biometrics
        WHERE user_id = $1 AND date >= CURRENT_DATE - ($2 || ' days')::interval
        ORDER BY date DESC;
    `;
    return await query(sql, [userId, days]);
}
