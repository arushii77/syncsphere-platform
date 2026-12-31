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
  WORKSPACE_ROLES,
} from "../src/config/permissions.js";
import {
  createOrganization,
  deleteOrganization,
  getMyOrganizations,
  getOrganizationById,
  updateOrganization,
} from "../src/controllers/organizationController.js";
import {
  addWorkspaceMember,
  createWorkspace,
  getActiveWorkspace,
  getMyWorkspaces,
  removeWorkspaceMember,
  selectActiveWorkspace,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from "../src/controllers/workspaceController.js";

const ORG_ID = "507f1f77bcf86cd799439001";
const WS_ID = "507f1f77bcf86cd799439011";
const OWNER_ID = "507f191e810c19729de86001";
const ADMIN_ID = "507f191e810c19729de86002";
const TARGET_USER_ID = "507f191e810c19729de86003";
const TARGET_MEMBER_ID = "507f1f77bcf86cd799439055";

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

function createMockSession() {
  return {
    withTransaction: async (fn) => {
      await fn();
    },
    endSession: async () => {},
  };
}

function makeWorkspaceDoc() {
  return {
    _id: new mongoose.Types.ObjectId(WS_ID),
    name: "Engineering",
    description: "",
    organizationId: new mongoose.Types.ObjectId(ORG_ID),
    settings: { visibility: "private" },
    save: async () => {},
  };
}

function makeOrgDoc() {
  return {
    _id: new mongoose.Types.ObjectId(ORG_ID),
    ownerId: new mongoose.Types.ObjectId(OWNER_ID),
    name: "Org A",
    slug: "org-a",
    logo: "",
    settings: { allowMemberInvites: true },
    save: async () => {},
  };
}

afterEach(() => {
  mock.restoreAll();
});

describe("Phase 7D: Member management edge cases & concurrency", () => {
  it("blocks admin from removing a suspended owner or admin with 403 before suspended 409", async () => {
    for (const targetRole of [WORKSPACE_ROLES.OWNER, WORKSPACE_ROLES.ADMIN]) {
      mock.restoreAll();
      mock.method(WorkspaceMember, "findOne", async () => ({
        _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
        role: targetRole,
        status: MEMBERSHIP_STATUSES.SUSPENDED,
      }));
      const del = mock.method(WorkspaceMember, "findOneAndDelete");

      const req = {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        userId: ADMIN_ID,
        membership: { role: WORKSPACE_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
        params: { id: WS_ID, userId: TARGET_USER_ID },
      };
      const res = createMockRes();

      await removeWorkspaceMember(req, res, () => {});

      assert.equal(res.statusCode, 403);
      assert.equal(del.mock.callCount(), 0);
    }
  });

  it("returns 409 when target membership has a corrupted unknown status", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: "archived_invalid",
    }));
    const del = mock.method(WorkspaceMember, "findOneAndDelete");

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    };
    const res = createMockRes();

    await removeWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, {
      success: false,
      message: "Only active workspace members can be removed.",
    });
    assert.equal(del.mock.callCount(), 0);
  });

  it("returns 400 for malformed targetUserId in role update and removal", async () => {
    for (const badTarget of ["twelvechars!", "not-hex-id"]) {
      const req = {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        userId: OWNER_ID,
        membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
        params: { id: WS_ID, userId: badTarget },
        body: { role: WORKSPACE_ROLES.ADMIN },
      };

      const roleRes = createMockRes();
      await updateWorkspaceMemberRole(req, roleRes, () => {});
      assert.equal(roleRes.statusCode, 400);

      const removeRes = createMockRes();
      await removeWorkspaceMember(req, removeRes, () => {});
      assert.equal(removeRes.statusCode, 400);
    }
  });

  it("forwards database failure during removeWorkspaceMember to next(err)", async () => {
    const dbErr = new Error("Write concern failure");
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndDelete", async () => {
      throw dbErr;
    });
    const updateUser = mock.method(User, "updateOne");

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    };
    const res = createMockRes();
    let forwardedError = null;

    await removeWorkspaceMember(req, res, (err) => {
      forwardedError = err;
    });

    assert.equal(forwardedError, dbErr);
    assert.equal(updateUser.mock.callCount(), 0);
  });

  it("allows workspace owner to demote an admin to member", async () => {
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
      role: WORKSPACE_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndUpdate", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.MEMBER },
    };
    const res = createMockRes();

    await updateWorkspaceMemberRole(req, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.member.role, WORKSPACE_ROLES.MEMBER);
  });

  it("returns 404 when updating role of a suspended member", async () => {
    mock.method(WorkspaceMember, "findOne", async (query) => {
      assert.equal(query.status, MEMBERSHIP_STATUSES.ACTIVE);
      return null;
    });

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
      body: { role: WORKSPACE_ROLES.ADMIN },
    };
    const res = createMockRes();

    await updateWorkspaceMemberRole(req, res, () => {});
    assert.equal(res.statusCode, 404);
  });

  it("returns 400 for invalid role update bodies and non-string role values", async () => {
    for (const body of [undefined, null, [], "admin", { role: 123 }, { role: "superadmin" }]) {
      const req = {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        userId: OWNER_ID,
        membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
        params: { id: WS_ID, userId: TARGET_USER_ID },
        body,
      };
      const res = createMockRes();

      await updateWorkspaceMemberRole(req, res, () => {});
      assert.equal(res.statusCode, 400);
    }
  });

  it("returns 404 when parent organization is missing during addWorkspaceMember", async () => {
    mock.method(Organization, "findById", () => ({
      select: async () => null,
    }));
    const findUser = mock.method(User, "findOne");

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      workspace: makeWorkspaceDoc(),
      userId: OWNER_ID,
      body: { email: "user@example.com" },
    };
    const res = createMockRes();

    await addWorkspaceMember(req, res, () => {});

    assert.equal(res.statusCode, 404);
    assert.deepEqual(res.body, {
      success: false,
      message: "Organization not found.",
    });
    assert.equal(findUser.mock.callCount(), 0);
  });

  it("handles simultaneous duplicate member additions (one 201, one 409)", async () => {
    let created = false;
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findOne", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(TARGET_USER_ID),
        name: "Concurrent User",
        email: "concurrent@example.com",
        profilePicture: "",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceMember, "findOne", async () => null);
    mock.method(WorkspaceMember, "create", async (doc) => {
      if (created) {
        const dup = new Error("E11000 duplicate key error");
        dup.code = 11000;
        throw dup;
      }
      created = true;
      return {
        _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
        ...doc,
        toObject() {
          return { _id: this._id, ...doc };
        },
      };
    });

    const makeReq = () => ({
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      workspace: makeWorkspaceDoc(),
      userId: OWNER_ID,
      body: { email: "concurrent@example.com" },
    });

    const res1 = createMockRes();
    const res2 = createMockRes();
    await Promise.all([
      addWorkspaceMember(makeReq(), res1, () => {}),
      addWorkspaceMember(makeReq(), res2, () => {}),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort();
    assert.deepEqual(statuses, [201, 409]);
  });

  it("handles simultaneous member removals (one 200, one 409) with single activeWorkspaceId cleanup", async () => {
    let deleted = false;
    mock.method(WorkspaceMember, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID),
      role: WORKSPACE_ROLES.MEMBER,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }));
    mock.method(WorkspaceMember, "findOneAndDelete", async () => {
      if (deleted) return null;
      deleted = true;
      return { _id: new mongoose.Types.ObjectId(TARGET_MEMBER_ID) };
    });
    const updateUser = mock.method(User, "updateOne", async () => ({ modifiedCount: 1 }));

    const makeReq = () => ({
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      userId: OWNER_ID,
      membership: { role: WORKSPACE_ROLES.OWNER, status: MEMBERSHIP_STATUSES.ACTIVE },
      params: { id: WS_ID, userId: TARGET_USER_ID },
    });

    const res1 = createMockRes();
    const res2 = createMockRes();
    await Promise.all([
      removeWorkspaceMember(makeReq(), res1, () => {}),
      removeWorkspaceMember(makeReq(), res2, () => {}),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort();
    assert.deepEqual(statuses, [200, 409]);
    assert.equal(updateUser.mock.callCount(), 1);
  });
});

