'use client';

import { getLocalDateString } from './dateUtils';

const KEYS = {
    MEALS: 'nutrisnap_guest_meals',
    PROFILE: 'nutrisnap_guest_profile',
    WEIGHTS: 'nutrisnap_guest_weights',
    BIOMETRICS: 'nutrisnap_guest_biometrics',
    ACTIVITY: 'nutrisnap_guest_activity',
};

const DEFAULT_PROFILE = {
    name: 'Saransh',
    dailyCalorieTarget: 1800,
    currentWeight: 75,
    goalWeight: 70,
    height: 175,
    activityLevel: 'moderate',
    unit: 'kg',
    preferences: {
        proteinTarget: 135,
        carbsTarget: 180,
        fatTarget: 50,
        fiberTarget: 30,
        hydrationTarget: 2500,
        dietaryPrefs: ['Indian Vegetarian'],
        mealReminders: true,
        hydrationReminders: true,
        goalProgressAlerts: true,
    },
};

const DEFAULT_BIOMETRICS = {
    hba1c: '',
    fasting_glucose: '',
    ldl_cholesterol: '',
    blood_pressure_systolic: '',
    blood_pressure_diastolic: '',
    activity_level: 'moderate',
};

const DEFAULT_ACTIVITY = {
    active_calories_burned: 0,
    step_count: 0,
    sleep_hours: 7.5,
    resting_heart_rate: 68,
};

function readJson(key, fallback) {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.warn('guestStore write failed:', e);
    }
}

export function getGuestMeals() {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(KEYS.MEALS);
        if (raw === null) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function addGuestMeal(meal, clientTimestamp = null) {
    const meals = getGuestMeals();
    const newMeal = {
        ...meal,
        id: meal.id || `guest-meal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: clientTimestamp || meal.timestamp || new Date().toISOString(),
    };
    const updated = [newMeal, ...meals].sort(
        (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
    writeJson(KEYS.MEALS, updated);
    return newMeal;
}

export function deleteGuestMeal(id) {
    const meals = getGuestMeals();
    const updated = meals.filter((m) => m.id !== id);
    writeJson(KEYS.MEALS, updated);
    return updated;
}

export function getGuestProfile() {
    const stored = readJson(KEYS.PROFILE, null);
    if (!stored) return { ...DEFAULT_PROFILE, preferences: { ...DEFAULT_PROFILE.preferences } };
    return {
        ...DEFAULT_PROFILE,
        ...stored,
        preferences: {
            ...DEFAULT_PROFILE.preferences,
            ...(stored.preferences || {}),
        },
    };
}

export function saveGuestProfile(profile) {
    const merged = {
        ...getGuestProfile(),
        ...profile,
        preferences: {
            ...getGuestProfile().preferences,
            ...(profile?.preferences || {}),
        },
    };
    writeJson(KEYS.PROFILE, merged);
    return merged;
}

export function getGuestWeights() {
    return readJson(KEYS.WEIGHTS, []);
}

export function addGuestWeight(entry) {
    const weights = getGuestWeights();
    const date = entry.date || getLocalDateString(new Date(), entry.timezoneOffset);
    const item = {
        id: `guest-weight-${Date.now()}`,
        weight: parseFloat(entry.weight),
        date,
    };
    const updated = [...weights, item].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    writeJson(KEYS.WEIGHTS, updated);
    return item;
}

export function deleteGuestWeight(id) {
    const weights = getGuestWeights();
    const updated = weights.filter((w) => w.id !== id);
    writeJson(KEYS.WEIGHTS, updated);
    return updated;
}

export function getGuestBiometrics() {
    return { ...DEFAULT_BIOMETRICS, ...readJson(KEYS.BIOMETRICS, {}) };
}

export function saveGuestBiometrics(biometrics) {
    const merged = { ...getGuestBiometrics(), ...biometrics };
    writeJson(KEYS.BIOMETRICS, merged);
    return merged;
}

export function getGuestActivity() {
    return { ...DEFAULT_ACTIVITY, ...readJson(KEYS.ACTIVITY, {}) };
}

export function saveGuestActivity(activityData) {
    const merged = { ...getGuestActivity(), ...activityData };
    writeJson(KEYS.ACTIVITY, merged);
    return merged;
}

export function computeGuestWeeklyStats(days = 7) {
    const safeDays = Math.min(Math.max(parseInt(days, 10) || 7, 7), 90);
    const meals = getGuestMeals();
    const statsMap = {};

    for (let i = safeDays - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = getLocalDateString(d);
        const shortDateStr = safeDays <= 14
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });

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

    meals.forEach((m) => {
        if (!m.timestamp) return;
        const dateStr = getLocalDateString(m.timestamp);
        if (statsMap[dateStr]) {
            statsMap[dateStr].calories += Number(m.totalCalories || 0);
            statsMap[dateStr].protein += Number(m.totalProtein || 0);
            statsMap[dateStr].carbs += Number(m.totalCarbs || 0);
            statsMap[dateStr].fat += Number(m.totalFat || 0);
            statsMap[dateStr].fiber += Number(m.totalFiber || 0);
        }
    });

    return Object.values(statsMap).map((d) => ({
        ...d,
        calories: Math.round(d.calories),
        protein: Math.round(d.protein * 10) / 10,
        carbs: Math.round(d.carbs * 10) / 10,
        fat: Math.round(d.fat * 10) / 10,
        fiber: Math.round(d.fiber * 10) / 10,
    }));
}

export function computeGuestDashboardBundle(targetDate = null) {
    const todayStr = getLocalDateString(new Date());
    const effectiveDateStr = targetDate || todayStr;
    const profile = getGuestProfile();
    const meals = getGuestMeals();

    const targetDayMeals = meals.filter((m) => m.timestamp && getLocalDateString(m.timestamp) === effectiveDateStr);

    const dailyMacros = {
        calories: Math.round(targetDayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0)),
        protein: Math.round(targetDayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0) * 10) / 10,
        carbs: Math.round(targetDayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0) * 10) / 10,
        fat: Math.round(targetDayMeals.reduce((s, m) => s + (m.totalFat || 0), 0) * 10) / 10,
        fiber: Math.round(targetDayMeals.reduce((s, m) => s + (m.totalFiber || 0), 0) * 10) / 10,
    };

    let streak = 0;
    for (let i = 0; i <= 35; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = getLocalDateString(d);
        const hasMeal = meals.some((m) => m.timestamp && getLocalDateString(m.timestamp) === dateStr);
        if (hasMeal) {
            streak++;
        } else if (i > 0) {
            break;
        }
    }

    return {
        profile,
        stats: {
            streak,
            dailyMacros,
            recentMeals: targetDayMeals,
            dateStr: effectiveDateStr,
        },
        weeklyStats: computeGuestWeeklyStats(7),
    };
}
