import { rateLimit, ipKeyGenerator } from "express-rate-limit";

const buildUserOrIpKey = (req) => {
  if (req.userId) {
    return `user:${req.userId.toString()}`;
  }

  return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
};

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
    keyGenerator: buildUserOrIpKey,
    message: {
      success: false,
      message: "Too many member additions. Please try again after 15 minutes.",
    },
    ...options,
  });
};

export const addWorkspaceMemberLimiter = createAddWorkspaceMemberLimiter();

/**
 * Factory for workspace invitation creation rate limiter.
 * Enforces max 10 requests per 15 minutes per authenticated user.
 */
export const createWorkspaceInvitationLimiter = (options = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: buildUserOrIpKey,
    message: {
      success: false,
      message: "Too many invitation requests. Please try again after 15 minutes.",
    },
    ...options,
  });
};

export const workspaceInvitationLimiter = createWorkspaceInvitationLimiter();

/**
 * Factory for invitation token preview / accept / decline rate limiter.
 * Enforces max 30 requests per 15 minutes per authenticated user or IP.
 */
export const createInvitationActionLimiter = (options = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: buildUserOrIpKey,
    message: {
      success: false,
      message: "Too many invitation actions. Please try again later.",
    },
    ...options,
  });
};

export const invitationActionLimiter = createInvitationActionLimiter();
