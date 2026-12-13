# NutriSnap — Clinical Nutrition & Health Monitor

[![Live Production](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://health-monitor-green.vercel.app/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![LangGraph](https://img.shields.io/badge/LangChain-LangGraph-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white)](https://langchain-ai.github.io/langgraphjs/)
[![PostgreSQL pgvector](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Zero External AI APIs](https://img.shields.io/badge/External%20AI%20APIs-0%20Required-45D6A0?style=for-the-badge)](#)

**NutriSnap** is a full-stack, deterministic clinical nutrition and health-monitoring web application built with **Next.js 15**, **LangChain / LangGraph**, **PostgreSQL (`pgvector`)**, and **Clerk Auth**. Every meal—whether scanned via **EAN-13/UPC barcode** or parsed from **natural-language descriptions**—is grounded against **IFCT 2017 / USDA / FSSAI** datasets and audited with **Atwater biochemical guardrails (`4P + 4C + 9F`)** with **zero external AI API calls**.

> **Live Production App:** **[https://health-monitor-green.vercel.app/](https://health-monitor-green.vercel.app/)**  
> *Instant Guest Mode is enabled out of the box—explore the dashboard, scan barcodes, log meals, and inspect analytics without signing in.*

---

## Application Screenshots

### 1. Daily Health Dashboard (`/`)
Concentric calorie budget ring, 4-macro progress tracking, hydration & weight vitals, and deterministic LangGraph coaching insights.

![NutriSnap Dashboard](docs/images/dashboard.png)

### 2. Multi-Mode Barcode & Meal Scanner (`/scan`)
Live browser `BarcodeDetector` camera scanning + offline FSSAI packaged food catalog (`Nutri-Score A–E`, `NOVA 1–4`, sugar/sodium flags, 1-click healthier swaps) alongside natural-language IFCT meal parsing.

![NutriSnap Barcode & Meal Scanner](docs/images/scanner-barcode.png)

### 3. Verified Food Breakdown & Macro Analysis (`/scan`)
Itemized meal decomposition with per-food calories, editable portion multipliers (`0.5x`–`2x`), `1–10` health score, and clinical swap guidance.

![NutriSnap Meal Analysis](docs/images/food-analysis.png)

<details>
<summary><strong>View More Screenshots: Health Analytics, Food Diary & Clinical Biometrics / MCP</strong></summary>

#### Health Analytics (`/analytics`)
7 / 30 / 90-day calorie intake trends with target `ReferenceLine`, macronutrient distribution donut, and daily protein bar chart.
![NutriSnap Analytics](docs/images/analytics.png)

#### Daily Food Diary (`/log`)
Timezone-safe meal timeline with quick manual entry and deterministic macro-intent search (`"high protein"`, `"low carb"`, `"high fiber"`).
![NutriSnap Food Diary](docs/images/diary.png)

#### Profile, Clinical Biometrics & MCP Integration (`/profile`)
Lab biomarker calibration (`HbA1c`, `LDL`, `Blood Pressure`), wearable telemetry sync, 6-theme switcher, and authenticated JSON-RPC 2.0 MCP server configuration.
![NutriSnap Profile & Biometrics](docs/images/profile.png)

</details>

---

## System Architecture

![NutriSnap System Architecture](docs/images/architecture.svg)

### End-to-End Architecture (Mermaid)

```mermaid
flowchart TB
    subgraph Client["1. Client Layer (Next.js 15 + React 19)"]
        UI[Dashboard, Analytics & Diary]
        Scan["Multi-Mode Scanner (BarcodeDetector + Text)"]
        Guest["Offline Guest Store (localStorage CRUD)"]
        ClerkClient[Clerk Auth SDK]
    end

    subgraph API["2. API Routes & Server Actions"]
        BarcodeAPI["/api/barcode (Lookup & Autocomplete)"]
        TextAPI["/api/analyze-text & /api/analyze"]
        InsightAPI["/api/get-insight (RunnableLambda)"]
        McpAPI["/api/mcp (JSON-RPC 2.0 + Clerk/Bearer Auth)"]
        Actions["actions.js (Timezone-Safe Queries)"]
    end

    subgraph Engine["3. LangChain + LangGraph Engine (0 External AI APIs)"]
        Decomp["1. Decomposer (RunnableLambda NLP)"]
        Ret["2. Retriever (LangChain Document BM25 + Trigram)"]
        Synth["3. Synthesizer (Macro Scaling + Biomarkers)"]
        Cal["4. Calibrator (IFCT Snap <=2x)"]
        Audit{"Atwater & Density Guardrails<br/>4P+4C+9F, <=9 kcal/g"}
        Decomp --> Ret --> Synth --> Audit
        Audit -- "Needs Calibration" --> Cal --> Synth
    end

    subgraph Data["4. Offline Knowledge Bases & PostgreSQL"]
        IFCT["CLINICAL_FOOD_DATABASE (IFCT 2017 / USDA)"]
        Catalog["BARCODE_CATALOG (24+ FSSAI SKUs)"]
        PG[("PostgreSQL + pgvector<br/>profiles, meals, weights, biometrics")]
    end

    Scan --> BarcodeAPI
    Scan --> TextAPI
    UI --> Actions
    Guest -. "Signed-out CRUD" .-> UI
    BarcodeAPI --> Catalog
    TextAPI --> Decomp
    Ret --> IFCT
    Synth --> PG
    Actions --> PG
    McpAPI --> PG
    McpAPI --> Decomp
```

---

## Key Features & Engineering Highlights

- **Deterministic LangChain + LangGraph Engine (`src/app/lib/ai/graph/`)**: Multi-step `StateGraph` (`decomposer -> retriever -> synthesizer -> calibrator`) built with `@langchain/core/runnables` (`RunnableLambda`) and `@langchain/langgraph`—`<10ms` local execution, `$0` inference cost, and zero hallucinated calories.
- **Offline Barcode & Packaged Food Scanner (`src/app/lib/barcodeCatalog.js`)**: Native browser `BarcodeDetector` (`ean_13`, `ean_8`, `upc_a`, `upc_e`, `code_128`, `qr_code`) + 24-SKU FSSAI catalog wrapped in LangChain `Document` objects with Nutri-Score, NOVA group, allergen tags, and 1-click **Healthier Swaps**.
- **Atwater Biochemical Guardrails (`src/app/lib/ai/guardrails.js`)**: Validates every meal against the Atwater formula (`4*Protein + 4*Carbs + 9*Fat` within ±12%) and physical lipid ceiling (`<= 9.0 kcal/g`).
- **Clinical Biomarker Calibration & Authenticated MCP Server (`/api/mcp`)**: JSON-RPC 2.0 endpoint exposing `get_daily_nutrition`, `get_nutrition_trends`, `get_clinical_risk_audit`, and `log_meal_from_external`, secured via Clerk session or `MCP_API_KEY` Bearer token with strict `user_id` isolation.
- **Dual-Mode Persistence (Postgres + Guest Mode)**: Signed-in users persist to PostgreSQL (`pg` + local 768-dim `pgvector` embeddings); signed-out visitors get full interactive CRUD via `guestStore.js` (`localStorage`).
- **6 Production Themes**: `AI Nebula` (default), `Midnight Mint`, `Clinical Light`, `Aurora`, `Forest Wellness`, and `Warm Minimal` with pre-hydration anti-flicker support.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router, Server Actions), React 19, Tailwind CSS v4, Recharts, `react-icons/lu` |
| **Orchestration & RAG** | `@langchain/core` (`Document`, `RunnableLambda`), `@langchain/langgraph` (`StateGraph`), local BM25 + trigram retrieval |
| **Database** | PostgreSQL (Neon) via `pg` + `pgvector` (768-dim local FNV-1a hashed token/trigram vectors) |
| **Authentication** | Clerk (`@clerk/nextjs`) + Bearer token auth for MCP JSON-RPC 2.0 |
| **Offline / Client** | `guestStore.js` (`localStorage` CRUD), IndexedDB (`NutriSnapDB`), Web `BarcodeDetector` API |

---

## API & MCP Endpoints

| Endpoint | Method | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/barcode` | `GET` / `POST` | Optional Clerk | `?code=` barcode lookup, `?q=` packaged + IFCT autocomplete, `POST` portion rescaling |
| `/api/analyze-text` | `POST` | Optional Clerk | Natural-language meal parsing through LangGraph pipeline |
| `/api/analyze` | `POST` | Optional Clerk | Meal photo metadata + notes verification through LangGraph |
| `/api/get-insight` | `POST` | Public | Deterministic `RunnableLambda` coaching insight from 7-day stats |
| `/api/mcp` | `POST` / `GET` | Clerk or `MCP_API_KEY` | JSON-RPC 2.0 Model Context Protocol server for clinical & nutrition tools |

---

## Local Development Setup

### 1. Prerequisites
- **Node.js 18+**
- **PostgreSQL** database (Neon, Supabase, or local with `pgvector` enabled)
- **Clerk** account keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)

### 2. Configure `.env.local`
```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
MCP_API_KEY=optional_bearer_token_for_external_mcp_clients
```
*(No `GOOGLE_API_KEY` or external AI API key is required.)*

### 3. Install & Run
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Documentation

- **System Architecture & Schema**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Interview Q&A & Tradeoffs**: [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md)
