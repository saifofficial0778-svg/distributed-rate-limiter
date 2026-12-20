import app from "./app.js"
import redis from "./config/redis.js"
import { port } from "./config/env.js"

const startServer = async () => {
    // Do not crash if Redis is unavailable at startup: fail-open
    // routes must keep working, and ioredis reconnects on its own
    // when Redis comes back.
    try {
        await redis.ping()
        console.log("Redis is ready")
    } catch (error) {
        console.log("Redis unavailable at startup, continuing:", error.message)
    }

    app.listen(port, () => {
        console.log(`Server running on port ${port}`)
    })
}

startServer()
