import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import mongoose from "mongoose";

import Workspace from "../src/models/workspace.js";
import WorkspaceMember from "../src/models/WorkSpaceMember.js";
import {
  MEMBERSHIP_STATUSES,
  PERMISSIONS,
  WORKSPACE_ROLES,
} from "../src/config/permissions.js";
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../src/middleware/workspaceAuthMiddleware.js";
import workspaceRoutes from "../src/routes/workspaceRoutes.js";

const VALID_WORKSPACE_ID = "507f1f77bcf86cd799439011";
const OTHER_WORKSPACE_ID = "507f1f77bcf86cd799439012";
const VALID_USER_ID = "507f191e810c19729de860ea";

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

function makeWorkspace(id = VALID_WORKSPACE_ID) {
  return {
    _id: new mongoose.Types.ObjectId(id),
    name: "Engineering",
    organizationId: new mongoose.Types.ObjectId("507f1f77bcf86cd799439099"),
  };
}

function makeMembership({
  workspaceId = VALID_WORKSPACE_ID,
  userId = VALID_USER_ID,
  role = WORKSPACE_ROLES.MEMBER,
  status = MEMBERSHIP_STATUSES.ACTIVE,
} = {}) {
  return {
    _id: new mongoose.Types.ObjectId("507f1f77bcf86cd799439055"),
    workspaceId: new mongoose.Types.ObjectId(workspaceId),
    userId: new mongoose.Types.ObjectId(userId),
    role,
    status,
  };
}

afterEach(() => {
  mock.restoreAll();
});

