import { Pool } from 'pg';

// Global Singleton Pool pattern for development & serverless reuse
let pool;
if (process.env.NODE_ENV === 'production') {
    pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
    });
} else {
    if (!global.__pgPool) {
        global.__pgPool = new Pool({
            connectionString: process.env.DATABASE_URL,
            ssl: { rejectUnauthorized: false },
            max: 5,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
        });
    }
    pool = global.__pgPool;
}

export { pool };

export async function sql(strings, ...values) {
    const text = strings.reduce((prev, curr, i) => prev + curr + (i < values.length ? `$${i + 1}` : ''), '');
    const { rows } = await pool.query(text, values);
    return rows;
}

export async function query(text, params = []) {
    const { rows } = await pool.query(text, params);
    return rows;
}

// Initialize Database Tables and Indexes for optimal query performance
export async function initDb() {
    try {
        // 1. Enable pgvector extension for dense clinical embeddings
        await sql`CREATE EXTENSION IF NOT EXISTS vector;`;

        // 2. Core User Tables
        await sql`
            CREATE TABLE IF NOT EXISTS profiles (
                user_id VARCHAR(255) PRIMARY KEY,
                name VARCHAR(255),
                daily_calorie_target INT,
                current_weight FLOAT,
                goal_weight FLOAT,
                height FLOAT,
                activity_level VARCHAR(50),
                unit VARCHAR(10),
                preferences JSONB DEFAULT '{}'::jsonb
            );
        `;
        await sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb;`;
        await sql`
            CREATE TABLE IF NOT EXISTS meals (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id VARCHAR(255) NOT NULL,
                data JSONB NOT NULL,
                timestamp TIMESTAMP DEFAULT NOW()
            );
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS weights (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id VARCHAR(255) NOT NULL,
                weight FLOAT NOT NULL,
                date DATE NOT NULL
            );
        `;

        // 3. Clinical Knowledge Base Table for RAG
        await sql`
            CREATE TABLE IF NOT EXISTS clinical_food_items (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                name VARCHAR(255) NOT NULL,
                category VARCHAR(100) NOT NULL,
                serving_unit VARCHAR(100) NOT NULL,
                calories_per_100g INT NOT NULL,
                protein_per_100g FLOAT NOT NULL,
                carbs_per_100g FLOAT NOT NULL,
                fat_per_100g FLOAT NOT NULL,
                fiber_per_100g FLOAT NOT NULL,
                glycemic_index VARCHAR(20) DEFAULT 'Medium',
                micronutrients JSONB DEFAULT '{}'::jsonb,
                source VARCHAR(100) DEFAULT 'IFCT/USDA',
                embedding vector(768)
            );
        `;

        // 4. User Meal Embeddings for Semantic Diary Search
        await sql`
            CREATE TABLE IF NOT EXISTS user_meal_embeddings (
                meal_id UUID PRIMARY KEY,
                user_id VARCHAR(255) NOT NULL,
                summary_text TEXT NOT NULL,
                embedding vector(768),
                timestamp TIMESTAMP DEFAULT NOW()
            );
        `;

        // 5. Phase 3: Clinical Blood Biomarkers & Patient Baseline
        await sql`
            CREATE TABLE IF NOT EXISTS user_biometric_profiles (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(255) UNIQUE NOT NULL,
                hba1c NUMERIC(4, 2),
                fasting_glucose_mg_dl NUMERIC(5, 1),
                ldl_cholesterol_mg_dl NUMERIC(5, 1),
                blood_pressure_systolic INT,
                blood_pressure_diastolic INT,
                activity_level VARCHAR(50) DEFAULT 'moderate',
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        `;

        // 6. Phase 3: Daily Wearable Biometrics & Energy Expenditure
        await sql`
            CREATE TABLE IF NOT EXISTS daily_biometrics (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(255) NOT NULL,
                date DATE NOT NULL,
                active_calories_burned INT DEFAULT 0,
                step_count INT DEFAULT 0,
                sleep_hours NUMERIC(3, 1),
                resting_heart_rate INT,
                source VARCHAR(100) DEFAULT 'manual',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, date)
            );
        `;

        // High-performance composite indexes for O(1)/O(log N) lookup
        await sql`CREATE INDEX IF NOT EXISTS idx_meals_user_timestamp ON meals(user_id, timestamp DESC);`;
        await sql`CREATE INDEX IF NOT EXISTS idx_weights_user_date ON weights(user_id, date DESC);`;
        await sql`CREATE INDEX IF NOT EXISTS idx_clinical_food_name ON clinical_food_items(name);`;
        await sql`CREATE INDEX IF NOT EXISTS idx_user_meal_user ON user_meal_embeddings(user_id);`;
        await sql`CREATE INDEX IF NOT EXISTS idx_daily_biometrics_user_date ON daily_biometrics(user_id, date DESC);`;

        // HNSW Cosine Similarity Indexes for sub-10ms Vector Search
        try {
            await sql`CREATE INDEX IF NOT EXISTS idx_clinical_food_embedding ON clinical_food_items USING hnsw (embedding vector_cosine_ops);`;
            await sql`CREATE INDEX IF NOT EXISTS idx_user_meal_embedding ON user_meal_embeddings USING hnsw (embedding vector_cosine_ops);`;
        } catch (idxErr) {
            console.warn('HNSW vector index warning (falling back to sequential scan until seeded):', idxErr.message);
        }

        return { success: true };
    } catch (e) {
        console.error('DB Init Error:', e);
        return { success: false, error: e.message };
    }
}
