import { pool, sql, query } from '../db.js';
import { CLINICAL_FOOD_DATABASE } from '../clinicalData.js';
import { getEmbedding, formatVectorForPg } from '../ai/embeddings.js';

export async function seedClinicalFoods() {
    console.log('--- Starting Clinical Food Knowledge Base Seeding ---');

    try {
        // Check existing count
        const existingCountRes = await sql`SELECT COUNT(*)::int as count FROM clinical_food_items;`;
        const count = existingCountRes[0]?.count || 0;
        console.log(`Current items in clinical_food_items: ${count}`);

        if (count >= CLINICAL_FOOD_DATABASE.length) {
            console.log(`Knowledge base is already fully seeded with ${count} items.`);
            return { seeded: 0, total: count };
        }

        // Fetch existing names to avoid duplicates
        const existingNamesRes = await sql`SELECT name FROM clinical_food_items;`;
        const existingNames = new Set(existingNamesRes.map((r) => r.name.toLowerCase()));

        let insertedCount = 0;

        for (const item of CLINICAL_FOOD_DATABASE) {
            if (existingNames.has(item.name.toLowerCase())) {
                continue;
            }

            console.log(`Embedding & inserting: ${item.name}...`);
            // Create rich semantic string for embedding
            const semanticDescription = `${item.name}. Category: ${item.category}. Typical serving: ${item.serving_unit}. Source: ${item.source}.`;
            const embeddingVector = await getEmbedding(semanticDescription);
            const pgVectorStr = formatVectorForPg(embeddingVector);

            await query(
                `INSERT INTO clinical_food_items (
                    name, category, serving_unit, calories_per_100g,
                    protein_per_100g, carbs_per_100g, fat_per_100g,
                    fiber_per_100g, glycemic_index, micronutrients,
                    source, embedding
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::vector)`,
                [
                    item.name,
                    item.category,
                    item.serving_unit,
                    item.calories_per_100g,
                    item.protein_per_100g,
                    item.carbs_per_100g,
                    item.fat_per_100g,
                    item.fiber_per_100g,
                    item.glycemic_index,
                    JSON.stringify(item.micronutrients || {}),
                    item.source,
                    pgVectorStr,
                ]
            );

            insertedCount++;
        }

        console.log(`--- Seeding Complete: Successfully added ${insertedCount} clinical items ---`);
        return { seeded: insertedCount, total: count + insertedCount };
    } catch (err) {
        console.error('Clinical food seeding error:', err);
        throw err;
    }
}

// Allow direct execution via node
if (process.argv[1]?.endsWith('seedClinicalData.js')) {
    seedClinicalFoods()
        .then(() => process.exit(0))
        .catch((e) => {
            console.error(e);
            process.exit(1);
        });
}
