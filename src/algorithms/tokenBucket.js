
import redis from "../config/redis.js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load Lua script
const luaScript = fs.readFileSync(
    path.join(__dirname, "../scripts/tokenBucket.lua"),
    "utf8"
)

// Register custom Redis command
redis.defineCommand("tokenBucket", {
    numberOfKeys: 1,
    lua: luaScript
})

// Main function
export const checkTokenBucket = async (
    key,
    capacity,
    refillRate,
    requestCost = 1
) => {
    // Current timestamp
    const currentTime = Date.now()

    // Execute Lua script
    const result = await redis.tokenBucket(
        key,
        capacity,
        refillRate,
        currentTime,
        requestCost
    )

    // Return readable result
    return {
        allowed: Number(result[0]) === 1,
        remainingTokens: Number(result[1]),
        retryAfterMs: Number(result[2])
    }
}
