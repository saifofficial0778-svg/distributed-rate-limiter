import request from "supertest"
import app from "../src/app.js"
import redis from "../src/config/redis.js"

describe("Sliding Window Log Rate Limiter", () => {

    beforeEach(async () => {
        const keys = await redis.keys("rate-limit:sliding-window-log:*")
        if (keys.length > 0) await redis.del(...keys)
    })

    afterAll(async () => {
        const keys = await redis.keys("rate-limit:sliding-window-log:*")
        if (keys.length > 0) await redis.del(...keys)
    })

    // Test 1: Allow requests within limit
    test("should allow requests within the limit", async () => {

        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .get("/api/sliding-window-log-test")

            expect(response.status).toBe(200)
        }
    })

    // Test 2: Reject requests after limit exceeded
    test("should reject requests after exceeding the limit", async () => {

        for (let i = 0; i < 5; i++) {
            await request(app)
                .get("/api/sliding-window-log-test")
        }

        const response = await request(app)
            .get("/api/sliding-window-log-test")

        expect(response.status).toBe(429)
        expect(response.body.allowed).toBe(false)
        expect(response.headers["retry-after"]).toBeDefined()
    })

    // Test 3: Handle concurrent requests
    test("should allow exactly 5 requests out of 10 concurrent requests", async () => {

        const requests = Array.from({ length: 10 }, () =>
            request(app).get("/api/sliding-window-log-test")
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