import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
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
import {
  requireWorkspaceMember,
  requireWorkspacePermission,
} from "../src/middleware/workspaceAuthMiddleware.js";
import {
  createOrganization,
  getMyOrganizations,
  getOrganizationById,
  updateOrganization,
} from "../src/controllers/organizationController.js";
import {
  createWorkspace,
  getActiveWorkspace,
  getMyWorkspaces,
  getWorkspaceById,
  getWorkspaceMembers,
  selectActiveWorkspace,
  updateWorkspace,
} from "../src/controllers/workspaceController.js";

const ORG_A_ID = "507f1f77bcf86cd799439001";
const ORG_B_ID = "507f1f77bcf86cd799439002";
const WS_A_ID = "507f1f77bcf86cd799439011";
const WS_B_ID = "507f1f77bcf86cd799439012";
const WS_ORPHAN_ID = "507f1f77bcf86cd799439013";
const OWNER_ID = "507f191e810c19729de86001";
const MEMBER_ID = "507f191e810c19729de86002";
const OTHER_USER_ID = "507f191e810c19729de86003";

function makeOrgDoc({
  id = ORG_A_ID,
  ownerId = OWNER_ID,
  name = "Org A",
  slug = "org-a",
  logo = "https://res.cloudinary.com/demo/image/upload/logo.png",
  allowMemberInvites = false,
} = {}) {
  const createdAt = new Date("2026-01-01T00:00:00.000Z");
  const updatedAt = new Date("2026-01-02T00:00:00.000Z");
  return {
    _id: new mongoose.Types.ObjectId(id),
    ownerId: new mongoose.Types.ObjectId(ownerId),
    name,
    slug,
    logo,
    settings: { allowMemberInvites },
    createdAt,
    updatedAt,
    save: async () => {},
    toObject() {
      return {
        _id: this._id,
        ownerId: this.ownerId,
        name: this.name,
        slug: this.slug,
        logo: this.logo,
        settings: this.settings,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
      };
    },
  };
}

function makeWorkspaceDoc({
  id = WS_A_ID,
  name = "Engineering",
  organizationId = { _id: ORG_A_ID, name: "Org A", slug: "org-a", logo: "" },
} = {}) {
  return {
    _id: new mongoose.Types.ObjectId(id),
    name,
    description: "",
    organizationId,
    settings: { visibility: "private" },
    toObject() {
      return {
        _id: this._id,
        name: this.name,
        description: this.description,
        organizationId: this.organizationId,
        settings: this.settings,
      };
    },
  };
}

function createMockSession() {
  return {
    withTransaction: async (fn) => {
      await fn();
    },
    endSession: async () => {},
  };
}

async function runChain(handlers, req) {
  let forwardedError = undefined;
  let index = 0;

  return new Promise((resolve, reject) => {
    let finished = false;
    const res = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        finish();
        return this;
      },
    };

    const finish = (err) => {
      if (finished) return;
      finished = true;
      if (err !== undefined) forwardedError = err;
      resolve({ res, forwardedError });
    };

    const next = (err) => {
      if (finished) return;
      if (err !== undefined) {
        finish(err);
        return;
      }
      const handler = handlers[index++];
      if (!handler) {
        finish();
        return;
      }
      try {
        const maybePromise = handler(req, res, next);
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(undefined, (thrown) => finish(thrown));
        }
      } catch (thrown) {
        reject(thrown);
      }
    };

    next();
  });
}

afterEach(() => {
  mock.restoreAll();
});

