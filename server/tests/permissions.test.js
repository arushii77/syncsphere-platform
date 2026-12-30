import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ASSIGNABLE_MEMBER_ROLES,
  ASSIGNABLE_ROLES_BY_ACTOR,
  MANAGEABLE_TARGET_ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  WORKSPACE_ROLES,
} from "../src/config/permissions.js";

import {
  canAssignRole,
  canManageMemberRole,
  canManageTargetRole,
  canRemoveMember,
  getRolePermissions,
  hasPermission,
  isValidPermission,
  isValidRole,
} from "../src/utils/permissions.js";

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

describe("RBAC permissions config & utility", () => {
  describe("owner permissions", () => {
    it("grants every defined workspace and member permission", () => {
      for (const permission of ALL_PERMISSIONS) {
        assert.equal(
          hasPermission(WORKSPACE_ROLES.OWNER, permission),
          true,
          `Expected owner to have ${permission}`
        );
      }
    });

    it("can manage admin and member roles, but not owner", () => {
      assert.equal(canManageTargetRole("owner", "admin"), true);
      assert.equal(canManageTargetRole("owner", "member"), true);
      assert.equal(canManageTargetRole("owner", "owner"), false);
    });

    it("can assign admin or member, but cannot assign owner", () => {
      assert.equal(canAssignRole("owner", "admin"), true);
      assert.equal(canAssignRole("owner", "member"), true);
      assert.equal(canAssignRole("owner", "owner"), false);
    });

    it("can update and remove admin and member, but never owner", () => {
      assert.equal(canManageMemberRole("owner", "member", "admin"), true);
      assert.equal(canManageMemberRole("owner", "admin", "member"), true);
      assert.equal(canManageMemberRole("owner", "member", "owner"), false);
      assert.equal(canManageMemberRole("owner", "owner", "admin"), false);

      assert.equal(canRemoveMember("owner", "admin"), true);
      assert.equal(canRemoveMember("owner", "member"), true);
      assert.equal(canRemoveMember("owner", "owner"), false);
    });
  });

  describe("admin permissions", () => {
    it("grants read, add, and member removal permissions", () => {
      const expectedAllowed = [
        PERMISSIONS.WORKSPACE_READ,
        PERMISSIONS.MEMBERS_READ,
        PERMISSIONS.MEMBERS_ADD,
        PERMISSIONS.MEMBERS_REMOVE,
      ];

      for (const permission of expectedAllowed) {
        assert.equal(hasPermission(WORKSPACE_ROLES.ADMIN, permission), true);
      }
    });

    it("denies workspace update, workspace delete, and members:updateRole permissions", () => {
      assert.equal(
        hasPermission(WORKSPACE_ROLES.ADMIN, PERMISSIONS.WORKSPACE_UPDATE),
        false
      );
      assert.equal(
        hasPermission(WORKSPACE_ROLES.ADMIN, PERMISSIONS.WORKSPACE_DELETE),
        false
      );
      assert.equal(
        hasPermission(WORKSPACE_ROLES.ADMIN, PERMISSIONS.MEMBERS_UPDATE_ROLE),
        false
      );
    });

    it("can remove ordinary members, but cannot update roles or manage owner/admins", () => {
      assert.equal(canManageTargetRole("admin", "member"), true);
      assert.equal(canManageTargetRole("admin", "admin"), false);
      assert.equal(canManageTargetRole("admin", "owner"), false);

      assert.equal(canManageMemberRole("admin", "member", "admin"), false);
      assert.equal(canManageMemberRole("admin", "member", "member"), false);
      assert.equal(canManageMemberRole("admin", "member", "owner"), false);
      assert.equal(canManageMemberRole("admin", "admin", "member"), false);
      assert.equal(canManageMemberRole("admin", "owner", "member"), false);

      assert.equal(canRemoveMember("admin", "member"), true);
      assert.equal(canRemoveMember("admin", "admin"), false);
      assert.equal(canRemoveMember("admin", "owner"), false);
    });

    it("cannot assign any role", () => {
      assert.equal(canAssignRole("admin", "owner"), false);
      assert.equal(canAssignRole("admin", "admin"), false);
      assert.equal(canAssignRole("admin", "member"), false);
    });
  });

  describe("member permissions", () => {
    it("grants only workspace:read and members:read", () => {
      assert.equal(
        hasPermission(WORKSPACE_ROLES.MEMBER, PERMISSIONS.WORKSPACE_READ),
        true
      );
      assert.equal(
        hasPermission(WORKSPACE_ROLES.MEMBER, PERMISSIONS.MEMBERS_READ),
        true
      );
    });

    it("denies workspace settings and all member management permissions", () => {
      const expectedDenied = [
        PERMISSIONS.WORKSPACE_UPDATE,
        PERMISSIONS.WORKSPACE_DELETE,
        PERMISSIONS.MEMBERS_ADD,
        PERMISSIONS.MEMBERS_UPDATE_ROLE,
        PERMISSIONS.MEMBERS_REMOVE,
      ];

      for (const permission of expectedDenied) {
        assert.equal(hasPermission(WORKSPACE_ROLES.MEMBER, permission), false);
      }
    });

    it("cannot assign roles, update member roles, or remove any member", () => {
      assert.equal(canAssignRole("member", "member"), false);
      assert.equal(canAssignRole("member", "admin"), false);
      assert.equal(canAssignRole("member", "owner"), false);

      for (const targetRole of Object.values(WORKSPACE_ROLES)) {
        assert.equal(canManageTargetRole("member", targetRole), false);
        assert.equal(canManageMemberRole("member", targetRole, "member"), false);
        assert.equal(canRemoveMember("member", targetRole), false);
      }
    });
  });

  describe("invalid roles", () => {
    const invalidRoles = [
      null,
      undefined,
      "",
      " ",
      "OWNER",
      "Admin",
      " owner ",
      "superadmin",
      "__proto__",
      "constructor",
      "toString",
      "hasOwnProperty",
      123,
      {},
      [],
      true,
    ];

    it("fails closed for all invalid or unknown roles", () => {
      for (const role of invalidRoles) {
        assert.equal(isValidRole(role), false);
        assert.equal(hasPermission(role, PERMISSIONS.WORKSPACE_READ), false);
        assert.deepEqual(getRolePermissions(role), []);
        assert.equal(canAssignRole(role, "member"), false);
        assert.equal(canManageTargetRole(role, "member"), false);
        assert.equal(canManageTargetRole("owner", role), false);
        assert.equal(canManageMemberRole(role, "member", "admin"), false);
        assert.equal(canRemoveMember(role, "member"), false);
      }
    });
  });

  describe("unknown permissions", () => {
    const unknownPermissions = [
      null,
      undefined,
      "",
      "workspace:admin",
      "WORKSPACE:READ",
      " workspace:read ",
      "projects:read",
      "tasks:delete",
      "__proto__",
      "constructor",
      "toString",
      42,
      {},
      [],
    ];

    it("denies unknown or malformed permission strings for every role", () => {
      for (const permission of unknownPermissions) {
        assert.equal(isValidPermission(permission), false);
        for (const role of Object.values(WORKSPACE_ROLES)) {
          assert.equal(hasPermission(role, permission), false);
        }
      }
    });
  });

  describe("immutability and helper integrity", () => {
    it("exports frozen configuration objects and arrays", () => {
      assert.equal(Object.isFrozen(WORKSPACE_ROLES), true);
      assert.equal(Object.isFrozen(PERMISSIONS), true);
      assert.equal(Object.isFrozen(ROLE_PERMISSIONS), true);
      assert.equal(Object.isFrozen(ASSIGNABLE_MEMBER_ROLES), true);
      assert.equal(Object.isFrozen(ASSIGNABLE_ROLES_BY_ACTOR), true);
      assert.equal(Object.isFrozen(MANAGEABLE_TARGET_ROLES), true);

      for (const role of Object.values(WORKSPACE_ROLES)) {
        assert.equal(Object.isFrozen(ROLE_PERMISSIONS[role]), true);
        assert.equal(Object.isFrozen(ASSIGNABLE_ROLES_BY_ACTOR[role]), true);
        assert.equal(Object.isFrozen(MANAGEABLE_TARGET_ROLES[role]), true);
      }
    });

    it("does not allow mutating permissions returned by getRolePermissions", () => {
      const memberPerms = getRolePermissions("member");
      assert.equal(Object.isFrozen(memberPerms), true);
      assert.throws(() => {
        memberPerms.push(PERMISSIONS.WORKSPACE_DELETE);
      }, TypeError);
      assert.equal(
        hasPermission("member", PERMISSIONS.WORKSPACE_DELETE),
        false
      );
    });

    it("does not expose prototype properties on ROLE_PERMISSIONS or MANAGEABLE_TARGET_ROLES", () => {
      assert.equal(Object.getPrototypeOf(ROLE_PERMISSIONS), null);
      assert.equal(Object.getPrototypeOf(ASSIGNABLE_ROLES_BY_ACTOR), null);
      assert.equal(Object.getPrototypeOf(MANAGEABLE_TARGET_ROLES), null);
    });
  });
});
