import app from "./app.js"
import redis from "./config/redis.js"
import { port } from "./config/env.js"

const startServer = async () => {
    try {
        await redis.ping()

        console.log("Redis is ready")

        app.listen(port, () => {
            console.log(`Server running on port ${port}`)
        })

    } catch (error) {
        console.log("Server startup failed:", error.message)
        process.exit(1)
    }
}

startServer()
