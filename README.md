# Distributed Rate Limiter

A production-style rate limiter built with **Node.js, Express, and Redis**, implementing **five rate-limiting algorithms** behind a clean **Service + Middleware architecture**.

Every limit check runs as a single **atomic Lua script inside Redis**, so limits stay correct even when many requests — or many server instances — hit at the same time. No race conditions, no over-admission.

## Why this project

Rate limiting protects APIs from abuse, brute-force attacks, and accidental overload. Doing it correctly in a distributed system is the hard part: if each server counts requests in its own memory, the real limit becomes `limit × number of servers`. This project solves that by keeping all counters in Redis and making every check-and-increment operation atomic with Lua.

## Algorithms

| Algorithm | How it works | Redis structure | Best for |
|---|---|---|---|
| **Fixed Window Counter** | Counts requests in a fixed time window (e.g. 5 per minute), resets when the window expires | String + TTL | Simple quotas, low memory |
| **Sliding Window Log** | Stores a timestamp per request, counts only those inside the last `windowMs` | Sorted Set | Exact limits, no boundary bursts |
| **Sliding Window Counter** | Weighted blend of current + previous window counts | String counters | Near-exact limits with tiny memory |
| **Token Bucket** | Bucket refills at a steady rate; each request spends a token | Hash | Allowing short bursts up to capacity |
| **Leaky Bucket** | Requests queue and drain at a constant rate | Hash | Smoothing traffic to a fixed outflow |

Each algorithm is implemented as a Lua script in [`src/scripts/`](src/scripts), registered as a custom Redis command via ioredis `defineCommand`.

## Architecture

```
Request
   │
   ▼
┌─────────────────────────────┐
│  Middleware                 │  src/middleware/rateLimiter.js
│  rateLimiter({ algorithm,   │  Express factory — sets headers,
│    limit, windowMs, ... })  │  returns 429, or calls next()
└──────────────┬──────────────┘
               ▼
┌─────────────────────────────┐
│  Service                    │  src/services/rateLimiter.service.js
│  checkRateLimit(options)    │  Picks the algorithm, normalizes
│                             │  the result, no Express code
└──────────────┬──────────────┘
               ▼
┌─────────────────────────────┐
│  Algorithms                 │  src/algorithms/*.js
│  (one file per algorithm)   │  Thin wrappers over Lua scripts
└──────────────┬──────────────┘
               ▼
        Redis (atomic Lua)
```

- **Middleware layer** — reusable Express factory. Configure per route; defaults to per-IP limiting, supports a custom `keyGenerator` (per-user, per-API-key, …).
- **Service layer** — pure business logic, framework-free. Normalizes every algorithm's output into one consistent shape: `{ allowed, limit, remaining, retryAfterSeconds, resetSeconds }`. Redis keys are namespaced per algorithm (`rate-limit:{algorithm}:{key}`) so different algorithms never collide.
- **Algorithm layer** — each algorithm's check-and-update is one Lua script, executed atomically by Redis.

## Usage

Add rate limiting to any route in one line:

```js
import express from "express"
import { rateLimiter } from "./src/middleware/rateLimiter.js"

const app = express()

// 100 requests per minute per IP
app.use("/api", rateLimiter({
    algorithm: "sliding-window-log",
    limit: 100,
    windowMs: 60_000
}))

// Stricter limit on login, keyed by email instead of IP
app.post("/login",
    rateLimiter({
        algorithm: "fixed-window",
        limit: 5,
        windowMs: 15 * 60_000,
        keyGenerator: (req) => req.body.email
    }),
    loginHandler
)

// Token bucket: burst of 10, refills 2 tokens/second
app.get("/search",
    rateLimiter({ algorithm: "token-bucket", capacity: 10, refillRate: 2 }),
    searchHandler
)
```

### Response headers

