
import request from "supertest"
import app from "../src/app.js"
import redis from "../src/config/redis.js"

const clearKeys = async () => {
    const keys = await redis.keys("rate-limit:token-bucket:*")
    if (keys.length > 0) await redis.del(...keys)
}

describe("Token Bucket Rate Limiter", () => {

    beforeEach(async () => {
        await clearKeys()
    })

    afterAll(async () => {
        await clearKeys()
    })

    test("should allow requests when tokens are available", async () => {

        const response = await request(app)
            .get("/api/token-bucket-test")

        expect(response.status).toBe(200)
        expect(response.body.allowed).toBe(true)
        expect(response.body.remaining).toBe(9)
    })

    test("should reject requests when bucket is empty", async () => {

        // Consume all 10 tokens
        for (let i = 0; i < 10; i++) {
            await request(app)
                .get("/api/token-bucket-test")
        }

        // 11th request should be rejected
        const response = await request(app)
            .get("/api/token-bucket-test")

        expect(response.status).toBe(429)
        expect(response.body.allowed).toBe(false)
        expect(response.headers["retry-after"]).toBeDefined()
    })

    test("should return rate limit headers", async () => {

        const response = await request(app)
            .get("/api/token-bucket-test")

        expect(response.headers["x-ratelimit-limit"]).toBe("10")
        expect(response.headers["x-ratelimit-remaining"]).toBeDefined()
    })

    test("should handle concurrent requests correctly", async () => {

        const requests = Array.from(
            { length: 15 },
            () => request(app)
                .get("/api/token-bucket-test")
        )

        const responses = await Promise.all(requests)

        const allowedRequests = responses.filter(
            response => response.status === 200
        )

        const rejectedRequests = responses.filter(
            response => response.status === 429
        )

        expect(allowedRequests.length).toBe(10)
        expect(rejectedRequests.length).toBe(5)
    })

})
