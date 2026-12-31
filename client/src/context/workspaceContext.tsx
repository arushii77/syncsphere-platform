import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import axios from "axios";

import {
  getActiveWorkspace,
  getMyWorkspaces,
  selectWorkspace,
  type Workspace,
} from "@/api/workspaceApi";
import { useAuth } from "./AuthContext";

export type { Workspace };

interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  loading: boolean;
  switching: boolean;
  error: string;

  refreshWorkspaces: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined
);

export const WorkspaceProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { user, loading: authLoading } = useAuth();
  const userId = user?._id ?? null;

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(userId);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  const refreshWorkspaces = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    if (!userId) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setError("");
      setLoadedForUserId(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [workspacesData, activeData] = await Promise.all([
        getMyWorkspaces(),
        getActiveWorkspace(),
      ]);

      if (
        requestId !== requestIdRef.current ||
        activeUserIdRef.current !== userId
      ) {
        return;
      }

      setWorkspaces(workspacesData.workspaces || []);
      setCurrentWorkspace(activeData.activeWorkspace || null);
      setLoadedForUserId(userId);
    } catch (err: unknown) {
      if (
        requestId !== requestIdRef.current ||
        activeUserIdRef.current !== userId
      ) {
        return;
      }

      console.error("Failed to fetch workspaces:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        setError(
          err.response?.data?.message || "Failed to load workspaces."
        );
      } else {
        setError("Failed to load workspaces.");
      }

      setLoadedForUserId(userId);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    if (authLoading || !userId) {
      requestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    Promise.all([getMyWorkspaces(), getActiveWorkspace()])
      .then(([workspacesData, activeData]) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setWorkspaces(workspacesData.workspaces || []);
        setCurrentWorkspace(activeData.activeWorkspace || null);
        setError("");
        setLoadedForUserId(userId);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        console.error("Failed to fetch workspaces:", err);

        if (axios.isAxiosError<{ message?: string }>(err)) {
          setError(
            err.response?.data?.message || "Failed to load workspaces."
          );
        } else {
          setError("Failed to load workspaces.");
        }

        setLoadedForUserId(userId);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId]);

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      const requestUserId = userId;
      if (!requestUserId || workspaceId === currentWorkspace?._id || switching) {
        return;
      }

      try {
        setSwitching(true);
        setError("");

        const data = await selectWorkspace(workspaceId);

        if (activeUserIdRef.current !== requestUserId) {
          return;
        }

        if (data.success) {
          setCurrentWorkspace(data.activeWorkspace);
        }
      } catch (err: unknown) {
        if (activeUserIdRef.current !== requestUserId) {
          return;
        }

        console.error("Workspace switching failed:", err);

        if (axios.isAxiosError<{ message?: string }>(err)) {
          setError(
            err.response?.data?.message || "Unable to switch workspace."
          );
        } else {
          setError("Unable to switch workspace.");
        }

        throw err;
      } finally {
        if (activeUserIdRef.current === requestUserId) {
          setSwitching(false);
        }
      }
    },
    [userId, currentWorkspace?._id, switching]
  );

  const isStale = Boolean(userId) && loadedForUserId !== userId;
  const visibleWorkspaces = userId && !isStale ? workspaces : [];
  const visibleCurrentWorkspace = userId && !isStale ? currentWorkspace : null;
  const visibleError = userId && !isStale ? error : "";
  const visibleLoading =
    authLoading || (Boolean(userId) && (loading || isStale));

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces: visibleWorkspaces,
        currentWorkspace: visibleCurrentWorkspace,
        loading: visibleLoading,
        switching,
        error: visibleError,
        refreshWorkspaces,
        switchWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useWorkspace = () => {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }

  return context;
};
