
local key = KEYS[1]

local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local currentTime = tonumber(ARGV[3])
local requestCost = tonumber(ARGV[4])

-- Redis se existing bucket data read karo
local data = redis.call('HMGET', key, 'tokens', 'last_refill')

-- First request par bucket full initialize hogi
local tokens = tonumber(data[1]) or capacity
local lastRefill = tonumber(data[2]) or currentTime

-- Calculate elapsed time
local elapsedTime = math.max(0, currentTime - lastRefill) / 1000

-- Refill tokens
tokens = math.min(
    capacity,
    tokens + (elapsedTime * refillRate)
)

-- Clock ko backwards move hone se protect karo
local updatedTime = math.max(currentTime, lastRefill)

local allowed = 0
local retryAfterMs = 0

-- Check token availability
if tokens >= requestCost then

    -- Deduct token
    tokens = tokens - requestCost
    allowed = 1

else
    -- Calculate how long until enough tokens are available
    retryAfterMs = math.ceil(
        ((requestCost - tokens) / refillRate) * 1000
    )
end

-- Updated bucket data Redis mein save karo
redis.call(
    'HSET',
    key,
    'tokens', tokens,
    'last_refill', updatedTime
)

-- Bucket ko automatically expire karo
local ttl = math.ceil((capacity / refillRate) * 1000)
redis.call('PEXPIRE', key, ttl)

-- Return result
return {allowed, tokens, retryAfterMs}
