import api from "@/lib/api";
import type { WorkspaceRole } from "@/api/workspaceApi";

export type AssignableMemberRole = "admin" | "member";
export type MembershipStatus = "active" | "suspended";

export interface MemberUser {
  _id: string;
  name: string;
  email: string;
  profilePicture: string;
}

/**
 * Workspace member record returned by GET /workspaces/:id/members
 * where userId is populated with safe user fields.
 */
export interface WorkspaceMember {
  _id: string;
  workspaceId: string;
  userId: MemberUser;
  role: WorkspaceRole;
  status: MembershipStatus;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Unpopulated workspace member record returned by PATCH role update.
 */
export interface WorkspaceMemberDocument {
  _id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  status: MembershipStatus;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Member record returned by POST /workspaces/:id/members, where userId is
 * an ObjectId string and safe user fields are attached under `user`.
 */
export interface AddedWorkspaceMember extends WorkspaceMemberDocument {
  user: MemberUser;
}

export interface AddWorkspaceMemberRequest {
  email: string;
}

export interface UpdateWorkspaceMemberRoleRequest {
  role: AssignableMemberRole;
}

export interface WorkspaceMembersListResponse {
  success: boolean;
  count: number;
  members: WorkspaceMember[];
}

export interface AddWorkspaceMemberResponse {
  success: boolean;
  message: string;
  member: AddedWorkspaceMember;
}

export interface UpdateWorkspaceMemberRoleResponse {
  success: boolean;
  message: string;
  member: WorkspaceMemberDocument;
}

export interface RemoveWorkspaceMemberResponse {
  success: boolean;
  message: string;
}

export const getWorkspaceMembers = async (
  workspaceId: string
): Promise<WorkspaceMembersListResponse> => {
  const response = await api.get<WorkspaceMembersListResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members`
  );
  return response.data;
};

export const addWorkspaceMember = async (
  workspaceId: string,
  email: string
): Promise<AddWorkspaceMemberResponse> => {
  const payload: AddWorkspaceMemberRequest = { email };
  const response = await api.post<AddWorkspaceMemberResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members`,
    payload
  );
  return response.data;
};

export const updateWorkspaceMemberRole = async (
  workspaceId: string,
  userId: string,
  role: AssignableMemberRole
): Promise<UpdateWorkspaceMemberRoleResponse> => {
  const payload: UpdateWorkspaceMemberRoleRequest = { role };
  const response = await api.patch<UpdateWorkspaceMemberRoleResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`,
    payload
  );
  return response.data;
};

export const removeWorkspaceMember = async (
  workspaceId: string,
  userId: string
): Promise<RemoveWorkspaceMemberResponse> => {
  const response = await api.delete<RemoveWorkspaceMemberResponse>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}`
  );
  return response.data;
};
