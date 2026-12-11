import redis from "../config/redis.js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const luaScript = fs.readFileSync(
    path.join(__dirname, "../scripts/fixedWindow.lua"),
    "utf8"
)

redis.defineCommand("fixedWindow", {
    numberOfKeys: 1,
    lua: luaScript
})

export const checkFixedWindow = async (key, windowSeconds, limit) => {
    const result = await redis.fixedWindow(
        key,
        windowSeconds,
        limit
    )

    return {
        count: Number(result[0]),
        allowed: Number(result[1]) === 1,
        ttl: Number(result[2])
    }
}