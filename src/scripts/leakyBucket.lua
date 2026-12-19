
local key = KEYS[1]

local capacity = tonumber(ARGV[1])
local leakInterval = tonumber(ARGV[2])
local currentTime = tonumber(ARGV[3])
local requestId = ARGV[4]

-- Step 1: Remove requests whose processing time has passed
redis.call(
    'ZREMRANGEBYSCORE',
    key,
    '-inf',
    currentTime
)

-- Step 2: Get current queue size
local queueSize = redis.call('ZCARD', key)

-- Step 3: Check if queue is full
if queueSize >= capacity then

    -- Get the earliest scheduled request
    local oldest = redis.call(
        'ZRANGE',
        key,
        0,
        0,
        'WITHSCORES'
    )

    local retryAfterMs = tonumber(oldest[2]) - currentTime

    return {0, queueSize, retryAfterMs}
end

-- Step 4: Find the last scheduled processing time
local lastRequest = redis.call(
    'ZRANGE',
    key,
    -1,
    -1,
    'WITHSCORES'
)

local lastScheduledTime = currentTime

if #lastRequest > 0 then
    lastScheduledTime = tonumber(lastRequest[2])
end

-- Step 5: Schedule the new request
local scheduledTime = math.max(
    currentTime,
    lastScheduledTime
) + leakInterval

redis.call(
    'ZADD',
    key,
    scheduledTime,
    requestId
)

-- Step 6: Set automatic key expiration
local ttl = (scheduledTime - currentTime) + leakInterval

redis.call('PEXPIRE', key, ttl)

-- Step 7: Return result
return {
    1,
    queueSize + 1,
    scheduledTime - currentTime
}
