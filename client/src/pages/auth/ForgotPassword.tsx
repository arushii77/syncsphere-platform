import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "@/lib/api";

function ForgotPassword() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setLoading(true);

      const response = await api.post("/auth/forgot-password", {
        email,
      });

      setMessage(
        response.data.message ||
          "If an account exists, a password reset code has been sent."
      );

      navigate("/reset-password", {
        state: { email },
      });
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          "Unable to process your request. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fc] flex flex-col">
      {/* Header */}
      <header className="h-20 flex items-center px-8 lg:px-16">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center text-white font-bold text-xl">
            S
          </div>

          <span className="text-xl font-bold tracking-tight text-gray-900">
            SyncSphere
          </span>
        </Link>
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
                  d="M16.5 10.5V6.75a4.5 4.5 0 0 0-9 0v3.75m-.75 0h10.5A2.25 2.25 0 0 1 19.5 12.75v6A2.25 2.25 0 0 1 17.25 21h-10.5A2.25 2.25 0 0 1 4.5 18.75v-6A2.25 2.25 0 0 1 6.75 10.5Z"
                />
              </svg>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Forgot your password?
            </h1>

            <p className="text-gray-500 mt-2 text-sm leading-6">
              Enter your registered email address and we'll send you a
              password reset code.
            </p>
          </div>

          {/* Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-7 sm:p-9 shadow-sm">
            <form onSubmit={handleSubmit} className="space-y-5">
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
                  className="w-full h-11 px-3.5 rounded-lg border border-gray-200 bg-white text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                />
              </div>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3">
                  {error}
                </p>
              )}

              {message && (
                <p className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg p-3">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-sm font-semibold transition shadow-sm"
              >
                {loading ? "Sending code..." : "Send reset code"}
              </button>
            </form>
          </div>

          {/* Back to Login */}
          <div className="text-center mt-7">
            <Link
              to="/login"
              className="text-sm text-gray-500 hover:text-violet-600 transition"
            >
              ← Back to sign in
            </Link>
          </div>

          <p className="text-center text-xs text-gray-400 mt-8">
            © 2026 SyncSphere. All rights reserved.
          </p>
        </div>
      </main>
    </div>
  );
}

export default ForgotPassword;