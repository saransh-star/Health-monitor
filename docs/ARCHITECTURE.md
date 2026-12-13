# NutriSnap — System Architecture & Technical Documentation

NutriSnap is a full-stack clinical nutrition and health-monitoring Progressive Web Application (PWA) built with **Next.js 15 (App Router)**, **LangChain / LangGraph**, **PostgreSQL (`pg` + `pgvector`)**, and **Clerk Auth**, with an offline-first **Guest Mode (`localStorage`)** and **zero external AI API dependencies**.

![NutriSnap System Architecture](images/architecture.svg)

---

## 1. Deterministic LangChain + LangGraph Verification Pipeline

Every meal input (natural language text, photo + notes, or external MCP call) flows through a cyclic `StateGraph` defined in `src/app/lib/ai/graph/workflow.js`:

```mermaid
flowchart LR
    A[User Input: Text / Barcode / MCP] --> B[1. Decomposer RunnableLambda]
    B --> C[2. Retriever: LangChain Document BM25 + Trigram RAG]
    C --> D[3. Synthesizer: Macro Scaling + Biomarker Context]
    D --> E{Atwater & Density Audit}
    E -- Pass --> F[Final Audited Meal Payload]
    E -- "Needs Calibration (<=2x)" --> G[4. Calibrator: Snap to IFCT 2017]
    G --> D
```

1. **Decomposer (`src/app/lib/ai/graph/nodes/decomposer.js`)**: Uses `@langchain/core/runnables` (`RunnableLambda`) to split multi-item meal descriptions (`"2 whole wheat rotis, 1 katori dal tadka, 100g paneer tikka"`), extract quantities/units, and estimate gram weights via ICMR-NIN / IFCT portion heuristics (`src/app/lib/ai/guardrails.js`).
2. **Retriever (`src/app/lib/ai/graph/nodes/retriever.js` & `src/app/lib/ai/rag.js`)**: Wraps `CLINICAL_FOOD_DATABASE` (IFCT 2017 & USDA FoodData Central) as LangChain `Document` objects and scores candidates using culinary synonym expansion (`phulka -> roti`, `dahi -> curd`, `chawal -> rice`), token matching, and character-trigram similarity.
3. **Synthesizer (`src/app/lib/ai/graph/nodes/synthesizer.js`)**: Scales per-100g macros to estimated grams, fetches authenticated user blood biomarkers (`HbA1c`, `LDL`, `BP`) via `biometricClient.js`, computes a `1–10` health score, and generates tailored clinical tips & swaps.
4. **Calibrator & Guardrails (`calibrator.js` & `guardrails.js`)**: Runs deterministic Atwater verification (`4P + 4C + 9F` within ±12%) and physical caloric density checks (`<= 9.0 kcal/g`), snapping drifting items to IFCT 2017 standards up to 2 iterations.

---

## 2. Offline Barcode & Packaged Food Engine

`src/app/lib/barcodeCatalog.js` provides a curated 24-item FSSAI-grounded packaged food catalog (`BARCODE_CATALOG`) wrapped as LangChain `Document` instances:
- **Live Browser Scanning**: `src/app/scan/page.js` uses the native `BarcodeDetector` Web API (`ean_13`, `ean_8`, `upc_a`, `upc_e`, `code_128`, `qr_code`) over `getUserMedia` to auto-capture barcodes.
- **Clinical Scoring**: Computes **Nutri-Score (`A`–`E`)**, **NOVA Group (`1`–`4`)**, sugar/sodium thresholds, allergen tags, and biomarker alerts (e.g., flagging high-sugar items when `HbA1c >= 5.7%`).
- **1-Click Healthier Swaps**: Links ultra-processed items (e.g., Maggi Noodles, Coca-Cola, Lay's Chips) to healthier catalog alternatives (e.g., Masala Oats, Spiced Buttermilk, Yoga Bar).

---

## 3. PostgreSQL Schema (`src/app/lib/db.js`)

Tables and HNSW vector indexes are initialized idempotently via `initDb()`:

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `profiles` | User profile, targets & settings | `user_id` (PK), `daily_calorie_target`, `current_weight`, `goal_weight`, `unit`, `preferences` (`JSONB`) |
| `meals` | Logged meal breakdowns | `id` (UUID), `user_id`, `data` (`JSONB`), `timestamp` |
| `weights` | Daily weigh-in history | `id` (UUID), `user_id`, `weight`, `date` |
| `clinical_food_items` | IFCT 2017 / USDA food catalog | `name`, `category`, `calories_per_100g`, `glycemic_index`, `embedding` (`vector(768)`) |
| `user_meal_embeddings` | Local 768-dim meal vectors | `meal_id` (PK), `user_id`, `summary_text`, `embedding` (`vector(768)`) |
| `user_biometric_profiles` | Lab markers for calibration | `user_id` (UNIQUE), `hba1c`, `fasting_glucose_mg_dl`, `ldl_cholesterol_mg_dl`, `blood_pressure_*` |
| `daily_biometrics` | Daily wearable telemetry | `user_id`, `date`, `active_calories_burned`, `step_count`, `sleep_hours`, `resting_heart_rate` |

> **Local Embeddings (`src/app/lib/ai/embeddings.js`)**: Generates deterministic 768-dimensional L2-normalized vectors locally using FNV-1a hashed word tokens and character trigrams—preserving `pgvector` compatibility with zero external API calls.

---

## 4. API Routes, MCP Server & Server Actions

### Route Handlers (`src/app/api/`)

| Route | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/barcode` | `GET` / `POST` | Optional Clerk | `?code=` exact barcode lookup, `?q=` unified packaged + IFCT autocomplete, `POST` portion rescaling. |
| `/api/analyze-text` | `POST` | Optional Clerk | Runs `runNutritionPipeline(text, 'text', userId)` for natural-language meals. |
| `/api/analyze` | `POST` | Optional Clerk | Processes meal photo metadata + user notes through `runNutritionPipeline`. |
| `/api/get-insight` | `POST` | Public | Runs LangChain `RunnableLambda` coaching engine over 7-day stats & targets. |
| `/api/mcp` | `POST` / `GET` | **Required** (Clerk or `Bearer MCP_API_KEY`) | JSON-RPC 2.0 MCP server exposing `get_daily_nutrition`, `get_nutrition_trends`, `get_clinical_risk_audit`, and `log_meal_from_external`. |

### Server Actions (`src/app/actions.js`) & Guest Mode (`src/app/lib/guestStore.js`)
- **Strict Tenant Isolation**: All DB reads/writes require Clerk `userId` and scope queries by `WHERE user_id = $1`.
- **Dual-Mode Guest CRUD**: When signed out, `actions.js` returns `{ success: true, localOnly: true }` and client pages route reads/writes to `guestStore.js` (`localStorage`), enabling full interactive demos without login.
- **Timezone Safety (`src/app/lib/dateUtils.js`)**: All daily boundaries, streaks, and weekly buckets use `getLocalDateString()` instead of UTC `.toISOString().split('T')[0]`.

---

## 5. Multi-Theme Design System (`src/app/globals.css` & `ThemeProvider.js`)

Supports **6 production themes** (`ai-nebula` default, `midnight-mint`, `clinical-light`, `aurora`, `forest-wellness`, `warm-minimal`) plus OS `system` sync, with a pre-hydration inline `<head>` script in `src/app/layout.js` to prevent theme flicker.
