import { checkFixedWindow } from "../algorithms/fixedWindow.js"
import { checkSlidingWindowLog } from "../algorithms/slidingWindowLog.js"
import { checkSlidingWindowCounter } from "../algorithms/slidingWindowCounter.js"
import { checkTokenBucket } from "../algorithms/tokenBucket.js"
import { checkLeakyBucket } from "../algorithms/leakyBucket.js"

// Service layer: business logic only, no Express code here.
// It picks the right algorithm, runs it, and always returns
// the same result shape so callers do not care which
// algorithm was used:
// { allowed, limit, remaining, retryAfterSeconds, resetSeconds }

const algorithms = {
    "fixed-window": async ({ key, limit, windowMs }) => {
        const windowSeconds = Math.ceil(windowMs / 1000)
        const { count, allowed, ttl } =
            await checkFixedWindow(key, windowSeconds, limit)

        return {
            allowed,
            limit,
            remaining: Math.max(0, limit - count),
            retryAfterSeconds: ttl,
            resetSeconds: ttl
        }
    },

    "sliding-window-log": async ({ key, limit, windowMs }) => {
        const { count, allowed, retryAfterMs } =
            await checkSlidingWindowLog(key, windowMs, limit)
        const retryAfterSeconds = Math.ceil(retryAfterMs / 1000)

        return {
            allowed,
            limit,
            remaining: Math.max(0, limit - count),
            retryAfterSeconds,
            resetSeconds: retryAfterSeconds
        }
    },

    "sliding-window-counter": async ({ key, limit, windowMs }) => {
        const { allowed, estimatedCount } =
            await checkSlidingWindowCounter(key, windowMs, limit)

        // Seconds left in the current window
        const resetSeconds = Math.ceil(
            (windowMs - (Date.now() % windowMs)) / 1000
        )

        return {
            allowed,
            limit,
            remaining: Math.max(0, limit - Math.ceil(estimatedCount)),
            retryAfterSeconds: resetSeconds,
            resetSeconds
        }
    },

    "token-bucket": async ({ key, capacity, refillRate }) => {
        const { allowed, remainingTokens, retryAfterMs } =
            await checkTokenBucket(key, capacity, refillRate)

        return {
            allowed,
            limit: capacity,
            remaining: Math.floor(remainingTokens),
            retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
            // Approximate seconds until the bucket is full again
            resetSeconds: Math.ceil(
                (capacity - remainingTokens) / refillRate
            )
        }
    },

    "leaky-bucket": async ({ key, capacity, leakInterval }) => {
        const { allowed, queueSize, retryAfterMs } =
            await checkLeakyBucket(key, capacity, leakInterval)

        return {
            allowed,
            limit: capacity,
            remaining: Math.max(0, capacity - queueSize),
            retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
            // Approximate seconds until the queue is empty
            resetSeconds: Math.ceil((queueSize * leakInterval) / 1000)
        }
    }
}

export const SUPPORTED_ALGORITHMS = Object.keys(algorithms)

export const checkRateLimit = async (options) => {
    const { algorithm, key } = options
    const runAlgorithm = algorithms[algorithm]

    if (!runAlgorithm) {
        throw new Error(
            `Unknown rate limiting algorithm: "${algorithm}". ` +
            `Supported: ${SUPPORTED_ALGORITHMS.join(", ")}`
        )
    }

    if (!key) {
        throw new Error("Rate limiter key is required")
    }

    // Namespace the Redis key per algorithm so different
    // algorithms never share (and clash on) the same key.
    const namespacedKey = `rate-limit:${algorithm}:${key}`

    return runAlgorithm({ ...options, key: namespacedKey })
}