describe("requireWorkspaceMember", () => {
  it("returns 401 when req.userId is missing without querying DB", async () => {
    const findWorkspace = mock.method(Workspace, "findById");
    const req = { params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
    assert.equal(nextCalled, false);
    assert.equal(findWorkspace.mock.callCount(), 0);
  });

  it("returns 400 for invalid workspace ObjectIds (including 12-char strings)", async () => {
    const findWorkspace = mock.method(Workspace, "findById");
    const invalidIds = ["not-an-id", "12345", "twelvechars!", "", undefined, null];

    for (const badId of invalidIds) {
      const req = { userId: VALID_USER_ID, params: { id: badId } };
      const res = createMockRes();
      let nextCalled = false;

      await requireWorkspaceMember()(req, res, () => {
        nextCalled = true;
      });

      assert.equal(res.statusCode, 400, `Expected 400 for ${String(badId)}`);
      assert.deepEqual(res.body, {
        success: false,
        message: "Invalid workspace ID.",
      });
      assert.equal(nextCalled, false);
    }

    assert.equal(findWorkspace.mock.callCount(), 0);
  });

  it("ignores workspaceId supplied in req.body or req.query", async () => {
    const findWorkspace = mock.method(Workspace, "findById");
    const req = {
      userId: VALID_USER_ID,
      params: {},
      body: { workspaceId: VALID_WORKSPACE_ID },
      query: { workspaceId: VALID_WORKSPACE_ID },
    };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 400);
    assert.equal(nextCalled, false);
    assert.equal(findWorkspace.mock.callCount(), 0);
  });

  it("returns 404 when the workspace does not exist", async () => {
    mock.method(Workspace, "findById", async () => null);
    const findMember = mock.method(WorkspaceMember, "findOne");

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 404);
    assert.deepEqual(res.body, {
      success: false,
      message: "Workspace not found.",
    });
    assert.equal(nextCalled, false);
    assert.equal(findMember.mock.callCount(), 0);
  });

  it("returns 403 when user has no membership in the workspace", async () => {
    const workspace = makeWorkspace();
    mock.method(Workspace, "findById", async () => workspace);
    const findMember = mock.method(WorkspaceMember, "findOne", async () => null);

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.body, {
      success: false,
      message: "You do not have access to this workspace.",
    });
    assert.equal(nextCalled, false);
    assert.equal(req.workspace, undefined);
    assert.equal(req.workspaceId, undefined);
    assert.equal(req.membership, undefined);

    const queryArg = findMember.mock.calls[0].arguments[0];
    assert.equal(queryArg.workspaceId.toString(), VALID_WORKSPACE_ID);
    assert.equal(queryArg.userId, VALID_USER_ID);
    assert.equal(queryArg.status, MEMBERSHIP_STATUSES.ACTIVE);
  });

  it("returns 403 for suspended membership (filters strictly by active status)", async () => {
    const workspace = makeWorkspace();
    const suspended = makeMembership({ status: MEMBERSHIP_STATUSES.SUSPENDED });

    mock.method(Workspace, "findById", async () => workspace);
    mock.method(WorkspaceMember, "findOne", async (query) => {
      // Simulate MongoDB evaluating the query filter accurately.
      if (
        query.workspaceId.toString() === suspended.workspaceId.toString() &&
        query.userId === suspended.userId.toString() &&
        query.status === suspended.status
      ) {
        return suspended;
      }
      return null;
    });

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
    assert.equal(nextCalled, false);
  });

  it("returns 403 when user only has active membership in a different workspace", async () => {
    const requestedWorkspace = makeWorkspace(VALID_WORKSPACE_ID);
    const otherMembership = makeMembership({
      workspaceId: OTHER_WORKSPACE_ID,
      role: WORKSPACE_ROLES.OWNER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    mock.method(Workspace, "findById", async () => requestedWorkspace);
    mock.method(WorkspaceMember, "findOne", async (query) => {
      if (
        query.workspaceId.toString() === otherMembership.workspaceId.toString() &&
        query.userId === otherMembership.userId.toString() &&
        query.status === otherMembership.status
      ) {
        return otherMembership;
      }
      return null;
    });

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember()(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
    assert.equal(req.membership, undefined);
  });

  it("attaches req.workspace, req.workspaceId, and req.membership for active owner/admin/member", async () => {
    for (const role of Object.values(WORKSPACE_ROLES)) {
      mock.restoreAll();
      const workspace = makeWorkspace();
      const membership = makeMembership({ role, status: MEMBERSHIP_STATUSES.ACTIVE });

      mock.method(Workspace, "findById", async () => workspace);
      mock.method(WorkspaceMember, "findOne", async () => membership);

      const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
      const res = createMockRes();
      let nextError = undefined;
      let nextCalled = false;

      await requireWorkspaceMember()(req, res, (err) => {
        nextCalled = true;
        nextError = err;
      });

      assert.equal(nextCalled, true);
      assert.equal(nextError, undefined);
      assert.equal(req.workspace, workspace);
      assert.equal(req.workspaceId.toString(), VALID_WORKSPACE_ID);
      assert.equal(req.membership, membership);
      assert.equal(res.statusCode, null);
    }
  });

  it("populates organizationId when populateOrganization option is true", async () => {
    const workspace = makeWorkspace();
    const membership = makeMembership({ role: WORKSPACE_ROLES.MEMBER });
    let populateArgs = null;

    mock.method(Workspace, "findById", () => ({
      populate: async (...args) => {
        populateArgs = args;
        return workspace;
      },
    }));
    mock.method(WorkspaceMember, "findOne", async () => membership);

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let nextCalled = false;

    await requireWorkspaceMember({ populateOrganization: true })(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.deepEqual(populateArgs, ["organizationId", "name slug logo"]);
  });

  it("forwards asynchronous database errors to next(error)", async () => {
    const dbError = new Error("Mongo connection lost");
    mock.method(Workspace, "findById", async () => {
      throw dbError;
    });

    const req = { userId: VALID_USER_ID, params: { id: VALID_WORKSPACE_ID } };
    const res = createMockRes();
    let forwardedError = null;

    await requireWorkspaceMember()(req, res, (err) => {
      forwardedError = err;
    });

    assert.equal(forwardedError, dbError);
    assert.equal(res.statusCode, null);
  });
});

describe("requireWorkspacePermission", () => {
  it("allows active owner, admin, and member for permitted actions", () => {
    const cases = [
      [WORKSPACE_ROLES.OWNER, PERMISSIONS.WORKSPACE_DELETE],
      [WORKSPACE_ROLES.OWNER, PERMISSIONS.WORKSPACE_UPDATE],
      [WORKSPACE_ROLES.OWNER, PERMISSIONS.MEMBERS_UPDATE_ROLE],
      [WORKSPACE_ROLES.OWNER, PERMISSIONS.MEMBERS_REMOVE],
      [WORKSPACE_ROLES.ADMIN, PERMISSIONS.MEMBERS_ADD],
      [WORKSPACE_ROLES.ADMIN, PERMISSIONS.MEMBERS_REMOVE],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.WORKSPACE_READ],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.MEMBERS_READ],
    ];

    for (const [role, permission] of cases) {
      const req = { membership: makeMembership({ role }) };
      const res = createMockRes();
      let nextCalled = false;

      requireWorkspacePermission(permission)(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, true, `Expected ${role} to pass ${permission}`);
      assert.equal(res.statusCode, null);
    }
  });

  it("denies admin and member on forbidden permissions with 403", () => {
    const deniedCases = [
      [WORKSPACE_ROLES.ADMIN, PERMISSIONS.WORKSPACE_UPDATE],
      [WORKSPACE_ROLES.ADMIN, PERMISSIONS.WORKSPACE_DELETE],
      [WORKSPACE_ROLES.ADMIN, PERMISSIONS.MEMBERS_UPDATE_ROLE],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.WORKSPACE_UPDATE],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.WORKSPACE_DELETE],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.MEMBERS_ADD],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.MEMBERS_UPDATE_ROLE],
      [WORKSPACE_ROLES.MEMBER, PERMISSIONS.MEMBERS_REMOVE],
    ];

    for (const [role, permission] of deniedCases) {
      const req = { membership: makeMembership({ role }) };
      const res = createMockRes();
      let nextCalled = false;

      requireWorkspacePermission(permission, "Custom forbidden message.")(
        req,
        res,
        () => {
          nextCalled = true;
        }
      );

      assert.equal(nextCalled, false, `Expected ${role} to fail ${permission}`);
      assert.equal(res.statusCode, 403);
      assert.deepEqual(res.body, {
        success: false,
        message: "Custom forbidden message.",
      });
    }
  });

  it("fails closed with 403 for unknown permissions even for an active owner", () => {
    const req = { membership: makeMembership({ role: WORKSPACE_ROLES.OWNER }) };
    const res = createMockRes();
    let nextCalled = false;

    requireWorkspacePermission("workspace:nuke")(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
    assert.equal(nextCalled, false);
  });

  it("fails closed with 403 if req.membership is missing or suspended", () => {
    const cases = [
      undefined,
      makeMembership({
        role: WORKSPACE_ROLES.OWNER,
        status: MEMBERSHIP_STATUSES.SUSPENDED,
      }),
    ];

    for (const membership of cases) {
      const req = { membership };
      const res = createMockRes();
      let nextCalled = false;

      requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ)(req, res, () => {
        nextCalled = true;
      });

      assert.equal(res.statusCode, 403);
      assert.equal(res.body.success, false);
      assert.equal(nextCalled, false);
    }
  });

  it("ignores any global role property on req or req.user", () => {
    const req = {
      user: { role: "owner" },
      membership: makeMembership({ role: WORKSPACE_ROLES.MEMBER }),
    };
    const res = createMockRes();
    let nextCalled = false;

    requireWorkspacePermission(PERMISSIONS.WORKSPACE_DELETE)(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });
});

