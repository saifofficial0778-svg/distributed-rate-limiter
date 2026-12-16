import redis from "../config/redis.js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

// Current file ka directory path
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Lua script load karna
const luaScript = fs.readFileSync(
    path.join(__dirname, "../scripts/slidingWindowCounter.lua"),
    "utf8"
)

// Redis mein custom command register karna
redis.defineCommand("slidingWindowCounter", {
    numberOfKeys: 2,
    lua: luaScript
})

// Main function
export const checkSlidingWindowCounter = async (
    key,
    windowMs,
    limit
) => {
    // Current timestamp
    const currentTime = Date.now()

    // Current aur previous window identify karna
    const currentWindowId = Math.floor(currentTime / windowMs)
    const previousWindowId = currentWindowId - 1

    // Redis keys generate karna
    const previousKey = `${key}:${previousWindowId}`
    const currentKey = `${key}:${currentWindowId}`

    // Current window mein kitna time guzar chuka hai
    const elapsedTime = currentTime % windowMs

    // Lua script execute karna
    const result = await redis.slidingWindowCounter(
        previousKey,
        currentKey,
        windowMs,
        limit,
        elapsedTime
    )

    // Result return karna
    return {
        allowed: Number(result[0]) === 1,
        estimatedCount: Number(result[1]),
        currentCount: Number(result[2])
    }
}
