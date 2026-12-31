import { Buffer } from "buffer";
import crypto from "crypto";

export const INVITATION_TOKEN_BYTES = 32;
export const INVITATION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

/**
 * Generates a cryptographically secure 32-byte random invitation token (64 hex chars).
 * Raw tokens must only be sent to the invitee and never persisted in MongoDB.
 */
export const generateInvitationToken = () => {
  return crypto.randomBytes(INVITATION_TOKEN_BYTES).toString("hex");
};

/**
 * Hashes a raw invitation token using SHA-256 before database lookup or storage.
 */
export const hashInvitationToken = (token) => {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("Invitation token must be a non-empty string.");
  }

  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

/**
 * Generates a raw invitation token together with its SHA-256 hash.
 */
export const createInvitationTokenPair = () => {
  const token = generateInvitationToken();
  const tokenHash = hashInvitationToken(token);

  return { token, tokenHash };
};

/**
 * Constant-time comparison between a raw invitation token and a stored SHA-256 hash.
 */
export const verifyInvitationToken = (token, storedTokenHash) => {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    typeof storedTokenHash !== "string" ||
    !SHA256_HEX_REGEX.test(storedTokenHash)
  ) {
    return false;
  }

  const inputHash = hashInvitationToken(token);

  return crypto.timingSafeEqual(
    Buffer.from(inputHash, "hex"),
    Buffer.from(storedTokenHash, "hex")
  );
};
