import { Document } from '@langchain/core/documents';
import { CLINICAL_FOOD_DATABASE } from '../clinicalData.js';

const SYNONYM_MAP = {
    phulka: 'roti',
    chapati: 'roti',
    chapatti: 'roti',
    dahi: 'curd',
    yogurt: 'curd',
    yoghurt: 'curd',
    chawal: 'rice',
    bhaat: 'rice',
    subzi: 'sabzi',
    sabji: 'sabzi',
    aloo: 'potato',
    anda: 'egg',
    eggs: 'egg',
    soya: 'soya',
    soy: 'soya',
    chai: 'tea',
    lassi: 'buttermilk',
    chaas: 'buttermilk',
    palak: 'spinach',
    gobi: 'cauliflower',
    bhindi: 'okra',
    rajma: 'kidney beans',
    chole: 'chickpea',
    chana: 'chickpea',
    moong: 'lentil',
    masoor: 'lentil',
    toor: 'dal',
    arhar: 'dal',
    dosa: 'dosa',
    idli: 'idli',
    oatmeal: 'oats',
};

function tokenize(text) {
    const rawTokens = String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 1);

    const expanded = new Set(rawTokens);
    for (const t of rawTokens) {
        if (SYNONYM_MAP[t]) {
            expanded.add(SYNONYM_MAP[t]);
        }
        // Simple singularization
        if (t.endsWith('s') && t.length > 3) {
            expanded.add(t.slice(0, -1));
        }
    }
    return Array.from(expanded);
}

function trigrams(text) {
    const clean = String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const set = new Set();
    for (let i = 0; i <= clean.length - 3; i++) {
        set.add(clean.slice(i, i + 3));
    }
    return set;
}

// Wrap clinical food database as LangChain Documents once at module load
const CLINICAL_DOCUMENTS = CLINICAL_FOOD_DATABASE.map((item) => {
    const searchable = `${item.name} ${item.category} ${item.serving_unit}`;
    return {
        doc: new Document({
            pageContent: searchable,
            metadata: { ...item },
        }),
        tokens: tokenize(searchable),
        nameLower: item.name.toLowerCase(),
        trigrams: trigrams(item.name),
    };
});

/**
 * Retrieve verified clinical benchmark items using local LangChain Document BM25 + fuzzy trigram scoring.
 * Zero external API calls.
 * @param {string} queryText
 * @param {number} limit
 * @param {number} minSimilarity
 * @returns {Promise<Array>}
 */
export async function retrieveClinicalBenchmarks(queryText, limit = 4, minSimilarity = 0.2) {
    if (!queryText || typeof queryText !== 'string' || queryText.trim().length === 0) {
        return [];
    }

    const qLower = queryText.trim().toLowerCase();
    const qTokens = tokenize(qLower);
    const qTrigrams = trigrams(qLower);

    if (qTokens.length === 0) return [];

    const scored = CLINICAL_DOCUMENTS.map((entry) => {
        const docTokens = entry.tokens;
        let tokenMatches = 0;
        for (const qt of qTokens) {
            if (docTokens.includes(qt)) {
                tokenMatches += 1;
            } else if (docTokens.some((dt) => dt.startsWith(qt) || qt.startsWith(dt))) {
                tokenMatches += 0.7;
            }
        }
        const tokenScore = tokenMatches / Math.max(qTokens.length, 1);

        // Trigram Jaccard similarity
        let triOverlap = 0;
        if (qTrigrams.size > 0 && entry.trigrams.size > 0) {
            for (const tri of qTrigrams) {
                if (entry.trigrams.has(tri)) triOverlap++;
            }
        }
        const triUnion = qTrigrams.size + entry.trigrams.size - triOverlap;
        const triScore = triUnion > 0 ? triOverlap / triUnion : 0;

        // Exact substring bonus
        const substringBonus = entry.nameLower.includes(qLower) || qLower.includes(entry.nameLower) ? 0.35 : 0;

        const similarity = Math.min(1, Number((tokenScore * 0.65 + triScore * 0.25 + substringBonus).toFixed(4)));
        return {
            ...entry.doc.metadata,
            similarity,
        };
    })
        .filter((item) => item.similarity >= minSimilarity)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);

    return scored;
}

export function formatClinicalContext(benchmarks) {
    if (!benchmarks || benchmarks.length === 0) {
        return '';
    }

    const lines = benchmarks.map((b) => {
        return `- "${b.name}" (${b.category}): ${b.calories_per_100g} kcal/100g | Protein: ${b.protein_per_100g}g/100g, Carbs: ${b.carbs_per_100g}g/100g, Fat: ${b.fat_per_100g}g/100g, Fiber: ${b.fiber_per_100g}g/100g | Serving standard: ${b.serving_unit} | GI: ${b.glycemic_index} [Source: ${b.source}, Match: ${(b.similarity * 100).toFixed(0)}%]`;
    });

    return (
        `\nVERIFIED CLINICAL NUTRITIONAL BENCHMARKS (IFCT / USDA Knowledge Base):\n` +
        lines.join('\n')
    );
}
