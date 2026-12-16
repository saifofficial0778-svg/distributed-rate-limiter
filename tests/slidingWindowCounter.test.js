
import request from "supertest"
import app from "../src/app.js"
import redis from "../src/config/redis.js"

const windowMs = 60000
const key = "user:123"

// Current aur previous window ki Redis keys
const getRedisKeys = () => {
    const currentWindowId = Math.floor(Date.now() / windowMs)
    const previousWindowId = currentWindowId - 1

    return [
        `${key}:${previousWindowId}`,
        `${key}:${currentWindowId}`
    ]
}

describe("Sliding Window Counter Rate Limiter", () => {

    beforeEach(async () => {
        await redis.del(...getRedisKeys())
    })

    afterAll(async () => {
        await redis.del(...getRedisKeys())
    })

    test("should allow requests within the limit", async () => {

        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .get("/api/sliding-window-counter-test")

            expect(response.status).toBe(200)
            expect(response.body.allowed).toBe(true)
        }
    })

    test("should reject requests after exceeding the limit", async () => {

        for (let i = 0; i < 5; i++) {
            await request(app)
                .get("/api/sliding-window-counter-test")
        }

        const response = await request(app)
            .get("/api/sliding-window-counter-test")

        expect(response.status).toBe(429)
        expect(response.body.allowed).toBe(false)
    })

    test("should enforce the limit for concurrent requests", async () => {

        const requests = Array.from(
            { length: 10 },
            () => request(app)
                .get("/api/sliding-window-counter-test")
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

    test("should return rate limit headers", async () => {

        const response = await request(app)
            .get("/api/sliding-window-counter-test")

        expect(response.headers["x-ratelimit-limit"]).toBe("5")
        expect(response.headers["x-ratelimit-remaining"]).toBeDefined()
        expect(response.headers["x-ratelimit-reset"]).toBeDefined()
    })
})
