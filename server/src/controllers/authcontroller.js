import mongoose from "mongoose";
import bcrypt from "bcrypt";
import User from "../models/User.js";
import OTP from "../models/OTP.js";
import { generateOTP, hashOTP, verifyOTP } from "../utils/otp.js";
import { sendEmail } from "../config/mailer.js";
import PendingRegistration from "../models/pendingRegistration.js";

import Session from "../models/session.js";
import crypto from "crypto";

import googleClient from "../config/google.js";

import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  setAccessTokenCookie,
  setRefreshTokenCookie,
  clearAuthCookies
} from "../utils/token.js";

export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // 1. Validate required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 2. Check whether an actual account already exists
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    // 3. Hash the password
    const passwordHash = await bcrypt.hash(password, 12);

    // 4. Generate and hash the OTP
    const otp = generateOTP();
    const otpHash = hashOTP(otp);

    // 5. Save temporary registration details
    const pendingRegistration = await PendingRegistration.findOneAndUpdate(
      { email: normalizedEmail },
      {
        $set: {
          name: name.trim(),
          email: normalizedEmail,
          passwordHash,
          otpHash,
          otpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
          otpAttempts: 0,
          otpMaxAttempts: 5,
          otpConsumedAt: null,
          registrationExpiresAt: new Date(
            Date.now() + 24 * 60 * 60 * 1000
          ),
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    // 6. Send verification email
    try {
      await sendEmail({
        to: normalizedEmail,
        subject: "Verify your SyncSphere account",
        html: `
          <h2>Welcome to SyncSphere!</h2>
          <p>Your email verification code is:</p>
          <h1>${otp}</h1>
          <p>This code expires in 10 minutes.</p>
        `,
      });
    } catch (error) {
      await PendingRegistration.findByIdAndDelete(
        pendingRegistration._id
      );

      throw error;
    }

    return res.status(201).json({
      success: true,
      message: "Verification OTP sent to your email.",
    });
  } catch (error) {
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to start registration. Please try again.",
    });
  }
};

export const verifyEmail = async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({
      success: false,
      message: "Email and OTP are required.",
    });
  }

  if (!/^\d{6}$/.test(String(otp))) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid 6-digit OTP.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const session = await mongoose.startSession();

  let result = null;
  let accessToken = null;
  let refreshToken = null;
  let createdUser = null;

  try {
    await session.withTransaction(async () => {
      // 1. Find the pending registration.
      const pending = await PendingRegistration.findOne({
        email: normalizedEmail,
      })
        .select("+passwordHash +otpHash")
        .session(session);

      if (!pending) {
        result = {
          status: 404,
          message: "Registration not found. Please register again.",
        };
        return;
      }

      // 2. Check registration expiry.
      if (pending.registrationExpiresAt <= new Date()) {
        result = {
          status: 400,
          message: "Registration expired. Please register again.",
        };
        return;
      }

      // 3. Check OTP expiry.
      if (pending.otpExpiresAt <= new Date()) {
        result = {
          status: 400,
          message: "OTP expired. Please request a new one.",
        };
        return;
      }

      // 4. Check maximum attempts.
      if (pending.otpAttempts >= pending.otpMaxAttempts) {
        result = {
          status: 429,
          message: "Maximum OTP attempts reached. Request a new OTP.",
        };
        return;
      }

      // 5. Verify OTP.
      const isValidOTP = verifyOTP(
        String(otp),
        pending.otpHash
      );

      if (!isValidOTP) {
        await PendingRegistration.updateOne(
          {
            _id: pending._id,
            otpConsumedAt: null,
            otpAttempts: { $lt: pending.otpMaxAttempts },
          },
          {
            $inc: { otpAttempts: 1 },
          },
          { session }
        );

        result = {
          status: 400,
          message: "Incorrect OTP.",
        };
        return;
      }

      // 6. Atomically consume the OTP.
      const consumed = await PendingRegistration.findOneAndUpdate(
        {
          _id: pending._id,
          otpConsumedAt: null,
          otpExpiresAt: { $gt: new Date() },
          otpAttempts: { $lt: pending.otpMaxAttempts },
        },
        {
          $set: { otpConsumedAt: new Date() },
        },
        {
          new: true,
          session,
        }
      );

      if (!consumed) {
        result = {
          status: 400,
          message: "OTP is no longer valid. Please try again.",
        };
        return;
      }

      // 7. Create the verified user.
      const users = await User.create(
        [
          {
            name: pending.name,
            email: pending.email,
            password: pending.passwordHash,
            isEmailVerified: true,
            authProvider: "local",
          },
        ],
        { session }
      );

      createdUser = users[0];

      // 8. Generate authentication tokens.
      accessToken = generateAccessToken(createdUser._id);
      refreshToken = generateRefreshToken();

      // 9. Create a refresh-token session.
      await Session.create(
        [
          {
            userId: createdUser._id,
            tokenHash: hashRefreshToken(refreshToken),
            familyId: crypto.randomUUID(),
            expiresAt: new Date(
              Date.now() + 7 * 24 * 60 * 60 * 1000
            ),
            userAgent: req.get("user-agent") || "",
            ipAddress: req.ip || "",
          },
        ],
        { session }
      );

      // 10. Delete the temporary registration.
      await PendingRegistration.deleteOne(
        { _id: pending._id },
        { session }
      );

      result = {
        status: 200,
        message: "Email verified and account created successfully.",
      };
    });

    // 11. Set cookies only after the transaction commits.
    if (result.status === 200) {
      setAccessTokenCookie(res, accessToken);
      setRefreshTokenCookie(res, refreshToken);

      return res.status(200).json({
        success: true,
        message: result.message,
        user: {
          _id: createdUser._id,
          name: createdUser.name,
          email: createdUser.email,
          profilePicture: createdUser.profilePicture,
          isEmailVerified: createdUser.isEmailVerified,
          authProvider: createdUser.authProvider,
        },
      });
    }

    return res.status(result.status).json({
      success: false,
      message: result.message,
    });

  } catch (error) {
    console.error("Email verification error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Email verification failed. Please try again.",
    });

  } finally {
    await session.endSession();
  }
};

