import { checkRateLimit } from "../services/rateLimiter.service.js"

// Middleware layer: Express-specific code only.
// Usage:
//   router.get("/api", rateLimiter({
//       algorithm: "fixed-window",
//       limit: 5,
//       windowMs: 60000
//   }), handler)
//
// Options:
//   algorithm    - one of the supported algorithm names (required)
//   limit        - max requests per window (window algorithms)
//   windowMs     - window size in milliseconds (window algorithms)
//   capacity     - bucket size (token-bucket / leaky-bucket)
//   refillRate   - tokens added per second (token-bucket)
//   leakInterval - ms between leaks (leaky-bucket)
//   keyGenerator - (req) => string identifying the client.
//                  Defaults to the client IP address.
//   message      - message sent with the 429 response
export const rateLimiter = (options = {}) => {
    const {
        keyGenerator = (req) => req.ip || req.socket?.remoteAddress || "unknown",
        message = "Too many requests",
        ...config
    } = options

    return async (req, res, next) => {
        try {
            const result = await checkRateLimit({
                ...config,
                key: keyGenerator(req)
            })

            // Make the result available to the route handler
            req.rateLimit = result

            res.set({
                "X-RateLimit-Limit": result.limit,
                "X-RateLimit-Remaining": result.remaining,
                "X-RateLimit-Reset": result.resetSeconds
            })

            if (!result.allowed) {
                res.set("Retry-After", result.retryAfterSeconds)

                return res.status(429).json({
                    success: false,
                    allowed: false,
                    message,
                    retryAfter: result.retryAfterSeconds
                })
            }

            return next()
        } catch (error) {
            return next(error)
        }
    }
}

export default rateLimiter
