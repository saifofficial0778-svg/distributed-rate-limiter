
import redis from "../config/redis.js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { randomUUID } from "crypto"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Load Lua script
const luaScript = fs.readFileSync(
    path.join(__dirname, "../scripts/leakyBucket.lua"),
    "utf8"
)

// Register Redis custom command
redis.defineCommand("leakyBucket", {
    numberOfKeys: 1,
    lua: luaScript
})

// Main function
export const checkLeakyBucket = async (
    key,
    capacity,
    leakInterval
) => {
    // Current timestamp
    const currentTime = Date.now()

    // Unique request ID
    const requestId = randomUUID()

    // Execute Lua script
    const result = await redis.leakyBucket(
        key,
        capacity,
        leakInterval,
        currentTime,
        requestId
    )

    // Return readable result
    return {
        allowed: Number(result[0]) === 1,
        queueSize: Number(result[1]),
        retryAfterMs: Number(result[2])
    }
}
