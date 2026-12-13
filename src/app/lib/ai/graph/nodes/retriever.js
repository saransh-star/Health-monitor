import { RunnableLambda } from '@langchain/core/runnables';
import { retrieveClinicalBenchmarks } from '../../rag.js';

const retrieverRunnable = RunnableLambda.from(async (decomposedItems = []) => {
    const clinicalBenchmarks = {};

    await Promise.all(
        decomposedItems.map(async (item) => {
            const benchmarks = await retrieveClinicalBenchmarks(item.name, 2, 0.2);
            if (benchmarks && benchmarks.length > 0) {
                const topMatch = benchmarks[0];
                clinicalBenchmarks[item.name] = {
                    benchmarkName: topMatch.name,
                    source: topMatch.source,
                    similarity: parseFloat((topMatch.similarity * 100).toFixed(0)),
                    per100g: {
                        calories: Number(topMatch.calories_per_100g),
                        protein: Number(topMatch.protein_per_100g),
                        carbs: Number(topMatch.carbs_per_100g),
                        fat: Number(topMatch.fat_per_100g),
                        fiber: Number(topMatch.fiber_per_100g),
                    },
                    servingUnit: topMatch.serving_unit,
                    glycemicIndex: topMatch.glycemic_index || 'Medium',
                };
            }
        })
    );

    return clinicalBenchmarks;
});

/**
 * Node 2: Local LangChain Clinical Benchmark Retriever
 */
export async function retrieverNode(state) {
    try {
        const clinicalBenchmarks = await retrieverRunnable.invoke(state.decomposedItems || []);
        return { clinicalBenchmarks };
    } catch (err) {
        console.warn('Retriever node error:', err.message);
        return { clinicalBenchmarks: {}, error: err.message };
    }
}
