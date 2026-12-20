import express from "express"
import { rateLimiter } from "../middleware/rateLimiter.js"

const router = express.Router()

// Simple success response shared by all test endpoints.
// The rate limit details are attached by the middleware
// as req.rateLimit.
const allowedResponse = (req, res) => {
    res.status(200).json({
        success: true,
        message: "Request allowed",
        allowed: true,
        limit: req.rateLimit.limit,
        remaining: req.rateLimit.remaining
    })
}

router.get("/test", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Test API working"
    })
})

router.get(
    "/fixed-window-test",
    rateLimiter({ algorithm: "fixed-window", limit: 5, windowMs: 60000 }),
    allowedResponse
)

router.get(
    "/sliding-window-log-test",
    rateLimiter({ algorithm: "sliding-window-log", limit: 5, windowMs: 60000 }),
    allowedResponse
)

router.get(
    "/sliding-window-counter-test",
    rateLimiter({ algorithm: "sliding-window-counter", limit: 5, windowMs: 60000 }),
    allowedResponse
)

router.get(
    "/token-bucket-test",
    rateLimiter({ algorithm: "token-bucket", capacity: 10, refillRate: 2 }),
    allowedResponse
)

router.get(
    "/leaky-bucket-test",
    rateLimiter({ algorithm: "leaky-bucket", capacity: 5, leakInterval: 1000 }),
    allowedResponse
)

export default router
