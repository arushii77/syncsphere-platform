import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import express from "express";
import mongoose from "mongoose";

import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import Workspace from "../src/models/workspace.js";
import WorkspaceMember from "../src/models/WorkSpaceMember.js";
import WorkspaceInvitation, {
  INVITATION_STATUSES,
} from "../src/models/WorkspaceInvitation.js";
import transporter from "../src/config/mailer.js";
import {
  MEMBERSHIP_STATUSES,
  PERMISSIONS,
  WORKSPACE_ROLES,
} from "../src/config/permissions.js";
import { requireWorkspacePermission } from "../src/middleware/workspaceAuthMiddleware.js";
import { createWorkspaceInvitationLimiter } from "../src/middleware/workspaceRateLimiter.js";
import {
  acceptInvitation,
  createWorkspaceInvitation,
  declineInvitation,
  getInvitationByToken,
  getMyPendingInvitations,
  getWorkspaceInvitations,
  revokeWorkspaceInvitation,
} from "../src/controllers/invitationController.js";
import invitationRoutes from "../src/routes/invitationRoutes.js";
import { createInvitationTokenPair } from "../src/utils/invitationToken.js";

const ORG_ID = "507f1f77bcf86cd799439001";
const WS_ID = "507f1f77bcf86cd799439011";
const OTHER_WS_ID = "507f1f77bcf86cd799439012";
const ORG_OWNER_ID = "507f191e810c19729de86001";
const WS_OWNER_ID = "507f191e810c19729de86002";
const ADMIN_ID = "507f191e810c19729de86003";
const INVITEE_USER_ID = "507f191e810c19729de86004";
const INVITATION_ID = "507f1f77bcf86cd799439077";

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

function createMockSession() {
  return {
    withTransaction: async (fn) => {
      await fn();
    },
    endSession: async () => {},
  };
}

function makeWorkspaceDoc(name = "Engineering") {
  return {
    _id: new mongoose.Types.ObjectId(WS_ID),
    name,
    description: "Core eng",
    organizationId: new mongoose.Types.ObjectId(ORG_ID),
  };
}

function makeOrgDoc({
  ownerId = ORG_OWNER_ID,
  name = "Acme Corp",
  allowMemberInvites = true,
} = {}) {
  return {
    _id: new mongoose.Types.ObjectId(ORG_ID),
    name,
    slug: "acme-corp",
    logo: "",
    ownerId: new mongoose.Types.ObjectId(ownerId),
    settings: { allowMemberInvites },
  };
}

function withSessionMethod(value) {
  return {
    session: async () => value,
  };
}

let savedClientUrl;
let savedSmtpUser;
let savedNodeEnv;

beforeEach(() => {
  savedClientUrl = process.env.CLIENT_URL;
  savedSmtpUser = process.env.SMTP_USER;
  savedNodeEnv = process.env.NODE_ENV;
  process.env.CLIENT_URL = "http://localhost:5173";
  process.env.SMTP_USER = "noreply@syncsphere.test";
});

