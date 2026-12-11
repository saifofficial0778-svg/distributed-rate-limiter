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

export default app