import crypto from "crypto";
import jwt from "jsonwebtoken";

// Generate short-lived access token
export const generateAccessToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
};

// Generate cryptographically secure refresh token
export const generateRefreshToken = () => {
  return crypto.randomBytes(64).toString("hex");
};

// Hash refresh token before storing in database
export const hashRefreshToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

// Set access token in HTTP-only cookie
export const setAccessTokenCookie = (res, token) => {
  res.cookie(
    process.env.ACCESS_COOKIE_NAME || "syncsphere_access",
    token,
    {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true",
      sameSite: process.env.COOKIE_SAME_SITE || "lax",
      maxAge: 15 * 60 * 1000,
      path: "/",
    }
  );
};

// Set refresh token in HTTP-only cookie
export const setRefreshTokenCookie = (res, token) => {
  res.cookie(
    process.env.REFRESH_COOKIE_NAME || "syncsphere_refresh",
    token,
    {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true",
      sameSite: process.env.COOKIE_SAME_SITE || "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/api/auth",
    }
  );
};

// Clear both authentication cookies
export const clearAuthCookies = (res) => {
  const commonOptions = {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: process.env.COOKIE_SAME_SITE || "lax",
  };

  res.clearCookie(
    process.env.ACCESS_COOKIE_NAME || "syncsphere_access",
    { ...commonOptions, path: "/" }
  );

  res.clearCookie(
    process.env.REFRESH_COOKIE_NAME || "syncsphere_refresh",
    { ...commonOptions, path: "/api/auth" }
  );
};