/**
 * Deterministic 768-dimensional local hashed token + character-trigram vector generator.
 * Zero external API calls; compatible with PostgreSQL pgvector vector(768).
 */

const VECTOR_DIM = 768;
const embeddingCache = new Map();
const MAX_CACHE_SIZE = 1000;

function fnv1aHash(str, seed = 2166136261) {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
}

export function formatVectorForPg(values) {
    if (!Array.isArray(values)) return null;
    return `[${values.join(',')}]`;
}

/**
 * Generates a deterministic L2-normalized 768-dimensional embedding locally.
 * @param {string} text
 * @returns {Promise<number[]>}
 */
export async function getEmbedding(text) {
    if (!text || typeof text !== 'string') {
        throw new Error('Text parameter must be a non-empty string');
    }

    const normalized = text.trim().toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
    if (embeddingCache.has(normalized)) {
        return embeddingCache.get(normalized);
    }

    const vec = new Float64Array(VECTOR_DIM);
    const tokens = normalized.split(/\s+/).filter(Boolean);

    for (const token of tokens) {
        // Word-level feature (weighted 2.0)
        const h1 = fnv1aHash(token, 2166136261) % VECTOR_DIM;
        const sign1 = (fnv1aHash(token, 0x811c9dc5) & 1) === 0 ? 1 : -1;
        vec[h1] += 2.0 * sign1;

        // Character trigram features for morphological / typo resilience
        const padded = `^${token}$`;
        for (let i = 0; i <= padded.length - 3; i++) {
            const tri = padded.slice(i, i + 3);
            const hTri = fnv1aHash(tri, 374761393) % VECTOR_DIM;
            const signTri = (fnv1aHash(tri, 668265263) & 1) === 0 ? 1 : -1;
            vec[hTri] += 1.0 * signTri;
        }
    }

    // L2 normalize
    let normSq = 0;
    for (let i = 0; i < VECTOR_DIM; i++) {
        normSq += vec[i] * vec[i];
    }
    const norm = Math.sqrt(normSq) || 1;
    const result = Array.from(vec, (v) => Number((v / norm).toFixed(6)));

    if (embeddingCache.size >= MAX_CACHE_SIZE) {
        const firstKey = embeddingCache.keys().next().value;
        embeddingCache.delete(firstKey);
    }
    embeddingCache.set(normalized, result);

    return result;
}

export async function getBatchEmbeddings(texts) {
    const results = new Map();
    for (const t of texts) {
        if (!t || typeof t !== 'string') continue;
        const norm = t.trim().toLowerCase();
        results.set(norm, await getEmbedding(norm));
    }
    return results;
}
