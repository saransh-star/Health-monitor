import {
    nutritionToolsDefinitions,
    handleGetDailyNutrition,
    handleGetNutritionTrends,
} from './tools/nutritionTools.js';
import {
    clinicalToolsDefinitions,
    handleGetClinicalRiskAudit,
    handleLogMealFromExternal,
} from './tools/clinicalTools.js';

// Aggregate all registered MCP tools
export const allMcpTools = [
    ...nutritionToolsDefinitions,
    ...clinicalToolsDefinitions,
];

/**
 * Dispatches an MCP JSON-RPC 2.0 request to the appropriate handler
 * @param {Object} jsonRpcRequest - { jsonrpc: '2.0', id, method, params }
 * @returns {Promise<Object>} JSON-RPC 2.0 response
 */
export async function handleMcpRequest(jsonRpcRequest, authUserId = null) {
    const { id = null, method, params = {} } = jsonRpcRequest || {};

    if (!method) {
        return {
            jsonrpc: '2.0',
            id,
            error: { code: -32600, message: 'Invalid Request: missing method' },
        };
    }

    try {
        switch (method) {
            case 'initialize':
                return {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        protocolVersion: '2024-11-05',
                        capabilities: {
                            tools: { listChanged: false },
                            resources: {},
                        },
                        serverInfo: {
                            name: 'nutrisnap-clinical-mcp',
                            version: '1.0.0',
                            description: 'NutriSnap Model Context Protocol Server with IFCT 2017 RAG and Clinical Grounding',
                        },
                    },
                };

            case 'notifications/initialized':
                // Client acknowledgment
                return { jsonrpc: '2.0', id, result: {} };

            case 'ping':
                return { jsonrpc: '2.0', id, result: {} };

            case 'tools/list':
                return {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        tools: allMcpTools,
                    },
                };

            case 'tools/call': {
                const toolName = params.name;
                const rawArgs = params.arguments || {};
                const toolArgs = {
                    ...rawArgs,
                    userId: authUserId || rawArgs.userId,
                };

                let toolResult;

                switch (toolName) {
                    case 'get_daily_nutrition':
                        toolResult = await handleGetDailyNutrition(toolArgs);
                        break;
                    case 'get_nutrition_trends':
                        toolResult = await handleGetNutritionTrends(toolArgs);
                        break;
                    case 'get_clinical_risk_audit':
                        toolResult = await handleGetClinicalRiskAudit(toolArgs);
                        break;
                    case 'log_meal_from_external':
                        toolResult = await handleLogMealFromExternal(toolArgs);
                        break;
                    default:
                        return {
                            jsonrpc: '2.0',
                            id,
                            error: { code: -32601, message: `Tool not found: ${toolName}` },
                        };
                }

                return {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(toolResult, null, 2),
                            },
                        ],
                    },
                };
            }

            default:
                return {
                    jsonrpc: '2.0',
                    id,
                    error: { code: -32601, message: `Method not found: ${method}` },
                };
        }
    } catch (err) {
        console.error(`MCP Error handling [${method}]:`, err);
        return {
            jsonrpc: '2.0',
            id,
            error: {
                code: -32000,
                message: err.message || 'Internal MCP Server Error',
            },
        };
    }
}
