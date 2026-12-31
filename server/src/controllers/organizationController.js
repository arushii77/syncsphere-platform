import mongoose from "mongoose";

import Organization from "../models/Organization.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/WorkSpaceMember.js";
import WorkspaceInvitation from "../models/WorkspaceInvitation.js";

import User from "../models/User.js";
import generateSlug from "../utils/generateSlug.js";
import { isStrictObjectId } from "../middleware/workspaceAuthMiddleware.js";
import { MEMBERSHIP_STATUSES, WORKSPACE_ROLES } from "../config/permissions.js";
import { isPlainObject, isValidHttpsUrl, MAX_LOGO_URL_LENGTH } from "../utils/validation.js";

const serializeOrganizationForUser = (organization, userId) => {
  const isOwner = organization.ownerId?.toString() === userId.toString();

  if (isOwner) {
    return organization;
  }

  const orgObject =
    typeof organization.toObject === "function"
      ? organization.toObject()
      : organization;

  return {
    _id: orgObject._id,
    name: orgObject.name,
    slug: orgObject.slug,
    logo: orgObject.logo,
    createdAt: orgObject.createdAt,
    updatedAt: orgObject.updatedAt,
  };
};

export const createOrganization = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body.",
      });
    }

    const { name } = req.body;

    // 1. Validate organization name
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Organization name is required.",
      });
    }

    const trimmedName = name.trim();

    if (trimmedName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Organization name cannot exceed 100 characters.",
      });
    }

    // 2. Get authenticated user's ID
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // 3. Generate a unique organization slug
    const baseSlug = generateSlug(trimmedName);

    if (!baseSlug) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid organization name.",
      });
    }

    let slug = baseSlug;
    let counter = 1;

    while (await Organization.findOne({ slug }).session(session)) {
      counter++;
      slug = `${baseSlug}-${counter}`;
    }

    let organization;
    let workspace;

    // 4. Create all three records in one transaction
    await session.withTransaction(async () => {
      const organizations = await Organization.create(
        [
          {
            name: trimmedName,
            slug,
            ownerId: userId,
          },
        ],
        { session }
      );

      organization = organizations[0];

      const workspaces = await Workspace.create(
        [
          {
            name: "General",
            description: "Default workspace",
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

    // 5. Send response
    return res.status(201).json({
      success: true,
      message: "Organization created successfully.",
      organization,
      workspace,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An organization with this slug already exists. Please try again.",
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

export const getMyOrganizations = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // Find all active workspace memberships of this user
    const workspaceIds = await WorkspaceMember.distinct("workspaceId", {
      userId,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    // Find organizations connected to those workspaces
    const organizationIds = await Workspace.distinct("organizationId", {
      _id: { $in: workspaceIds },
    });

    // Include organizations owned by the user as well
    const organizations = await Organization.find({
      $or: [
        { ownerId: userId },
        { _id: { $in: organizationIds } },
      ],
    }).sort({ createdAt: -1 });

    const sanitizedOrganizations = organizations.map((organization) =>
      serializeOrganizationForUser(organization, userId)
    );

    return res.status(200).json({
      success: true,
      count: sanitizedOrganizations.length,
      organizations: sanitizedOrganizations,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // Validate MongoDB ObjectId
    if (!isStrictObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    // Find organization
    const organization = await Organization.findById(id);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Check whether user owns the organization
    const isOwner = organization.ownerId?.toString() === userId.toString();

    // Avoid membership queries when the requester is already the organization owner.
    let isMember = false;
    if (!isOwner) {
      const workspaces = await Workspace.find({
        organizationId: organization._id,
      }).select("_id");

      const workspaceIds = workspaces.map((workspace) => workspace._id);

      isMember = Boolean(
        await WorkspaceMember.exists({
          workspaceId: { $in: workspaceIds },
          userId,
          status: MEMBERSHIP_STATUSES.ACTIVE,
        })
      );
    }

    if (!isOwner && !isMember) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this organization.",
      });
    }

    return res.status(200).json({
      success: true,
      organization: serializeOrganizationForUser(organization, userId),
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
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

    const { name, logo, settings } = req.body;

    if (!isStrictObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(id);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Only organization owner can update it
    if (organization.ownerId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "Only the organization owner can update this organization.",
      });
    }

    // Validate and update name
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Organization name cannot be empty.",
        });
      }

      if (name.trim().length > 100) {
        return res.status(400).json({
          success: false,
          message: "Organization name cannot exceed 100 characters.",
        });
      }

      organization.name = name.trim();
    }

    // Update logo
    if (logo !== undefined) {
      if (typeof logo !== "string") {
        return res.status(400).json({
          success: false,
          message: "Logo must be a valid string.",
        });
      }

      if (logo !== "" && !isValidHttpsUrl(logo, MAX_LOGO_URL_LENGTH)) {
        return res.status(400).json({
          success: false,
          message: "Logo must be an empty string or a valid HTTPS URL (maximum 2048 characters).",
        });
      }

      organization.logo = logo;
    }

    // Update settings
    if (settings !== undefined) {
      if (
        typeof settings !== "object" ||
        settings === null ||
        Array.isArray(settings)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid settings.",
        });
      }

      if (settings.allowMemberInvites !== undefined) {
        if (typeof settings.allowMemberInvites !== "boolean") {
          return res.status(400).json({
            success: false,
            message: "allowMemberInvites must be a boolean.",
          });
        }

        organization.settings.allowMemberInvites =
          settings.allowMemberInvites;
      }
    }

    await organization.save();

    return res.status(200).json({
      success: true,
      message: "Organization updated successfully.",
      organization,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteOrganization = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const { id } = req.params;
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isStrictObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID.",
      });
    }

    const organization = await Organization.findById(id);

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Only organization owner can delete it
    if (organization.ownerId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "Only the organization owner can delete this organization.",
      });
    }

    await session.withTransaction(async () => {
      // Find all workspaces belonging to organization
      const workspaces = await Workspace.find({
        organizationId: organization._id,
      })
        .select("_id")
        .session(session);

      const workspaceIds = workspaces.map(
        (workspace) => workspace._id
      );

      // Delete all workspace memberships
      await WorkspaceMember.deleteMany(
        { workspaceId: { $in: workspaceIds } },
        { session }
      );

      await WorkspaceInvitation.deleteMany(
        { organizationId: organization._id },
        { session }
      );

      if (workspaceIds.length > 0) {
        await User.updateMany(
          { activeWorkspaceId: { $in: workspaceIds } },
          { $set: { activeWorkspaceId: null } },
          { session }
        );
      }

      // Delete all organization workspaces
      await Workspace.deleteMany(
        { organizationId: organization._id },
        { session }
      );

      // Delete organization
      await Organization.deleteOne(
        { _id: organization._id },
        { session }
      );
    });

    return res.status(200).json({
      success: true,
      message: "Organization and its associated workspaces deleted successfully.",
    });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};