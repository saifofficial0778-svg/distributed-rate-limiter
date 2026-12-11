import dotenv from 'dotenv'

dotenv.config()

export const nodeEnv = process.env.NODE_ENV || 'development'
export const isDev = nodeEnv === 'development'
export const port = Number(process.env.PORT) || 3000
export const redisUrl = process.env.REDIS_URL