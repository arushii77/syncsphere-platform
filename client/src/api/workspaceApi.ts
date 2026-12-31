import api from "@/lib/api";

export type WorkspaceRole = "owner" | "admin" | "member";

export interface WorkspaceSettings {
  visibility: "private";
}

export interface WorkspaceOrganizationSummary {
  _id: string;
  name: string;
  slug: string;
  logo: string;
}

export type WorkspaceOrganizationRef = string | WorkspaceOrganizationSummary;

/**
 * Unpopulated workspace document returned by create and update endpoints.
 */
export interface WorkspaceDocument {
  _id: string;
  name: string;
  description: string;
  organizationId: string;
  createdBy: string;
  settings: WorkspaceSettings;
  createdAt: string;
  updatedAt: string;
}

/**
 * Populated workspace with the authenticated user's role, returned by
 * list, active, detail, and select endpoints.
 */
export interface Workspace {
  _id: string;
  name: string;
  description: string;
  organizationId: WorkspaceOrganizationSummary;
  createdBy?: string;
  settings?: WorkspaceSettings;
  role: WorkspaceRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWorkspaceRequest {
  name: string;
  description?: string;
  organizationId: string;
}

export interface UpdateWorkspaceRequest {
  name?: string;
  description?: string;
  settings?: Partial<WorkspaceSettings>;
}

export interface WorkspaceListResponse {
  success: boolean;
  count: number;
  workspaces: Workspace[];
}

export interface ActiveWorkspaceResponse {
  success: boolean;
  activeWorkspace: Workspace | null;
  message?: string;
}

export interface WorkspaceDetailsResponse {
  success: boolean;
  workspace: Workspace;
}

export interface CreateWorkspaceResponse {
  success: boolean;
  message: string;
  workspace: WorkspaceDocument;
}

export interface UpdateWorkspaceResponse {
  success: boolean;
  message: string;
  workspace: WorkspaceDocument;
}

export interface DeleteWorkspaceResponse {
  success: boolean;
  message: string;
}

export interface SelectWorkspaceResponse {
  success: boolean;
  message: string;
  activeWorkspace: Workspace;
}

export const getMyWorkspaces = async (): Promise<WorkspaceListResponse> => {
  const response = await api.get<WorkspaceListResponse>("/workspaces");
  return response.data;
};

export const getActiveWorkspace =
  async (): Promise<ActiveWorkspaceResponse> => {
    const response =
      await api.get<ActiveWorkspaceResponse>("/workspaces/active");
    return response.data;
  };

export const getWorkspaceById = async (
  id: string
): Promise<WorkspaceDetailsResponse> => {
  const response = await api.get<WorkspaceDetailsResponse>(
    `/workspaces/${encodeURIComponent(id)}`
  );
  return response.data;
};

export const createWorkspace = async (
  data: CreateWorkspaceRequest
): Promise<CreateWorkspaceResponse> => {
  const response = await api.post<CreateWorkspaceResponse>("/workspaces", data);
  return response.data;
};

export const updateWorkspace = async (
  id: string,
  data: UpdateWorkspaceRequest
): Promise<UpdateWorkspaceResponse> => {
  const response = await api.patch<UpdateWorkspaceResponse>(
    `/workspaces/${encodeURIComponent(id)}`,
    data
  );
  return response.data;
};

export const deleteWorkspace = async (
  id: string
): Promise<DeleteWorkspaceResponse> => {
  const response = await api.delete<DeleteWorkspaceResponse>(
    `/workspaces/${encodeURIComponent(id)}`
  );
  return response.data;
};

export const selectWorkspace = async (
  id: string
): Promise<SelectWorkspaceResponse> => {
  const response = await api.patch<SelectWorkspaceResponse>(
    `/workspaces/${encodeURIComponent(id)}/select`
  );
  return response.data;
};