describe("Phase 6: Organization response privacy", () => {
  it("returns ownerId and settings to the organization owner without membership queries", async () => {
    const org = makeOrgDoc({ allowMemberInvites: false });
    mock.method(Organization, "findById", async () => org);
    const findWorkspaces = mock.method(Workspace, "find");
    const memberExists = mock.method(WorkspaceMember, "exists");

    const { res } = await runChain([getOrganizationById], {
      userId: OWNER_ID,
      params: { id: ORG_A_ID },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.organization.ownerId.toString(), OWNER_ID);
    assert.deepEqual(res.body.organization.settings, { allowMemberInvites: false });
    assert.equal(findWorkspaces.mock.callCount(), 0);
    assert.equal(memberExists.mock.callCount(), 0);
  });

  it("strips ownerId and settings for non-owner workspace members in getOrganizationById", async () => {
    const org = makeOrgDoc({ ownerId: OWNER_ID, allowMemberInvites: false });
    mock.method(Organization, "findById", async () => org);
    mock.method(Workspace, "find", () => ({
      select: async () => [{ _id: new mongoose.Types.ObjectId(WS_A_ID) }],
    }));
    const memberExists = mock.method(WorkspaceMember, "exists", async (query) => {
      assert.equal(query.status, MEMBERSHIP_STATUSES.ACTIVE);
      return { _id: "exists" };
    });

    const { res } = await runChain([getOrganizationById], {
      userId: MEMBER_ID,
      params: { id: ORG_A_ID },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(memberExists.mock.callCount(), 1);
    assert.deepEqual(Object.keys(res.body.organization).sort(), [
      "_id",
      "createdAt",
      "logo",
      "name",
      "slug",
      "updatedAt",
    ]);
    assert.equal("ownerId" in res.body.organization, false);
    assert.equal("settings" in res.body.organization, false);
  });

  it("scopes getMyOrganizations fields per-org (owner vs non-owner) and filters suspended memberships", async () => {
    const ownedOrg = makeOrgDoc({ id: ORG_A_ID, ownerId: MEMBER_ID, name: "Owned Org" });
    const memberOrg = makeOrgDoc({ id: ORG_B_ID, ownerId: OWNER_ID, name: "Joined Org" });

    let distinctFilter = null;
    mock.method(WorkspaceMember, "distinct", async (_field, filter) => {
      distinctFilter = filter;
      return [new mongoose.Types.ObjectId(WS_B_ID)];
    });
    mock.method(Workspace, "distinct", async () => [new mongoose.Types.ObjectId(ORG_B_ID)]);
    mock.method(Organization, "find", () => ({
      sort: async () => [ownedOrg, memberOrg],
    }));

    const { res } = await runChain([getMyOrganizations], { userId: MEMBER_ID });

    assert.equal(res.statusCode, 200);
    assert.equal(distinctFilter.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.equal(res.body.count, 2);

    const [first, second] = res.body.organizations;
    assert.equal(first.ownerId.toString(), MEMBER_ID);
    assert.ok(first.settings);
    assert.equal("ownerId" in second, false);
    assert.equal("settings" in second, false);
    assert.equal(second.name, "Joined Org");
  });
});

describe("Phase 6: Safe request body & logo URL validation", () => {
  it("returns 400 (never 500) for missing, null, array, or primitive request bodies", async () => {
    const badBodies = [undefined, null, [], "text", 42, true];

    mock.method(mongoose, "startSession", async () => createMockSession());

    for (const body of badBodies) {
      const createOrgRes = await runChain([createOrganization], { userId: OWNER_ID, body });
      assert.equal(createOrgRes.res.statusCode, 400);
      assert.equal(createOrgRes.forwardedError, undefined);

      const updateOrgRes = await runChain([updateOrganization], {
        userId: OWNER_ID,
        params: { id: ORG_A_ID },
        body,
      });
      assert.equal(updateOrgRes.res.statusCode, 400);
      assert.equal(updateOrgRes.forwardedError, undefined);

      const createWsRes = await runChain([createWorkspace], { userId: OWNER_ID, body });
      assert.equal(createWsRes.res.statusCode, 400);
      assert.equal(createWsRes.forwardedError, undefined);

      const updateWsRes = await runChain([updateWorkspace], {
        userId: OWNER_ID,
        workspace: makeWorkspaceDoc(),
        body,
      });
      assert.equal(updateWsRes.res.statusCode, 400);
      assert.equal(updateWsRes.forwardedError, undefined);
    }
  });

  it("accepts empty string and valid HTTPS (incl. Cloudinary) logo URLs", async () => {
    const validLogos = [
      "",
      "https://res.cloudinary.com/demo/image/upload/v1/syncsphere/logo.png",
      `https://example.com/${"a".repeat(2028)}`, // total length === 2048
    ];

    for (const logo of validLogos) {
      mock.restoreAll();
      const org = makeOrgDoc({ logo: "https://example.com/old.png" });
      mock.method(Organization, "findById", async () => org);

      const { res } = await runChain([updateOrganization], {
        userId: OWNER_ID,
        params: { id: ORG_A_ID },
        body: { logo },
      });

      assert.equal(res.statusCode, 200, `Expected 200 for logo length ${logo.length}`);
      assert.equal(org.logo, logo);
    }
  });

  it("rejects javascript:, data:, http:, malformed, whitespace, and >2048-char logo URLs", async () => {
    const invalidLogos = [
      "javascript:alert(1)",
      "data:image/svg+xml,<svg onload=alert(1)></svg>",
      "http://example.com/logo.png",
      "ftp://example.com/logo.png",
      "not-a-valid-url",
      "https://example.com/has space.png",
      `https://example.com/${"a".repeat(2029)}`, // total length === 2049
      123,
    ];

    for (const logo of invalidLogos) {
      mock.restoreAll();
      const org = makeOrgDoc();
      mock.method(Organization, "findById", async () => org);

      const { res } = await runChain([updateOrganization], {
        userId: OWNER_ID,
        params: { id: ORG_A_ID },
        body: { logo },
      });

      assert.equal(res.statusCode, 400, `Expected 400 for logo: ${String(logo)}`);
      assert.equal(res.body.success, false);
    }
  });
});

describe("Phase 6: Orphaned workspace protection & workspace switching", () => {
  it("excludes orphaned workspaces (organizationId: null) from getMyWorkspaces", async () => {
    const validWs = makeWorkspaceDoc({ id: WS_A_ID, name: "Valid WS" });
    const orphanWs = makeWorkspaceDoc({ id: WS_ORPHAN_ID, name: "Orphan WS", organizationId: null });

    let memberQuery = null;
    mock.method(WorkspaceMember, "find", (query) => {
      memberQuery = query;
      return {
        select: async () => [
          { workspaceId: validWs._id, role: WORKSPACE_ROLES.OWNER },
          { workspaceId: orphanWs._id, role: WORKSPACE_ROLES.MEMBER },
        ],
      };
    });
    mock.method(Workspace, "find", () => ({
      populate: () => ({
        sort: async () => [validWs, orphanWs],
      }),
    }));

    const { res } = await runChain([getMyWorkspaces], { userId: OWNER_ID });

    assert.equal(res.statusCode, 200);
    assert.equal(memberQuery.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.workspaces[0]._id.toString(), WS_A_ID);
    assert.equal(res.body.workspaces[0].role, WORKSPACE_ROLES.OWNER);
  });

  it("returns 404 for orphaned workspace on getWorkspaceById", async () => {
    const orphanWs = makeWorkspaceDoc({ id: WS_ORPHAN_ID, organizationId: null });
    const { res } = await runChain([getWorkspaceById], {
      workspace: orphanWs,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
    });

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
  });

  it("rejects switching to an orphaned workspace and does not update activeWorkspaceId", async () => {
    const orphanWs = makeWorkspaceDoc({ id: WS_ORPHAN_ID, organizationId: null });
    const updateUser = mock.method(User, "findByIdAndUpdate");

    const { res } = await runChain([selectActiveWorkspace], {
      userId: OWNER_ID,
      workspace: orphanWs,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
    });

    assert.equal(res.statusCode, 404);
    assert.equal(updateUser.mock.callCount(), 0);
  });

  it("allows active member to switch workspace and ignores mismatched body/query IDs", async () => {
    const wsA = makeWorkspaceDoc({ id: WS_A_ID });
    const activeMembership = {
      workspaceId: wsA._id,
      userId: new mongoose.Types.ObjectId(MEMBER_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };

    mock.method(Workspace, "findById", () => ({
      populate: async () => wsA,
    }));
    mock.method(WorkspaceMember, "findOne", async (query) => {
      if (
        query.workspaceId.toString() === WS_A_ID &&
        query.userId === MEMBER_ID &&
        query.status === MEMBERSHIP_STATUSES.ACTIVE
      ) {
        return activeMembership;
      }
      return null;
    });
    const updateUser = mock.method(User, "findByIdAndUpdate", async () => ({}));

    const { res } = await runChain(
      [
        requireWorkspaceMember({ populateOrganization: true }),
        requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
        selectActiveWorkspace,
      ],
      {
        userId: MEMBER_ID,
        params: { id: WS_A_ID },
        body: { workspaceId: WS_B_ID },
        query: { workspaceId: WS_B_ID },
      }
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.activeWorkspace._id.toString(), WS_A_ID);
    assert.equal(res.body.activeWorkspace.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(updateUser.mock.callCount(), 1);
    assert.equal(updateUser.mock.calls[0].arguments[1].activeWorkspaceId.toString(), WS_A_ID);
  });

  it("blocks concurrent suspension/removal detected by recheck in selectActiveWorkspace", async () => {
    const wsA = makeWorkspaceDoc({ id: WS_A_ID });
    let findCalls = 0;

    mock.method(Workspace, "findById", () => ({
      populate: async () => wsA,
    }));
    mock.method(WorkspaceMember, "findOne", async () => {
      findCalls++;
      // Middleware sees active membership, controller recheck sees membership gone/suspended.
      return findCalls === 1
        ? { role: WORKSPACE_ROLES.MEMBER, status: MEMBERSHIP_STATUSES.ACTIVE }
        : null;
    });
    const updateUser = mock.method(User, "findByIdAndUpdate");

    const { res } = await runChain(
      [
        requireWorkspaceMember({ populateOrganization: true }),
        requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
        selectActiveWorkspace,
      ],
      { userId: MEMBER_ID, params: { id: WS_A_ID } }
    );

    assert.equal(res.statusCode, 403);
    assert.equal(updateUser.mock.callCount(), 0);
  });

  it("blocks non-member, suspended member, and org-owner-without-membership from switching", async () => {
    const wsB = makeWorkspaceDoc({
      id: WS_B_ID,
      organizationId: { _id: ORG_B_ID, name: "Org B", slug: "org-b", logo: "" },
    });
    mock.method(Workspace, "findById", () => ({
      populate: async () => wsB,
    }));
    mock.method(WorkspaceMember, "findOne", async () => null);
    const updateUser = mock.method(User, "findByIdAndUpdate");

    for (const userId of [OTHER_USER_ID, MEMBER_ID, OWNER_ID]) {
      const { res } = await runChain(
        [
          requireWorkspaceMember({ populateOrganization: true }),
          requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
          selectActiveWorkspace,
        ],
        { userId, params: { id: WS_B_ID } }
      );
      assert.equal(res.statusCode, 403);
    }

    assert.equal(updateUser.mock.callCount(), 0);
  });

  it("self-heals activeWorkspaceId in getActiveWorkspace when workspace is orphaned or membership is suspended", async () => {
    const cases = [
      {
        label: "orphaned workspace",
        workspace: makeWorkspaceDoc({ id: WS_ORPHAN_ID, organizationId: null }),
        membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      },
      {
        label: "suspended/missing membership",
        workspace: makeWorkspaceDoc({ id: WS_A_ID }),
        membership: null,
      },
      {
        label: "deleted workspace",
        workspace: null,
        membership: null,
      },
    ];

    for (const scenario of cases) {
      mock.restoreAll();
      mock.method(User, "findById", () => ({
        select: async () => ({ activeWorkspaceId: new mongoose.Types.ObjectId(WS_A_ID) }),
      }));
      mock.method(Workspace, "findById", () => ({
        populate: async () => scenario.workspace,
      }));
      mock.method(WorkspaceMember, "findOne", async () => scenario.membership);
      const updateUser = mock.method(User, "findByIdAndUpdate", async () => ({}));

      const { res } = await runChain([getActiveWorkspace], { userId: MEMBER_ID });

      assert.equal(res.statusCode, 200, scenario.label);
      assert.equal(res.body.activeWorkspace, null, scenario.label);
      assert.equal(updateUser.mock.callCount(), 1, scenario.label);
      assert.deepEqual(updateUser.mock.calls[0].arguments[1], {
        activeWorkspaceId: null,
      });
    }
  });

  it("returns safe user projections only from getWorkspaceMembers scoped to active status", async () => {
    let findFilter = null;
    let populateArgs = null;
    mock.method(WorkspaceMember, "find", (filter) => {
      findFilter = filter;
      return {
        populate: (...args) => {
          populateArgs = args;
          return {
            sort: async () => [
              {
                _id: "m1",
                role: WORKSPACE_ROLES.MEMBER,
                status: MEMBERSHIP_STATUSES.ACTIVE,
                userId: { _id: MEMBER_ID, name: "Member", email: "m@example.com", profilePicture: "" },
              },
            ],
          };
        },
      };
    });

    const { res } = await runChain([getWorkspaceMembers], {
      workspaceId: new mongoose.Types.ObjectId(WS_A_ID),
    });

    assert.equal(res.statusCode, 200);
    assert.equal(findFilter.workspaceId.toString(), WS_A_ID);
    assert.equal(findFilter.status, MEMBERSHIP_STATUSES.ACTIVE);
    assert.deepEqual(populateArgs, ["userId", "name email profilePicture"]);
    assert.equal(res.body.count, 1);
  });
});
