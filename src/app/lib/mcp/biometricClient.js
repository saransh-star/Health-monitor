import { getUserBiometrics as getDbBiometrics, getDailyBiometrics as getDbDailyBiometrics } from '../db/biometricDb.js';
import { getLocalDateString } from '../dateUtils.js';

/**
 * Retrieves the user's clinical blood biomarkers (HbA1c, glucose, lipids, BP)
 * @param {string} userId
 */
export async function getUserBiometrics(userId) {
    if (!userId) return null;
    try {
        return await getDbBiometrics(userId);
    } catch (err) {
        console.warn('Could not fetch user biometrics:', err.message);
        return null;
    }
}

/**
 * Retrieves today's active wearable energy expenditure (steps, burn)
 * @param {string} userId
 */
export async function getTodayBiometrics(userId) {
    if (!userId) return null;
    try {
        const todayStr = getLocalDateString(new Date());
        return await getDbDailyBiometrics(userId, todayStr);
    } catch (err) {
        console.warn('Could not fetch daily biometrics:', err.message);
        return null;
    }
}

/**
 * Builds a structured metabolic guidance string for LangGraph nodes
 * @param {string} userId
 * @returns {Promise<string>}
 */
export async function buildBiometricContextPrompt(userId) {
    if (!userId) return '';
    const [profile, daily] = await Promise.all([
        getUserBiometrics(userId),
        getTodayBiometrics(userId),
    ]);

    if (!profile && !daily) return '';

    const lines = [];

    if (daily && daily.active_calories_burned > 0) {
        lines.push(`- Active Wearable Energy Expenditure Today: ${daily.active_calories_burned} active kcal burned (${daily.step_count || 0} steps). Glycogen replenishing needs are elevated.`);
    }

    if (profile) {
        if (profile.hba1c && profile.hba1c >= 5.7) {
            lines.push(`- Glycemic Alert: Patient has elevated HbA1c (${profile.hba1c}%). Strictly recommend low-GI alternatives and flag rapid sugar spikes.`);
        }
        if (profile.ldl_cholesterol && profile.ldl_cholesterol >= 130) {
            lines.push(`- Cardiovascular Alert: Patient has elevated LDL (${profile.ldl_cholesterol} mg/dL). Flag high saturated fat preparations (excess ghee/butter/fried items).`);
        }
        if (profile.blood_pressure_systolic && profile.blood_pressure_systolic >= 130) {
            lines.push(`- Blood Pressure Alert: Patient has elevated blood pressure (${profile.blood_pressure_systolic}/${profile.blood_pressure_diastolic || 80} mmHg). Recommend sodium moderation.`);
        }
    }

    if (lines.length === 0) return '';

    return `\n\nPATIENT METABOLIC & BIOMETRIC CONTEXT:\n${lines.join('\n')}\nTailor weightLossTip and healthierAlternative to directly address these clinical factors.`;
}
