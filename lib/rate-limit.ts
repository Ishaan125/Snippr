import "server-only";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const redis = Redis.fromEnv();

export const snippetRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(2, "1 m"),  // 3rd request within 1 minute will be blocked
  prefix: "snippr:create-snippet",
});
