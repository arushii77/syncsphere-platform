import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import express from "express";
import mongoose from "mongoose";

import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import Workspace from "../src/models/workspace.js";
import WorkspaceMember from "../src/models/WorkSpaceMember.js";
import {
  MEMBERSHIP_STATUSES,
  PERMISSIONS,
  WORKSPACE_ROLES,
} from "../src/config/permissions.js";
import { requireWorkspacePermission } from "../src/middleware/workspaceAuthMiddleware.js";
import { createAddWorkspaceMemberLimiter } from "../src/middleware/workspaceRateLimiter.js";
import {
  addWorkspaceMember,
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
} from "../src/controllers/workspaceController.js";

const ORG_ID = "507f1f77bcf86cd799439001";
const WS_ID = "507f1f77bcf86cd799439011";
const OTHER_WS_ID = "507f1f77bcf86cd799439012";
const ORG_OWNER_ID = "507f191e810c19729de86001";
const WS_OWNER_ID = "507f191e810c19729de86002";
const ADMIN_ID = "507f191e810c19729de86003";
const TARGET_USER_ID = "507f191e810c19729de86004";
const TARGET_MEMBER_DOC_ID = "507f1f77bcf86cd799439055";

function createMockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    getHeader(name) {
      return this.headers[name.toLowerCase()];
    },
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

function mockOrgQuery(orgDoc) {
  return mock.method(Organization, "findById", () => ({
    select: async () => orgDoc,
  }));
}

function mockUserQuery(userDoc) {
  return mock.method(User, "findOne", () => ({
    select: async () => userDoc,
  }));
}

function makeWorkspace() {
  return {
    _id: new mongoose.Types.ObjectId(WS_ID),
    organizationId: new mongoose.Types.ObjectId(ORG_ID),
  };
}

function makeCreatedMembership(doc) {
  return {
    _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
    ...doc,
    toObject() {
      return {
        _id: this._id,
        workspaceId: this.workspaceId,
        userId: this.userId,
        role: this.role,
        status: this.status,
      };
    },
  };
}

afterEach(() => {
  mock.restoreAll();
});

