require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Generate a random ID for this specific worker instance
const WORKER_ID = `worker-${Math.floor(Math.random() * 10000)}`;

// ==========================================
// 1. REST APIs
// ==========================================

// Dashboard Route: See how many jobs exist
app.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM jobs');
        res.send(`Job Scheduler API is running! Current jobs in database: ${result.rows[0].count}`);
    } catch (err) {
        res.status(500).send(`Error reading database: ${err.message}`);
    }
});

// API Route: Create a new job
app.post('/api/jobs', async (req, res) => {
    const { name, payload, priority = 0 } = req.body;
    try {
        const result = await pool.query(
            `INSERT INTO jobs (name, payload, priority) VALUES ($1, $2, $3) RETURNING *`,
            [name, payload, priority]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API Route: Get all jobs for the dashboard
app.get('/api/jobs', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM jobs ORDER BY created_at DESC LIMIT 50');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API Route: Manually retry a DLQ job
app.post('/api/jobs/:id/retry', async (req, res) => {
    try {
        // Reset attempts to 0 and push it back to the queue immediately
        const result = await pool.query(
            `UPDATE jobs 
             SET status = 'Queued', attempts = 0, scheduled_at = NOW() 
             WHERE id = $1 AND status = 'DLQ' 
             RETURNING *`,
            [req.params.id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 2. THE WORKER ENGINE
// ==========================================
// ==========================================
// 2. THE WORKER ENGINE (Now with Retries & DLQ)
// ==========================================
async function processJobs() {
    try {
        const claimResult = await pool.query(`
            UPDATE jobs 
            SET status = 'Running', worker_id = $1 
            WHERE id = (
                SELECT id FROM jobs 
                WHERE status = 'Queued' AND scheduled_at <= NOW()
                ORDER BY priority DESC, created_at ASC 
                FOR UPDATE SKIP LOCKED 
                LIMIT 1
            ) RETURNING *;
        `, [WORKER_ID]);

        if (claimResult.rows.length > 0) {
            const job = claimResult.rows[0];
            console.log(`\n🚀 [${WORKER_ID}] Claimed Job: ${job.name} (ID: ${job.id})`);
            
            try {
                console.log(`⏳ Processing...`);
                await new Promise(resolve => setTimeout(resolve, 2000)); 
                
                // 💥 SIMULATE A RANDOM FAILURE (30% chance to fail)
                if (Math.random() < 0.3) {
                    throw new Error("Simulated worker timeout or API crash");
                }

                // If no error, mark Complete
                await pool.query(`UPDATE jobs SET status = 'Completed' WHERE id = $1`, [job.id]);
                console.log(`✅ [${WORKER_ID}] Completed Job: ${job.name} (ID: ${job.id})\n`);
                
            } catch (taskError) {
                const attempts = (job.attempts || 0) + 1;
                console.error(`❌ [${WORKER_ID}] Job Failed: ${job.name} (Attempt ${attempts}/3)`);

                if (attempts >= 3) {
                    // Move to Dead Letter Queue (DLQ)
                    await pool.query(
                        `UPDATE jobs SET status = 'DLQ', error_message = $1, attempts = $2 WHERE id = $3`,
                        [taskError.message, attempts, job.id]
                    );
                    console.log(`💀 Job ${job.id} moved to Dead Letter Queue (DLQ)\n`);
                } else {
                    // Backoff/Retry: Delay by 5 seconds
                    await pool.query(
                        `UPDATE jobs SET status = 'Queued', attempts = $1, scheduled_at = NOW() + INTERVAL '5 seconds' WHERE id = $2`,
                        [attempts, job.id]
                    );
                    console.log(`🔄 Job ${job.id} re-queued for retry in 5 seconds\n`);
                }
            }
            
            // Look for the next job immediately
            return processJobs(); 
        }
    } catch (error) {
        console.error("Worker Polling Error:", error);
    }
    
    // Wait 2 seconds before checking again if queue is empty
    setTimeout(processJobs, 2000); 
}

// Start Server and kick off the Worker
const PORT = 5000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Worker ${WORKER_ID} has started polling for jobs...`);
    processJobs(); 
});