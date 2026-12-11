
import { checkFixedWindow } from "../src/algorithms/fixedWindow.js"
import redis from "../src/config/redis.js"

describe("Fixed Window Rate Limiter", () => {

    const key = "test:fixed-window:user1"

    beforeEach(async () => {
        await redis.del(key)
    })

    afterAll(async () => {
        await redis.del(key)
        await redis.quit()
    })

    test("should allow request within the limit", async () => {

        const result = await checkFixedWindow(key, 60, 5)

        expect(result.count).toBe(1)
        expect(result.allowed).toBe(true)
        expect(result.ttl).toBeGreaterThan(0)

    })

    test("should reject request after exceeding the limit", async () => {

        let result

        for (let i = 0; i < 6; i++) {
            result = await checkFixedWindow(key, 60, 5)
        }

        expect(result.count).toBe(6)
        expect(result.allowed).toBe(false)

    })


    test("should allow exactly 5 requests out of 10 concurrent requests", async () => {

        const requests = Array.from(
            { length: 10 },
            () => checkFixedWindow(key, 60, 5)
        )

        const results = await Promise.all(requests)

        const allowedRequests = results.filter(
            (result) => result.allowed === true
        )

        const rejectedRequests = results.filter(
            (result) => result.allowed === false
        )

        expect(allowedRequests).toHaveLength(5)
        expect(rejectedRequests).toHaveLength(5)

    })


})


