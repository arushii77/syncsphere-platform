import mongoose from "mongoose";

import User from "../models/User.js";
import Organization from "../models/Organization.js";
import Workspace from "../models/workspace.js";
import WorkspaceMember from "../models/WorkSpaceMember.js";
import WorkspaceInvitation, {
  INVITATION_STATUSES,
} from "../models/WorkspaceInvitation.js";
import { sendEmail } from "../config/mailer.js";
import { MEMBERSHIP_STATUSES, WORKSPACE_ROLES } from "../config/permissions.js";
import { isStrictObjectId } from "../middleware/workspaceAuthMiddleware.js";
import {
  INVITATION_EXPIRY_MS,
  createInvitationTokenPair,
  hashInvitationToken,
} from "../utils/invitationToken.js";
import { escapeHtml } from "../utils/html.js";
import { isPlainObject, normalizeValidEmail } from "../utils/validation.js";

const TOKEN_HEX_REGEX = /^[0-9a-fA-F]{64}$/;

const normalizeInvitationTokenParam = (token) => {
  if (typeof token !== "string") {
    return null;
  }

  const trimmed = token.trim();
  if (!TOKEN_HEX_REGEX.test(trimmed)) {
    return null;
  }

  return trimmed.toLowerCase();
};

const maskEmail = (email) => {
  if (typeof email !== "string") return "";
  const atIndex = email.indexOf("@");
  if (atIndex <= 0) return "";
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const visiblePrefix = local.slice(0, Math.min(2, local.length));
  return `${visiblePrefix}***@${domain}`;
};

const getInvitationClientBaseUrl = () => {
  const configuredUrl =
    typeof process.env.CLIENT_URL === "string"
      ? process.env.CLIENT_URL.trim()
      : "";

  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV === "development") {
    return "http://localhost:5173";
  }

  throw new Error(
    "CLIENT_URL environment variable must be configured to generate invitation URLs."
  );
};

const buildInvitationUrl = (rawToken) => {
  const baseUrl = getInvitationClientBaseUrl();
  return `${baseUrl}/invitations/${rawToken}`;
};

const buildInvitationEmailHtml = ({
  inviterName,
  workspaceName,
  organizationName,
  invitationUrl,
}) => {
  const safeInviter = escapeHtml(inviterName || "A teammate");
  const safeWorkspace = escapeHtml(workspaceName);
  const safeOrganization = escapeHtml(organizationName);
  const safeUrl = escapeHtml(invitationUrl);

  return `
    <h2>You're invited to join ${safeWorkspace} on SyncSphere</h2>
    <p><strong>${safeInviter}</strong> invited you to collaborate in the <strong>${safeWorkspace}</strong> workspace (${safeOrganization}) as a Member.</p>
    <p><a href="${safeUrl}">Review &amp; respond to invitation</a></p>
    <p>If the link above does not open, copy and paste this URL into your browser:</p>
    <p>${safeUrl}</p>
    <p>If you do not have a SyncSphere account yet, register and verify this email address first, then accept the invitation.</p>
    <p>This invitation expires in 7 days.</p>
  `;
};

export const createWorkspaceInvitation = async (req, res, next) => {
  try {
    const workspaceId = req.workspaceId;
    const workspace = req.workspace;
    const requesterId = req.userId;

    if (!requesterId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const organization = await Organization.findById(
      workspace.organizationId
    ).select("name ownerId settings.allowMemberInvites");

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
          "Member invitations are disabled for this organization. Only the organization owner can invite members.",
      });
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const normalizedEmail = normalizeValidEmail(body.email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    const inviter = await User.findById(requesterId).select("name email");

    if (!inviter) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (inviter.email?.toLowerCase() === normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "You cannot invite yourself.",
      });
    }

    // Check only whether this email already belongs to a member of THIS workspace.
    // Do not disclose whether unregistered/non-member emails exist in SyncSphere.
    const existingUser = await User.findOne({
      email: normalizedEmail,
    }).select("_id");

    if (existingUser) {
      const existingMembership = await WorkspaceMember.findOne({
        workspaceId,
        userId: existingUser._id,
      });

      if (existingMembership) {
        return res.status(409).json({
          success: false,
          message: "User is already associated with this workspace.",
        });
      }
    }

    const now = new Date();
    const existingPending = await WorkspaceInvitation.findOne({
      workspaceId,
      email: normalizedEmail,
      status: INVITATION_STATUSES.PENDING,
    });

    if (existingPending) {
      if (existingPending.expiresAt > now) {
        return res.status(409).json({
          success: false,
          message: "A pending invitation already exists for this email.",
        });
      }

      // Mark expired pending record revoked so a fresh invitation can be issued.
      await WorkspaceInvitation.updateOne(
        {
          _id: existingPending._id,
          status: INVITATION_STATUSES.PENDING,
        },
        {
          $set: {
            status: INVITATION_STATUSES.REVOKED,
            revokedAt: now,
            revokedBy: requesterId,
          },
        }
      );
    }

    const { token, tokenHash } = createInvitationTokenPair();
    const invitationUrl = buildInvitationUrl(token);
    const expiresAt = new Date(Date.now() + INVITATION_EXPIRY_MS);

    const invitation = await WorkspaceInvitation.create({
      workspaceId,
      organizationId: organization._id,
      email: normalizedEmail,
      invitedBy: requesterId,
      role: WORKSPACE_ROLES.MEMBER,
      tokenHash,
      status: INVITATION_STATUSES.PENDING,
      expiresAt,
    });

    try {
      await sendEmail({
        to: normalizedEmail,
        subject: `Invitation to join ${workspace.name} on SyncSphere`,
        html: buildInvitationEmailHtml({
          inviterName: inviter.name,
          workspaceName: workspace.name,
          organizationName: organization.name,
          invitationUrl,
        }),
      });
    } catch (emailError) {
      // Roll back the pending invitation if SMTP delivery fails so the inviter can retry.
      await WorkspaceInvitation.deleteOne({ _id: invitation._id });
      throw emailError;
    }

    return res.status(201).json({
      success: true,
      message: "Invitation sent successfully.",
      invitation: {
        _id: invitation._id,
        workspaceId: invitation.workspaceId,
        organizationId: invitation.organizationId,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A pending invitation already exists for this email.",
      });
    }

    next(error);
  }
};

