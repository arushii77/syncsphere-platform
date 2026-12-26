import jwt from "jsonwebtoken";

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
      process.env.JWT_ACCESS_SECRET
    );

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