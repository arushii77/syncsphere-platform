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
  getMyOrganizations,
  type Organization,
} from "@/api/organizationApi";
import { useAuth } from "./AuthContext";

interface OrganizationContextType {
  organizations: Organization[];
  loading: boolean;
  error: string;

  refreshOrganizations: () => Promise<void>;
  isOrganizationOwner: (org: Organization | null | undefined) => boolean;
}

const OrganizationContext = createContext<
  OrganizationContextType | undefined
>(undefined);

export const OrganizationProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { user, loading: authLoading } = useAuth();
  const userId = user?._id ?? null;

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchOrganizationsForUser = useCallback(async (targetUserId: string) => {
    const requestId = ++requestIdRef.current;

    try {
      setLoading(true);
      setError("");

      const data = await getMyOrganizations();

      if (requestId !== requestIdRef.current) {
        return;
      }

      setOrganizations(data.organizations || []);
      setLoadedForUserId(targetUserId);
    } catch (err: unknown) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      console.error("Failed to fetch organizations:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        setError(
          err.response?.data?.message || "Failed to load organizations."
        );
      } else {
        setError("Failed to load organizations.");
      }
      setLoadedForUserId(targetUserId);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const refreshOrganizations = useCallback(async () => {
    if (!userId) {
      requestIdRef.current += 1;
      setOrganizations([]);
      setError("");
      setLoadedForUserId(null);
      setLoading(false);
      return;
    }

    await fetchOrganizationsForUser(userId);
  }, [userId, fetchOrganizationsForUser]);

  useEffect(() => {
    if (authLoading || !userId) {
      requestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    getMyOrganizations()
      .then((data) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setOrganizations(data.organizations || []);
        setError("");
        setLoadedForUserId(userId);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        console.error("Failed to fetch organizations:", err);

        if (axios.isAxiosError<{ message?: string }>(err)) {
          setError(
            err.response?.data?.message || "Failed to load organizations."
          );
        } else {
          setError("Failed to load organizations.");
        }
        setLoadedForUserId(userId);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId]);

  const isStale = Boolean(userId) && loadedForUserId !== userId;
  const visibleOrganizations = userId && !isStale ? organizations : [];
  const visibleError = userId && !isStale ? error : "";
  const visibleLoading = authLoading || (Boolean(userId) && (loading || isStale));

  const isOrganizationOwner = useCallback(
    (org: Organization | null | undefined): boolean => {
      if (!userId || !org?.ownerId) {
        return false;
      }

      return org.ownerId === userId;
    },
    [userId]
  );

  return (
    <OrganizationContext.Provider
      value={{
        organizations: visibleOrganizations,
        loading: visibleLoading,
        error: visibleError,
        refreshOrganizations,
        isOrganizationOwner,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useOrganization = () => {
  const context = useContext(OrganizationContext);

  if (!context) {
    throw new Error(
      "useOrganization must be used inside OrganizationProvider"
    );
  }

  return context;
};
