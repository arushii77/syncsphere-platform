import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";

import "./index.css";

import App from "./App.tsx";
import { AuthProvider } from "./context/AuthContext";
import { OrganizationProvider } from "./context/OrganizationContext";
import { WorkspaceProvider } from "./context/workspaceContext.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GoogleOAuthProvider
      clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}
    >
      <AuthProvider>
        <OrganizationProvider>
          <WorkspaceProvider>
            <App />
          </WorkspaceProvider>
        </OrganizationProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  </StrictMode>
);