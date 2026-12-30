import {
  ASSIGNABLE_MEMBER_ROLES,
  ASSIGNABLE_ROLES_BY_ACTOR,
  MANAGEABLE_TARGET_ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  WORKSPACE_ROLES,
} from "../config/permissions.js";

// Build private immutable lookup structures for O(1) fail-closed checks.
const VALID_ROLES = new Set(Object.values(WORKSPACE_ROLES));
const VALID_PERMISSIONS = new Set(Object.values(PERMISSIONS));
const ASSIGNABLE_ROLES_SET = new Set(ASSIGNABLE_MEMBER_ROLES);

const ASSIGNABLE_ROLES_BY_ACTOR_MAP = new Map(
  Object.entries(ASSIGNABLE_ROLES_BY_ACTOR).map(([role, assignable]) => [
    role,
    new Set(assignable),
  ])
);

const ROLE_PERMISSIONS_MAP = new Map(
  Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => [
    role,
    new Set(permissions),
  ])
);

const MANAGEABLE_TARGETS_MAP = new Map(
  Object.entries(MANAGEABLE_TARGET_ROLES).map(([role, targets]) => [
    role,
    new Set(targets),
  ])
);

const EMPTY_PERMISSIONS = Object.freeze([]);

/**
 * Returns true if the value is a recognized workspace role string.
 */
export const isValidRole = (role) => {
  return typeof role === "string" && VALID_ROLES.has(role);
};

/**
 * Returns true if the value is a recognized permission string.
 */
export const isValidPermission = (permission) => {
  return typeof permission === "string" && VALID_PERMISSIONS.has(permission);
};

/**
 * Checks whether a workspace role grants the specified permission.
 * Fails closed (returns false) for invalid, unknown, or non-string inputs.
 */
export const hasPermission = (role, permission) => {
  if (!isValidRole(role) || !isValidPermission(permission)) {
    return false;
  }

  const allowedPermissions = ROLE_PERMISSIONS_MAP.get(role);
  return allowedPermissions ? allowedPermissions.has(permission) : false;
};

/**
 * Returns a frozen copy of all permissions granted to a role.
 * Returns an empty frozen array for invalid or unknown roles.
 */
export const getRolePermissions = (role) => {
  if (!isValidRole(role)) {
    return EMPTY_PERMISSIONS;
  }

  const permissions = ROLE_PERMISSIONS[role];
  return permissions ? Object.freeze([...permissions]) : EMPTY_PERMISSIONS;
};

/**
 * Checks whether an actor role may manage (modify or remove) a target member role.
 * Enforces owner protection and prevents admins from managing other admins.
 */
export const canManageTargetRole = (actorRole, targetRole) => {
  if (!isValidRole(actorRole) || !isValidRole(targetRole)) {
    return false;
  }

  const manageableTargets = MANAGEABLE_TARGETS_MAP.get(actorRole);
  return manageableTargets ? manageableTargets.has(targetRole) : false;
};

/**
 * Checks whether an actor role may assign the requested member role.
 * Prevents promoting members to owner and restricts admin promotion to owners.
 */
export const canAssignRole = (actorRole, newRole) => {
  if (!hasPermission(actorRole, PERMISSIONS.MEMBERS_UPDATE_ROLE)) {
    return false;
  }

  if (typeof newRole !== "string" || !ASSIGNABLE_ROLES_SET.has(newRole)) {
    return false;
  }

  const actorAssignableRoles = ASSIGNABLE_ROLES_BY_ACTOR_MAP.get(actorRole);
  return actorAssignableRoles ? actorAssignableRoles.has(newRole) : false;
};

/**
 * Checks whether an actor role can update a target member's role to newRole.
 * Note: Callers must separately enforce active membership and prevent self-updates.
 */
export const canManageMemberRole = (actorRole, targetRole, newRole) => {
  if (!hasPermission(actorRole, PERMISSIONS.MEMBERS_UPDATE_ROLE)) {
    return false;
  }

  if (!canManageTargetRole(actorRole, targetRole)) {
    return false;
  }

  return canAssignRole(actorRole, newRole);
};

/**
 * Checks whether an actor role can remove a target member with targetRole.
 * Note: Callers must separately enforce active membership and prevent self-removal.
 */
export const canRemoveMember = (actorRole, targetRole) => {
  if (!hasPermission(actorRole, PERMISSIONS.MEMBERS_REMOVE)) {
    return false;
  }

  return canManageTargetRole(actorRole, targetRole);
};
