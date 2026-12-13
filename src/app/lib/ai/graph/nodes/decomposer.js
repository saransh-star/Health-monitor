import { RunnableLambda } from '@langchain/core/runnables';
import { parsePortionGrams } from '../../guardrails.js';

const QUANTITY_WORDS = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    half: 0.5,
    quarter: 0.25,
};

const UNIT_PATTERN = /^(pieces?|pcs?|rotis?|phulkas?|chapatis?|parathas?|idlis?|dosas?|pooris?|puris?|katoris?|bowls?|cups?|plates?|slices?|tablespoons?|tbsp|teaspoons?|tsp|glasses?|servings?|g|grams?|kg|ml|l)\b/i;

function parseClause(clause) {
    let text = clause.trim();
    if (!text) return null;

    // Replace leading word numbers ("two rotis" -> "2 rotis")
    const firstWordMatch = text.match(/^([a-zA-Z]+)\s+(.+)$/);
    if (firstWordMatch && QUANTITY_WORDS[firstWordMatch[1].toLowerCase()] !== undefined) {
        text = `${QUANTITY_WORDS[firstWordMatch[1].toLowerCase()]} ${firstWordMatch[2]}`;
    }

    let quantity = 1;
    let unit = '';
    let foodName = text;

    // Match explicit gram/ml prefix e.g. "150g paneer tikka" or "200 ml milk"
    const weightPrefix = text.match(/^(\d+(?:\.\d+)?)\s*(g|grams?|ml)\s+(?:of\s+)?(.+)$/i);
    if (weightPrefix) {
        quantity = parseFloat(weightPrefix[1]);
        unit = weightPrefix[2].toLowerCase().startsWith('ml') ? 'ml' : 'g';
        foodName = weightPrefix[3].trim();
        const portion = `${quantity}${unit}`;
        const estimatedGrams = Math.round(quantity);
        return { name: titleCase(foodName), portion, estimatedGrams, confidence: 0.92 };
    }

    // Match numeric quantity + optional unit e.g. "2 rotis", "1 katori dal tadka", "1.5 bowls rice"
    const qtyMatch = text.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
    if (qtyMatch) {
        quantity = parseFloat(qtyMatch[1]);
        const rest = qtyMatch[2].trim();
        const unitMatch = rest.match(UNIT_PATTERN);

        if (unitMatch) {
            unit = unitMatch[1].toLowerCase();
            const afterUnit = rest.slice(unitMatch[0].length).replace(/^of\s+/i, '').trim();
            foodName = afterUnit || unit;
        } else {
            foodName = rest;
        }
    }

    const portion = unit ? `${quantity} ${unit}` : `${quantity} serving`;
    const estimatedGrams = parsePortionGrams(
        unit === 'g' || unit === 'grams' ? `${quantity}g` : `${quantity} ${unit || 'serving'}`,
        foodName
    );

    const finalPortion = portion.includes('g') ? portion : `${portion} (${estimatedGrams}g)`;

    return {
        name: titleCase(foodName),
        portion: finalPortion,
        estimatedGrams,
        confidence: 0.9,
    };
}

function titleCase(str) {
    return String(str || '')
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function splitMealText(rawText) {
    return String(rawText || '')
        .replace(/\bwith\b/gi, ',')
        .replace(/\band\b/gi, ',')
        .replace(/\bplus\b/gi, ',')
        .split(/[,+;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1);
}

const decomposerRunnable = RunnableLambda.from(async ({ rawInput, inputType }) => {
    if (inputType === 'image') {
        const desc = typeof rawInput === 'object' ? rawInput?.description?.trim() : '';
        if (!desc) {
            return {
                decomposedItems: [
                    {
                        name: 'Meal Photo (Add Description)',
                        portion: '1 serving (150g)',
                        estimatedGrams: 150,
                        confidence: 0.5,
                        needsDescription: true,
                    },
                ],
            };
        }
        const clauses = splitMealText(desc);
        const items = clauses.map(parseClause).filter(Boolean);
        return { decomposedItems: items };
    }

    const textQuery = typeof rawInput === 'string' ? rawInput : JSON.stringify(rawInput);
    const clauses = splitMealText(textQuery);
    const items = clauses.map(parseClause).filter(Boolean);

    if (items.length === 0) {
        const grams = parsePortionGrams(textQuery, textQuery);
        items.push({
            name: titleCase(textQuery || 'Logged Meal'),
            portion: `1 serving (${grams}g)`,
            estimatedGrams: grams,
            confidence: 0.75,
        });
    }

    return { decomposedItems: items };
});

/**
 * Node 1: Deterministic LangChain Food Decomposer
 */
export async function decomposerNode(state) {
    try {
        return await decomposerRunnable.invoke({
            rawInput: state.rawInput,
            inputType: state.inputType,
        });
    } catch (err) {
        console.warn('Decomposer node fallback:', err.message);
        const fallbackName = typeof state.rawInput === 'string' ? state.rawInput : 'Logged Meal';
        return {
            decomposedItems: [
                {
                    name: fallbackName,
                    portion: '1 serving (150g)',
                    estimatedGrams: 150,
                    confidence: 0.6,
                },
            ],
            error: err.message,
        };
    }
}
