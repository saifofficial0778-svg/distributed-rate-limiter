
import express from "express"
import { checkFixedWindow } from "../algorithms/fixedWindow.js"


const router = express.Router()

router.get("/test", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Test API working"
    })
})

router.get("/rate-limit-test", async (req, res) => {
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

export default router