afterEach(() => {
  mock.restoreAll();
  if (savedClientUrl === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = savedClientUrl;
  if (savedSmtpUser === undefined) delete process.env.SMTP_USER;
  else process.env.SMTP_USER = savedSmtpUser;
  if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedNodeEnv;
});

describe("Phase 5 Step 2: createWorkspaceInvitation", () => {
  it("hashes token, escapes HTML email, forces member role, and hides token/tokenHash", async () => {
    const workspace = makeWorkspaceDoc('<script>alert("ws")</script>');
    let createdDoc = null;
    let sentMail = null;

    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc({ name: 'Org & "Partners"' }),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(ADMIN_ID),
        name: "<b>Admin</b>",
        email: "admin@example.com",
      }),
    }));
    mock.method(User, "findOne", () => ({
      select: async () => null, // unregistered user path
    }));
    mock.method(WorkspaceInvitation, "findOne", async () => null);
    mock.method(WorkspaceInvitation, "create", async (doc) => {
      createdDoc = doc;
      return {
        _id: new mongoose.Types.ObjectId(INVITATION_ID),
        ...doc,
        createdAt: new Date("2026-12-31T00:00:00.000Z"),
      };
    });
    mock.method(transporter, "sendMail", async (mail) => {
      sentMail = mail;
      return { messageId: "msg-1" };
    });

    const req = {
      workspaceId: workspace._id,
      workspace,
      userId: ADMIN_ID,
      body: {
        email: "  New.User@Example.COM ",
        role: "owner",
        status: "accepted",
        workspaceId: OTHER_WS_ID,
      },
    };
    const res = createMockRes();

    await createWorkspaceInvitation(req, res, () => {});

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(createdDoc.email, "new.user@example.com");
    assert.equal(createdDoc.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(createdDoc.status, INVITATION_STATUSES.PENDING);
    assert.match(createdDoc.tokenHash, /^[0-9a-f]{64}$/);
    assert.equal("token" in res.body.invitation, false);
    assert.equal("tokenHash" in res.body.invitation, false);
    assert.equal(sentMail.to, "new.user@example.com");
    assert.equal(sentMail.html.includes("<script>"), false);
    assert.equal(sentMail.html.includes("&lt;script&gt;"), true);
    assert.equal(sentMail.html.includes("&lt;b&gt;Admin&lt;/b&gt;"), true);
    assert.match(
      sentMail.html,
      /http:\/\/localhost:5173\/invitations\/[0-9a-f]{64}/
    );
  });

  it("uses localhost fallback when CLIENT_URL is missing in development", async () => {
    delete process.env.CLIENT_URL;
    process.env.NODE_ENV = "development";

    const workspace = makeWorkspaceDoc();
    let sentMail = null;

    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(ADMIN_ID),
        name: "Admin",
        email: "admin@example.com",
      }),
    }));
    mock.method(User, "findOne", () => ({
      select: async () => null,
    }));
    mock.method(WorkspaceInvitation, "findOne", async () => null);
    mock.method(WorkspaceInvitation, "create", async (doc) => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      ...doc,
      createdAt: new Date("2026-12-31T00:00:00.000Z"),
    }));
    mock.method(transporter, "sendMail", async (mail) => {
      sentMail = mail;
      return { messageId: "msg-dev-fallback" };
    });

    const res = createMockRes();
    let forwardedError = null;

    await createWorkspaceInvitation(
      {
        workspaceId: workspace._id,
        workspace,
        userId: ADMIN_ID,
        body: { email: "dev-invitee@example.com" },
      },
      res,
      (err) => {
        forwardedError = err;
      }
    );

    assert.equal(forwardedError, null);
    assert.equal(res.statusCode, 201);
    assert.match(
      sentMail.html,
      /http:\/\/localhost:5173\/invitations\/[0-9a-f]{64}/
    );
  });

  it("uses configured CLIENT_URL with trailing slashes stripped in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.CLIENT_URL = "https://app.syncsphere.example///";

    const workspace = makeWorkspaceDoc();
    let sentMail = null;

    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(ADMIN_ID),
        name: "Admin",
        email: "admin@example.com",
      }),
    }));
    mock.method(User, "findOne", () => ({
      select: async () => null,
    }));
    mock.method(WorkspaceInvitation, "findOne", async () => null);
    mock.method(WorkspaceInvitation, "create", async (doc) => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      ...doc,
      createdAt: new Date("2026-12-31T00:00:00.000Z"),
    }));
    mock.method(transporter, "sendMail", async (mail) => {
      sentMail = mail;
      return { messageId: "msg-prod" };
    });

    const res = createMockRes();
    let forwardedError = null;

    await createWorkspaceInvitation(
      {
        workspaceId: workspace._id,
        workspace,
        userId: ADMIN_ID,
        body: { email: "prod-invitee@example.com" },
      },
      res,
      (err) => {
        forwardedError = err;
      }
    );

    assert.equal(forwardedError, null);
    assert.equal(res.statusCode, 201);
    assert.match(
      sentMail.html,
      /https:\/\/app\.syncsphere\.example\/invitations\/[0-9a-f]{64}/
    );
    assert.equal(sentMail.html.includes("localhost"), false);
  });

  it("rejects missing or blank CLIENT_URL in production without creating an invitation", async () => {
    process.env.NODE_ENV = "production";

    for (const badValue of [undefined, "", "   "]) {
      mock.restoreAll();
      if (badValue === undefined) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = badValue;

      const workspace = makeWorkspaceDoc();
      let createCalled = false;
      let sendMailCalled = false;

      mock.method(Organization, "findById", () => ({
        select: async () => makeOrgDoc(),
      }));
      mock.method(User, "findById", () => ({
        select: async () => ({
          _id: new mongoose.Types.ObjectId(ADMIN_ID),
          name: "Admin",
          email: "admin@example.com",
        }),
      }));
      mock.method(User, "findOne", () => ({
        select: async () => null,
      }));
      mock.method(WorkspaceInvitation, "findOne", async () => null);
      mock.method(WorkspaceInvitation, "create", async () => {
        createCalled = true;
        throw new Error("Should not create invitation");
      });
      mock.method(transporter, "sendMail", async () => {
        sendMailCalled = true;
        return { messageId: "unexpected" };
      });

      const res = createMockRes();
      let forwardedError = null;

      await createWorkspaceInvitation(
        {
          workspaceId: workspace._id,
          workspace,
          userId: ADMIN_ID,
          body: { email: "prod-missing@example.com" },
        },
        res,
        (err) => {
          forwardedError = err;
        }
      );

      assert.ok(forwardedError instanceof Error);
      assert.match(forwardedError.message, /CLIENT_URL/);
      assert.equal(createCalled, false);
      assert.equal(sendMailCalled, false);
    }
  });

  it("enforces allowMemberInvites=false (blocks non-org-owner, allows org owner override)", async () => {
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc({ allowMemberInvites: false }),
    }));

    const deniedRes = createMockRes();
    await createWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: WS_OWNER_ID,
        body: { email: "invitee@example.com" },
      },
      deniedRes,
      () => {}
    );
    assert.equal(deniedRes.statusCode, 403);

    mock.method(User, "findById", () => ({
      select: async () => ({ name: "Org Owner", email: "owner@example.com" }),
    }));
    mock.method(User, "findOne", () => ({ select: async () => null }));
    mock.method(WorkspaceInvitation, "findOne", async () => null);
    mock.method(WorkspaceInvitation, "create", async (doc) => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      ...doc,
      createdAt: new Date(),
    }));
    mock.method(transporter, "sendMail", async () => ({ messageId: "msg-2" }));

    const allowedRes = createMockRes();
    await createWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ORG_OWNER_ID,
        body: { email: "invitee@example.com" },
      },
      allowedRes,
      () => {}
    );
    assert.equal(allowedRes.statusCode, 201);
  });

  it("rejects invalid emails and self-invitations with 400", async () => {
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({ name: "Admin", email: "admin@example.com" }),
    }));

    for (const email of ["", "   ", "bad-email", 123]) {
      const res = createMockRes();
      await createWorkspaceInvitation(
        {
          workspaceId: new mongoose.Types.ObjectId(WS_ID),
          workspace: makeWorkspaceDoc(),
          userId: ADMIN_ID,
          body: { email },
        },
        res,
        () => {}
      );
      assert.equal(res.statusCode, 400);
    }

    const selfRes = createMockRes();
    await createWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ADMIN_ID,
        body: { email: "ADMIN@example.com" },
      },
      selfRes,
      () => {}
    );
    assert.equal(selfRes.statusCode, 400);
  });

  it("blocks inviting an existing active or suspended member and duplicate pending invitations", async () => {
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({ name: "Admin", email: "admin@example.com" }),
    }));
    mock.method(User, "findOne", () => ({
      select: async () => ({ _id: new mongoose.Types.ObjectId(INVITEE_USER_ID) }),
    }));
    mock.method(WorkspaceMember, "findOne", async () => ({
      status: MEMBERSHIP_STATUSES.SUSPENDED,
    }));

    const memberRes = createMockRes();
    await createWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ADMIN_ID,
        body: { email: "suspended@example.com" },
      },
      memberRes,
      () => {}
    );
    assert.equal(memberRes.statusCode, 409);

    mock.restoreAll();
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({ name: "Admin", email: "admin@example.com" }),
    }));
    mock.method(User, "findOne", () => ({ select: async () => null }));
    mock.method(WorkspaceInvitation, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      status: INVITATION_STATUSES.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
    }));

    const dupRes = createMockRes();
    await createWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ADMIN_ID,
        body: { email: "pending@example.com" },
      },
      dupRes,
      () => {}
    );
    assert.equal(dupRes.statusCode, 409);
  });

  it("revokes an expired pending invite and rolls back if SMTP delivery fails", async () => {
    const expiredId = new mongoose.Types.ObjectId(INVITATION_ID);
    const createdId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439088");
    let revokedFilter = null;
    let deletedFilter = null;

    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(User, "findById", () => ({
      select: async () => ({ name: "Admin", email: "admin@example.com" }),
    }));
    mock.method(User, "findOne", () => ({ select: async () => null }));
    mock.method(WorkspaceInvitation, "findOne", async () => ({
      _id: expiredId,
      status: INVITATION_STATUSES.PENDING,
      expiresAt: new Date(Date.now() - 60_000),
    }));
    mock.method(WorkspaceInvitation, "updateOne", async (filter) => {
      revokedFilter = filter;
      return { modifiedCount: 1 };
    });
    mock.method(WorkspaceInvitation, "create", async (doc) => ({
      _id: createdId,
      ...doc,
    }));
    mock.method(transporter, "sendMail", async () => {
      throw new Error("SMTP connection refused");
    });
    mock.method(WorkspaceInvitation, "deleteOne", async (filter) => {
      deletedFilter = filter;
      return { deletedCount: 1 };
    });
    const consoleErrorMock = mock.method(console, "error", () => {});

    const req = {
      workspaceId: new mongoose.Types.ObjectId(WS_ID),
      workspace: makeWorkspaceDoc(),
      userId: ADMIN_ID,
      body: { email: "retry@example.com" },
    };
    const res = createMockRes();
    let forwardedError = null;

    await createWorkspaceInvitation(req, res, (err) => {
      forwardedError = err;
    });

    assert.equal(revokedFilter._id, expiredId);
    assert.equal(deletedFilter._id, createdId);
    assert.ok(forwardedError instanceof Error);
    assert.equal(res.statusCode, null);
    assert.equal(consoleErrorMock.mock.callCount(), 1);
  });
});

