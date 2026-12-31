import api from "@/lib/api";

export interface OrganizationSettings {
  allowMemberInvites: boolean;
}

export interface Organization {
  _id: string;
  name: string;
  slug: string;
  logo: string;
  ownerId?: string;
  settings?: OrganizationSettings;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationDefaultWorkspace {
  _id: string;
  name: string;
  description: string;
  organizationId: string;
  createdBy: string;
  settings: {
    visibility: "private";
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrganizationRequest {
  name: string;
}

export interface UpdateOrganizationRequest {
  name?: string;
  logo?: string;
  settings?: Partial<OrganizationSettings>;
}

export interface CreateOrganizationResponse {
  success: boolean;
  message: string;
  organization: Organization;
  workspace: OrganizationDefaultWorkspace;
}

export interface OrganizationListResponse {
  success: boolean;
  count: number;
  organizations: Organization[];
}

export interface OrganizationDetailsResponse {
  success: boolean;
  organization: Organization;
}

export interface UpdateOrganizationResponse {
  success: boolean;
  message: string;
  organization: Organization;
}

export interface DeleteOrganizationResponse {
  success: boolean;
  message: string;
}

export const createOrganization = async (
  data: CreateOrganizationRequest
): Promise<CreateOrganizationResponse> => {
  const response = await api.post<CreateOrganizationResponse>(
    "/organizations",
    data
  );
  return response.data;
};

export const getMyOrganizations = async (): Promise<OrganizationListResponse> => {
  const response = await api.get<OrganizationListResponse>("/organizations");
  return response.data;
};

export const getOrganizationById = async (
  id: string
): Promise<OrganizationDetailsResponse> => {
  const response = await api.get<OrganizationDetailsResponse>(
    `/organizations/${encodeURIComponent(id)}`
  );
  return response.data;
};

export const updateOrganization = async (
  id: string,
  data: UpdateOrganizationRequest
): Promise<UpdateOrganizationResponse> => {
  const response = await api.patch<UpdateOrganizationResponse>(
    `/organizations/${encodeURIComponent(id)}`,
    data
  );
  return response.data;
};

export const deleteOrganization = async (
  id: string
): Promise<DeleteOrganizationResponse> => {
  const response = await api.delete<DeleteOrganizationResponse>(
    `/organizations/${encodeURIComponent(id)}`
  );
  return response.data;
};
