import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import jwt from "jsonwebtoken";

import authMiddleware from "../src/middleware/authMiddleware.js";

const TEST_SECRET = "phase7-test-access-secret-value-at-least-32-chars";
const OTHER_SECRET = "phase7-wrong-access-secret-value-at-least-32-chars";
const VALID_USER_ID = "507f191e810c19729de860ea";
const COOKIE_NAME = "syncsphere_access";

function createMockRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

let savedSecret;
let savedCookieName;

beforeEach(() => {
  savedSecret = process.env.JWT_ACCESS_SECRET;
  savedCookieName = process.env.ACCESS_COOKIE_NAME;
  process.env.JWT_ACCESS_SECRET = TEST_SECRET;
  delete process.env.ACCESS_COOKIE_NAME;
});

afterEach(() => {
  if (savedSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
  else process.env.JWT_ACCESS_SECRET = savedSecret;

  if (savedCookieName === undefined) delete process.env.ACCESS_COOKIE_NAME;
  else process.env.ACCESS_COOKIE_NAME = savedCookieName;
});

describe("Phase 7B: authMiddleware", () => {
  it("returns 401 when access cookie is missing", () => {
    const req = { cookies: {} };
    const res = createMockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(req.userId, undefined);
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.body, {
      success: false,
      message: "Access token missing. Please authenticate.",
    });
  });

  it("returns 401 for an invalid JWT signature", () => {
    const token = jwt.sign({ userId: VALID_USER_ID }, OTHER_SECRET, {
      algorithm: "HS256",
      expiresIn: "15m",
    });
    const req = { cookies: { [COOKIE_NAME]: token } };
    const res = createMockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(req.userId, undefined);
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.body, {
      success: false,
      message: "Access token invalid or expired.",
    });
  });

  it("returns 401 for an expired JWT", () => {
    const token = jwt.sign({ userId: VALID_USER_ID }, TEST_SECRET, {
      algorithm: "HS256",
      expiresIn: -10,
    });
    const req = { cookies: { [COOKIE_NAME]: token } };
    const res = createMockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(req.userId, undefined);
    assert.equal(res.statusCode, 401);
  });

  it("returns 401 for an unsupported JWT algorithm (HS384 / none)", () => {
    const hs384Token = jwt.sign({ userId: VALID_USER_ID }, TEST_SECRET, {
      algorithm: "HS384",
      expiresIn: "15m",
    });
    const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const nonePayload = Buffer.from(JSON.stringify({ userId: VALID_USER_ID })).toString("base64url");
    const noneToken = `${noneHeader}.${nonePayload}.`;

    for (const token of [hs384Token, noneToken]) {
      const req = { cookies: { [COOKIE_NAME]: token } };
      const res = createMockRes();
      let nextCalled = false;

      authMiddleware(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(req.userId, undefined);
      assert.equal(res.statusCode, 401);
    }
  });

  it("returns 401 for malformed token strings", () => {
    for (const token of ["not-a-jwt", "a.b.c", "   "]) {
      const req = { cookies: { [COOKIE_NAME]: token } };
      const res = createMockRes();
      let nextCalled = false;

      authMiddleware(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(req.userId, undefined);
      assert.equal(res.statusCode, 401);
    }
  });

  it("attaches req.userId and calls next() for a valid HS256 token", () => {
    const token = jwt.sign({ userId: VALID_USER_ID }, TEST_SECRET, {
      algorithm: "HS256",
      expiresIn: "15m",
    });
    const req = { cookies: { [COOKIE_NAME]: token } };
    const res = createMockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.userId, VALID_USER_ID);
    assert.equal(res.statusCode, null);
  });

  it("returns 401 for a validly signed token missing userId", () => {
    const token = jwt.sign({ role: "owner" }, TEST_SECRET, {
      algorithm: "HS256",
      expiresIn: "15m",
    });
    const req = { cookies: { [COOKIE_NAME]: token } };
    const res = createMockRes();
    let nextCalled = false;

    authMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(req.userId, undefined);
    assert.equal(res.statusCode, 401);
  });

  it("returns 401 for validly signed tokens with malformed or non-string userId", () => {
    const badUserIds = ["", "twelvechars!", "507f191e810c19729de860ez", 123456, { $ne: null }, null];

    for (const userId of badUserIds) {
      const token = jwt.sign({ userId }, TEST_SECRET, {
        algorithm: "HS256",
        expiresIn: "15m",
      });
      const req = { cookies: { [COOKIE_NAME]: token } };
      const res = createMockRes();
      let nextCalled = false;

      authMiddleware(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false, `Expected rejection for userId=${String(userId)}`);
      assert.equal(req.userId, undefined);
      assert.equal(res.statusCode, 401);
    }
  });
});
