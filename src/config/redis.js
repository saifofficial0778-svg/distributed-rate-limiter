
import Redis from "ioredis"

const redis = new Redis(process.env.REDIS_URL, {
    // Fail fast: if Redis is down, error quickly instead of
    // retrying many times, so fail-open routes stay fast.
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    commandTimeout: 1000
})

redis.on("connect", () => {
    console.log("Redis connected")
})

redis.on("error", (err) => {
    console.log("Redis error:", err.message)
})

export default redis
