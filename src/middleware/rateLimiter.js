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
//   failOpen     - if true, allow the request when the limiter itself
//                  errors (e.g. Redis is down) instead of returning 500.
//                  Default false (fail closed): safer for sensitive
//                  routes like login/payment. Set true on general APIs
//                  where availability matters more than limiting.
export const rateLimiter = (options = {}) => {
    const {
        keyGenerator = (req) => req.ip || req.socket?.remoteAddress || "unknown",
        message = "Too many requests",
        failOpen = false,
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
            if (failOpen) {
                // Limiter is unavailable (e.g. Redis down): let the
                // request through, but log it so the team can alert.
                console.error("Rate limiter unavailable, failing open:", error.message)
                // Keep req.rateLimit defined so handlers can read it safely
                req.rateLimit = {
                    allowed: true,
                    limit: config.limit ?? config.capacity ?? null,
                    remaining: null,
                    retryAfterSeconds: 0,
                    resetSeconds: 0,
                    failOpen: true
                }
                return next()
            }
            return next(error)
        }
    }
}

export default rateLimiter
