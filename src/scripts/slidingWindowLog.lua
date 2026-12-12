
local key = KEYS[1]

local windowMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local currentTime = tonumber(ARGV[3])
local requestId = ARGV[4]

-- Step 1: Calculate cutoff
local cutoff = currentTime - windowMs

-- Step 2: Remove expired requests
redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)

-- Step 3: Count active requests
local activeRequests = redis.call('ZCARD', key)

if activeRequests < limit then

    -- Step 4: Add current request
    redis.call('ZADD', key, currentTime, requestId)

    -- Step 5: Set key expiration
    redis.call('PEXPIRE', key, windowMs)

    return {activeRequests + 1, 1, 0}

else

    -- Step 6: Find oldest active request
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')

    local oldestTimestamp = tonumber(oldest[2])

    -- Step 7: Calculate retry time
    local retryAfterMs = oldestTimestamp + windowMs - currentTime

    return {activeRequests, 0, retryAfterMs}
end
