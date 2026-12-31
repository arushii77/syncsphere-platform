const HTML_ESCAPE_MAP = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
});

const HTML_ESCAPE_REGEX = /[&<>"'`]/g;

/**
 * Escapes untrusted text before interpolating it into HTML templates (e.g. emails).
 */
export const escapeHtml = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).replace(
    HTML_ESCAPE_REGEX,
    (char) => HTML_ESCAPE_MAP[char]
  );
};