describe("Phase 7D: Organization & workspace edge cases", () => {
  it("rejects invalid organization settings shapes and non-boolean allowMemberInvites with 400", async () => {
    for (const settings of [null, [], "invalid", { allowMemberInvites: "true" }]) {
      mock.restoreAll();
      mock.method(Organization, "findById", async () => makeOrgDoc());

      const res = createMockRes();
      await updateOrganization(
        { userId: OWNER_ID, params: { id: ORG_ID }, body: { settings } },
        res,
        () => {}
      );
      assert.equal(res.statusCode, 400);
    }
  });

  it("ignores unexpected keys inside organization settings", async () => {
    const org = makeOrgDoc();
    let saved = false;
    org.save = async () => {
      saved = true;
    };
    mock.method(Organization, "findById", async () => org);

    const res = createMockRes();
    await updateOrganization(
      {
        userId: OWNER_ID,
        params: { id: ORG_ID },
        body: { settings: { allowMemberInvites: false, plan: "enterprise", isAdmin: true } },
      },
      res,
      () => {}
    );

    assert.equal(res.statusCode, 200);
    assert.equal(saved, true);
    assert.equal(org.settings.allowMemberInvites, false);
    assert.equal("plan" in org.settings, false);
    assert.equal("isAdmin" in org.settings, false);
  });

  it("returns 404 when updating or deleting a missing organization", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => null);

    const updateRes = createMockRes();
    await updateOrganization(
      { userId: OWNER_ID, params: { id: ORG_ID }, body: { name: "New" } },
      updateRes,
      () => {}
    );
    assert.equal(updateRes.statusCode, 404);

    const deleteRes = createMockRes();
    await deleteOrganization(
      { userId: OWNER_ID, params: { id: ORG_ID } },
      deleteRes,
      () => {}
    );
    assert.equal(deleteRes.statusCode, 404);
  });

  it("returns 409 for duplicate workspace name on createWorkspace and updateWorkspace", async () => {
    const dupErr = new Error("E11000 duplicate key error");
    dupErr.code = 11000;

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => makeOrgDoc());
    mock.method(Workspace, "create", async () => {
      throw dupErr;
    });

    const createRes = createMockRes();
    await createWorkspace(
      { userId: OWNER_ID, body: { name: "General", organizationId: ORG_ID } },
      createRes,
      () => {}
    );
    assert.equal(createRes.statusCode, 409);

    const workspace = makeWorkspaceDoc();
    workspace.save = async () => {
      throw dupErr;
    };
    const updateRes = createMockRes();
    await updateWorkspace(
      { userId: OWNER_ID, workspace, body: { name: "General" } },
      updateRes,
      () => {}
    );
    assert.equal(updateRes.statusCode, 409);
  });

  it("returns 400 for invalid workspace visibility setting", async () => {
    const workspace = makeWorkspaceDoc();
    const res = createMockRes();

    await updateWorkspace(
      { userId: OWNER_ID, workspace, body: { settings: { visibility: "public" } } },
      res,
      () => {}
    );

    assert.equal(res.statusCode, 400);
  });

  it("deletes an organization with zero workspaces without calling User.updateMany", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(Organization, "findById", async () => makeOrgDoc());
    mock.method(Workspace, "find", () => ({
      select: () => ({
        session: async () => [],
      }),
    }));
    mock.method(WorkspaceMember, "deleteMany", async () => ({ deletedCount: 0 }));
    mock.method(WorkspaceInvitation, "deleteMany", async () => ({ deletedCount: 0 }));
    const updateUsers = mock.method(User, "updateMany");
    mock.method(Workspace, "deleteMany", async () => ({ deletedCount: 0 }));
    mock.method(Organization, "deleteOne", async () => ({ deletedCount: 1 }));

    const res = createMockRes();
    await deleteOrganization({ userId: OWNER_ID, params: { id: ORG_ID } }, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(updateUsers.mock.callCount(), 0);
  });

  it("returns 404 when user is missing and null when activeWorkspaceId is null in getActiveWorkspace", async () => {
    mock.method(User, "findById", () => ({ select: async () => null }));
    const missingRes = createMockRes();
    await getActiveWorkspace({ userId: OWNER_ID }, missingRes, () => {});
    assert.equal(missingRes.statusCode, 404);

    mock.restoreAll();
    mock.method(User, "findById", () => ({
      select: async () => ({ activeWorkspaceId: null }),
    }));
    const nullRes = createMockRes();
    await getActiveWorkspace({ userId: OWNER_ID }, nullRes, () => {});
    assert.equal(nullRes.statusCode, 200);
    assert.equal(nullRes.body.activeWorkspace, null);
  });

  it("returns empty list in getMyWorkspaces when user only has suspended memberships", async () => {
    mock.method(WorkspaceMember, "find", (query) => {
      assert.equal(query.status, MEMBERSHIP_STATUSES.ACTIVE);
      return { select: async () => [] };
    });
    mock.method(Workspace, "find", (query) => {
      assert.deepEqual(query._id.$in, []);
      return {
        populate: () => ({ sort: async () => [] }),
      };
    });

    const res = createMockRes();
    await getMyWorkspaces({ userId: TARGET_USER_ID }, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.count, 0);
    assert.deepEqual(res.body.workspaces, []);
  });
});

describe("Phase 7D: Defense-in-depth missing req.userId guards", () => {
  it("returns 401 when req.userId is missing on organization and workspace controllers", async () => {
    mock.method(mongoose, "startSession", async () => createMockSession());

    const createOrgRes = createMockRes();
    await createOrganization({ body: { name: "Org" } }, createOrgRes, () => {});
    assert.equal(createOrgRes.statusCode, 401);

    const calls = [
      () => {
        const res = createMockRes();
        return getMyOrganizations({}, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return getOrganizationById({ params: { id: ORG_ID } }, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return updateOrganization({ params: { id: ORG_ID }, body: { name: "X" } }, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return deleteOrganization({ params: { id: ORG_ID } }, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return createWorkspace({ body: { name: "W", organizationId: ORG_ID } }, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return getMyWorkspaces({}, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return selectActiveWorkspace({ workspace: makeWorkspaceDoc() }, res, () => {}).then(() => res);
      },
      () => {
        const res = createMockRes();
        return getActiveWorkspace({}, res, () => {}).then(() => res);
      },
    ];

    for (let i = 0; i < calls.length; i++) {
      const res = await calls[i]();
      assert.equal(res.statusCode, 401, `Handler index ${i} should return 401`);
    }
  });
});
