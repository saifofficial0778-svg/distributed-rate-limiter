import express from "express"
import request from "supertest"
import { rateLimiter } from "../src/middleware/rateLimiter.js"
import redis from "../src/config/redis.js"

// Build a small test app. The keyGenerator reads a header so
// every test can use its own isolated rate limit key.
const buildApp = (options) => {
    const app = express()
    app.get(
        "/limited",
        rateLimiter({
            ...options,
            keyGenerator: (req) => req.headers["x-test-user"]
        }),
        (req, res) => res.status(200).json({ success: true })
    )
    app.use((error, req, res, next) => {
        res.status(500).json({ success: false, message: error.message })
    })
    return app
}

const uniqueUser = () =>
    `middleware-test-${Date.now()}-${Math.random().toString(36).slice(2)}`

describe("Rate Limiter Middleware", () => {
    test("allows requests within the limit and sets headers", async () => {
        const app = buildApp({
            algorithm: "fixed-window",
            limit: 3,
            windowMs: 60000
        })
        const user = uniqueUser()

        const first = await request(app)
            .get("/limited")
            .set("x-test-user", user)

        expect(first.status).toBe(200)
        expect(first.headers["x-ratelimit-limit"]).toBe("3")
        expect(first.headers["x-ratelimit-remaining"]).toBe("2")
        expect(first.headers["x-ratelimit-reset"]).toBeDefined()
    })

    test("returns HTTP 429 after the limit is exceeded", async () => {
        const app = buildApp({
            algorithm: "fixed-window",
            limit: 2,
            windowMs: 60000
        })
        const user = uniqueUser()

        await request(app).get("/limited").set("x-test-user", user)
        await request(app).get("/limited").set("x-test-user", user)
        const blocked = await request(app)
            .get("/limited")
            .set("x-test-user", user)

        expect(blocked.status).toBe(429)
        expect(blocked.body.success).toBe(false)
        expect(blocked.headers["retry-after"]).toBeDefined()
        expect(blocked.headers["x-ratelimit-remaining"]).toBe("0")
    })

    test("concurrent requests respect the configured limit", async () => {
        const app = buildApp({
            algorithm: "sliding-window-log",
            limit: 5,
            windowMs: 60000
        })
        const user = uniqueUser()

        const responses = await Promise.all(
            Array.from({ length: 10 }, () =>
                request(app).get("/limited").set("x-test-user", user)
            )
        )

        const allowed = responses.filter((res) => res.status === 200)
        const blocked = responses.filter((res) => res.status === 429)

        expect(allowed).toHaveLength(5)
        expect(blocked).toHaveLength(5)
    })

    test("all five algorithms work through the middleware", async () => {
        const configs = [
            { algorithm: "fixed-window", limit: 5, windowMs: 60000 },
            { algorithm: "sliding-window-log", limit: 5, windowMs: 60000 },
            { algorithm: "sliding-window-counter", limit: 5, windowMs: 60000 },
            { algorithm: "token-bucket", capacity: 5, refillRate: 1 },
            { algorithm: "leaky-bucket", capacity: 5, leakInterval: 1000 }
        ]

        for (const config of configs) {
            const app = buildApp(config)
            const res = await request(app)
                .get("/limited")
                .set("x-test-user", uniqueUser())

            expect(res.status).toBe(200)
            expect(res.headers["x-ratelimit-limit"]).toBe("5")
        }
    })

    test("fails closed by default when the limiter errors", async () => {
        // Unknown algorithm makes the service throw, simulating a
        // limiter failure such as Redis being unavailable.
        const app = buildApp({ algorithm: "not-a-real-algorithm", limit: 5, windowMs: 60000 })
        const res = await request(app)
            .get("/limited")
            .set("x-test-user", uniqueUser())

        expect(res.status).toBe(500)
    })

    test("fails open when failOpen is true and the limiter errors", async () => {
        const app = buildApp({
            algorithm: "not-a-real-algorithm",
            limit: 5,
            windowMs: 60000,
            failOpen: true
        })
        const res = await request(app)
            .get("/limited")
            .set("x-test-user", uniqueUser())

        expect(res.status).toBe(200)
    })

    afterAll(async () => {
        const keys = await redis.keys("rate-limit:*:middleware-test-*")
        if (keys.length > 0) {
            await redis.del(...keys)
        }
    })
})