Every response includes standard rate-limit headers:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 97
X-RateLimit-Reset: 42
```

When the limit is exceeded, the API returns **HTTP 429**:

```json
{
  "success": false,
  "allowed": false,
  "message": "Too many requests",
  "retryAfter": 42
}
```

along with a `Retry-After` header telling the client when to try again.

## Demo endpoints

| Endpoint | Algorithm | Configuration |
|---|---|---|
| `GET /api/fixed-window-test` | Fixed Window | 5 requests / 60s |
| `GET /api/sliding-window-log-test` | Sliding Window Log | 5 requests / 60s |
| `GET /api/sliding-window-counter-test` | Sliding Window Counter | 5 requests / 60s |
| `GET /api/token-bucket-test` | Token Bucket | Capacity 10, refill 2/sec |
| `GET /api/leaky-bucket-test` | Leaky Bucket | Capacity 5, leak 1/sec |

Hit any endpoint repeatedly — the first requests return `200`, and once the limit is crossed you get `429` with rate-limit headers.

## Getting started

### Prerequisites

- Node.js 18+
- Docker (for Redis), or a running Redis instance

### Run locally

```bash
# 1. Clone and install
git clone https://github.com/saifofficial0778-svg/distributed-rate-limiter.git
cd distributed-rate-limiter
npm install

# 2. Start Redis
docker compose up -d

# 3. Configure environment
echo "REDIS_URL=redis://localhost:6379" > .env
echo "PORT=3000" >> .env

# 4. Start the server
npm run dev
```

Then try it:

```bash
for i in $(seq 1 7); do curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/api/fixed-window-test; done
# 200 200 200 200 200 429 429
```

### Run tests

```bash
npm test
```

25 tests across 6 suites (Jest + Supertest), covering:

- Requests within the limit are allowed, requests over it get `429`
- Rate-limit and `Retry-After` headers are correct
- **Concurrency:** 10 simultaneous requests against a limit of 5 admit exactly 5
- All five algorithms work end-to-end through the middleware

## Project structure

```
src/
├── algorithms/          # One module per algorithm
│   ├── fixedWindow.js
│   ├── slidingWindowLog.js
│   ├── slidingWindowCounter.js
│   ├── tokenBucket.js
│   └── leakyBucket.js
├── scripts/             # Atomic Lua scripts (one per algorithm)
├── services/
│   └── rateLimiter.service.js   # Algorithm selection + result normalization
├── middleware/
│   └── rateLimiter.js           # Reusable Express middleware factory
├── routes/
│   └── test.routes.js           # Demo endpoints
├── config/
│   ├── env.js
│   └── redis.js
├── app.js
└── server.js
tests/                   # Jest + Supertest suites per algorithm + middleware
docker-compose.yml       # Redis 7 with persistence
```

## Design decisions

- **Lua scripts for atomicity.** A naive `GET` → check → `INCR` sequence races under concurrency: two requests can both read `count = 4` and both be admitted past a limit of 5. Running the whole check inside one Lua script makes Redis execute it atomically, so the limit holds exactly — verified by the concurrency tests.
- **Redis as the single source of truth.** Counters live outside the Node process, so the limiter works correctly across multiple server instances behind a load balancer.
- **Service/middleware separation.** The service knows nothing about Express, so the same logic can back a REST API, a gateway, or a background job. The middleware only translates HTTP concerns (headers, status codes) to and from the service.
- **Consistent result shape.** Each algorithm natively returns different fields (`remainingTokens`, `queueSize`, `estimatedCount`, …). The service normalizes them so callers never special-case algorithms.
- **Fail open or fail closed — per route.** If Redis goes down, the default is to fail closed (HTTP 500), which is safer for sensitive routes like login or payments. Setting `failOpen: true` on a route lets requests through and logs the error instead, favouring availability for general APIs.
- **Namespaced keys.** Keys are prefixed with the algorithm name, preventing collisions between algorithms that store different Redis data types (String vs Sorted Set vs Hash).

## Tech stack

Node.js (ES Modules) · Express 5 · Redis 7 · Lua · ioredis · Jest · Supertest · Docker

## Author

**Mohd Saif** — [GitHub](https://github.com/saifofficial0778-svg) · [LinkedIn](https://www.linkedin.com/in/mohd-saif-svg/)
