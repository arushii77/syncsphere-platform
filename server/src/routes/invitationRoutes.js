import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import { invitationActionLimiter } from "../middleware/workspaceRateLimiter.js";
import {
  acceptInvitation,
  declineInvitation,
  getInvitationByToken,
  getMyPendingInvitations,
} from "../controllers/invitationController.js";

const router = express.Router();

// Authenticated invitee inbox (must be registered before /:token)
router.get("/pending", authMiddleware, getMyPendingInvitations);

// Token-based invitation preview and responses
router.get("/:token", invitationActionLimiter, getInvitationByToken);
router.post(
  "/:token/accept",
  authMiddleware,
  invitationActionLimiter,
  acceptInvitation
);
router.post(
  "/:token/decline",
  authMiddleware,
  invitationActionLimiter,
  declineInvitation
);

export default router;
