import mongoose from "mongoose";

import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/WorkSpaceMember.js";
import { MEMBERSHIP_STATUSES } from "../config/permissions.js";
import { hasPermission } from "../utils/permissions.js";

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

export const isStrictObjectId = (value) => {
  return (
    typeof value === "string" &&
    OBJECT_ID_HEX_REGEX.test(value) &&
    mongoose.Types.ObjectId.isValid(value)
  );
};

/**
 * Verifies that the requested workspace exists and that the authenticated
 * user (req.userId) holds an active membership in that workspace.
 *
 * Strictly reads the workspace ID from req.params (never req.body or req.query)
 * and attaches:
 * - req.workspace
 * - req.workspaceId
 * - req.membership
 */
export const requireWorkspaceMember = (options = {}) => {
  const { paramName = "id", populateOrganization = false } = options;

  return async (req, res, next) => {
    try {
      const userId = req.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
      }

      const workspaceId = req.params?.[paramName];

      if (!isStrictObjectId(workspaceId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid workspace ID.",
        });
      }

      let workspaceQuery = Workspace.findById(workspaceId);

      if (populateOrganization) {
        workspaceQuery = workspaceQuery.populate(
          "organizationId",
          "name slug logo"
        );
      }

      const workspace = await workspaceQuery;

      if (!workspace) {
        return res.status(404).json({
          success: false,
          message: "Workspace not found.",
        });
      }

      const membership = await WorkspaceMember.findOne({
        workspaceId: workspace._id,
        userId,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      });

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this workspace.",
        });
      }

      req.workspace = workspace;
      req.workspaceId = workspace._id;
      req.membership = membership;

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Checks whether the verified workspace membership (req.membership) grants
 * the specified RBAC permission.
 *
 * Fails closed (403) if membership is missing, suspended, invalid, or lacks
 * the requested permission (including unknown permission strings).
 * Must be placed after authMiddleware and requireWorkspaceMember.
 */
export const requireWorkspacePermission = (
  permission,
  forbiddenMessage = "You do not have permission to perform this action."
) => {
  return (req, res, next) => {
    const membership = req.membership;

    if (
      !membership ||
      membership.status !== MEMBERSHIP_STATUSES.ACTIVE
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
      });
    }

    if (!hasPermission(membership.role, permission)) {
      return res.status(403).json({
        success: false,
        message: forbiddenMessage,
      });
    }

    next();
  };
};