export const getWorkspaceInvitations = async (req, res, next) => {
  try {
    const workspaceId = req.workspaceId;
    const now = new Date();

    const invitations = await WorkspaceInvitation.find({
      workspaceId,
      status: INVITATION_STATUSES.PENDING,
      expiresAt: { $gt: now },
    })
      .populate("invitedBy", "name email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: invitations.length,
      invitations,
    });
  } catch (error) {
    next(error);
  }
};

export const revokeWorkspaceInvitation = async (req, res, next) => {
  try {
    const workspaceId = req.workspaceId;
    const workspace = req.workspace;
    const requesterId = req.userId;
    const { invitationId } = req.params;

    if (!requesterId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isStrictObjectId(invitationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation ID.",
      });
    }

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
          "Member invitations are disabled for this organization. Only the organization owner can manage invitations.",
      });
    }

    const now = new Date();
    const revoked = await WorkspaceInvitation.findOneAndUpdate(
      {
        _id: invitationId,
        workspaceId,
        status: INVITATION_STATUSES.PENDING,
      },
      {
        $set: {
          status: INVITATION_STATUSES.REVOKED,
          revokedAt: now,
          revokedBy: requesterId,
        },
      },
      { new: true }
    );

    if (!revoked) {
      const existing = await WorkspaceInvitation.findOne({
        _id: invitationId,
        workspaceId,
      }).select("status");

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Invitation not found.",
        });
      }

      return res.status(409).json({
        success: false,
        message: "Only pending invitations can be revoked.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Invitation revoked successfully.",
    });
  } catch (error) {
    next(error);
  }
};

export const getMyPendingInvitations = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findById(userId).select("email isEmailVerified");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.isEmailVerified !== true) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email to view invitations.",
      });
    }

    const now = new Date();
    const invitations = await WorkspaceInvitation.find({
      email: user.email.trim().toLowerCase(),
      status: INVITATION_STATUSES.PENDING,
      expiresAt: { $gt: now },
    })
      .populate("workspaceId", "name description organizationId")
      .populate("organizationId", "name slug logo")
      .populate("invitedBy", "name email")
      .sort({ createdAt: -1 });

    const validInvitations = invitations.filter(
      (invitation) =>
        Boolean(invitation.workspaceId) && Boolean(invitation.organizationId)
    );

    return res.status(200).json({
      success: true,
      count: validInvitations.length,
      invitations: validInvitations,
    });
  } catch (error) {
    next(error);
  }
};

