import { Annotation } from '@langchain/langgraph';

/**
 * LangGraph State Annotation Schema for NutriSnap Clinical Verification Pipeline
 */
export const NutritionStateAnnotation = Annotation.Root({
    // User Input
    rawInput: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => '',
    }),
    inputType: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => 'text',
    }),

    // Node 1: Decomposed Food Components
    decomposedItems: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => [],
    }),

    // Node 2: Retrieved Clinical Benchmarks (IFCT 2017 & USDA FDC)
    clinicalBenchmarks: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => ({}),
    }),

    // Candidate meal from initial synthesis
    candidateMeal: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => null,
    }),

    // Node 3: Deterministic Physical Guardrail Audit Report
    validationAudit: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => null,
    }),

    // Node 4: Self-Correction Loop Counters & Audit Trail
    iterationCount: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => 0,
    }),
    calibrationLogs: Annotation({
        reducer: (prev, next) => (next ? [...(prev || []), ...next] : prev || []),
        default: () => [],
    }),

    // Node 5: Final Audited Nutrition Payload
    finalPayload: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => null,
    }),

    // Optional User ID for biometric calibration
    userId: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => null,
    }),

    // Error tracking
    error: Annotation({
        reducer: (prev, next) => (next !== undefined ? next : prev),
        default: () => null,
    }),
});