describe("Phase 5 Step 2: workspace & user invitation listing + revocation", () => {
  it("lists active pending workspace invitations scoped to req.workspaceId", async () => {
    let queryUsed = null;
    mock.method(WorkspaceInvitation, "find", (query) => {
      queryUsed = query;
      return {
        populate: () => ({
          sort: async () => [
            { _id: INVITATION_ID, email: "a@example.com", status: "pending" },
          ],
        }),
      };
    });

    const res = createMockRes();
    await getWorkspaceInvitations(
      { workspaceId: new mongoose.Types.ObjectId(WS_ID) },
      res,
      () => {}
    );

    assert.equal(res.statusCode, 200);
    assert.equal(queryUsed.workspaceId.toString(), WS_ID);
    assert.equal(queryUsed.status, INVITATION_STATUSES.PENDING);
    assert.equal(res.body.count, 1);
  });

  it("revokes pending invitation scoped to workspace and rejects cross-workspace IDOR", async () => {
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    mock.method(WorkspaceInvitation, "findOneAndUpdate", async () => null);
    mock.method(WorkspaceInvitation, "findOne", () => ({
      select: async () => null,
    }));

    const idorRes = createMockRes();
    await revokeWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ADMIN_ID,
        params: { invitationId: INVITATION_ID },
      },
      idorRes,
      () => {}
    );
    assert.equal(idorRes.statusCode, 404);

    mock.restoreAll();
    mock.method(Organization, "findById", () => ({
      select: async () => makeOrgDoc(),
    }));
    let updateFilter = null;
    mock.method(WorkspaceInvitation, "findOneAndUpdate", async (filter) => {
      updateFilter = filter;
      return { _id: INVITATION_ID, status: INVITATION_STATUSES.REVOKED };
    });

    const okRes = createMockRes();
    await revokeWorkspaceInvitation(
      {
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        workspace: makeWorkspaceDoc(),
        userId: ADMIN_ID,
        params: { invitationId: INVITATION_ID },
      },
      okRes,
      () => {}
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(updateFilter.workspaceId.toString(), WS_ID);
    assert.equal(updateFilter.status, INVITATION_STATUSES.PENDING);
  });

  it("lists verified user's pending invitations and excludes orphaned ones", async () => {
    mock.method(User, "findById", () => ({
      select: async () => ({
        email: "invitee@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "find", () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            sort: async () => [
              {
                _id: "inv1",
                workspaceId: { _id: WS_ID, name: "Engineering" },
                organizationId: { _id: ORG_ID, name: "Acme" },
              },
              {
                _id: "inv2",
                workspaceId: null,
                organizationId: { _id: ORG_ID, name: "Acme" },
              },
            ],
          }),
        }),
      }),
    }));

    const res = createMockRes();
    await getMyPendingInvitations({ userId: INVITEE_USER_ID }, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.invitations[0]._id, "inv1");
  });
});

