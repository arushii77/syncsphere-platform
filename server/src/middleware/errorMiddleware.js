const errorMiddleware = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const isProduction = process.env.NODE_ENV === "production";

  let statusCode = 500;
  let message = "Internal Server Error";
  let isExpectedError = false;

  if (err?.name === "ValidationError") {
    statusCode = 400;
    const validationMessages = err.errors
      ? Object.values(err.errors)
          .map((fieldError) => fieldError.message)
          .filter(Boolean)
      : [];
    message =
      validationMessages.length > 0
        ? validationMessages.join(" ")
        : "Validation failed.";
    isExpectedError = true;
  } else if (err?.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier.";
    isExpectedError = true;
  } else if (err?.code === 11000) {
    statusCode = 409;
    message = "A record with that unique value already exists.";
    isExpectedError = true;
  } else if (
    Number.isInteger(err?.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode < 600
  ) {
    statusCode = err.statusCode;
    if (statusCode < 500) {
      message = err.message || "Request failed.";
      isExpectedError = true;
    } else {
      message = isProduction
        ? "Internal Server Error"
        : err.message || "Internal Server Error";
    }
  } else if (!isProduction && err?.message) {
    message = err.message;
  }

  if (!isExpectedError || statusCode >= 500) {
    console.error("Unhandled server error:", {
      method: req?.method,
      path: req?.originalUrl,
      statusCode,
      name: err?.name,
      message: err?.message,
      ...(err?.stack ? { stack: err.stack } : {}),
    });
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
};

export default errorMiddleware;
