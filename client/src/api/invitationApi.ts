import api from "@/lib/api";
import type { WorkspaceMemberDocument } from "@/api/memberApi";

export type InvitationStatus = "pending" | "accepted" | "declined" | "revoked";
export type InvitationPreviewStatus = InvitationStatus | "expired";
export type InvitationRole = "member";

export interface InvitationUserSummary {
  _id: string;
  name: string;
  email: string;
}

export interface InvitationWorkspaceSummary {
  _id: string;
  name: string;
  description: string;
}

export interface InvitationOrganizationSummary {
  _id: string;
  name: string;
  slug: string;
  logo: string;
}

export interface CreateWorkspaceInvitationRequest {
  email: string;
}

export interface CreatedWorkspaceInvitation {
  _id: string;
  workspaceId: string;
  organizationId: string;
  email: string;
  role: InvitationRole;
  status: "pending";
  expiresAt: string;
  createdAt: string;
}

export interface CreateWorkspaceInvitationResponse {
  success: boolean;
  message: string;
  invitation: CreatedWorkspaceInvitation;
}

export interface WorkspaceInvitationItem {
  _id: string;
  workspaceId: string;
  organizationId: string;
  email: string;
  invitedBy: InvitationUserSummary | null;
  role: InvitationRole;
  status: "pending";
  expiresAt: string;
  respondedAt: string | null;
  respondedBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceInvitationsListResponse {
  success: boolean;
  count: number;
  invitations: WorkspaceInvitationItem[];
}

export interface RevokeWorkspaceInvitationResponse {
  success: boolean;
  message: string;
}

export interface UserPendingInvitationWorkspace
  extends InvitationWorkspaceSummary {
  organizationId: string;
}

export interface UserPendingInvitation {
  _id: string;
  workspaceId: UserPendingInvitationWorkspace;
  organizationId: InvitationOrganizationSummary;
  email: string;
  invitedBy: InvitationUserSummary | null;
  role: InvitationRole;
  status: "pending";
  expiresAt: string;
  respondedAt: string | null;
  respondedBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPendingInvitationsResponse {
  success: boolean;
  count: number;
  invitations: UserPendingInvitation[];
}

export interface InvitationPreview {
  status: InvitationPreviewStatus;
  role: InvitationRole;
  expiresAt: string;
  maskedEmail: string;
  workspace: InvitationWorkspaceSummary;
  organization: InvitationOrganizationSummary;
  invitedBy: { name: string } | null;
}

export interface InvitationPreviewResponse {
  success: boolean;
  invitation: InvitationPreview;
}

export interface AcceptedInvitationWorkspace {
  _id: string;
  name: string;
  organizationId: string;
}

export interface AcceptInvitationResponse {
  success: boolean;
  message: string;
  member: WorkspaceMemberDocument;
  workspace: AcceptedInvitationWorkspace;
}

export interface DeclineInvitationResponse {
  success: boolean;
  message: string;
}

export const createWorkspaceInvitation = async (
  workspaceId: string,
  data: CreateWorkspaceInvitationRequest
): Promise<CreateWorkspaceInvitationResponse> => {
  const response = await api.post<CreateWorkspaceInvitationResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
    data
  );
  return response.data;
};

export const getWorkspaceInvitations = async (
  workspaceId: string
): Promise<WorkspaceInvitationsListResponse> => {
  const response = await api.get<WorkspaceInvitationsListResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invitations`
  );
  return response.data;
};

export const revokeWorkspaceInvitation = async (
  workspaceId: string,
  invitationId: string
): Promise<RevokeWorkspaceInvitationResponse> => {
  const response = await api.delete<RevokeWorkspaceInvitationResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`
  );
  return response.data;
};

export const getMyPendingInvitations =
  async (): Promise<UserPendingInvitationsResponse> => {
    const response =
      await api.get<UserPendingInvitationsResponse>("/invitations/pending");
    return response.data;
  };

export const getInvitationByToken = async (
  token: string
): Promise<InvitationPreviewResponse> => {
  const response = await api.get<InvitationPreviewResponse>(
    `/invitations/${encodeURIComponent(token)}`
  );
  return response.data;
};

export const acceptInvitation = async (
  token: string
): Promise<AcceptInvitationResponse> => {
  const response = await api.post<AcceptInvitationResponse>(
    `/invitations/${encodeURIComponent(token)}/accept`
  );
  return response.data;
};

export const declineInvitation = async (
  token: string
): Promise<DeclineInvitationResponse> => {
  const response = await api.post<DeclineInvitationResponse>(
    `/invitations/${encodeURIComponent(token)}/decline`
  );
  return response.data;
};
