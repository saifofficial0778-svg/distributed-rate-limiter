local count = redis.call("INCR", KEYS[1])

if count == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
end

local limit = tonumber(ARGV[2])
local allowed = 1
local ttl = redis.call("TTL", KEYS[1])

if count > limit then
    allowed = 0
end

return {count, allowed, ttl}