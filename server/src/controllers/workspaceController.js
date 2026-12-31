import mongoose from "mongoose";
import User from "../models/User.js";

import Organization from "../models/Organization.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/WorkSpaceMember.js";
import WorkspaceInvitation from "../models/WorkspaceInvitation.js";
import { ASSIGNABLE_MEMBER_ROLES, MEMBERSHIP_STATUSES, WORKSPACE_ROLES } from "../config/permissions.js";
import { canManageMemberRole, canRemoveMember } from "../utils/permissions.js";
import { isStrictObjectId } from "../middleware/workspaceAuthMiddleware.js";
import { isPlainObject } from "../utils/validation.js";

export const createWorkspace = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body.",
      });
    }

    const { name, description, organizationId } = req.body;

    // Validate workspace name
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Workspace name is required.",
      });
    }

    if (name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: "Workspace name cannot exceed 100 characters.",
      });
    }

    // Validate organization ID
    if (!isStrictObjectId(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Valid organization ID is required.",
      });
    }

    // Validate description
    if (
      description !== undefined &&
      (typeof description !== "string" || description.length > 500)
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be a string of maximum 500 characters.",
      });
    }

    // Find organization
    const organization = await Organization.findById(organizationId);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Only organization owner can create workspaces for now.
    if (organization.ownerId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "Only the organization owner can create workspaces.",
      });
    }

    let workspace;

    await session.withTransaction(async () => {
      const workspaces = await Workspace.create(
        [
          {
            name: name.trim(),
            description: description?.trim() || "",
            organizationId: organization._id,
            createdBy: userId,
          },
        ],
        { session }
      );

      workspace = workspaces[0];

      await WorkspaceMember.create(
        [
          {
            workspaceId: workspace._id,
            userId,
            role: WORKSPACE_ROLES.OWNER,
            status: MEMBERSHIP_STATUSES.ACTIVE,
          },
        ],
        { session }
      );
    });

    return res.status(201).json({
      success: true,
      message: "Workspace created successfully.",
      workspace,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A workspace with this name already exists in this organization.",
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

export const getMyWorkspaces = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // Find user's active memberships
    const memberships = await WorkspaceMember.find({
      userId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }).select("workspaceId role");

    const workspaceIds = memberships.map(
      (membership) => membership.workspaceId
    );

    // Fetch accessible workspaces
    const workspaces = await Workspace.find({
      _id: { $in: workspaceIds },
    })
      .populate("organizationId", "name slug logo")
      .sort({ createdAt: -1 });

    // Attach the user's role to each workspace and exclude orphaned workspaces.
    const membershipMap = new Map(
      memberships.map((membership) => [
        membership.workspaceId.toString(),
        membership.role,
      ])
    );

    const result = workspaces
      .filter((workspace) => Boolean(workspace.organizationId))
      .map((workspace) => ({
        ...workspace.toObject(),
        role: membershipMap.get(workspace._id.toString()),
      }));

    return res.status(200).json({
      success: true,
      count: result.length,
      workspaces: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceById = async (req, res, next) => {
  try {
    // Workspace and active membership are verified and loaded by middleware.
    const workspace = req.workspace;
    const membership = req.membership;

    if (!workspace.organizationId) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    return res.status(200).json({
      success: true,
      workspace: {
        ...workspace.toObject(),
        role: membership.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateWorkspace = async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body.",
      });
    }

    const { name, description, settings } = req.body;

    // Workspace, active membership, and workspace:update permission verified by middleware.
    const workspace = req.workspace;

    // Validate and update name
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Workspace name cannot be empty.",
        });
      }

      if (name.trim().length > 100) {
        return res.status(400).json({
          success: false,
          message: "Workspace name cannot exceed 100 characters.",
        });
      }

      workspace.name = name.trim();
    }

    // Validate and update description
    if (description !== undefined) {
      if (
        typeof description !== "string" ||
        description.length > 500
      ) {
        return res.status(400).json({
          success: false,
          message: "Description must be a string of maximum 500 characters.",
        });
      }

      workspace.description = description.trim();
    }

    // Validate and update settings
    if (settings !== undefined) {
      if (
        typeof settings !== "object" ||
        settings === null ||
        Array.isArray(settings)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid workspace settings.",
        });
      }

      if (settings.visibility !== undefined) {
        if (settings.visibility !== "private") {
          return res.status(400).json({
            success: false,
            message: "Invalid workspace visibility.",
          });
        }

        workspace.settings.visibility = settings.visibility;
      }
    }

    await workspace.save();

    return res.status(200).json({
      success: true,
      message: "Workspace updated successfully.",
      workspace,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A workspace with this name already exists in this organization.",
      });
    }

    next(error);
  }
};

