
import redis from "../src/config/redis.js"

beforeEach(async () => {
    await redis.ping()
})

afterAll(async () => {
    if (redis.status !== "end") {
        await redis.quit()
    }
})
