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

        const buffer = await request.arrayBuffer();
        const jsonStr = Buffer.from(buffer).toString('utf8');
        const { image, images, description } = JSON.parse(jsonStr);

        const imgArray = images || (image ? [image] : []);

        if (imgArray.length === 0) {
            return NextResponse.json({ error: 'No images provided' }, { status: 400 });
        }

        if (!description || !String(description).trim()) {
            return NextResponse.json(
                {
                    error: 'Offline mode uses zero external Vision APIs. Add a brief meal description in "Additional Context" (e.g., "2 rotis, 1 bowl dal") or use the Describe Meal tab.',
                },
                { status: 400 }
            );
        }

        const rawInput = {
            imageCount: imgArray.length,
            description: String(description).trim(),
        };

        const nutrition = await runNutritionPipeline(rawInput, 'image', userId);
        return NextResponse.json(nutrition);
    } catch (error) {
        console.error('Image nutrition analysis pipeline error:', error);
        return NextResponse.json(
            { error: 'Failed to analyze meal. Please try again.' },
            { status: 500 }
        );
    }
}
