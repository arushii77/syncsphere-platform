export const MAX_LOGO_URL_LENGTH = 2048;
export const MAX_EMAIL_LENGTH = 254;
export const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes and validates an email address.
 * Returns normalized lowercase email or null if invalid.
 */
export const normalizeValidEmail = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (
    !normalized ||
    normalized.length > MAX_EMAIL_LENGTH ||
    !EMAIL_FORMAT_REGEX.test(normalized)
  ) {
    return null;
  }

  return normalized;
};

/**
 * Returns true when value is a non-null, non-array object.
 */
export const isPlainObject = (value) => {
  return value !== null && typeof value === "object" && !Array.isArray(value);
};

/**
 * Validates that value is an HTTPS URL without whitespace and within maxLength.
 * Rejects javascript:, data:, http:, and malformed URLs.
 */
export const isValidHttpsUrl = (value, maxLength = MAX_LOGO_URL_LENGTH) => {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > maxLength ||
    /\s/.test(value)
  ) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
};
