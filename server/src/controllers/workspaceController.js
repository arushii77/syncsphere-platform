import mongoose from "mongoose";
import User from "../models/User.js";

import Organization from "../models/Organization.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/WorkSpaceMember.js";

export const createWorkspace = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const { name, description, organizationId } = req.body;
    const userId = req.userId;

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
    if (!organizationId || !mongoose.Types.ObjectId.isValid(organizationId)) {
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
            role: "owner",
            status: "active",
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

    // Find user's active memberships
    const memberships = await WorkspaceMember.find({
      userId,
      status: "active",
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

    // Attach the user's role to each workspace
    const membershipMap = new Map(
      memberships.map((membership) => [
        membership.workspaceId.toString(),
        membership.role,
      ])
    );

    const result = workspaces.map((workspace) => ({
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
    const { id } = req.params;
    const userId = req.userId;

    // Validate workspace ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    // Check workspace existence
    const workspace = await Workspace.findById(id).populate(
      "organizationId",
      "name slug logo"
    );

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Check active membership
    const membership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId,
      status: "active",
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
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
    const { id } = req.params;
    const userId = req.userId;
    const { name, description, settings } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    const membership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId,
      status: "active",
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
      });
    }

    // Only workspace owner can update for now
    if (membership.role !== "owner") {
      return res.status(403).json({
        success: false,
        message: "Only workspace owners can update this workspace.",
      });
    }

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
    const { id } = req.params;
    const userId = req.userId;

    // Validate workspace ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    // Find workspace
    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Check active membership
    const membership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId,
      status: "active",
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
      });
    }

    // Only workspace owner can delete
    if (membership.role !== "owner") {
      return res.status(403).json({
        success: false,
        message: "Only workspace owners can delete this workspace.",
      });
    }

    // Delete memberships and workspace transactionally
    await session.withTransaction(async () => {
      await WorkspaceMember.deleteMany(
        { workspaceId: workspace._id },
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

export const addWorkspaceMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { email } = req.body;
    const requesterId = req.userId;

    // Validate workspace ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    // Validate email
    if (!email || typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    // Find workspace
    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Check requester's membership
    const requesterMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: requesterId,
      status: "active",
    });

    if (
      !requesterMembership ||
      !["owner", "admin"].includes(requesterMembership.role)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to add members to this workspace.",
      });
    }

    // Find target user
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("_id name email profilePicture");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No registered user found with this email.",
      });
    }

    // Prevent duplicate membership
    const existingMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: user._id,
    });

    if (existingMembership) {
      return res.status(409).json({
        success: false,
        message: "User is already associated with this workspace.",
      });
    }

    // Create membership
    const membership = await WorkspaceMember.create({
      workspaceId: id,
      userId: user._id,
      role: "member",
      status: "active",
    });

    return res.status(201).json({
      success: true,
      message: "Member added successfully.",
      member: {
        ...membership.toObject(),
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceMembers = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.userId;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    // Check workspace existence
    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Check requester membership
    const requesterMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId,
      status: "active",
    });

    if (!requesterMembership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this workspace.",
      });
    }

    // Fetch all active workspace members
    const members = await WorkspaceMember.find({
      workspaceId: id,
      status: "active",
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
    const { id, userId: targetUserId } = req.params;
    const requesterId = req.userId;
    const { role } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(targetUserId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace or user ID.",
      });
    }

    // Only admin and member roles can be assigned here.
    if (!["admin", "member"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be either admin or member.",
      });
    }

    if (requesterId === targetUserId) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own role.",
      });
    }

    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    const requesterMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: requesterId,
      status: "active",
    });

    if (
      !requesterMembership ||
      !["owner", "admin"].includes(requesterMembership.role)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to manage workspace members.",
      });
    }

    const targetMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: targetUserId,
      status: "active",
    });

    if (!targetMembership) {
      return res.status(404).json({
        success: false,
        message: "Workspace member not found.",
      });
    }

    // Admins cannot modify another admin's role.
    if (
      requesterMembership.role === "admin" &&
      targetMembership.role !== "member"
    ) {
      return res.status(403).json({
        success: false,
        message: "Admins can only update member roles.",
      });
    }

    if (targetMembership.role === "owner") {
      return res.status(403).json({
        success: false,
        message: "Workspace owner role cannot be changed here.",
      });
    }

    targetMembership.role = role;
    await targetMembership.save();

    return res.status(200).json({
      success: true,
      message: "Member role updated successfully.",
      member: targetMembership,
    });
  } catch (error) {
    next(error);
  }
};

export const removeWorkspaceMember = async (req, res, next) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const requesterId = req.userId;

    // Validate IDs
    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(targetUserId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace or user ID.",
      });
    }

    // Prevent removing yourself through this endpoint
    if (requesterId.toString() === targetUserId) {
      return res.status(403).json({
        success: false,
        message: "You cannot remove yourself using this endpoint.",
      });
    }

    const workspace = await Workspace.findById(id);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Check requester membership
    const requesterMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: requesterId,
      status: "active",
    });

    if (
      !requesterMembership ||
      !["owner", "admin"].includes(requesterMembership.role)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to remove workspace members.",
      });
    }

    // Find target member
    const targetMembership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId: targetUserId,
      status: "active",
    });

    if (!targetMembership) {
      return res.status(404).json({
        success: false,
        message: "Workspace member not found.",
      });
    }

    // Owner cannot be removed through this endpoint
    if (targetMembership.role === "owner") {
      return res.status(403).json({
        success: false,
        message: "Workspace owner cannot be removed.",
      });
    }

    // Admin cannot remove another admin
    if (
      requesterMembership.role === "admin" &&
      targetMembership.role === "admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Admins cannot remove other admins.",
      });
    }

    await targetMembership.deleteOne();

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
    const { id } = req.params;
    const userId = req.userId;

    // Validate workspace ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID.",
      });
    }

    // Check workspace existence
    const workspace = await Workspace.findById(id).populate(
      "organizationId",
      "name slug logo"
    );

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found.",
      });
    }

    // Verify active membership
    const membership = await WorkspaceMember.findOne({
      workspaceId: id,
      userId,
      status: "active",
    });

    if (!membership) {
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
        role: membership.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getActiveWorkspace = async (req, res, next) => {
  try {
    const userId = req.userId;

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

    // Check whether the user still has active membership
    const membership = workspace
      ? await WorkspaceMember.findOne({
          workspaceId: workspace._id,
          userId,
          status: "active",
        })
      : null;

    if (!workspace || !membership) {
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