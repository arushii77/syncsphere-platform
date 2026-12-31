import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../middleware/workspaceAuthMiddleware.js";
import {
  addWorkspaceMemberLimiter,
  workspaceInvitationLimiter,
} from "../middleware/workspaceRateLimiter.js";
import { PERMISSIONS } from "../config/permissions.js";
import {
  createWorkspaceInvitation,
  getWorkspaceInvitations,
  revokeWorkspaceInvitation,
} from "../controllers/invitationController.js";
import {
  createWorkspace,
  getMyWorkspaces,
  getWorkspaceById,
  updateWorkspace,
  deleteWorkspace,
  addWorkspaceMember,
  getWorkspaceMembers,
  updateWorkspaceMemberRole,
  removeWorkspaceMember,
  selectActiveWorkspace,
  getActiveWorkspace,
} from "../controllers/workspaceController.js";

const router = express.Router();

router.post("/", authMiddleware, createWorkspace);
router.get("/", authMiddleware, getMyWorkspaces);

// Workspace switching routes
router.get("/active", authMiddleware, getActiveWorkspace);
router.patch(
  "/:id/select",
  authMiddleware,
  requireWorkspaceMember({ populateOrganization: true }),
  requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
  selectActiveWorkspace
);

// Individual workspace routes
router.get(
  "/:id",
  authMiddleware,
  requireWorkspaceMember({ populateOrganization: true }),
  requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
  getWorkspaceById
);
router.patch(
  "/:id",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.WORKSPACE_UPDATE,
    "Only workspace owners can update this workspace."
  ),
  updateWorkspace
);
router.delete(
  "/:id",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.WORKSPACE_DELETE,
    "Only workspace owners can delete this workspace."
  ),
  deleteWorkspace
);

// Workspace member management routes
router.post(
  "/:id/members",
  authMiddleware,
  addWorkspaceMemberLimiter,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_ADD,
    "You are not allowed to add members to this workspace."
  ),
  addWorkspaceMember
);
router.get(
  "/:id/members",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(PERMISSIONS.MEMBERS_READ),
  getWorkspaceMembers
);
router.patch(
  "/:id/members/:userId",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_UPDATE_ROLE,
    "You are not allowed to manage workspace members."
  ),
  updateWorkspaceMemberRole
);
router.delete(
  "/:id/members/:userId",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_REMOVE,
    "You are not allowed to remove workspace members."
  ),
  removeWorkspaceMember
);

// Workspace invitation routes
router.post(
  "/:id/invitations",
  authMiddleware,
  workspaceInvitationLimiter,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_ADD,
    "You are not allowed to invite members to this workspace."
  ),
  createWorkspaceInvitation
);
router.get(
  "/:id/invitations",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_ADD,
    "You are not allowed to view workspace invitations."
  ),
  getWorkspaceInvitations
);
router.delete(
  "/:id/invitations/:invitationId",
  authMiddleware,
  requireWorkspaceMember(),
  requireWorkspacePermission(
    PERMISSIONS.MEMBERS_ADD,
    "You are not allowed to revoke workspace invitations."
  ),
  revokeWorkspaceInvitation
);

export default router;
