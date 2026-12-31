import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import {
  buildAuthPathWithReturnTo,
  DEFAULT_AUTH_REDIRECT,
  getSafeReturnTo,
} from "@/lib/redirect";

const ProtectedRoute = () => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div>Checking authentication...</div>;
  }

  if (!user) {
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
    const safeReturnTo = getSafeReturnTo(
      requestedPath,
      DEFAULT_AUTH_REDIRECT
    );

    return (
      <Navigate
        to={buildAuthPathWithReturnTo("/login", safeReturnTo)}
        state={{ returnTo: safeReturnTo }}
        replace
      />
    );
  }

  return <Outlet />;
};

export default ProtectedRoute;