export const resendVerificationOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const pending = await PendingRegistration.findOne({
      email: normalizedEmail,
    });

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "Registration not found. Please register again.",
      });
    }

    if (pending.registrationExpiresAt <= new Date()) {
      await PendingRegistration.deleteOne({ _id: pending._id });

      return res.status(400).json({
        success: false,
        message: "Registration expired. Please register again.",
      });
    }

    // Enforce a 60-second resend cooldown.
    const cooldown = 60 * 1000;
    const timeSinceLastUpdate = Date.now() - pending.updatedAt.getTime();

    if (timeSinceLastUpdate < cooldown) {
      const remainingSeconds = Math.ceil(
        (cooldown - timeSinceLastUpdate) / 1000
      );

      return res.status(429).json({
        success: false,
        message: `Please wait ${remainingSeconds} seconds before requesting another OTP.`,
      });
    }

    const otp = generateOTP();
    const otpHash = hashOTP(otp);

    pending.otpHash = otpHash;
    pending.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    pending.otpAttempts = 0;
    pending.otpConsumedAt = null;

    await pending.save();

    await sendEmail({
      to: normalizedEmail,
      subject: "Your new SyncSphere verification code",
      html: `
        <h2>Email Verification</h2>
        <p>Your new verification code is:</p>
        <h1>${otp}</h1>
        <p>This code expires in 10 minutes.</p>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "A new verification OTP has been sent.",
    });
  } catch (error) {
    console.error("Resend OTP error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to resend OTP. Please try again.",
    });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    // 2. Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // 3. Find user and explicitly include password
    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password");

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // 4. Check password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // 5. Check email verification
    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in.",
      });
    }

    // 6. Generate access token
    const accessToken = generateAccessToken(user._id);

    // 7. Generate refresh token
    const refreshToken = generateRefreshToken();

    // 8. Hash refresh token
    const tokenHash = hashRefreshToken(refreshToken);

    // 9. Create session in MongoDB
    await Session.create({
      userId: user._id,
      tokenHash,
      familyId: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userAgent: req.headers["user-agent"] || "",
      ipAddress: req.ip || "",
    });

    // 10. Set HTTP-only cookies
    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, refreshToken);

    // 11. Send response
    return res.status(200).json({
      success: true,
      message: "Login successful.",
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        profilePicture: user.profilePicture,
        isEmailVerified: user.isEmailVerified,
        authProvider: user.authProvider,
      },
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again later.",
    });
  }
};

export const refreshToken = async (req, res) => {
  const mongoSession = await mongoose.startSession();

  try {
    const cookieName =
      process.env.REFRESH_COOKIE_NAME || "syncsphere_refresh";

    const oldRefreshToken = req.cookies?.[cookieName];

    if (!oldRefreshToken) {
      clearAuthCookies(res);

      return res.status(401).json({
        success: false,
        message: "Refresh token missing. Please log in again.",
      });
    }

    const oldTokenHash = hashRefreshToken(oldRefreshToken);

    const now = new Date();

    let newAccessToken;
    let newRefreshToken;
    let reuseDetected = false;
    let familyId = null;
    let userId = null;

    await mongoSession.withTransaction(async () => {
      const currentSession = await Session.findOne({
        tokenHash: oldTokenHash,
      }).session(mongoSession);

      if (!currentSession) {
        return;
      }

      familyId = currentSession.familyId;
      userId = currentSession.userId;

      // Detect reuse of an already-revoked refresh token.
      if (currentSession.revokedAt) {
        reuseDetected = true;
        return;
      }

      // Check refresh-token expiry.
      if (currentSession.expiresAt <= now) {
        return;
      }

      // Atomically revoke the old session.
      const revokedSession = await Session.findOneAndUpdate(
        {
          _id: currentSession._id,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            revokedAt: now,
            lastUsedAt: now,
          },
        },
        {
          new: true,
          session: mongoSession,
        }
      );

      if (!revokedSession) {
        reuseDetected = true;
        return;
      }

      // Generate replacement tokens.
      newRefreshToken = generateRefreshToken();
      newAccessToken = generateAccessToken(userId);

      const newSession = await Session.create(
        [
          {
            userId,
            tokenHash: hashRefreshToken(newRefreshToken),
            familyId,
            expiresAt: new Date(
              Date.now() + 7 * 24 * 60 * 60 * 1000
            ),
            userAgent: req.headers["user-agent"] || "",
            ipAddress: req.ip || "",
          },
        ],
        { session: mongoSession }
      );

      // Link old session to its replacement.
      revokedSession.replacedBy = newSession[0]._id;
      await revokedSession.save({ session: mongoSession });
    });

    // Revoke the entire token family if reuse is detected.
    if (reuseDetected && familyId) {
      await Session.updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    if (!newAccessToken || !newRefreshToken) {
      clearAuthCookies(res);

      return res.status(401).json({
        success: false,
        message: reuseDetected
          ? "Refresh token reuse detected. Please log in again."
          : "Refresh token invalid or expired. Please log in again.",
      });
    }

    setAccessTokenCookie(res, newAccessToken);
    setRefreshTokenCookie(res, newRefreshToken);

    return res.status(200).json({
      success: true,
      message: "Session refreshed successfully.",
    });

  } catch (error) {
    console.error("Refresh token error:", error);

    clearAuthCookies(res);

    return res.status(500).json({
      success: false,
      message: "Unable to refresh session.",
    });

  } finally {
    await mongoSession.endSession();
  }
};

export const logoutUser = async (req, res) => {
  try {
    const cookieName =
      process.env.REFRESH_COOKIE_NAME || "syncsphere_refresh";

    const refreshToken = req.cookies?.[cookieName];

    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken);

      await Session.findOneAndUpdate(
        {
          tokenHash,
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
          },
        }
      );
    }

    clearAuthCookies(res);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });

  } catch (error) {
    console.error("Logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log out.",
    });
  }
};

export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select(
      "name email profilePicture isEmailVerified authProvider"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user information.",
    });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
    });

    // Always return the same response to prevent email enumeration.
    const genericResponse = {
      success: true,
      message: "If an account exists, a password reset OTP has been sent.",
    };

    if (!user || user.authProvider !== "local") {
      return res.status(200).json(genericResponse);
    }

    const otp = generateOTP();

    await OTP.findOneAndUpdate(
      {
        userId: user._id,
        purpose: "password_reset",
      },
      {
        $set: {
          otpHash: hashOTP(otp),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 0,
          maxAttempts: 5,
          consumedAt: null,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );

    await sendEmail({
      to: user.email,
      subject: "SyncSphere Password Reset OTP",
      html: `
        <h2>Password Reset</h2>
        <p>Your password reset OTP is:</p>
        <h1>${otp}</h1>
        <p>This OTP expires in 10 minutes.</p>
        <p>If you did not request this, please ignore this email.</p>
      `,
    });

    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(200).json({
      success: true,
      message: "If an account exists, a password reset OTP has been sent.",
    });
  }
};

export const resetPassword = async (req, res) => {
  const mongoSession = await mongoose.startSession();

  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email, OTP and new password are required.",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    let result = null;

    await mongoSession.withTransaction(async () => {
      const user = await User.findOne({
        email: normalizedEmail,
      }).session(mongoSession);

      if (!user || user.authProvider !== "local") {
        result = { status: 400, message: "Invalid or expired OTP." };
        return;
      }

      const resetOTP = await OTP.findOne({
        userId: user._id,
        purpose: "password_reset",
        consumedAt: null,
        expiresAt: { $gt: new Date() },
      })
        .select("+otpHash")
        .session(mongoSession);

      if (!resetOTP || resetOTP.attempts >= resetOTP.maxAttempts) {
        result = { status: 400, message: "Invalid or expired OTP." };
        return;
      }

      const isValid = verifyOTP(otp, resetOTP.otpHash);

      if (!isValid) {
        resetOTP.attempts += 1;
        await resetOTP.save({ session: mongoSession });

        result = { status: 400, message: "Invalid or expired OTP." };
        return;
      }

      const consumedOTP = await OTP.findOneAndUpdate(
        {
          _id: resetOTP._id,
          consumedAt: null,
          expiresAt: { $gt: new Date() },
          attempts: { $lt: resetOTP.maxAttempts },
        },
        {
          $set: { consumedAt: new Date() },
        },
        {
          new: true,
          session: mongoSession,
        }
      );

      if (!consumedOTP) {
        result = { status: 400, message: "Invalid or expired OTP." };
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);

      user.password = passwordHash;
      await user.save({ session: mongoSession });

      await Session.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { session: mongoSession }
      );

      result = { status: 200, message: "Password reset successful. Please log in again." };
    });

    return res.status(result.status).json({
      success: result.status === 200,
      message: result.message,
    });
  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reset password.",
    });
  } finally {
    await mongoSession.endSession();
  }
};

export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({
        success: false,
        message: "Google credential is required.",
      });
    }

    // 1. Verify Google's ID token.
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true
    ) {
      return res.status(401).json({
        success: false,
        message: "Google account information is invalid or unverified.",
      });
    }

    const {
      sub: googleId,
      email,
      name,
      picture,
    } = payload;

    const normalizedEmail = email.trim().toLowerCase();

    // 2. Check whether this Google account already exists.
    let user = await User.findOne({ googleId });

    if (!user) {
      // 3. Check whether this email already has a SyncSphere account.
      const existingUser = await User.findOne({
        email: normalizedEmail,
      });

      if (existingUser) {
        // Only link Google to an already-verified account.
        if (!existingUser.isEmailVerified) {
          return res.status(403).json({
            success: false,
            message: "Please verify your existing email account first.",
          });
        }

        // Prevent linking a Google identity already assigned elsewhere.
        if (
          existingUser.googleId &&
          existingUser.googleId !== googleId
        ) {
          return res.status(409).json({
            success: false,
            message: "This account is already linked to another Google account.",
          });
        }

        // 4. Link Google identity to the existing account.
        existingUser.googleId = googleId;

        if (picture && !existingUser.profilePicture) {
          existingUser.profilePicture = picture;
        }

        await existingUser.save();

        user = existingUser;
      } else {
        // 5. Create a completely new Google account.
        user = await User.create({
          name: name || "SyncSphere User",
          email: normalizedEmail,
          googleId,
          profilePicture: picture || "",
          isEmailVerified: true,
          authProvider: "google",
        });
      }
    }

    // 6. Generate authentication tokens.
    const accessToken = generateAccessToken(user._id);
    const refreshToken = generateRefreshToken();

    // 7. Create a refresh-token session.
    await Session.create({
      userId: user._id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId: crypto.randomUUID(),
      expiresAt: new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ),
      userAgent: req.headers["user-agent"] || "",
      ipAddress: req.ip || "",
    });

    // 8. Set HTTP-only authentication cookies.
    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, refreshToken);

    // 9. Return user information.
    return res.status(200).json({
      success: true,
      message: "Google authentication successful.",
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        profilePicture: user.profilePicture,
        isEmailVerified: user.isEmailVerified,
        authProvider: user.authProvider,
      },
    });

  } catch (error) {
    console.error("Google authentication error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Google account or email is already associated with another account.",
      });
    }

    return res.status(401).json({
      success: false,
      message: "Google authentication failed. Please try again.",
    });
  }
};