import redis from "../config/redis.js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { randomUUID } from "crypto"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Read Lua script
const luaScript = fs.readFileSync(
    path.join(__dirname, "../scripts/slidingWindowLog.lua"),
    "utf8"
)

redis.defineCommand("slidingWindowLog", {
    numberOfKeys: 1,
    lua: luaScript
})

export const checkSlidingWindowLog = async (key, windowMs, limit) => {
    const currentTime = Date.now()
    const requestId = randomUUID()

    const result = await redis.slidingWindowLog(
        key,
        windowMs,
        limit,
        currentTime,
        requestId
    )

    return {
        count: Number(result[0]),
        allowed: Number(result[1]) === 1,
        retryAfterMs: Number(result[2])
    }
}