describe("workspaceRoutes registration integrity", () => {
  it("preserves all existing route paths, HTTP methods, and middleware stacks", () => {
    const routes = workspaceRoutes.stack
      .filter((layer) => layer.route)
      .map((layer) => ({
        methods: Object.keys(layer.route.methods).sort(),
        path: layer.route.path,
        handlerCount: layer.route.stack.length,
      }));

    assert.deepEqual(routes, [
      { methods: ["post"], path: "/", handlerCount: 2 },
      { methods: ["get"], path: "/", handlerCount: 2 },
      { methods: ["get"], path: "/active", handlerCount: 2 },
      { methods: ["patch"], path: "/:id/select", handlerCount: 4 },
      { methods: ["get"], path: "/:id", handlerCount: 4 },
      { methods: ["patch"], path: "/:id", handlerCount: 4 },
      { methods: ["delete"], path: "/:id", handlerCount: 4 },
      { methods: ["post"], path: "/:id/members", handlerCount: 5 },
      { methods: ["get"], path: "/:id/members", handlerCount: 4 },
      { methods: ["patch"], path: "/:id/members/:userId", handlerCount: 4 },
      { methods: ["delete"], path: "/:id/members/:userId", handlerCount: 4 },
      { methods: ["post"], path: "/:id/invitations", handlerCount: 5 },
      { methods: ["get"], path: "/:id/invitations", handlerCount: 4 },
      { methods: ["delete"], path: "/:id/invitations/:invitationId", handlerCount: 4 },
    ]);
  });
});