describe("Phase 5 Step 2: preview, accept & decline invitation", () => {
  it("previews invitation with masked email and dynamic expired status", async () => {
    const { token } = createInvitationTokenPair();

    mock.method(WorkspaceInvitation, "findOne", () => ({
      populate: () => ({
        populate: () => ({
          populate: async () => ({
            email: "alice@example.com",
            role: WORKSPACE_ROLES.MEMBER,
            status: INVITATION_STATUSES.PENDING,
            expiresAt: new Date(Date.now() - 10_000),
            workspaceId: { _id: WS_ID, name: "Engineering", description: "" },
            organizationId: { _id: ORG_ID, name: "Acme", slug: "acme", logo: "" },
            invitedBy: { name: "Owner" },
          }),
        }),
      }),
    }));

    const res = createMockRes();
    await getInvitationByToken({ params: { token } }, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.invitation.status, "expired");
    assert.equal(res.body.invitation.maskedEmail, "al***@example.com");
    assert.equal("email" in res.body.invitation, false);
  });

  it("blocks accepting an invitation when email mismatches or user is unverified", async () => {
    const { token } = createInvitationTokenPair();

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: INVITEE_USER_ID,
        email: "other@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "findOne", () =>
      withSessionMethod({
        _id: new mongoose.Types.ObjectId(INVITATION_ID),
        email: "alice@example.com",
        status: INVITATION_STATUSES.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
      })
    );

    const mismatchRes = createMockRes();
    await acceptInvitation(
      { userId: INVITEE_USER_ID, params: { token } },
      mismatchRes,
      () => {}
    );
    assert.equal(mismatchRes.statusCode, 403);

    mock.restoreAll();
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: INVITEE_USER_ID,
        email: "alice@example.com",
        isEmailVerified: false,
      }),
    }));

    const unverifiedRes = createMockRes();
    await acceptInvitation(
      { userId: INVITEE_USER_ID, params: { token } },
      unverifiedRes,
      () => {}
    );
    assert.equal(unverifiedRes.statusCode, 403);
  });

  it("blocks suspended existing membership without consuming invitation or reactivating", async () => {
    const { token } = createInvitationTokenPair();
    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(INVITEE_USER_ID),
        email: "alice@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "findOne", () =>
      withSessionMethod({
        _id: new mongoose.Types.ObjectId(INVITATION_ID),
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        organizationId: new mongoose.Types.ObjectId(ORG_ID),
        email: "alice@example.com",
        status: INVITATION_STATUSES.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
      })
    );
    mock.method(Workspace, "findById", () =>
      withSessionMethod(makeWorkspaceDoc())
    );
    mock.method(Organization, "findById", () =>
      withSessionMethod(makeOrgDoc())
    );
    mock.method(WorkspaceMember, "findOne", () =>
      withSessionMethod({ status: MEMBERSHIP_STATUSES.SUSPENDED })
    );
    const consume = mock.method(WorkspaceInvitation, "findOneAndUpdate");
    const createMember = mock.method(WorkspaceMember, "create");

    const res = createMockRes();
    await acceptInvitation(
      { userId: INVITEE_USER_ID, params: { token } },
      res,
      () => {}
    );

    assert.equal(res.statusCode, 409);
    assert.equal(consume.mock.callCount(), 0);
    assert.equal(createMember.mock.callCount(), 0);
  });

  it("atomically accepts invitation and creates active member, preventing concurrent double-accept", async () => {
    const { token } = createInvitationTokenPair();
    let consumedOnce = false;
    let memberCreatedPayload = null;

    mock.method(mongoose, "startSession", async () => createMockSession());
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(INVITEE_USER_ID),
        email: "alice@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "findOne", () =>
      withSessionMethod({
        _id: new mongoose.Types.ObjectId(INVITATION_ID),
        workspaceId: new mongoose.Types.ObjectId(WS_ID),
        organizationId: new mongoose.Types.ObjectId(ORG_ID),
        email: "alice@example.com",
        status: INVITATION_STATUSES.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
      })
    );
    mock.method(Workspace, "findById", () =>
      withSessionMethod(makeWorkspaceDoc())
    );
    mock.method(Organization, "findById", () =>
      withSessionMethod(makeOrgDoc())
    );
    mock.method(WorkspaceMember, "findOne", () => withSessionMethod(null));
    mock.method(WorkspaceInvitation, "findOneAndUpdate", async () => {
      if (consumedOnce) return null;
      consumedOnce = true;
      return { _id: INVITATION_ID, status: INVITATION_STATUSES.ACCEPTED };
    });
    mock.method(WorkspaceMember, "create", async (docs) => {
      memberCreatedPayload = docs[0];
      return docs;
    });

    const res1 = createMockRes();
    const res2 = createMockRes();
    await Promise.all([
      acceptInvitation({ userId: INVITEE_USER_ID, params: { token } }, res1, () => {}),
      acceptInvitation({ userId: INVITEE_USER_ID, params: { token } }, res2, () => {}),
    ]);

    assert.deepEqual([res1.statusCode, res2.statusCode].sort(), [200, 409]);
    assert.equal(memberCreatedPayload.role, WORKSPACE_ROLES.MEMBER);
    assert.equal(memberCreatedPayload.status, MEMBERSHIP_STATUSES.ACTIVE);
  });

  it("declines a valid pending invitation and rejects expired or mismatched email", async () => {
    const { token } = createInvitationTokenPair();

    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(INVITEE_USER_ID),
        email: "alice@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      email: "alice@example.com",
      status: INVITATION_STATUSES.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
    }));
    mock.method(WorkspaceInvitation, "findOneAndUpdate", async () => ({
      _id: INVITATION_ID,
      status: INVITATION_STATUSES.DECLINED,
    }));

    const okRes = createMockRes();
    await declineInvitation(
      { userId: INVITEE_USER_ID, params: { token } },
      okRes,
      () => {}
    );
    assert.equal(okRes.statusCode, 200);

    mock.restoreAll();
    mock.method(User, "findById", () => ({
      select: async () => ({
        _id: new mongoose.Types.ObjectId(INVITEE_USER_ID),
        email: "alice@example.com",
        isEmailVerified: true,
      }),
    }));
    mock.method(WorkspaceInvitation, "findOne", async () => ({
      _id: new mongoose.Types.ObjectId(INVITATION_ID),
      email: "alice@example.com",
      status: INVITATION_STATUSES.PENDING,
      expiresAt: new Date(Date.now() - 10_000),
    }));

    const expiredRes = createMockRes();
    await declineInvitation(
      { userId: INVITEE_USER_ID, params: { token } },
      expiredRes,
      () => {}
    );
    assert.equal(expiredRes.statusCode, 400);
  });
});

