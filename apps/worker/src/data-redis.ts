import IORedis from 'ioredis'

export const dataRedis = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379')
