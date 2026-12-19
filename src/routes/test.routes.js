import express from "express"
import { checkFixedWindow } from "../algorithms/fixedWindow.js"
import { checkSlidingWindowLog } from "../algorithms/slidingWindowLog.js"
import { checkSlidingWindowCounter } from "../algorithms/slidingWindowCounter.js"
import { checkTokenBucket } from "../algorithms/tokenBucket.js"
import { checkLeakyBucket } from "../algorithms/leakyBucket.js"


const router = express.Router()

router.get("/test", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Test API working"
    })
})
// fixedWindow api endpoint
router.get("/fixed-window-test", async (req, res) => {
    try {
        const { count, allowed, ttl } = await checkFixedWindow("user:123", 60, 5)

        const limit = 5
        const remaining = Math.max(0, limit - count)

        res.set({
            "X-RateLimit-Limit": limit,
            "X-RateLimit-Remaining": remaining
        })

        if (!allowed) {
            return res.status(429).set({
                "X-RateLimit-Reset": ttl,
                "Retry-After": ttl
            }).json({
                success: false,
                message: "Rate limit exceeded",
                count
            })
        }

        return res.status(200).json({
            success: true,
            count,
            allowed
        })

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        })
    }
})

// slidingWindowLog api endpoint
router.get('/sliding-window-log-test', async (req, res) => {
    try {
        const { count, allowed, retryAfterMs } =
            await checkSlidingWindowLog("user:123", 60000, 5)

        const limit = 5
        const remaining = Math.max(0, limit - count)

        res.set({
            "X-RateLimit-Limit": limit,
            "X-RateLimit-Remaining": remaining
        })

        if (!allowed) {
            const retryAfterSeconds = Math.ceil(retryAfterMs / 1000)

            res.set("Retry-After", retryAfterSeconds)

            return res.status(429).json({
                success: false,
                message: "Too many requests",
                count,
                allowed,
                retryAfter: retryAfterSeconds
            })
        }

        return res.status(200).json({
            success: true,
            message: "Request allowed",
            count,
            allowed
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
})


router.get("/sliding-window-counter-test", async (req, res) => {
    try {
        const windowMs = 60000
        const limit = 5

        const {
            allowed,
            estimatedCount,
            currentCount
        } = await checkSlidingWindowCounter(
            "user:123",
            windowMs,
            limit
        )

        // Remaining requests
        const remaining = Math.max(
            0,
            limit - Math.ceil(estimatedCount)
        )

        // Current fixed window ke end hone ka time
        const elapsedTime = Date.now() % windowMs
        const resetSeconds = Math.ceil(
            (windowMs - elapsedTime) / 1000
        )

        // Rate limit headers
        res.set({
            "X-RateLimit-Limit": limit,
            "X-RateLimit-Remaining": remaining,
            "X-RateLimit-Reset": resetSeconds
        })

        if (!allowed) {
            res.set("Retry-After", resetSeconds)

            return res.status(429).json({
                success: false,
                message: "Too many requests",
                estimatedCount,
                currentCount,
                allowed
            })
        }

        return res.status(200).json({
            success: true,
            message: "Request allowed",
            estimatedCount,
            currentCount,
            remaining,
            allowed
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
})


router.get("/token-bucket-test", async (req, res) => {
    try {
        const capacity = 10
        const refillRate = 2

        const {
            allowed,
            remainingTokens,
            retryAfterMs
        } = await checkTokenBucket(
            "user:123",
            capacity,
            refillRate
        )

        const remaining = Math.floor(remainingTokens)

        // Rate limit headers
        res.set({
            "X-RateLimit-Limit": capacity,
            "X-RateLimit-Remaining": remaining
        })

        if (!allowed) {
            const retryAfterSeconds = Math.ceil(
                retryAfterMs / 1000
            )

            res.set("Retry-After", retryAfterSeconds)

            return res.status(429).json({
                success: false,
                message: "Too many requests",
                remainingTokens,
                allowed,
                retryAfter: retryAfterSeconds
            })
        }

        return res.status(200).json({
            success: true,
            message: "Request allowed",
            remainingTokens,
            allowed
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
})


router.get("/leaky-bucket-test", async (req, res) => {
    try {
        const capacity = 5
        const leakInterval = 1000

        const {
            allowed,
            queueSize,
            retryAfterMs
        } = await checkLeakyBucket(
            "user:123",
            capacity,
            leakInterval
        )

        const remaining = Math.max(0, capacity - queueSize)

        // Rate limit headers
        res.set({
            "X-RateLimit-Limit": capacity,
            "X-RateLimit-Remaining": remaining
        })

        if (!allowed) {
            const retryAfterSeconds = Math.ceil(
                retryAfterMs / 1000
            )

            res.set("Retry-After", retryAfterSeconds)

            return res.status(429).json({
                success: false,
                message: "Too many requests",
                queueSize,
                allowed,
                retryAfter: retryAfterSeconds
            })
        }

        return res.status(200).json({
            success: true,
            message: "Request accepted",
            queueSize,
            remaining,
            allowed,
            retryAfterMs
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
})


export default router
