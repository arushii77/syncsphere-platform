import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import api from "@/lib/api";
import { useAuth } from "./AuthContext";

// 1. Workspace structure
export interface Workspace {
  _id: string;
  name: string;
  description: string;
  role: "owner" | "admin" | "member";
  organizationId: {
    _id: string;
    name: string;
    slug: string;
    logo: string;
  };
}

// 2. API response structures
interface WorkspacesResponse {
  success: boolean;
  count: number;
  workspaces: Workspace[];
}

interface ActiveWorkspaceResponse {
  success: boolean;
  activeWorkspace: Workspace | null;
}

// 3. Context structure
interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  loading: boolean;
  switching: boolean;
  error: string;

  refreshWorkspaces: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
}

// 4. Create context
const WorkspaceContext = createContext<
  WorkspaceContextType | undefined
>(undefined);

// 5. Provider
export const WorkspaceProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { user, loading: authLoading } = useAuth();

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] =
    useState<Workspace | null>(null);

  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");

  // 6. Fetch available and active workspaces
  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [workspacesResponse, activeResponse] =
        await Promise.all([
          api.get<WorkspacesResponse>("/workspaces"),
          api.get<ActiveWorkspaceResponse>("/workspaces/active"),
        ]);

      setWorkspaces(
        workspacesResponse.data.workspaces || []
      );

      setCurrentWorkspace(
        activeResponse.data.activeWorkspace || null
      );
    } catch (error: any) {
      console.error("Failed to fetch workspaces:", error);

      setError(
        error.response?.data?.message ||
          "Failed to load workspaces."
      );
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  // 7. Fetch workspaces after authentication
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setError("");
      setLoading(false);
      return;
    }

    refreshWorkspaces();
  }, [authLoading, user?._id, refreshWorkspaces]);

  // 8. Switch active workspace
  const switchWorkspace = async (workspaceId: string) => {
    if (
      workspaceId === currentWorkspace?._id ||
      switching
    ) {
      return;
    }

    try {
      setSwitching(true);
      setError("");

      const response = await api.patch<{
        success: boolean;
        activeWorkspace: Workspace;
      }>(`/workspaces/${workspaceId}/select`);

      if (response.data.success) {
        setCurrentWorkspace(
          response.data.activeWorkspace
        );
      }
    } catch (error: any) {
      console.error("Workspace switching failed:", error);

      setError(
        error.response?.data?.message ||
          "Unable to switch workspace."
      );

      throw error;
    } finally {
      setSwitching(false);
    }
  };

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        currentWorkspace,
        loading,
        switching,
        error,
        refreshWorkspaces,
        switchWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

// 9. Custom hook
export const useWorkspace = () => {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error(
      "useWorkspace must be used inside WorkspaceProvider"
    );
  }

  return context;
};