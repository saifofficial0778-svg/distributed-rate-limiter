import express from "express"
import testRoutes from "./routes/test.routes.js"

const app = express()

app.use(express.json())

app.use("/api", testRoutes)

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Rate Limiter API is running"
    })
})

// Central error handler: errors passed with next(error)
// (for example from the rate limiter middleware) end up here.
app.use((error, req, res, next) => {
    res.status(500).json({
        success: false,
        message: error.message
    })
})

export default app