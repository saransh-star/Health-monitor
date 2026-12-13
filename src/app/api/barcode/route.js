import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import {
    lookupBarcode,
    searchPackagedProducts,
    buildPackagedMealPayload,
    BARCODE_CATALOG,
} from '../../lib/barcodeCatalog';
import { retrieveClinicalBenchmarks } from '../../lib/ai/rag';
import { getUserBiometrics } from '../../lib/mcp/biometricClient';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const code = searchParams.get('code');
        const q = searchParams.get('q');

        let userId = null;
        try {
            const authObj = await auth();
            userId = authObj?.userId || null;
        } catch {
            userId = null;
        }

        if (code) {
            const product = lookupBarcode(code);
            if (!product) {
                return NextResponse.json(
                    {
                        found: false,
                        error: `Barcode "${code}" not found in offline catalog.`,
                        suggestions: BARCODE_CATALOG.slice(0, 6).map((p) => ({
                            barcode: p.barcode,
                            name: p.name,
                            brand: p.brand,
                            nutriScore: p.nutriScore,
                        })),
                    },
                    { status: 404 }
                );
            }

            const biometrics = userId ? await getUserBiometrics(userId) : null;
            const gramsParam = parseFloat(searchParams.get('grams'));
            const meal = buildPackagedMealPayload(
                product,
                !Number.isNaN(gramsParam) && gramsParam > 0 ? gramsParam : product.servingSizeGrams,
                biometrics
            );

            return NextResponse.json({ found: true, product, meal });
        }

        if (q !== null) {
            const packaged = searchPackagedProducts(q, 5).map((p) => ({
                type: 'packaged',
                barcode: p.barcode,
                name: p.name,
                subtitle: `${p.brand} • ${p.servingLabel} • Nutri-Score ${p.nutriScore}`,
                caloriesPer100g: p.per100g.calories,
            }));

            const clinical = (await retrieveClinicalBenchmarks(q, 5, 0.25)).map((c) => ({
                type: 'clinical',
                name: c.name,
                subtitle: `${c.category} • ${c.serving_unit} • ${c.source}`,
                caloriesPer100g: c.calories_per_100g,
            }));

            return NextResponse.json({ results: [...packaged, ...clinical].slice(0, 8) });
        }

        return NextResponse.json({
            totalCatalogItems: BARCODE_CATALOG.length,
            featured: BARCODE_CATALOG.slice(0, 8).map((p) => ({
                barcode: p.barcode,
                name: p.name,
                brand: p.brand,
                nutriScore: p.nutriScore,
            })),
        });
    } catch (error) {
        console.error('Barcode API GET error:', error);
        return NextResponse.json({ error: 'Failed to lookup barcode.' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { barcode, grams } = await request.json();
        const product = lookupBarcode(barcode);
        if (!product) {
            return NextResponse.json({ error: 'Barcode not found' }, { status: 404 });
        }

        let userId = null;
        try {
            const authObj = await auth();
            userId = authObj?.userId || null;
        } catch {
            userId = null;
        }

        const biometrics = userId ? await getUserBiometrics(userId) : null;
        const meal = buildPackagedMealPayload(product, grams, biometrics);

        return NextResponse.json({ found: true, product, meal });
    } catch (error) {
        console.error('Barcode API POST error:', error);
        return NextResponse.json({ error: 'Failed to calculate packaged meal.' }, { status: 500 });
    }
}
