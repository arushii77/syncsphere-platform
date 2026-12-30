import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import errorMiddleware from "../src/middleware/errorMiddleware.js";

function invokeErrorMiddleware(err, { nodeEnv = "production", headersSent = false } = {}) {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;

  let statusCode = null;
  let body = null;
  let nextArg = undefined;

  const req = { method: "POST", originalUrl: "/api/test" };
  const res = {
    headersSent,
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  try {
    errorMiddleware(err, req, res, (forwarded) => {
      nextArg = forwarded;
    });
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
  }

  return { statusCode, body, nextArg };
}

let errorLogMock;

beforeEach(() => {
  errorLogMock = mock.method(console, "error", () => {});
});

afterEach(() => {
  mock.restoreAll();
});

describe("Phase 7C: errorMiddleware", () => {
  it("maps Mongoose ValidationError to 400 with joined field messages", () => {
    const err = {
      name: "ValidationError",
      errors: {
        name: { message: "Name is required." },
        email: { message: "Email is invalid." },
      },
    };

    const result = invokeErrorMiddleware(err);
    assert.equal(result.statusCode, 400);
    assert.deepEqual(result.body, {
      success: false,
      message: "Name is required. Email is invalid.",
    });
    assert.equal(errorLogMock.mock.callCount(), 0);
  });

  it("maps ValidationError with empty errors object to generic 400 message", () => {
    const result = invokeErrorMiddleware({ name: "ValidationError", errors: {} });
    assert.equal(result.statusCode, 400);
    assert.deepEqual(result.body, {
      success: false,
      message: "Validation failed.",
    });
  });

  it("maps Mongoose CastError to 400 without leaking raw input value", () => {
    const result = invokeErrorMiddleware({
      name: "CastError",
      path: "_id",
      value: "sensitive-raw-input-12345",
      message: "Cast to ObjectId failed for value sensitive-raw-input-12345",
    });

    assert.equal(result.statusCode, 400);
    assert.deepEqual(result.body, {
      success: false,
      message: "Invalid resource identifier.",
    });
    assert.equal(JSON.stringify(result.body).includes("sensitive-raw-input-12345"), false);
  });

  it("maps MongoDB duplicate-key error (11000) to 409 without leaking DB details", () => {
    const result = invokeErrorMiddleware({
      code: 11000,
      keyPattern: { email: 1 },
      keyValue: { email: "private@example.com" },
      message: "E11000 duplicate key error collection: syncsphere.users",
    });

    assert.equal(result.statusCode, 409);
    assert.deepEqual(result.body, {
      success: false,
      message: "A record with that unique value already exists.",
    });
    const serialized = JSON.stringify(result.body);
    assert.equal(serialized.includes("E11000"), false);
    assert.equal(serialized.includes("syncsphere.users"), false);
    assert.equal(serialized.includes("private@example.com"), false);
  });

  it("handles malformed JSON SyntaxError with statusCode 400", () => {
    const jsonErr = new SyntaxError("Unexpected token } in JSON at position 12");
    jsonErr.statusCode = 400;
    jsonErr.status = 400;
    jsonErr.type = "entity.parse.failed";

    const result = invokeErrorMiddleware(jsonErr);
    assert.equal(result.statusCode, 400);
    assert.equal(result.body.success, false);
    assert.equal(typeof result.body.message, "string");
    assert.equal(result.body.stack, undefined);
  });

  it("preserves explicit application 4xx status and message", () => {
    const appErr = Object.assign(new Error("Workspace quota exceeded."), {
      statusCode: 403,
    });

    const result = invokeErrorMiddleware(appErr, { nodeEnv: "production" });
    assert.equal(result.statusCode, 403);
    assert.deepEqual(result.body, {
      success: false,
      message: "Workspace quota exceeded.",
    });
    assert.equal(errorLogMock.mock.callCount(), 0);
  });

  it("masks explicit 5xx error message in production and logs server-side", () => {
    const err = Object.assign(new Error("Internal replica set auth failure"), {
      statusCode: 503,
    });

    const result = invokeErrorMiddleware(err, { nodeEnv: "production" });
    assert.equal(result.statusCode, 503);
    assert.deepEqual(result.body, {
      success: false,
      message: "Internal Server Error",
    });
    assert.equal(result.body.stack, undefined);
    assert.equal(errorLogMock.mock.callCount(), 1);
  });

  it("exposes explicit 5xx error message outside production without stack in JSON", () => {
    const err = Object.assign(new Error("Replica set unavailable"), {
      statusCode: 503,
    });

    const result = invokeErrorMiddleware(err, { nodeEnv: "development" });
    assert.equal(result.statusCode, 503);
    assert.deepEqual(result.body, {
      success: false,
      message: "Replica set unavailable",
    });
    assert.equal(result.body.stack, undefined);
    assert.equal(errorLogMock.mock.callCount(), 1);
  });

  it("maps unexpected error to 500 without stack in JSON and masks message in production", () => {
    const err = new Error("MONGO_URI connection detail leak");

    const prodResult = invokeErrorMiddleware(err, { nodeEnv: "production" });
    assert.equal(prodResult.statusCode, 500);
    assert.deepEqual(prodResult.body, {
      success: false,
      message: "Internal Server Error",
    });
    assert.equal(prodResult.body.stack, undefined);

    const devResult = invokeErrorMiddleware(err, { nodeEnv: "development" });
    assert.equal(devResult.statusCode, 500);
    assert.deepEqual(devResult.body, {
      success: false,
      message: "MONGO_URI connection detail leak",
    });
    assert.equal(devResult.body.stack, undefined);
    assert.equal(errorLogMock.mock.callCount(), 2);
  });

  it("delegates to next(err) when headersSent is true without writing response", () => {
    const err = new Error("Stream failed after headers");
    const result = invokeErrorMiddleware(err, { headersSent: true });

    assert.equal(result.nextArg, err);
    assert.equal(result.statusCode, null);
    assert.equal(result.body, null);
  });
});
