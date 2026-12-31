import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import mongoose from "mongoose";

import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import Workspace from "../src/models/workspace.js";
import WorkspaceMember from "../src/models/WorkSpaceMember.js";
import WorkspaceInvitation from "../src/models/WorkspaceInvitation.js";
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
  createWorkspace,
  deleteWorkspace,
  getWorkspaceById,
  removeWorkspaceMember,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from "../src/controllers/workspaceController.js";
import {
  deleteOrganization,
  getOrganizationById,
  updateOrganization,
} from "../src/controllers/organizationController.js";

const ORG_A_ID = "507f1f77bcf86cd799439001";
const ORG_B_ID = "507f1f77bcf86cd799439002";
const WS_A_ID = "507f1f77bcf86cd799439011";
const WS_B_ID = "507f1f77bcf86cd799439012";
const USER_A_ID = "507f191e810c19729de86001";
const USER_B_ID = "507f191e810c19729de86002";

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
      if (err !== undefined) {
        forwardedError = err;
      }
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

describe("Workspace IDOR & resource-level protections", () => {
  it("allows an active member to read their own workspace resource", async () => {
    const workspace = {
      _id: new mongoose.Types.ObjectId(WS_A_ID),
      name: "Workspace A",
      organizationId: { _id: ORG_A_ID, name: "Org A", slug: "org-a", logo: "" },
      toObject() {
        return {
          _id: this._id,
          name: this.name,
          organizationId: this.organizationId,
        };
      },
    };
    const membership = {
      workspaceId: workspace._id,
      userId: new mongoose.Types.ObjectId(USER_A_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };

    mock.method(Workspace, "findById", () => ({
      populate: async () => workspace,
    }));
    mock.method(WorkspaceMember, "findOne", async (query) => {
      if (
        query.workspaceId.toString() === WS_A_ID &&
        query.userId === USER_A_ID &&
        query.status === MEMBERSHIP_STATUSES.ACTIVE
      ) {
        return membership;
      }
      return null;
    });

    const { res, forwardedError } = await runChain(
      [
        requireWorkspaceMember({ populateOrganization: true }),
        requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
        getWorkspaceById,
      ],
      { userId: USER_A_ID, params: { id: WS_A_ID } }
    );

    assert.equal(forwardedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.workspace._id.toString(), WS_A_ID);
    assert.equal(res.body.workspace.role, WORKSPACE_ROLES.MEMBER);
  });

  it("blocks access/update/delete when user changes :id to another workspace", async () => {
    const wsB = {
      _id: new mongoose.Types.ObjectId(WS_B_ID),
      name: "Workspace B",
      organizationId: new mongoose.Types.ObjectId(ORG_B_ID),
    };

    mock.method(Workspace, "findById", () => {
      const p = Promise.resolve(wsB);
      p.populate = async () => wsB;
      return p;
    });
    // User A only owns Workspace A, not Workspace B
    mock.method(WorkspaceMember, "findOne", async (query) => {
      if (query.workspaceId.toString() === WS_A_ID && query.userId === USER_A_ID) {
        return {
          role: WORKSPACE_ROLES.OWNER,
          status: MEMBERSHIP_STATUSES.ACTIVE,
        };
      }
      return null;
    });

    const scenarios = [
      {
        label: "GET other workspace",
        chain: [
          requireWorkspaceMember({ populateOrganization: true }),
          requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
          getWorkspaceById,
        ],
      },
      {
        label: "PATCH other workspace (with mismatched body workspaceId = own WS_A)",
        chain: [
          requireWorkspaceMember(),
          requireWorkspacePermission(PERMISSIONS.WORKSPACE_UPDATE),
          updateWorkspace,
        ],
        body: { workspaceId: WS_A_ID, name: "Hijacked" },
      },
      {
        label: "DELETE other workspace (with mismatched query workspaceId = own WS_A)",
        chain: [
          requireWorkspaceMember(),
          requireWorkspacePermission(PERMISSIONS.WORKSPACE_DELETE),
          deleteWorkspace,
        ],
        query: { workspaceId: WS_A_ID },
      },
    ];

    for (const scenario of scenarios) {
      const { res, forwardedError } = await runChain(scenario.chain, {
        userId: USER_A_ID,
        params: { id: WS_B_ID },
        body: scenario.body || {},
        query: scenario.query || {},
      });

      assert.equal(forwardedError, undefined, scenario.label);
      assert.equal(res.statusCode, 403, scenario.label);
      assert.equal(res.body.success, false, scenario.label);
    }
  });

  it("ignores client-supplied organizationId, createdBy, and _id on workspace update", async () => {
    let saved = false;
    const workspace = {
      _id: new mongoose.Types.ObjectId(WS_A_ID),
      name: "Original",
      description: "",
      organizationId: new mongoose.Types.ObjectId(ORG_A_ID),
      createdBy: new mongoose.Types.ObjectId(USER_A_ID),
      settings: { visibility: "private" },
      save: async () => {
        saved = true;
      },
    };
    const membership = {
      workspaceId: workspace._id,
      userId: new mongoose.Types.ObjectId(USER_A_ID),
      role: WORKSPACE_ROLES.OWNER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };

    mock.method(Workspace, "findById", async () => workspace);
    mock.method(WorkspaceMember, "findOne", async () => membership);

    const { res, forwardedError } = await runChain(
      [
        requireWorkspaceMember(),
        requireWorkspacePermission(PERMISSIONS.WORKSPACE_UPDATE),
        updateWorkspace,
      ],
      {
        userId: USER_A_ID,
        params: { id: WS_A_ID },
        body: {
          name: "Renamed",
          organizationId: ORG_B_ID,
          createdBy: USER_B_ID,
          _id: WS_B_ID,
        },
      }
    );

    assert.equal(forwardedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(saved, true);
    assert.equal(workspace.name, "Renamed");
    assert.equal(workspace.organizationId.toString(), ORG_A_ID);
    assert.equal(workspace.createdBy.toString(), USER_A_ID);
    assert.equal(workspace._id.toString(), WS_A_ID);
  });

  it("blocks active member and admin from updating or deleting workspace", async () => {
    const workspace = { _id: new mongoose.Types.ObjectId(WS_A_ID) };
    mock.method(Workspace, "findById", async () => workspace);

    for (const role of [WORKSPACE_ROLES.MEMBER, WORKSPACE_ROLES.ADMIN]) {
      mock.restoreAll();
      mock.method(Workspace, "findById", async () => workspace);
      mock.method(WorkspaceMember, "findOne", async () => ({
        role,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      }));

      for (const perm of [PERMISSIONS.WORKSPACE_UPDATE, PERMISSIONS.WORKSPACE_DELETE]) {
        const { res } = await runChain(
          [
            requireWorkspaceMember(),
            requireWorkspacePermission(perm),
            perm === PERMISSIONS.WORKSPACE_UPDATE ? updateWorkspace : deleteWorkspace,
          ],
          { userId: USER_A_ID, params: { id: WS_A_ID }, body: { name: "X" } }
        );
        assert.equal(res.statusCode, 403);
      }
    }
  });

  it("clears User.activeWorkspaceId scoped to deleted workspace on deleteWorkspace", async () => {
    const workspace = { _id: new mongoose.Types.ObjectId(WS_A_ID) };
    const membership = {
      role: WORKSPACE_ROLES.OWNER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Workspace, "findById", async () => workspace);
    mock.method(WorkspaceMember, "findOne", async () => membership);
    mock.method(WorkspaceMember, "deleteMany", async () => ({ deletedCount: 2 }));
    mock.method(WorkspaceInvitation, "deleteMany", async () => ({ deletedCount: 0 }));
    const updateUsers = mock.method(User, "updateMany", async () => ({ modifiedCount: 1 }));
    mock.method(Workspace, "deleteOne", async () => ({ deletedCount: 1 }));

    const { res, forwardedError } = await runChain(
      [
        requireWorkspaceMember(),
        requireWorkspacePermission(PERMISSIONS.WORKSPACE_DELETE),
        deleteWorkspace,
      ],
      { userId: USER_A_ID, params: { id: WS_A_ID } }
    );

    assert.equal(forwardedError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(updateUsers.mock.callCount(), 1);
    const [filter, update] = updateUsers.mock.calls[0].arguments;
    assert.equal(filter.activeWorkspaceId.toString(), WS_A_ID);
    assert.deepEqual(update, { $set: { activeWorkspaceId: null } });
  });
});

describe("Workspace member IDOR & hierarchy protections", () => {
  it("returns 404 and scopes query to req.workspaceId when targeting member of another workspace", async () => {
    const wsA = { _id: new mongoose.Types.ObjectId(WS_A_ID) };
    const ownerMembership = {
      workspaceId: wsA._id,
      userId: new mongoose.Types.ObjectId(USER_A_ID),
      role: WORKSPACE_ROLES.OWNER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    };
    const queries = [];

    mock.method(Workspace, "findById", async () => wsA);
    mock.method(WorkspaceMember, "findOne", async (query) => {
      queries.push(query);
      if (query.userId === USER_A_ID && query.workspaceId.toString() === WS_A_ID) {
        return ownerMembership;
      }
      // USER_B only exists in WS_B
      if (query.userId === USER_B_ID && query.workspaceId.toString() === WS_B_ID) {
        return { role: WORKSPACE_ROLES.MEMBER, status: MEMBERSHIP_STATUSES.ACTIVE };
      }
      return null;
    });

    const updateResult = await runChain(
      [
        requireWorkspaceMember(),
        requireWorkspacePermission(PERMISSIONS.MEMBERS_UPDATE_ROLE),
        updateWorkspaceMemberRole,
      ],
      {
        userId: USER_A_ID,
        params: { id: WS_A_ID, userId: USER_B_ID },
        body: { role: WORKSPACE_ROLES.ADMIN, workspaceId: WS_B_ID },
      }
    );

    assert.equal(updateResult.res.statusCode, 404);
    assert.equal(queries[1].workspaceId.toString(), WS_A_ID);

    const removeResult = await runChain(
      [
        requireWorkspaceMember(),
        requireWorkspacePermission(PERMISSIONS.MEMBERS_REMOVE),
        removeWorkspaceMember,
      ],
      {
        userId: USER_A_ID,
        params: { id: WS_A_ID, userId: USER_B_ID },
        body: { workspaceId: WS_B_ID },
      }
    );

    assert.equal(removeResult.res.statusCode, 404);
    assert.equal(queries[3].workspaceId.toString(), WS_A_ID);
  });

  it("blocks owner promotion, owner removal, admin-vs-admin actions, and self-actions", async () => {
    const wsA = { _id: new mongoose.Types.ObjectId(WS_A_ID) };

    const ownerReq = {
      workspaceId: wsA._id,
      userId: USER_A_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
    };

    // Promote member to owner -> 400
    const promoteRes = await runChain([updateWorkspaceMemberRole], {
      ...ownerReq,
      params: { id: WS_A_ID, userId: USER_B_ID },
      body: { role: WORKSPACE_ROLES.OWNER },
    });
    assert.equal(promoteRes.res.statusCode, 400);

    // Self role change -> 403
    const selfRoleRes = await runChain([updateWorkspaceMemberRole], {
      ...ownerReq,
      params: { id: WS_A_ID, userId: USER_A_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    });
    assert.equal(selfRoleRes.res.statusCode, 403);

    // Self removal -> 403
    const selfRemoveRes = await runChain([removeWorkspaceMember], {
      ...ownerReq,
      params: { id: WS_A_ID, userId: USER_A_ID },
    });
    assert.equal(selfRemoveRes.res.statusCode, 403);

    // Admin attempting to modify or remove another admin -> 403
    mock.method(WorkspaceMember, "findOne", async () => ({
      role: WORKSPACE_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    const adminReq = {
      workspaceId: wsA._id,
      userId: USER_A_ID,
      membership: { role: WORKSPACE_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
    };

    const adminUpdateAdmin = await runChain([updateWorkspaceMemberRole], {
      ...adminReq,
      params: { id: WS_A_ID, userId: USER_B_ID },
      body: { role: WORKSPACE_ROLES.MEMBER },
    });
    assert.equal(adminUpdateAdmin.res.statusCode, 403);

    const adminRemoveAdmin = await runChain([removeWorkspaceMember], {
      ...adminReq,
      params: { id: WS_A_ID, userId: USER_B_ID },
    });
    assert.equal(adminRemoveAdmin.res.statusCode, 403);
  });

  it("clears only matching User.activeWorkspaceId on removeWorkspaceMember", async () => {
    const wsA = { _id: new mongoose.Types.ObjectId(WS_A_ID) };
    const targetId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439055");
    let deleted = false;

    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: targetId,
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    const findOneAndDelete = mock.method(
      WorkspaceMember,
      "findOneAndDelete",
      async () => {
        deleted = true;
        return { _id: targetId };
      }
    );
    const updateOne = mock.method(User, "updateOne", async () => ({ modifiedCount: 1 }));

    const { res } = await runChain([removeWorkspaceMember], {
      workspaceId: wsA._id,
      userId: USER_A_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_A_ID, userId: USER_B_ID },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(deleted, true);
    assert.equal(findOneAndDelete.mock.callCount(), 1);
    assert.equal(updateOne.mock.callCount(), 1);
    const [filter, update] = updateOne.mock.calls[0].arguments;
    assert.equal(filter._id, USER_B_ID);
    assert.equal(filter.activeWorkspaceId.toString(), WS_A_ID);
    assert.deepEqual(update, { $set: { activeWorkspaceId: null } });
  });
});

describe("Workspace creation & Organization IDOR protections", () => {
  it("rejects non-string or malformed organizationId in createWorkspace", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());
    const findOrg = mock.method(Organization, "findById");
    const badIds = ["twelvechars!", { $ne: null }, [ORG_A_ID], 123456, ""];

    for (const organizationId of badIds) {
      const { res } = await runChain([createWorkspace], {
        userId: USER_A_ID,
        body: { name: "New WS", organizationId },
      });
      assert.equal(res.statusCode, 400);
    }

    assert.equal(findOrg.mock.callCount(), 0);
  });

  it("blocks creating a workspace inside another user's organization", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => ({
      _id: new mongoose.Types.ObjectId(ORG_B_ID),
      ownerId: new mongoose.Types.ObjectId(USER_B_ID),
    }));

    const { res } = await runChain([createWorkspace], {
      userId: USER_A_ID,
      body: {
        name: "Unauthorized WS",
        organizationId: ORG_B_ID,
        createdBy: USER_B_ID,
      },
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
  });

  it("sets createdBy from req.userId and ignores client-supplied createdBy", async () => {
    let createdWorkspaceDoc = null;
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => ({
      _id: new mongoose.Types.ObjectId(ORG_A_ID),
      ownerId: new mongoose.Types.ObjectId(USER_A_ID),
    }));
    mock.method(Workspace, "create", async (docs) => {
      createdWorkspaceDoc = { _id: new mongoose.Types.ObjectId(WS_A_ID), ...docs[0] };
      return [createdWorkspaceDoc];
    });
    mock.method(WorkspaceMember, "create", async (docs) => docs);

    const { res } = await runChain([createWorkspace], {
      userId: USER_A_ID,
      body: {
        name: "Team Space",
        organizationId: ORG_A_ID,
        createdBy: USER_B_ID,
      },
    });

    assert.equal(res.statusCode, 201);
    assert.equal(createdWorkspaceDoc.createdBy, USER_A_ID);
    assert.equal(createdWorkspaceDoc.organizationId.toString(), ORG_A_ID);
  });

  it("blocks non-owner non-member from reading/updating/deleting another organization", async () => {
    const orgB = {
      _id: new mongoose.Types.ObjectId(ORG_B_ID),
      ownerId: new mongoose.Types.ObjectId(USER_B_ID),
      name: "Org B",
    };

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => orgB);
    mock.method(Workspace, "find", () => ({
      select: async () => [{ _id: new mongoose.Types.ObjectId(WS_B_ID) }],
    }));
    mock.method(WorkspaceMember, "exists", async () => null);

    const readRes = await runChain([getOrganizationById], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
    });
    assert.equal(readRes.res.statusCode, 403);

    const updateRes = await runChain([updateOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
      body: { name: "Hijacked" },
    });
    assert.equal(updateRes.res.statusCode, 403);

    const deleteRes = await runChain([deleteOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
    });
    assert.equal(deleteRes.res.statusCode, 403);
  });

  it("allows workspace member to read org but blocks update/delete", async () => {
    const orgB = {
      _id: new mongoose.Types.ObjectId(ORG_B_ID),
      ownerId: new mongoose.Types.ObjectId(USER_B_ID),
      name: "Org B",
    };

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => orgB);
    mock.method(Workspace, "find", () => ({
      select: async () => [{ _id: new mongoose.Types.ObjectId(WS_B_ID) }],
    }));
    mock.method(WorkspaceMember, "exists", async () => ({ _id: "member-exists" }));

    const readRes = await runChain([getOrganizationById], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
    });
    assert.equal(readRes.res.statusCode, 200);

    const updateRes = await runChain([updateOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
      body: { name: "Renamed" },
    });
    assert.equal(updateRes.res.statusCode, 403);

    const deleteRes = await runChain([deleteOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_B_ID },
    });
    assert.equal(deleteRes.res.statusCode, 403);
  });

  it("ignores client-supplied ownerId and slug on updateOrganization", async () => {
    let saved = false;
    const orgA = {
      _id: new mongoose.Types.ObjectId(ORG_A_ID),
      ownerId: new mongoose.Types.ObjectId(USER_A_ID),
      name: "Org A",
      slug: "org-a",
      logo: "",
      settings: { allowMemberInvites: true },
      save: async () => {
        saved = true;
      },
    };

    mock.method(Organization, "findById", async () => orgA);

    const { res } = await runChain([updateOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_A_ID },
      body: {
        name: "Org A Updated",
        ownerId: USER_B_ID,
        slug: "hijacked-slug",
      },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(saved, true);
    assert.equal(orgA.name, "Org A Updated");
    assert.equal(orgA.ownerId.toString(), USER_A_ID);
    assert.equal(orgA.slug, "org-a");
  });

  it("clears User.activeWorkspaceId for deleted org workspaces inside transaction", async () => {
    const orgA = { _id: new mongoose.Types.ObjectId(ORG_A_ID), ownerId: new mongoose.Types.ObjectId(USER_A_ID) };
    const wsIds = [new mongoose.Types.ObjectId(WS_A_ID)];

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => orgA);
    mock.method(Workspace, "find", () => ({
      select: () => ({
        session: async () => wsIds.map((_id) => ({ _id })),
      }),
    }));
    mock.method(WorkspaceMember, "deleteMany", async () => ({ deletedCount: 1 }));
    mock.method(WorkspaceInvitation, "deleteMany", async () => ({ deletedCount: 0 }));
    const updateUsers = mock.method(User, "updateMany", async () => ({ modifiedCount: 1 }));
    mock.method(Workspace, "deleteMany", async () => ({ deletedCount: 1 }));
    mock.method(Organization, "deleteOne", async () => ({ deletedCount: 1 }));

    const { res } = await runChain([deleteOrganization], {
      userId: USER_A_ID,
      params: { id: ORG_A_ID },
    });

    assert.equal(res.statusCode, 200);
    assert.equal(updateUsers.mock.callCount(), 1);
    const [filter, update] = updateUsers.mock.calls[0].arguments;
    assert.equal(filter.activeWorkspaceId.$in[0].toString(), WS_A_ID);
    assert.deepEqual(update, { $set: { activeWorkspaceId: null } });
  });

  it("rejects malformed/12-char organization IDs with 400", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());
    const findOrg = mock.method(Organization, "findById");

    for (const handler of [getOrganizationById, updateOrganization, deleteOrganization]) {
      const { res } = await runChain([handler], {
        userId: USER_A_ID,
        params: { id: "twelvechars!" },
        body: {},
      });
      assert.equal(res.statusCode, 400);
    }

    assert.equal(findOrg.mock.callCount(), 0);
  });
});
