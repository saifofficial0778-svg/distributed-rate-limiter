
import request from "supertest"
import app from "../src/app.js"
import redis from "../src/config/redis.js"

describe("Leaky Bucket Rate Limiter", () => {

    beforeEach(async () => {
        const keys = await redis.keys("rate-limit:leaky-bucket:*")
        if (keys.length > 0) await redis.del(...keys)
    })

    afterAll(async () => {
        const keys = await redis.keys("rate-limit:leaky-bucket:*")
        if (keys.length > 0) await redis.del(...keys)
    })

    test("should allow requests within queue capacity", async () => {
        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .get("/api/leaky-bucket-test")

            expect(response.status).toBe(200)
            expect(response.body.allowed).toBe(true)
        }
    })

    test("should reject requests when queue is full", async () => {
        for (let i = 0; i < 5; i++) {
            await request(app)
                .get("/api/leaky-bucket-test")
        }

        const response = await request(app)
            .get("/api/leaky-bucket-test")

        expect(response.status).toBe(429)
        expect(response.body.allowed).toBe(false)
        expect(response.headers["retry-after"]).toBeDefined()
    })

    test("should return rate limit headers", async () => {
        const response = await request(app)
            .get("/api/leaky-bucket-test")

        expect(response.headers["x-ratelimit-limit"]).toBe("5")
        expect(response.headers["x-ratelimit-remaining"]).toBeDefined()
    })

    test("should allow exactly 5 requests out of 10 concurrent requests", async () => {
        const requests = Array.from({ length: 10 }, () =>
            request(app).get("/api/leaky-bucket-test")
        )

        const responses = await Promise.all(requests)

        const allowedRequests = responses.filter(
            response => response.status === 200
        )

        const rejectedRequests = responses.filter(
            response => response.status === 429
        )

        expect(allowedRequests.length).toBe(5)
        expect(rejectedRequests.length).toBe(5)
    })
})
