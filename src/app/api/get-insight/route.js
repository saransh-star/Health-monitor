import { NextResponse } from 'next/server';
import { RunnableLambda } from '@langchain/core/runnables';

const insightRunnable = RunnableLambda.from(async ({ weeklyStats = [], profile = null }) => {
    const safeProfile = profile || {
        dailyCalorieTarget: 1800,
        currentWeight: 75,
        goalWeight: 70,
        unit: 'kg',
    };

    const targetCalories = Number(safeProfile.dailyCalorieTarget) || 1800;
    const proteinTarget = safeProfile.preferences?.proteinTarget || Math.round((targetCalories * 0.3) / 4);
    const fiberTarget = safeProfile.preferences?.fiberTarget || 30;

    let totalCalories = 0;
    let totalProtein = 0;
    let totalFiber = 0;

    const activeDays = (weeklyStats || []).filter((day) => {
        const cal = Number(day.calories || 0);
        if (cal > 0) {
            totalCalories += cal;
            totalProtein += Number(day.protein || 0);
            totalFiber += Number(day.fiber || 0);
            return true;
        }
        return false;
    }).length;

    if (activeDays === 0) {
        return 'Log a few meals to unlock your deterministic LangGraph coaching summary based on your calorie budget and macro targets.';
    }

    const avgCalories = Math.round(totalCalories / activeDays);
    const avgProtein = Math.round(totalProtein / activeDays);
    const avgFiber = Math.round(totalFiber / activeDays);

    const calDiff = targetCalories - avgCalories;
    const proteinGap = proteinTarget - avgProtein;

    const parts = [];
    if (Math.abs(calDiff) <= 150) {
        parts.push(`Across ${activeDays} tracked day${activeDays > 1 ? 's' : ''}, your ${avgCalories.toLocaleString()} kcal daily average is right on your ${targetCalories.toLocaleString()} kcal target.`);
    } else if (calDiff > 150) {
        parts.push(`Across ${activeDays} tracked day${activeDays > 1 ? 's' : ''}, you averaged ${avgCalories.toLocaleString()} kcal/day (${calDiff} kcal under your ${targetCalories.toLocaleString()} kcal target).`);
    } else {
        parts.push(`Across ${activeDays} tracked day${activeDays > 1 ? 's' : ''}, you averaged ${avgCalories.toLocaleString()} kcal/day (${Math.abs(calDiff)} kcal above your ${targetCalories.toLocaleString()} kcal target).`);
    }

    if (proteinGap > 15) {
        parts.push(`Your protein average is ${avgProtein}g vs a ${proteinTarget}g goal — add 100g low-fat paneer, Greek yogurt, or roasted soya chunks to close the ${proteinGap}g gap.`);
    } else {
        parts.push(`Protein pacing is solid at ${avgProtein}g/day against your ${proteinTarget}g target.`);
    }

    if (avgFiber < fiberTarget - 8) {
        parts.push(`Fiber is averaging ${avgFiber}g/day; adding whole wheat phulkas, oats, or chia seeds will help hit ${fiberTarget}g.`);
    }

    return parts.join(' ');
});

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const insight = await insightRunnable.invoke({
            weeklyStats: body.weeklyStats || [],
            profile: body.profile || null,
        });

        return NextResponse.json({ insight });
    } catch (error) {
        console.error('Insight generation error:', error);
        return NextResponse.json({ error: 'Failed to generate insight' }, { status: 500 });
    }
}
