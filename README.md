# NEURO-NET | Distributed Job Scheduler

A production-inspired, fault-tolerant distributed job scheduling platform. Built to reliably execute asynchronous background jobs across multiple distributed worker nodes with guaranteed atomic claims, automated retries, and Dead Letter Queue (DLQ) architecture.

---

## 🚀 Key Engineering Features

- **True Concurrency via Atomic Claims:** Utilizes PostgreSQL `FOR UPDATE SKIP LOCKED` to allow multiple worker nodes to poll the database concurrently without race conditions or job duplication.
- **Fault Tolerance & Reliability:** Built-in simulation of worker failures. Jobs that crash or timeout are automatically re-queued with a 5-second backoff delay.
- **Dead Letter Queue (DLQ):** Jobs that exhaust their maximum retry limit (3 attempts) are securely parked in a DLQ to prevent queue blocking, requiring manual intervention.
- **Live Telemetry Dashboard:** A sleek, responsive React frontend providing real-time queue health, worker node assignments, and single-click DLQ recovery.

---

## 🛠️ Tech Stack

- **Backend Engine:** Node.js, Express
- **Database:** PostgreSQL (Neon Serverless)
- **Frontend UI:** React (Vite), Tailwind CSS, Axios, Lucide Icons

---

## 📐 System Architecture

```mermaid
graph TD
    Client[Web Dashboard / API Client] -->|REST / POST| API[Express REST API]
    Client -->|REST / GET| API

    API -->|Insert Job| DB[(PostgreSQL Database)]

    Worker1[Worker Node 1] -->|Poll: SKIP LOCKED| DB
    Worker2[Worker Node 2] -->|Poll: SKIP LOCKED| DB

    Worker1 -->|Update Status / DLQ| DB
    Worker2 -->|Update Status / DLQ| DB
```

---

## 🗄️ Database Design (ER Diagram)

To ensure maximum performance during EOD delivery, the MVP schema prioritizes the core execution engine within a heavily indexed `jobs` table.

```mermaid
erDiagram
    JOBS {
        int id PK
        varchar name
        jsonb payload
        varchar status "Queued, Running, Completed, DLQ"
        int priority "0-10"
        int attempts "Tracks retry logic"
        text error_message
        varchar worker_id
        timestamp scheduled_at
        timestamp created_at
    }
```

### Database Trade-offs & Indexing Strategy

A composite index (`idx_jobs_polling`) was applied to:

```text
(status, scheduled_at, priority)
```

to ensure worker polling queries using:

```sql
SELECT ... FOR UPDATE SKIP LOCKED
```

execute in milliseconds, even with millions of rows.

**Trade-off:**  
For this iteration, User Authentication and Project Organization tables were deferred to focus strictly on the core concurrency and reliability mechanisms required for a distributed worker architecture.

---

# ⚙️ Local Setup Instructions

## 1. Prerequisites

- Node.js (v16+ recommended)
- PostgreSQL database connection string

---

## 2. Database Initialization

Run the following SQL script in PostgreSQL:

```sql
CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    payload JSONB,
    status VARCHAR(50) DEFAULT 'Queued',
    priority INT DEFAULT 0,
    attempts INT DEFAULT 0,
    error_message TEXT,
    scheduled_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    worker_id VARCHAR(255)
);

CREATE INDEX idx_jobs_polling
ON jobs(status, scheduled_at, priority);
```

---

## 3. Backend Setup

Navigate to the backend directory.

Install dependencies:

```bash
npm install
```

Create a `.env` file:

```env
PORT=5000
DATABASE_URL=your_postgresql_connection_string
```

Start the API server and worker engine:

```bash
npm run dev
```

or

```bash
node index.js
```

---

## 4. Frontend Setup

Navigate to the frontend directory.

Install dependencies:

```bash
npm install
```

Start the Vite development server:

```bash
npm run dev
```

Open:

```
http://localhost:5173
```

---

# 📡 API Documentation

**Base URL**

```
http://localhost:5000/api
```

---

## GET `/jobs`

Fetches the latest 50 jobs for dashboard monitoring.

**Response**

```http
200 OK
```

Returns an array of Job objects.

---

## POST `/jobs`

Injects a new asynchronous task into the queue.

### Request Body

```json
{
  "name": "Generate Analytics Report",
  "payload": {
    "type": "pdf"
  },
  "priority": 5
}
```

### Response

```http
201 Created
```

Returns the created Job object.

---

## POST `/jobs/:id/retry`

Manually recovers a job from the Dead Letter Queue, resetting its attempts to `0` and scheduling it for immediate execution.

### Response

```http
200 OK
```

Returns the updated Job object.

---

# 🧠 Design Decisions & Major Trade-offs

## PostgreSQL over Redis/RabbitMQ

While Redis is the industry standard for queuing, PostgreSQL's `FOR UPDATE SKIP LOCKED` enables:

- ACID compliance
- Relational integrity
- Future foreign-key relationships
- Robust message brokering

all within a single data store.

This significantly reduces infrastructure complexity while maintaining enterprise-grade atomic locking.

---

## Embedded Worker Polling vs. Standalone Microservices

For this MVP, the worker loop runs inside the Express API process.

In production, the `processJobs()` worker should be extracted into an independent Docker container, enabling horizontal autoscaling separately from API traffic.

---

## Frontend State Management

The dashboard uses **HTTP polling every 3 seconds** instead of WebSockets.

Although WebSockets offer lower latency, Axios polling is:

- More resilient to temporary network failures
- Simpler to implement
- Requires significantly less server-side connection management

making it a practical choice for a rapid MVP.