import jwt from "jsonwebtoken";

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

const isValidUserId = (value) => {
  return typeof value === "string" && OBJECT_ID_HEX_REGEX.test(value);
};

const authMiddleware = (req, res, next) => {
  try {
    const cookieName =
      process.env.ACCESS_COOKIE_NAME || "syncsphere_access";

    const accessToken = req.cookies?.[cookieName];

    if (!accessToken) {
      return res.status(401).json({
        success: false,
        message: "Access token missing. Please authenticate.",
      });
    }

    const decoded = jwt.verify(
      accessToken,
      process.env.JWT_ACCESS_SECRET,
      { algorithms: ["HS256"] }
    );

    if (!decoded || typeof decoded !== "object" || !isValidUserId(decoded.userId)) {
      return res.status(401).json({
        success: false,
        message: "Access token invalid or expired.",
      });
    }

    req.userId = decoded.userId;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Access token invalid or expired.",
    });
  }
};

export default authMiddleware;