export const deleteWorkspace = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    // Workspace, active membership, and workspace:delete permission verified by middleware.
    const workspace = req.workspace;

    // Delete memberships and workspace transactionally
    await session.withTransaction(async () => {
      await WorkspaceMember.deleteMany(
        { workspaceId: workspace._id },
        { session }
      );

      await WorkspaceInvitation.deleteMany(
        { workspaceId: workspace._id },
        { session }
      );

      await User.updateMany(
        { activeWorkspaceId: workspace._id },
        { $set: { activeWorkspaceId: null } },
        { session }
      );

      await Workspace.deleteOne(
        { _id: workspace._id },
        { session }
      );
    });

    return res.status(200).json({
      success: true,
      message: "Workspace and its memberships deleted successfully.",
    });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

const getSafeRequestBody = (body) => {
  return isPlainObject(body) ? body : {};
};

export const addWorkspaceMember = async (req, res, next) => {
  try {
    const workspaceId = req.workspaceId;
    const workspace = req.workspace;
    const requesterId = req.userId;

    // Enforce organization invitation setting before processing input or querying users.
    const organization = await Organization.findById(
      workspace.organizationId
    ).select("ownerId settings.allowMemberInvites");

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    const allowMemberInvites =
      organization.settings?.allowMemberInvites !== false;
    const isOrganizationOwner =
      organization.ownerId?.toString() === requesterId.toString();

    if (!allowMemberInvites && !isOrganizationOwner) {
      return res.status(403).json({
        success: false,
        message:
          "Member invitations are disabled for this organization. Only the organization owner can add members.",
      });
    }

    const { email } = getSafeRequestBody(req.body);

    // Validate and normalize email
    if (typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      !normalizedEmail ||
      normalizedEmail.length > MAX_EMAIL_LENGTH ||
      !EMAIL_FORMAT_REGEX.test(normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    // Only allow adding verified registered users
    const user = await User.findOne({
      email: normalizedEmail,
      isEmailVerified: true,
    }).select("_id name email profilePicture isEmailVerified");

    if (!user || user.isEmailVerified !== true) {
      return res.status(404).json({
        success: false,
        message: "No verified registered user found with this email.",
      });
    }

    // Prevent duplicate membership (including suspended memberships; never auto-reactivate)
    const existingMembership = await WorkspaceMember.findOne({
      workspaceId,
      userId: user._id,
    });

    if (existingMembership) {
      return res.status(409).json({
        success: false,
        message: "User is already associated with this workspace.",
      });
    }

    // Always assign role and status server-side
    const membership = await WorkspaceMember.create({
      workspaceId,
      userId: user._id,
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    return res.status(201).json({
      success: true,
      message: "Member added successfully.",
      member: {
        ...membership.toObject(),
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          profilePicture: user.profilePicture,
        },
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "User is already associated with this workspace.",
      });
    }

    next(error);
  }
};

export const getWorkspaceMembers = async (req, res, next) => {
  try {
    // Workspace, active membership, and members:read permission verified by middleware.
    const workspaceId = req.workspaceId;

    // Fetch all active workspace members
    const members = await WorkspaceMember.find({
      workspaceId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    })
      .populate("userId", "name email profilePicture")
      .sort({ joinedAt: 1 });

    return res.status(200).json({
      success: true,
      count: members.length,
      members,
    });
  } catch (error) {
    next(error);
  }
};

export const updateWorkspaceMemberRole = async (req, res, next) => {
  try {
    const { userId: targetUserId } = req.params;
    const workspaceId = req.workspaceId;
    const requesterId = req.userId;
    const requesterMembership = req.membership;
    const { role } = getSafeRequestBody(req.body);

    if (!isStrictObjectId(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace or user ID.",
      });
    }

    // Only assignable non-owner roles can be set here.
    if (typeof role !== "string" || !ASSIGNABLE_MEMBER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be either admin or member.",
      });
    }

    if (requesterId.toString() === targetUserId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own role.",
      });
    }

    const targetMembership = await WorkspaceMember.findOne({
      workspaceId,
      userId: targetUserId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    if (!targetMembership) {
      return res.status(404).json({
        success: false,
        message: "Workspace member not found.",
      });
    }

    // Enforce owner protection, owner-only admin promotion, and admin restrictions.
    if (!canManageMemberRole(requesterMembership.role, targetMembership.role, role)) {
      if (targetMembership.role === WORKSPACE_ROLES.OWNER) {
        return res.status(403).json({
          success: false,
          message: "Workspace owner role cannot be changed here.",
        });
      }

      if (
        requesterMembership.role === WORKSPACE_ROLES.ADMIN &&
        targetMembership.role !== WORKSPACE_ROLES.MEMBER
      ) {
        return res.status(403).json({
          success: false,
          message: "Admins can only update member roles.",
        });
      }

      if (
        requesterMembership.role === WORKSPACE_ROLES.ADMIN &&
        role === WORKSPACE_ROLES.ADMIN
      ) {
        return res.status(403).json({
          success: false,
          message: "Only workspace owners can promote members to admin.",
        });
      }

      return res.status(403).json({
        success: false,
        message: "You are not allowed to update this member's role.",
      });
    }

    // Atomic conditional update prevents concurrent role/status races.
    const updatedMembership = await WorkspaceMember.findOneAndUpdate(
      {
        _id: targetMembership._id,
        workspaceId,
        userId: targetUserId,
        status: MEMBERSHIP_STATUSES.ACTIVE,
        role: targetMembership.role,
      },
      {
        $set: { role },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedMembership) {
      return res.status(409).json({
        success: false,
        message:
          "Member role could not be updated due to a concurrent change. Please retry.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Member role updated successfully.",
      member: updatedMembership,
    });
  } catch (error) {
    next(error);
  }
};

export const removeWorkspaceMember = async (req, res, next) => {
  try {
    const { userId: targetUserId } = req.params;
    const workspaceId = req.workspaceId;
    const requesterId = req.userId;
    const requesterMembership = req.membership;

    // Validate target user ID
    if (!isStrictObjectId(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace or user ID.",
      });
    }

    // Prevent removing yourself through this endpoint
    if (requesterId.toString() === targetUserId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You cannot remove yourself using this endpoint.",
      });
    }

    // Find target member regardless of status so suspended records are preserved explicitly.
    const targetMembership = await WorkspaceMember.findOne({
      workspaceId,
      userId: targetUserId,
    });

    if (!targetMembership) {
      return res.status(404).json({
        success: false,
        message: "Workspace member not found.",
      });
    }

    // Enforce owner protection and admin hierarchy restrictions before status conflict responses.
    if (!canRemoveMember(requesterMembership.role, targetMembership.role)) {
      if (targetMembership.role === WORKSPACE_ROLES.OWNER) {
        return res.status(403).json({
          success: false,
          message: "Workspace owner cannot be removed.",
        });
      }

      if (
        requesterMembership.role === WORKSPACE_ROLES.ADMIN &&
        targetMembership.role === WORKSPACE_ROLES.ADMIN
      ) {
        return res.status(403).json({
          success: false,
          message: "Admins cannot remove other admins.",
        });
      }

      return res.status(403).json({
        success: false,
        message: "You are not allowed to remove workspace members.",
      });
    }

    // Preserve suspended membership records; do not permanently delete them here.
    if (targetMembership.status === MEMBERSHIP_STATUSES.SUSPENDED) {
      return res.status(409).json({
        success: false,
        message: "Suspended members cannot be permanently removed.",
      });
    }

    if (targetMembership.status !== MEMBERSHIP_STATUSES.ACTIVE) {
      return res.status(409).json({
        success: false,
        message: "Only active workspace members can be removed.",
      });
    }

    // Atomic conditional delete prevents removing a member whose role/status changed concurrently.
    const deletedMembership = await WorkspaceMember.findOneAndDelete({
      _id: targetMembership._id,
      workspaceId,
      userId: targetUserId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      role: targetMembership.role,
    });

    if (!deletedMembership) {
      return res.status(409).json({
        success: false,
        message:
          "Member could not be removed due to a concurrent change. Please retry.",
      });
    }

    await User.updateOne(
      { _id: targetUserId, activeWorkspaceId: workspaceId },
      { $set: { activeWorkspaceId: null } }
    );

    return res.status(200).json({
      success: true,
      message: "Workspace member removed successfully.",
    });
  } catch (error) {
    next(error);
  }
};

