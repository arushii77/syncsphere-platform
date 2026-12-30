import { rateLimit, ipKeyGenerator } from "express-rate-limit";

/**
 * Factory for the member-addition rate limiter.
 * Enforces max 10 requests per 15 minutes per authenticated user.
 */
export const createAddWorkspaceMemberLimiter = (options = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => {
      if (req.userId) {
        return `user:${req.userId.toString()}`;
      }

      return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
    },
    message: {
      success: false,
      message: "Too many member additions. Please try again after 15 minutes.",
    },
    ...options,
  });
};

export const addWorkspaceMemberLimiter = createAddWorkspaceMemberLimiter();
