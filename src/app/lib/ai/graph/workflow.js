import { StateGraph, END } from '@langchain/langgraph';
import { NutritionStateAnnotation } from './state.js';
import { decomposerNode } from './nodes/decomposer.js';
import { retrieverNode } from './nodes/retriever.js';
import { synthesizerNode } from './nodes/synthesizer.js';
import { calibratorNode } from './nodes/calibrator.js';

/**
 * Conditional edge router: Checks if deterministic audit failed and requires calibration
 * @param {Object} state - NutritionStateAnnotation
 * @returns {'calibrator' | typeof END} Next node
 */
function shouldCalibrate(state) {
    const { validationAudit, iterationCount = 0 } = state;

    // Self-correct if guardrail failed and we haven't exceeded max correction loops (2 max)
    if (validationAudit?.needsCorrection && iterationCount < 2) {
        return 'calibrator';
    }
    return END;
}

// Singleton compiled workflow
let compiledApp = null;

/**
 * Assembles and returns the compiled LangGraph state machine runnable
 */
export function getNutritionWorkflow() {
    if (compiledApp) {
        return compiledApp;
    }

    const workflow = new StateGraph(NutritionStateAnnotation)
        .addNode('decomposer', decomposerNode)
        .addNode('retriever', retrieverNode)
        .addNode('synthesizer', synthesizerNode)
        .addNode('calibrator', calibratorNode)
        .addEdge('__start__', 'decomposer')
        .addEdge('decomposer', 'retriever')
        .addEdge('retriever', 'synthesizer')
        .addConditionalEdges('synthesizer', shouldCalibrate, {
            calibrator: 'calibrator',
            [END]: END,
        })
        .addEdge('calibrator', 'synthesizer');

    compiledApp = workflow.compile();
    return compiledApp;
}

/**
 * Executes the end-to-end multi-step LangGraph nutrition verification pipeline
 * @param {string | Object} rawInput - Text string or { imageCount, description }
 * @param {'text' | 'image'} inputType - 'text' or 'image'
 * @param {string | null} userId - Authenticated user ID for biometric calibration
 * @returns {Promise<Object>} Final audited nutrition payload
 */
export async function runNutritionPipeline(rawInput, inputType = 'text', userId = null) {
    const app = getNutritionWorkflow();
    const resultState = await app.invoke({
        rawInput,
        inputType,
        userId,
    });

    if (resultState.finalPayload) {
        return resultState.finalPayload;
    }

    if (resultState.candidateMeal) {
        return resultState.candidateMeal;
    }

    throw new Error('Pipeline execution failed to generate audited meal.');
}