describe("Phase 5: addWorkspaceMember security & validation", () => {
  it("adds a verified user with normalized email and server-assigned role/status", async () => {
    const workspace = makeWorkspace();
    let userFilter = null;
    let createPayload = null;

    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    mock.method(User, "findOne", (filter) => {
      userFilter = filter;
      return {
        select: async () => ({
          _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
          name: "Verified User",
          email: "new.member@example.com",
          profilePicture: "",
          isEmailVerified: true,
        }),
      };
    });
    mock.method(WorkspaceMember, "findOne", async () => null);
    mock.method(WorkspaceMember, "create", async (doc) => {
      createPayload = doc;
      return makeCreatedMembership(doc);
    });

    const req = {
      workspaceId: workspace._id,
      workspace,
      userId: ADMIN_ID,
      body: {
        email: "  New.Member@Example.COM  ",
        role: "owner",
        status: "suspended",
        workspaceId: OTHER_WS_ID,
      },
    };
    const res = createMockRes();
    let nextErr = undefined;

    await addWorkspaceMember(req, res, (err) => {
      nextErr = err;
    });

    assert.equal(nextErr, undefined);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.deepEqual(userFilter, {
      email: "new.member@example.com",
      isEmailVerified: true,
    });
    assert.equal(createPayload.workspaceId.toString(), WS_ID);
    assert.equal(createPayload.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(createPayload.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.equal(res.body.member.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(res.body.member.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.equal("isEmailVerified" in res.body.member.user, false);
  });

  it("handles missing or invalid request bodies cleanly with 400", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    const findUser = mock.method(User, "findOne");

    for (const badBody of [undefined, null, "string-body", [], {}]) {
      const req = {
        workspaceId: makeWorkspace()._id,
        workspace: makeWorkspace(),
        userId: ORG_OWNER_ID,
        body: badBody,
      };
      const res = createMockRes();

      await addWorkspaceMember(req, res, () => {});
      assert.equal(res.statusCode, 400);
      assert.deepEqual(res.body, {
        success: false,
        message: "Valid email is required.",
      });
    }

    assert.equal(findUser.mock.callCount(), 0);
  });

  it("rejects empty, whitespace-only, malformed, non-string, and >254-char emails", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    const findUser = mock.method(User, "findOne");
    const longLocal = "a".repeat(245);
    const badEmails = [
      "",
      "   ",
      "not-an-email",
      "missing@domain",
      "@example.com",
      "user@",
      "bad email@example.com",
      `${longLocal}@example.com`,
      12345,
      { $ne: "" },
      ["a@b.com"],
    ];

    for (const email of badEmails) {
      const req = {
        workspaceId: makeWorkspace()._id,
        workspace: makeWorkspace(),
        userId: ORG_OWNER_ID,
        body: { email },
      };
      const res = createMockRes();

      await addWorkspaceMember(req, res, () => {});
      assert.equal(res.statusCode, 400, `Expected 400 for ${String(email)}`);
    }

    assert.equal(findUser.mock.callCount(), 0);
  });

  it("rejects unverified users and does not create membership", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    mockUserQuery({
      _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
      name: "Unverified User",
      email: "unverified@example.com",
      profilePicture: "",
      isEmailVerified: false,
    });
    const createMember = mock.method(WorkspaceMember, "create");

    const req = {
      workspaceId: makeWorkspace()._id,
      workspace: makeWorkspace(),
      userId: ORG_OWNER_ID,
      body: { email: "unverified@example.com" },
    };
    const res = createMockRes();

    await addWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    assert.equal(createMember.mock.callCount(), 0);
  });

  it("returns 409 for duplicate or suspended existing membership without reactivating", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    mockUserQuery({
      _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
      name: "Suspended User",
      email: "suspended@example.com",
      profilePicture: "",
      isEmailVerified: true,
    });
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      status: MEMBERSHIP_STATUSES.SUSPENDED,
      role: WORKSPACE_ROLES.MEMBER,
    }));
    const createMember = mock.method(WorkspaceMember, "create");

    const req = {
      workspaceId: makeWorkspace()._id,
      workspace: makeWorkspace(),
      userId: ORG_OWNER_ID,
      body: { email: "suspended@example.com" },
    };
    const res = createMockRes();

    await addWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, {
      success: false,
      message: "User is already associated with this workspace.",
    });
    assert.equal(createMember.mock.callCount(), 0);
  });

  it("handles MongoDB duplicate-key error (11000) consistently with 409", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: true },
    });
    mockUserQuery({
      _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
      name: "Race User",
      email: "race@example.com",
      profilePicture: "",
      isEmailVerified: true,
    });
    mock.method(WorkspaceMember, "findOne", async () => null);
    mock.method(WorkspaceMember, "create", async () => {
      const dupErr = new Error("E11000 duplicate key error");
      dupErr.code = 11000;
      throw dupErr;
    });

    const req = {
      workspaceId: makeWorkspace()._id,
      workspace: makeWorkspace(),
      userId: ORG_OWNER_ID,
      body: { email: "race@example.com" },
    };
    const res = createMockRes();
    let forwardedError = undefined;

    await addWorkspaceMember(req, res, (err) => {
      forwardedError = err;
    });

    assert.equal(forwardedError, undefined);
    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, {
      success: false,
      message: "User is already associated with this workspace.",
    });
  });

  it("blocks non-org-owner workspace owners and admins when allowMemberInvites is false", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: false },
    });
    const findUser = mock.method(User, "findOne");

    for (const requesterId of [WS_OWNER_ID, ADMIN_ID]) {
      const req = {
        workspaceId: makeWorkspace()._id,
        workspace: makeWorkspace(),
        userId: requesterId,
        body: { email: "valid@example.com" },
      };
      const res = createMockRes();

      await addWorkspaceMember(req, res, () => {});
      assert.equal(res.statusCode, 403);
      assert.equal(res.body.success, false);
      assert.equal("settings" in res.body, false);
    }

    assert.equal(findUser.mock.callCount(), 0);
  });

  it("allows organization owner override when allowMemberInvites is false", async () => {
    mockOrgQuery({
      _id: new mongoose.Types.ObjectId(ORG_ID),
      ownerId: new mongoose.Types.ObjectId(ORG_OWNER_ID),
      settings: { allowMemberInvites: false },
    });
    mockUserQuery({
      _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
      name: "New User",
      email: "override@example.com",
      profilePicture: "",
      isEmailVerified: true,
    });
    mock.method(WorkspaceMember, "findOne", async () => null);
    mock.method(WorkspaceMember, "create", async (doc) =>
      makeCreatedMembership(doc)
    );

    const req = {
      workspaceId: makeWorkspace()._id,
      workspace: makeWorkspace(),
      userId: ORG_OWNER_ID,
      body: { email: "override@example.com" },
    };
    const res = createMockRes();

    await addWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal("settings" in res.body, false);
  });
});

