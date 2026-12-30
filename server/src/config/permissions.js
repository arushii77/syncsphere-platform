/**
 * Centralized RBAC configuration for workspace-scoped authorization.
 *
 * NOTE: Organization ownership (Organization.ownerId) is intentionally kept
 * separate from workspace roles and is NOT governed by this configuration.
 */

export const WORKSPACE_ROLES = Object.freeze({
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
});

export const MEMBERSHIP_STATUSES = Object.freeze({
  ACTIVE: "active",
  SUSPENDED: "suspended",
});

export const PERMISSIONS = Object.freeze({
  WORKSPACE_READ: "workspace:read",
  WORKSPACE_UPDATE: "workspace:update",
  WORKSPACE_DELETE: "workspace:delete",
  MEMBERS_READ: "members:read",
  MEMBERS_ADD: "members:add",
  MEMBERS_UPDATE_ROLE: "members:updateRole",
  MEMBERS_REMOVE: "members:remove",
});

/**
 * Frozen mapping from workspace role -> allowed permission strings.
 * Uses a null-prototype object to eliminate prototype-chain lookups.
 */
export const ROLE_PERMISSIONS = Object.freeze(
  Object.assign(Object.create(null), {
    [WORKSPACE_ROLES.OWNER]: Object.freeze([
      PERMISSIONS.WORKSPACE_READ,
      PERMISSIONS.WORKSPACE_UPDATE,
      PERMISSIONS.WORKSPACE_DELETE,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_ADD,
      PERMISSIONS.MEMBERS_UPDATE_ROLE,
      PERMISSIONS.MEMBERS_REMOVE,
    ]),
    [WORKSPACE_ROLES.ADMIN]: Object.freeze([
      PERMISSIONS.WORKSPACE_READ,
      PERMISSIONS.MEMBERS_READ,
      PERMISSIONS.MEMBERS_ADD,
      PERMISSIONS.MEMBERS_REMOVE,
    ]),
    [WORKSPACE_ROLES.MEMBER]: Object.freeze([
      PERMISSIONS.WORKSPACE_READ,
      PERMISSIONS.MEMBERS_READ,
    ]),
  })
);

/**
 * Roles that may be assigned through member role updates.
 * "owner" is excluded so ownership cannot be granted via role updates.
 */
export const ASSIGNABLE_MEMBER_ROLES = Object.freeze([
  WORKSPACE_ROLES.ADMIN,
  WORKSPACE_ROLES.MEMBER,
]);

/**
 * Per-actor assignable roles for member role updates.
 * Enforces that only workspace owners can promote members to admin.
 */
export const ASSIGNABLE_ROLES_BY_ACTOR = Object.freeze(
  Object.assign(Object.create(null), {
    [WORKSPACE_ROLES.OWNER]: Object.freeze([
      WORKSPACE_ROLES.ADMIN,
      WORKSPACE_ROLES.MEMBER,
    ]),
    [WORKSPACE_ROLES.ADMIN]: Object.freeze([]),
    [WORKSPACE_ROLES.MEMBER]: Object.freeze([]),
  })
);

/**
 * Target member roles that an actor role is allowed to manage
 * (update role / remove). Preserves owner protection and admin restrictions:
 * - owner: can manage admin and member (not owner)
 * - admin: can manage member only (not owner or admin)
 * - member: cannot manage any member
 */
export const MANAGEABLE_TARGET_ROLES = Object.freeze(
  Object.assign(Object.create(null), {
    [WORKSPACE_ROLES.OWNER]: Object.freeze([
      WORKSPACE_ROLES.ADMIN,
      WORKSPACE_ROLES.MEMBER,
    ]),
    [WORKSPACE_ROLES.ADMIN]: Object.freeze([WORKSPACE_ROLES.MEMBER]),
    [WORKSPACE_ROLES.MEMBER]: Object.freeze([]),
  })
);
