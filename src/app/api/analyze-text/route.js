import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { runNutritionPipeline } from '../../lib/ai/graph/workflow';

export const maxDuration = 30;

export async function POST(request) {
    try {
        let userId = null;
        try {
            const authObj = await auth();
            userId = authObj?.userId || null;
        } catch {
            userId = null;
        }

        const { text } = await request.json();

        if (!text || !String(text).trim()) {
            return NextResponse.json({ error: 'No meal text provided' }, { status: 400 });
        }

        const nutrition = await runNutritionPipeline(String(text).trim(), 'text', userId);
        return NextResponse.json(nutrition);
    } catch (error) {
        console.error('Text nutrition analysis pipeline error:', error);
        return NextResponse.json(
            { error: 'Failed to analyze meal description. Please try again.' },
            { status: 500 }
        );
    }
}