describe("Phase 5 Step 2: invitation routes, RBAC & rate limiting", () => {
  it("registers /pending before /:token on invitationRoutes and blocks member role on invite permission", () => {
    const paths = invitationRoutes.stack
      .filter((layer) => layer.route)
      .map((layer) => ({
        methods: Object.keys(layer.route.methods).sort(),
        path: layer.route.path,
      }));

    assert.deepEqual(paths, [
      { methods: ["get"], path: "/pending" },
      { methods: ["get"], path: "/:token" },
      { methods: ["post"], path: "/:token/accept" },
      { methods: ["post"], path: "/:token/decline" },
    ]);

    const res = createMockRes();
    let nextCalled = false;
    requireWorkspacePermission(PERMISSIONS.MEMBERS_ADD)(
      {
        membership: {
          role: WORKSPACE_ROLES.MEMBER,
          status: MEMBERSHIP_STATUSES.ACTIVE,
        },
      },
      res,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  });

  it("rate-limits workspace invitation creation to 10 requests per 15 minutes per user", async () => {
    const app = express();
    const limiter = createWorkspaceInvitationLimiter();

    app.post(
      "/test/:id/invitations",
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
      const url = `http://127.0.0.1:${port}/test/${WS_ID}/invitations`;

      for (let i = 0; i < 10; i++) {
        const resp = await fetch(url, {
          method: "POST",
          headers: { "x-test-user": ADMIN_ID },
        });
        assert.equal(resp.status, 201);
      }

      const limited = await fetch(url, {
        method: "POST",
        headers: { "x-test-user": ADMIN_ID },
      });
      assert.equal(limited.status, 429);
    } finally {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
