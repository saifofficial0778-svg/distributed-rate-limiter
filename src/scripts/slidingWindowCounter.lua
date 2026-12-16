local previousKey = KEYS[1]
local currentKey = KEYS[2]

local windowMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local elapsedTime = tonumber(ARGV[3])

-- Previous window aur current window ke counters
local previousCount = tonumber(redis.call('GET', previousKey) or 0)
local currentCount = tonumber(redis.call('GET', currentKey) or 0)

-- Previous window ka weight calculate karo
local previousWeight = (windowMs - elapsedTime) / windowMs

-- Estimated requests calculate karo
local estimatedCount = (previousCount * previousWeight) + currentCount

-- Check whether request is allowed
if estimatedCount < limit then

    currentCount = redis.call('INCR', currentKey)

    -- Keys ko automatically expire karna
    redis.call('PEXPIRE', currentKey, windowMs * 2)
    redis.call('PEXPIRE', previousKey, windowMs * 2)

    local newEstimatedCount =
        (previousCount * previousWeight) + currentCount

    return {1, newEstimatedCount, currentCount}

else
    return {0, estimatedCount, currentCount}
end