export const getInvitationByToken = async (req, res, next) => {
  try {
    const normalizedToken = normalizeInvitationTokenParam(req.params?.token);

    if (!normalizedToken) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation token.",
      });
    }

    const tokenHash = hashInvitationToken(normalizedToken);

    const invitation = await WorkspaceInvitation.findOne({ tokenHash })
      .populate("workspaceId", "name description organizationId")
      .populate("organizationId", "name slug logo")
      .populate("invitedBy", "name");

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found.",
      });
    }

    if (!invitation.workspaceId || !invitation.organizationId) {
      return res.status(404).json({
        success: false,
        message: "Workspace or organization no longer exists.",
      });
    }

    const now = new Date();
    const effectiveStatus =
      invitation.status === INVITATION_STATUSES.PENDING &&
      invitation.expiresAt <= now
        ? "expired"
        : invitation.status;

    return res.status(200).json({
      success: true,
      invitation: {
        status: effectiveStatus,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        maskedEmail: maskEmail(invitation.email),
        workspace: {
          _id: invitation.workspaceId._id,
          name: invitation.workspaceId.name,
          description: invitation.workspaceId.description || "",
        },
        organization: {
          _id: invitation.organizationId._id,
          name: invitation.organizationId.name,
          slug: invitation.organizationId.slug,
          logo: invitation.organizationId.logo || "",
        },
        invitedBy: invitation.invitedBy
          ? { name: invitation.invitedBy.name }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req, res, next) => {
  const userId = req.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  const normalizedToken = normalizeInvitationTokenParam(req.params?.token);

  if (!normalizedToken) {
    return res.status(400).json({
      success: false,
      message: "Invalid invitation token.",
    });
  }

  const tokenHash = hashInvitationToken(normalizedToken);
  const session = await mongoose.startSession();

  try {
    const user = await User.findById(userId).select("email isEmailVerified");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.isEmailVerified !== true) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before accepting an invitation.",
      });
    }

    const userEmail = user.email.trim().toLowerCase();
    let result = null;
    let createdMember = null;
    let targetWorkspace = null;

    await session.withTransaction(async () => {
      const invitation = await WorkspaceInvitation.findOne({ tokenHash }).session(
        session
      );

      if (!invitation) {
        result = { status: 404, message: "Invitation not found." };
        return;
      }

      if (invitation.email !== userEmail) {
        result = {
          status: 403,
          message: "This invitation was sent to a different email address.",
        };
        return;
      }

      const now = new Date();

      if (invitation.status !== INVITATION_STATUSES.PENDING) {
        result = {
          status: 409,
          message: `This invitation has already been ${invitation.status}.`,
        };
        return;
      }

      if (invitation.expiresAt <= now) {
        result = { status: 400, message: "This invitation has expired." };
        return;
      }

      const workspace = await Workspace.findById(
        invitation.workspaceId
      ).session(session);
      const organization = workspace
        ? await Organization.findById(workspace.organizationId).session(session)
        : null;

      if (
        !workspace ||
        !organization ||
        workspace.organizationId.toString() !==
          invitation.organizationId.toString()
      ) {
        result = {
          status: 404,
          message: "Workspace or organization no longer exists.",
        };
        return;
      }

      const existingMembership = await WorkspaceMember.findOne({
        workspaceId: workspace._id,
        userId: user._id,
      }).session(session);

      if (existingMembership) {
        if (existingMembership.status === MEMBERSHIP_STATUSES.SUSPENDED) {
          result = {
            status: 409,
            message:
              "Your membership in this workspace is suspended and cannot be reactivated via invitation.",
          };
          return;
        }

        result = {
          status: 409,
          message: "You are already a member of this workspace.",
        };
        return;
      }

      const consumed = await WorkspaceInvitation.findOneAndUpdate(
        {
          _id: invitation._id,
          tokenHash,
          email: userEmail,
          status: INVITATION_STATUSES.PENDING,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            status: INVITATION_STATUSES.ACCEPTED,
            respondedAt: now,
            respondedBy: user._id,
          },
        },
        { new: true, session }
      );

      if (!consumed) {
        result = {
          status: 409,
          message: "Invitation is no longer valid or was already processed.",
        };
        return;
      }

      const createdMembers = await WorkspaceMember.create(
        [
          {
            workspaceId: workspace._id,
            userId: user._id,
            role: WORKSPACE_ROLES.MEMBER,
            status: MEMBERSHIP_STATUSES.ACTIVE,
          },
        ],
        { session }
      );

      createdMember = createdMembers[0];
      targetWorkspace = workspace;
      result = {
        status: 200,
        message: "Invitation accepted successfully.",
      };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      member: createdMember,
      workspace: {
        _id: targetWorkspace._id,
        name: targetWorkspace.name,
        organizationId: targetWorkspace.organizationId,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You are already a member of this workspace.",
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

export const declineInvitation = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const normalizedToken = normalizeInvitationTokenParam(req.params?.token);

    if (!normalizedToken) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation token.",
      });
    }

    const user = await User.findById(userId).select("email isEmailVerified");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.isEmailVerified !== true) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before declining an invitation.",
      });
    }

    const tokenHash = hashInvitationToken(normalizedToken);
    const userEmail = user.email.trim().toLowerCase();

    const invitation = await WorkspaceInvitation.findOne({ tokenHash });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found.",
      });
    }

    if (invitation.email !== userEmail) {
      return res.status(403).json({
        success: false,
        message: "This invitation was sent to a different email address.",
      });
    }

    if (invitation.status !== INVITATION_STATUSES.PENDING) {
      return res.status(409).json({
        success: false,
        message: `This invitation has already been ${invitation.status}.`,
      });
    }

    const now = new Date();

    if (invitation.expiresAt <= now) {
      return res.status(400).json({
        success: false,
        message: "This invitation has expired.",
      });
    }

    const declined = await WorkspaceInvitation.findOneAndUpdate(
      {
        _id: invitation._id,
        tokenHash,
        email: userEmail,
        status: INVITATION_STATUSES.PENDING,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: INVITATION_STATUSES.DECLINED,
          respondedAt: now,
          respondedBy: user._id,
        },
      },
      { new: true }
    );

    if (!declined) {
      return res.status(409).json({
        success: false,
        message: "Invitation is no longer valid or was already processed.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Invitation declined.",
    });
  } catch (error) {
    next(error);
  }
};
