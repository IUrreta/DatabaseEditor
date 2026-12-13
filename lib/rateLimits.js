export function getDailyLimitForTier(tier) {
  const limits = {
    Founder: Number(process.env.DAILY_LIMIT_FOUNDER),
    Insider: Number(process.env.DAILY_LIMIT_INSIDER),
    Backer: Number(process.env.DAILY_LIMIT_BACKER),
    Free: Number(process.env.DAILY_LIMIT_FREE),
  };

  const limit = limits[tier];
  return Number.isSafeInteger(limit) && limit > 0 ? limit : 0;
}

// Redis runs the check and reservation atomically across web and desktop.
export const reserveDailyUse = `
  local used = tonumber(redis.call("GET", KEYS[1]) or "0")
  if used >= tonumber(ARGV[1]) then return 0 end
  local count = redis.call("INCR", KEYS[1])
  if count == 1 then redis.call("EXPIRE", KEYS[1], 86400) end
  return count
`;