export const selectActiveWorkspace = async (req, res, next) => {
  try {
    const userId = req.userId;
    // Workspace and active membership are verified and loaded by middleware.
    const workspace = req.workspace;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!workspace.organizationId) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Recheck active membership immediately before persisting activeWorkspaceId
    // to narrow concurrent suspension/removal races.
    const activeMembership = await WorkspaceMember.findOne({
      workspaceId: workspace._id,
      userId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    if (!activeMembership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
      });
    }

    // Save selected workspace
    await User.findByIdAndUpdate(userId, {
      activeWorkspaceId: workspace._id,
    });

    return res.status(200).json({
      success: true,
      message: "Workspace selected successfully.",
      activeWorkspace: {
        ...workspace.toObject(),
        role: activeMembership.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getActiveWorkspace = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findById(userId).select("activeWorkspaceId");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (!user.activeWorkspaceId) {
      return res.status(200).json({
        success: true,
        activeWorkspace: null,
        message: "No active workspace selected.",
      });
    }

    const workspace = await Workspace.findById(
      user.activeWorkspaceId
    ).populate("organizationId", "name slug logo");

    // Check whether the user still has active membership and parent organization exists.
    const membership =
      workspace && workspace.organizationId
        ? await WorkspaceMember.findOne({
            workspaceId: workspace._id,
            userId,
            status: MEMBERSHIP_STATUSES.ACTIVE,
          })
        : null;

    if (!workspace || !workspace.organizationId || !membership) {
      await User.findByIdAndUpdate(userId, {
        activeWorkspaceId: null,
      });

      return res.status(200).json({
        success: true,
        activeWorkspace: null,
        message: "No accessible active workspace found.",
      });
    }

    return res.status(200).json({
      success: true,
      activeWorkspace: {
        ...workspace.toObject(),
        role: membership.role,
      },
    });
  } catch (error) {
    next(error);
  }
};