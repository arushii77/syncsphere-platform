import express from "express";
import {
  registerUser,
  verifyEmail,
  resendVerificationOTP,
  loginUser,
  refreshToken,
  logoutUser,
  getCurrentUser,
  forgotPassword,
  resetPassword,
  googleLogin
} from "../controllers/authcontroller.js";
import { loginLimiter, refreshLimiter } from "../middleware/authRateLimiter.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Registration
router.post("/register", registerUser);
router.post("/verify-email", verifyEmail);
router.post("/resend-otp", resendVerificationOTP);

// Login
router.post("/login", loginLimiter, loginUser);

// Refresh token
router.post("/refresh", refreshLimiter, refreshToken);

// Logout
router.post("/logout", logoutUser);

// Get current user
router.get("/me",authMiddleware, getCurrentUser);

// Forgot password
router.post("/forgot-password", forgotPassword);

//Reset password
router.post("/reset-password", resetPassword);

// Google OAuth login
router.post("/google-login", googleLogin);

export default router;