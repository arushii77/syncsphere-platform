import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";

import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  buildAuthPathWithReturnTo,
  DEFAULT_AUTH_REDIRECT,
  readReturnToFromLocation,
} from "@/lib/redirect";

function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const returnTo = readReturnToFromLocation(location);
  const registerPath = buildAuthPathWithReturnTo("/register", returnTo);
  const authLinkState =
    returnTo !== DEFAULT_AUTH_REDIRECT ? { returnTo } : undefined;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Email and password login
  const handleLogin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");

    try {
      setLoading(true);

      const response = await api.post("/auth/login", {
        email,
        password,
      });

      setUser(response.data.user);

      navigate(returnTo, { replace: true });
    } catch (err: unknown) {
      const apiMessage = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      setError(
        apiMessage ||
          "Login failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  // Google login
  const handleGoogleSuccess = async (
    credentialResponse: CredentialResponse
  ) => {
    setError("");

    try {
      if (!credentialResponse.credential) {
        throw new Error("Google authentication failed.");
      }

      setLoading(true);

      const response = await api.post("/auth/google-login", {
        credential: credentialResponse.credential,
      });

      setUser(response.data.user);

      navigate(returnTo, { replace: true });
    } catch (err: unknown) {
      const apiMessage = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      setError(
        apiMessage ||
          (err instanceof Error ? err.message : undefined) ||
          "Google login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fc] flex flex-col">
      {/* Header */}
      <header className="h-20 flex items-center justify-between px-8 lg:px-16">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center text-white font-bold text-xl">
            S
          </div>

          <span className="text-xl font-bold tracking-tight text-gray-900">
            SyncSphere
          </span>
        </Link>

        <div className="text-sm text-gray-500">
          New to SyncSphere?{" "}
          <Link
            to={registerPath}
            state={authLinkState}
            className="font-semibold text-violet-600 hover:text-violet-700"
          >
            Create account
          </Link>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          {/* Heading */}
          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center mx-auto mb-5">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.7}
                stroke="currentColor"
                className="w-7 h-7"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.118a7.5 7.5 0 0 1 15 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.5-1.632Z"
                />
              </svg>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Welcome back
            </h1>

            <p className="text-gray-500 mt-2 text-sm">
              Sign in to continue to your SyncSphere workspace.
            </p>
          </div>

          {/* Login Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-7 sm:p-9 shadow-sm">
            <form onSubmit={handleLogin} className="space-y-5">
              {/* Email */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email address
                </label>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                  autoComplete="email"
                  className="w-full h-11 px-3.5 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                />
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Password
                  </label>

                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-violet-600 hover:text-violet-700"
                  >
                    Forgot password?
                  </Link>
                </div>

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                    className="w-full h-11 px-3.5 pr-12 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-gray-500 hover:text-violet-600"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3">
                  {error}
                </p>
              )}

              {/* Login Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition shadow-sm"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-6">
              <div className="flex-1 h-px bg-gray-200" />

              <span className="text-xs text-gray-400">
                OR CONTINUE WITH
              </span>

              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* Google Login */}
            <div className="flex justify-center">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() =>
                  setError("Google login failed. Please try again.")
                }
                theme="outline"
                size="large"
                shape="rectangular"
                width="320"
                text="continue_with"
              />
            </div>

            {loading && (
              <p className="text-center text-xs text-gray-400 mt-3">
                Please wait while we authenticate your account.
              </p>
            )}

            {/* Register Link */}
            <p className="text-center text-sm text-gray-500 mt-7">
              Don't have an account?{" "}
              <Link
                to={registerPath}
                state={authLinkState}
                className="font-semibold text-violet-600 hover:text-violet-700"
              >
                Sign up
              </Link>
            </p>
          </div>

          {/* Footer */}
          <p className="text-center text-xs text-gray-400 mt-8">
            © 2026 SyncSphere. All rights reserved.
          </p>
        </div>
      </main>
    </div>
  );
}

export default Login;