import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  GoogleLogin,
  type CredentialResponse,
} from "@react-oauth/google";

import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  buildAuthPathWithReturnTo,
  DEFAULT_AUTH_REDIRECT,
  readReturnToFromLocation,
} from "@/lib/redirect";

function Register() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const returnTo = readReturnToFromLocation(location);
  const loginPath = buildAuthPathWithReturnTo("/login", returnTo);
  const verifyEmailPath = buildAuthPathWithReturnTo("/verify-email", returnTo);
  const authLinkState =
    returnTo !== DEFAULT_AUTH_REDIRECT ? { returnTo } : undefined;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Email and password registration
  const handleRegister = async (
    e: React.SubmitEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      await api.post("/auth/register", {
        name,
        email,
        password,
      });

      navigate(verifyEmailPath, {
        state:
          returnTo !== DEFAULT_AUTH_REDIRECT
            ? { email, returnTo }
            : { email },
      });
    } catch (err: unknown) {
      const apiMessage = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      setError(
        apiMessage ||
          "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Google registration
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
          "Google sign-up failed. Please try again."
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
          Already have an account?{" "}
          <Link
            to={loginPath}
            state={authLinkState}
            className="font-semibold text-violet-600 hover:text-violet-700"
          >
            Sign in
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
                  d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM3 20.118a7.5 7.5 0 0 1 15 0A17.933 17.933 0 0 1 10.5 21.75c-2.676 0-5.216-.584-7.5-1.632Z"
                />
              </svg>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Create your account
            </h1>

            <p className="text-gray-500 mt-2 text-sm">
              Start collaborating with your team on SyncSphere.
            </p>
          </div>

          {/* Registration Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-7 sm:p-9 shadow-sm">

            <form onSubmit={handleRegister} className="space-y-4">

              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Full name
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                  autoComplete="name"
                  className="w-full h-11 px-3.5 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                />
              </div>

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
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Password
                </label>

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                    autoComplete="new-password"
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

                <p className="text-xs text-gray-400 mt-1.5">
                  Use at least 8 characters.
                </p>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Confirm password
                </label>

                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) =>
                      setConfirmPassword(e.target.value)
                    }
                    placeholder="Re-enter your password"
                    required
                    autoComplete="new-password"
                    className="w-full h-11 px-3.5 pr-12 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-gray-500 hover:text-violet-600"
                  >
                    {showConfirmPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3">
                  {error}
                </p>
              )}

              {/* Register Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition shadow-sm"
              >
                {loading ? "Creating account..." : "Create account"}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 my-6">
              <div className="flex-1 h-px bg-gray-200" />

              <span className="text-xs text-gray-400">
                OR SIGN UP WITH
              </span>

              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* Google Sign Up */}
            <div className="flex justify-center">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() =>
                  setError(
                    "Google sign-up failed. Please try again."
                  )
                }
                theme="outline"
                size="large"
                shape="rectangular"
                width="320"
                text="signup_with"
              />
            </div>

            {/* Login Link */}
            <p className="text-center text-sm text-gray-500 mt-7">
              Already have an account?{" "}
              <Link
                to={loginPath}
                state={authLinkState}
                className="font-semibold text-violet-600 hover:text-violet-700"
              >
                Sign in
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

export default Register;