describe("Phase 5: updateWorkspaceMemberRole policy & atomicity", () => {
  it("blocks admins from updating member roles at the permission middleware", () => {
    const req = {
      membership: {
        role: WORKSPACE_ROLES.ADMIN,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      },
    };
    const res = createMockRes();
    let nextCalled = false;

    requireWorkspacePermission(
      PERMISSIONS.MEMBERS_UPDATE_ROLE,
      "You are not allowed to manage workspace members."
    )(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, {
      success: false,
      message: "You are not allowed to manage workspace members.",
    });
  });

  it("prevents admins from promoting members to admin", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    const update = mock.method(WorkspaceMember, "findOneAndUpdate");

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: ADMIN_ID,
      membership: {
        role: WORKSPACE_ROLES.ADMIN,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    };
    const res = createMockRes();

    await updateWorkspaceMemberRole(req, res, () => {});

    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, {
      success: false,
      message: "Only workspace owners can promote members to admin.",
    });
    assert.equal(update.mock.callCount(), 0);
  });

  it("allows workspace owner to promote a member to admin atomically", async () => {
    let updateFilter = null;
    let updateDoc = null;
    const updatedDoc = {
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: new mongoose.Types.ObjectId(TARGET_USER_ID),
      role: WORKSPACE_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };

    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: updatedDoc._id,
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndUpdate", async (filter, update) => {
      updateFilter = filter;
      updateDoc = update;
      return updatedDoc;
    });

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: {
        role: WORKSPACE_ROLES.OWNER,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    };
    const res = createMockRes();

    await updateWorkspaceMemberRole(req, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.member.role, WORKSPACE_ROLES.ADMIN);
    assert.equal(updateFilter.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(updateFilter.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.deepEqual(updateDoc, { $set: { role: WORKSPACE_ROLES.ADMIN } });
  });

  it("returns 409 when concurrent role/status change prevents atomic update", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndUpdate", async () => null);

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: {
        role: WORKSPACE_ROLES.OWNER,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    };
    const res = createMockRes();

    await updateWorkspaceMemberRole(req, res, () => {});
    assert.equal(res.statusCode, 409);
  });

  it("prevents self-role modification and owner role assignment", async () => {
    const reqSelf = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: WS_OWNER_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    };
    const resSelf = createMockRes();
    await updateWorkspaceMemberRole(reqSelf, resSelf, () => {});
    assert.equal(resSelf.statusCode, 403);

    const reqOwner = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.OWNER },
    };
    const resOwner = createMockRes();
    await updateWorkspaceMemberRole(reqOwner, resOwner, () => {});
    assert.equal(resOwner.statusCode, 400);
  });
});

describe("Phase 5: removeWorkspaceMember & suspended membership preservation", () => {
  it("preserves suspended member records and returns 409 without clearing activeWorkspaceId", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.SUSPENDED,
    }));
    const findOneAndDelete = mock.method(WorkspaceMember, "findOneAndDelete");
    const updateUser = mock.method(User, "updateOne");

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    };
    const res = createMockRes();

    await removeWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, {
      success: false,
      message: "Suspended members cannot be permanently removed.",
    });
    assert.equal(findOneAndDelete.mock.callCount(), 0);
    assert.equal(updateUser.mock.callCount(), 0);
  });

  it("removes active member atomically and clears scoped activeWorkspaceId", async () => {
    const memberDocId = new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID);
    let deleteFilter = null;
    let userFilter = null;

    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: memberDocId,
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndDelete", async (filter) => {
      deleteFilter = filter;
      return { _id: memberDocId };
    });
    mock.method(User, "updateOne", async (filter) => {
      userFilter = filter;
      return { modifiedCount: 1 };
    });

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: ADMIN_ID,
      membership: { role: WORKSPACE_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    };
    const res = createMockRes();

    await removeWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(deleteFilter.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.equal(deleteFilter.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(userFilter._id, TARGET_USER_ID);
    assert.equal(userFilter.activeWorkspaceId.toString(), WS_ID);
  });

  it("returns 409 without clearing activeWorkspaceId on concurrent member change", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_DOC_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndDelete", async () => null);
    const updateUser = mock.method(User, "updateOne");

    const req = {
      workspaceId: makeWorkspace()._id,
      userId: WS_OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    };
    const res = createMockRes();

    await removeWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 409);
    assert.equal(updateUser.mock.callCount(), 0);
  });
});

describe("Phase 5: WorkspaceMember schema & member-add rate limiter", () => {
  it("requires status and preserves unique { workspaceId, userId } index", () => {
    assert.equal(WorkspaceMember.schema.path("status").isRequired, true);
    const indexes = WorkspaceMember.schema.indexes();
    assert.ok(
      indexes.some(
        ([spec, opts]) =>
          spec.workspaceId === 1 && spec.userId === 1 && opts?.unique === true
      )
    );
    assert.ok(
      indexes.some(([spec]) => spec.userId === 1 && spec.status === 1)
    );
  });

  it("limits member additions to 10 requests per 15 minutes per authenticated user", async () => {
    const app = express();
    const limiter = createAddWorkspaceMemberLimiter();

    app.post(
      "/test/:id/members",
      (req, _res, next) => {
        req.userId = req.get("x-test-user");
        next();
      },
      limiter,
      (_req, res) => {
        res.status(201).json({ success: true });
      }
    );

    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}/test/${WS_ID}/members`;

      // First 10 requests for USER_A succeed
      for (let i = 0; i < 10; i++) {
        const resp = await fetch(baseUrl, {
          method: "POST",
          headers: { "x-test-user": WS_OWNER_ID },
        });
        assert.equal(resp.status, 201, `Request ${i + 1} should pass`);
      }

      // 11th request for USER_A is rate-limited (429)
      const limitedResp = await fetch(baseUrl, {
        method: "POST",
        headers: { "x-test-user": WS_OWNER_ID },
      });
      assert.equal(limitedResp.status, 429);
      const limitedBody = await limitedResp.json();
      assert.equal(limitedBody.success, false);

      // Different authenticated user still has their own quota
      const otherUserResp = await fetch(baseUrl, {
        method: "POST",
        headers: { "x-test-user": ADMIN_ID },
      });
      assert.equal(otherUserResp.status, 201);
    } finally {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
