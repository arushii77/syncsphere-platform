import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  buildAuthPathWithReturnTo,
  DEFAULT_AUTH_REDIRECT,
  readReturnToFromLocation,
} from "@/lib/redirect";

function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const returnTo = readReturnToFromLocation(location);
  const registerPath = buildAuthPathWithReturnTo("/register", returnTo);
  const registerLinkState =
    returnTo !== DEFAULT_AUTH_REDIRECT ? { returnTo } : undefined;

  const email = location.state?.email || "";

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Countdown timer
  useEffect(() => {
    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          return 0;
        }

        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  // Handle OTP input
  const handleOtpChange = (value: string, index: number) => {
    if (!/^\d?$/.test(value)) return;

    const updatedOtp = [...otp];
    updatedOtp[index] = value;
    setOtp(updatedOtp);

    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  // Handle backspace
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    index: number
  ) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    }
  };

  // Handle OTP paste
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();

    const pastedValue = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    const updatedOtp = ["", "", "", "", "", ""];

    pastedValue.split("").forEach((digit, index) => {
      updatedOtp[index] = digit;
    });

    setOtp(updatedOtp);

    const nextIndex = Math.min(pastedValue.length, 5);
    document.getElementById(`otp-${nextIndex}`)?.focus();
  };

  // Verify email
  const handleVerify = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!email) {
      setError("Email address is missing. Please register again.");
      return;
    }

    const enteredOtp = otp.join("");

    if (enteredOtp.length !== 6) {
      setError("Please enter the complete six-digit code.");
      return;
    }

    try {
      setLoading(true);

      const response = await api.post("/auth/verify-email", {
        email,
        otp: enteredOtp,
      });

      setUser(response.data.user);

      setMessage(
        returnTo === DEFAULT_AUTH_REDIRECT
          ? "Email verified! Redirecting to your dashboard..."
          : "Email verified! Redirecting..."
      );

      setTimeout(() => {
        navigate(returnTo, { replace: true });
      }, 1000);
    } catch (err: unknown) {
      const apiMessage = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      setError(
        apiMessage ||
          "Verification failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Resend OTP
  const handleResend = async () => {
    setError("");
    setMessage("");

    if (!email) {
      setError("Email address is missing. Please register again.");
      return;
    }

    try {
      setResending(true);

      const response = await api.post("/auth/resend-otp", {
        email,
      });

      setMessage(response.data.message || "A new OTP has been sent.");

      setCountdown(60);
      setOtp(["", "", "", "", "", ""]);

      document.getElementById("otp-0")?.focus();
    } catch (err: unknown) {
      const apiMessage = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      const errorMessage =
        apiMessage ||
        "Unable to resend OTP. Please try again.";

      const match = errorMessage.match(/(\d+)\s*seconds?/i);

      if (match) {
        setCountdown(parseInt(match[1], 10));
        setError("");
      } else {
        setError(errorMessage);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fc] flex flex-col">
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

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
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
                  d="M21.75 7.5v9a2.25 2.25 0 0 1-2.25 2.25h-15A2.25 2.25 0 0 1 2.25 16.5v-9m19.5 0A2.25 2.25 0 0 0 19.5 5.25h-15A2.25 2.25 0 0 0 2.25 7.5m19.5 0-9.75 6.75L2.25 7.5"
                />
              </svg>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Verify your email
            </h1>

            <p className="text-gray-500 mt-2 text-sm leading-6">
              We've sent a six-digit verification code to:
            </p>

            <p className="text-sm font-semibold text-gray-800 mt-1">
              {email || "Email not available"}
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-7 sm:p-9 shadow-sm">
            <form onSubmit={handleVerify}>
              <label className="block text-sm font-medium text-gray-700 mb-4 text-center">
                Enter verification code
              </label>

              <div className="flex justify-center gap-2 sm:gap-3">
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    id={`otp-${index}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    onChange={(e) =>
                      handleOtpChange(e.target.value, index)
                    }
                    onKeyDown={(e) => handleKeyDown(e, index)}
                    onPaste={index === 0 ? handlePaste : undefined}
                    className="w-11 h-12 sm:w-12 sm:h-14 rounded-lg border border-gray-200 text-center text-xl font-semibold text-gray-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                  />
                ))}
              </div>

              <p className="text-xs text-gray-400 text-center mt-4">
                The verification code expires after 10 minutes.
              </p>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3 mt-5">
                  {error}
                </p>
              )}

              {message && (
                <p className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg p-3 mt-5">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  otp.some((digit) => !digit) ||
                  !email
                }
                className="w-full h-11 mt-7 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition shadow-sm"
              >
                {loading ? "Verifying..." : "Verify email"}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-gray-500">
              Didn't receive the code?{" "}
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || countdown > 0 || !email}
                className="text-violet-600 font-semibold hover:text-violet-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resending
                  ? "Sending..."
                  : countdown > 0
                    ? `Resend available in ${countdown}s`
                    : "Resend code"}
              </button>
            </div>
          </div>

          <div className="text-center mt-7">
            <Link
              to={registerPath}
              state={registerLinkState}
              className="text-sm text-gray-500 hover:text-violet-600 transition"
            >
              ← Back to registration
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

export default VerifyEmail;