import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";

import WorkspaceInvitation, {
  INVITATION_STATUSES,
} from "../src/models/WorkspaceInvitation.js";
import {
  INVITATION_TOKEN_BYTES,
  createInvitationTokenPair,
  generateInvitationToken,
  hashInvitationToken,
  verifyInvitationToken,
} from "../src/utils/invitationToken.js";
import { escapeHtml } from "../src/utils/html.js";

describe("Phase 5 Step 1: WorkspaceInvitation schema", () => {
  it("defines required fields, role=member restriction, statuses, and hidden tokenHash", () => {
    const schema = WorkspaceInvitation.schema;

    assert.equal(schema.path("workspaceId").isRequired, true);
    assert.equal(schema.path("organizationId").isRequired, true);
    assert.equal(schema.path("email").isRequired, true);
    assert.equal(schema.path("invitedBy").isRequired, true);
    assert.equal(schema.path("expiresAt").isRequired, true);

    const rolePath = schema.path("role");
    assert.equal(rolePath.isRequired, true);
    assert.deepEqual(rolePath.enumValues, ["member"]);

    const statusPath = schema.path("status");
    assert.equal(statusPath.isRequired, true);
    assert.deepEqual(statusPath.enumValues, [
      "pending",
      "accepted",
      "declined",
      "revoked",
    ]);
    assert.equal(statusPath.defaultValue, INVITATION_STATUSES.PENDING);

    const tokenHashPath = schema.path("tokenHash");
    assert.equal(tokenHashPath.isRequired, true);
    assert.equal(tokenHashPath.options.unique, true);
    assert.equal(tokenHashPath.options.select, false);

    assert.ok(schema.path("respondedAt"));
    assert.ok(schema.path("respondedBy"));
    assert.ok(schema.path("revokedAt"));
    assert.ok(schema.path("revokedBy"));
    assert.ok(schema.path("createdAt"));
    assert.ok(schema.path("updatedAt"));
  });

  it("configures partial unique pending index and workspace/invitee query indexes", () => {
    const indexes = WorkspaceInvitation.schema.indexes();

    const partialUniqueIndex = indexes.find(
      ([spec, opts]) =>
        spec.workspaceId === 1 &&
        spec.email === 1 &&
        opts?.unique === true
    );
    assert.ok(partialUniqueIndex, "Expected unique { workspaceId, email } index");
    assert.deepEqual(partialUniqueIndex[1].partialFilterExpression, {
      status: "pending",
    });

    assert.ok(
      indexes.some(
        ([spec]) =>
          spec.workspaceId === 1 &&
          spec.status === 1 &&
          spec.createdAt === -1
      ),
      "Expected workspace invitation query index"
    );

    assert.ok(
      indexes.some(
        ([spec]) =>
          spec.email === 1 && spec.status === 1 && spec.expiresAt === 1
      ),
      "Expected invitee pending invitation query index"
    );
  });
});

describe("Phase 5 Step 1: invitationToken utility", () => {
  it("generates cryptographically secure 32-byte (64-hex-char) unique tokens", () => {
    assert.equal(INVITATION_TOKEN_BYTES, 32);

    const seen = new Set();
    for (let i = 0; i < 50; i++) {
      const token = generateInvitationToken();
      assert.match(token, /^[0-9a-f]{64}$/);
      assert.equal(seen.has(token), false);
      seen.add(token);
    }
  });

  it("hashes tokens deterministically with SHA-256 and never matches raw token", () => {
    const token = generateInvitationToken();
    const expected = crypto.createHash("sha256").update(token).digest("hex");

    const hash1 = hashInvitationToken(token);
    const hash2 = hashInvitationToken(token);

    assert.equal(hash1, expected);
    assert.equal(hash2, expected);
    assert.notEqual(hash1, token);
    assert.match(hash1, /^[0-9a-f]{64}$/);
  });

  it("rejects empty or non-string tokens when hashing", () => {
    for (const badToken of ["", null, undefined, 123, {}, []]) {
      assert.throws(() => hashInvitationToken(badToken), TypeError);
    }
  });

  it("creates token pairs and verifies matching tokens in constant time", () => {
    const { token, tokenHash } = createInvitationTokenPair();

    assert.match(token, /^[0-9a-f]{64}$/);
    assert.equal(tokenHash, hashInvitationToken(token));
    assert.equal(verifyInvitationToken(token, tokenHash), true);
    assert.equal(verifyInvitationToken(`${token}a`, tokenHash), false);
    assert.equal(verifyInvitationToken(generateInvitationToken(), tokenHash), false);
  });

  it("fails closed on malformed token or hash inputs during verification", () => {
    const { token, tokenHash } = createInvitationTokenPair();

    for (const badInput of ["", null, undefined, 42, {}]) {
      assert.equal(verifyInvitationToken(badInput, tokenHash), false);
      assert.equal(verifyInvitationToken(token, badInput), false);
    }

    assert.equal(verifyInvitationToken(token, "not-a-sha256-hex"), false);
    assert.equal(verifyInvitationToken(token, tokenHash.toUpperCase()), false);
  });
});

describe("Phase 5 Step 1: HTML escaping utility", () => {
  it("escapes HTML special characters to prevent markup and attribute injection", () => {
    assert.equal(
      escapeHtml('<script>alert("xss")</script>'),
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
    );
    assert.equal(
      escapeHtml(`Acme & Co 'Team' \`Dev\``),
      "Acme &amp; Co &#39;Team&#39; &#96;Dev&#96;"
    );
    assert.equal(
      escapeHtml(`" onclick="alert(1)`),
      "&quot; onclick=&quot;alert(1)"
    );
  });

  it("handles nullish, numeric, and benign Unicode inputs safely", () => {
    assert.equal(escapeHtml(null), "");
    assert.equal(escapeHtml(undefined), "");
    assert.equal(escapeHtml(""), "");
    assert.equal(escapeHtml(42), "42");
    assert.equal(escapeHtml("Engineering Team — Q1"), "Engineering Team — Q1");
  });
});
