import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Mail, Trash2, UserPlus, Users, XCircle } from "lucide-react";

import {
  getWorkspaceInvitations,
  revokeWorkspaceInvitation,
  type CreatedWorkspaceInvitation,
  type WorkspaceInvitationItem,
} from "@/api/invitationApi";
import {
  getWorkspaceMembers,
  updateWorkspaceMemberRole,
  type AssignableMemberRole,
  type WorkspaceMember,
} from "@/api/memberApi";
import { AppSidebar } from "@/components/dashboard/app-SideBar";
import { TopHeader } from "@/components/dashboard/top-header";
import { InviteMemberDialog } from "@/components/team/InviteMemberDialog";
import { RemoveMemberDialog } from "@/components/team/RemoveMemberDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { useOrganization } from "@/context/OrganizationContext";
import { useWorkspace } from "@/context/workspaceContext";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  return parts
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getRoleLabel(role: WorkspaceMember["role"]): string {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Admin";
  return "Member";
}

function formatJoinedDate(dateString: string): string {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return err.response?.data?.message || fallback;
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}

function Team() {
  const { user } = useAuth();
  const { currentWorkspace, loading: workspaceLoading } = useWorkspace();
  const { organizations, isOrganizationOwner } = useOrganization();

  const workspaceId = currentWorkspace?._id ?? null;

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState<string | null>(
    null
  );
  const [error, setError] = useState("");
  const [invitations, setInvitations] = useState<WorkspaceInvitationItem[]>([]);
  const [invitationsLoadedKey, setInvitationsLoadedKey] = useState<
    string | null
  >(null);
  const [invitationsRetrying, setInvitationsRetrying] = useState(false);
  const [invitationsError, setInvitationsError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] =
    useState<WorkspaceMember | null>(null);
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState<string | null>(
    null
  );
  const [revokingInvitationId, setRevokingInvitationId] = useState<
    string | null
  >(null);

  const requestIdRef = useRef(0);
  const invitationsRequestIdRef = useRef(0);
  const roleUpdateRef = useRef(false);
  const revokingRef = useRef(false);
  const activeWorkspaceIdRef = useRef<string | null>(workspaceId);

  const currentUserRole = currentWorkspace?.role ?? null;
  const currentUserId = user?._id ?? null;

  const canViewInvitations = Boolean(
    currentWorkspace &&
      (currentWorkspace.role === "owner" || currentWorkspace.role === "admin")
  );

  useEffect(() => {
    activeWorkspaceIdRef.current = workspaceId;
  }, [workspaceId]);

  const fetchMembers = useCallback(async (targetWorkspaceId: string) => {
    const requestId = ++requestIdRef.current;

    try {
      const data = await getWorkspaceMembers(targetWorkspaceId);

      if (requestId !== requestIdRef.current) {
        return;
      }

      setMembers(data.members || []);
      setError("");
      setLoadedWorkspaceId(targetWorkspaceId);
    } catch (err: unknown) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      console.error("Failed to fetch workspace members:", err);
      setMembers([]);
      setError(
        getApiErrorMessage(err, "Failed to load workspace members.")
      );
      setLoadedWorkspaceId(targetWorkspaceId);
      throw err;
    }
  }, []);

  const fetchInvitations = useCallback(
    async (
      targetWorkspaceId: string,
      options?: { showLoading?: boolean }
    ) => {
      const requestId = ++invitationsRequestIdRef.current;

      if (options?.showLoading) {
        setInvitationsRetrying(true);
        setInvitationsError("");
      }

      try {
        const data = await getWorkspaceInvitations(targetWorkspaceId);

        if (requestId !== invitationsRequestIdRef.current) {
          return;
        }

        setInvitations(data.invitations || []);
        setInvitationsError("");
        setInvitationsLoadedKey(`${targetWorkspaceId}:view`);
      } catch (err: unknown) {
        if (requestId !== invitationsRequestIdRef.current) {
          return;
        }

        console.error("Failed to fetch workspace invitations:", err);
        setInvitations([]);
        setInvitationsError(
          getApiErrorMessage(err, "Failed to load pending invitations.")
        );
        setInvitationsLoadedKey(`${targetWorkspaceId}:view`);
        throw err;
      } finally {
        if (requestId === invitationsRequestIdRef.current) {
          setInvitationsRetrying(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!workspaceId) {
      requestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    getWorkspaceMembers(workspaceId)
      .then((data) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setMembers(data.members || []);
        setError("");
        setNotice("");
        setActionError("");
        setMemberToRemove(null);
        setLoadedWorkspaceId(workspaceId);
      })
      .catch((err: unknown) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        console.error("Failed to fetch workspace members:", err);
        setMembers([]);
        setError(
          getApiErrorMessage(err, "Failed to load workspace members.")
        );
        setLoadedWorkspaceId(workspaceId);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId || !canViewInvitations) {
      invitationsRequestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++invitationsRequestIdRef.current;

    getWorkspaceInvitations(workspaceId)
      .then((data) => {
        if (cancelled || requestId !== invitationsRequestIdRef.current) return;
        setInvitations(data.invitations || []);
        setInvitationsError("");
        setInvitationsLoadedKey(`${workspaceId}:view`);
        setInvitationsRetrying(false);
      })
      .catch((err: unknown) => {
        if (cancelled || requestId !== invitationsRequestIdRef.current) return;
        console.error("Failed to fetch workspace invitations:", err);
        setInvitations([]);
        setInvitationsError(
          getApiErrorMessage(err, "Failed to load pending invitations.")
        );
        setInvitationsLoadedKey(`${workspaceId}:view`);
        setInvitationsRetrying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, canViewInvitations]);

  const isStale = Boolean(workspaceId) && loadedWorkspaceId !== workspaceId;
  const visibleMembers = workspaceId && !isStale ? members : [];
  const visibleError = workspaceId && !isStale ? error : "";
  const visibleNotice = workspaceId && !isStale ? notice : "";
  const visibleActionError = workspaceId && !isStale ? actionError : "";
  const isLoading = workspaceLoading || (Boolean(workspaceId) && isStale);

  const expectedInvitationsKey =
    workspaceId && canViewInvitations ? `${workspaceId}:view` : null;
  const isInvitationsStale =
    Boolean(expectedInvitationsKey) &&
    invitationsLoadedKey !== expectedInvitationsKey;
  const isInvitationsLoading =
    Boolean(expectedInvitationsKey) &&
    (workspaceLoading || isInvitationsStale || invitationsRetrying);
  const visibleInvitations =
    expectedInvitationsKey && !isInvitationsStale ? invitations : [];
  const visibleInvitationsError =
    expectedInvitationsKey && !isInvitationsStale ? invitationsError : "";

  const canChangeMemberRole = (target: WorkspaceMember): boolean => {
    if (currentUserRole !== "owner") return false;
    if (!currentUserId || target.userId._id === currentUserId) return false;
    if (target.role === "owner") return false;
    return target.status === "active";
  };

  const canRemoveTargetMember = (target: WorkspaceMember): boolean => {
    if (!currentUserRole || !currentUserId) return false;
    if (target.userId._id === currentUserId) return false;
    if (target.role === "owner") return false;
    if (target.status !== "active") return false;
    if (currentUserRole === "owner") return true;
    if (currentUserRole === "admin") return target.role === "member";
    return false;
  };

  const showActionsColumn = visibleMembers.some(
    (member) => canRemoveTargetMember(member)
  );

  const activeMemberCount = visibleMembers.filter(
    (member) => member.status === "active"
  ).length;

  const parentOrganization = currentWorkspace
    ? organizations.find(
        (org) => org._id === currentWorkspace.organizationId?._id
      )
    : undefined;
  const isOrgOwner = isOrganizationOwner(parentOrganization);
  const invitesDisabledForNonOwner =
    parentOrganization?.settings?.allowMemberInvites === false && !isOrgOwner;

  const canInviteMembers = Boolean(
    canViewInvitations && !invitesDisabledForNonOwner
  );

  const handleInvitationSent = async (
    createdInvitation: CreatedWorkspaceInvitation
  ) => {
    if (!workspaceId) return;

    setActionError("");
    const requestWorkspaceId = workspaceId;

    const refreshResults = await Promise.allSettled([
      fetchMembers(requestWorkspaceId),
      fetchInvitations(requestWorkspaceId),
    ]);

    if (activeWorkspaceIdRef.current !== requestWorkspaceId) {
      return;
    }

    const anyRefreshFailed = refreshResults.some(
      (result) => result.status === "rejected"
    );

    if (anyRefreshFailed) {
      setNotice(
        `Invitation sent to ${createdInvitation.email}, though some team data could not be refreshed automatically.`
      );
    } else {
      setNotice(
        `Invitation sent to ${createdInvitation.email} to join ${currentWorkspace?.name}.`
      );
    }
  };

  const handleRevokeInvitation = async (
    invitation: WorkspaceInvitationItem
  ) => {
    if (
      !workspaceId ||
      !canInviteMembers ||
      revokingRef.current
    ) {
      return;
    }

    revokingRef.current = true;
    setRevokingInvitationId(invitation._id);
    setActionError("");
    setNotice("");

    const requestWorkspaceId = workspaceId;

    try {
      await revokeWorkspaceInvitation(requestWorkspaceId, invitation._id);
    } catch (err: unknown) {
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) {
        revokingRef.current = false;
        setRevokingInvitationId(null);
        return;
      }

      console.error("Failed to revoke invitation:", err);
      setActionError(
        getApiErrorMessage(err, "Failed to revoke workspace invitation.")
      );
      revokingRef.current = false;
      setRevokingInvitationId(null);
      return;
    }

    try {
      const refreshResults = await Promise.allSettled([
        fetchInvitations(requestWorkspaceId),
        fetchMembers(requestWorkspaceId),
      ]);

      if (activeWorkspaceIdRef.current !== requestWorkspaceId) {
        return;
      }

      const anyRefreshFailed = refreshResults.some(
        (result) => result.status === "rejected"
      );

      if (anyRefreshFailed) {
        setNotice(
          `Invitation for ${invitation.email} was revoked, though some team data could not be refreshed automatically.`
        );
      } else {
        setNotice(`Invitation for ${invitation.email} was revoked.`);
      }
    } finally {
      revokingRef.current = false;
      setRevokingInvitationId(null);
    }
  };

  const handleRoleChange = async (
    target: WorkspaceMember,
    nextRole: AssignableMemberRole
  ) => {
    if (
      !workspaceId ||
      !canChangeMemberRole(target) ||
      nextRole === target.role ||
      roleUpdateRef.current
    ) {
      return;
    }

    roleUpdateRef.current = true;
    setUpdatingRoleUserId(target.userId._id);
    setActionError("");
    setNotice("");

    const requestWorkspaceId = workspaceId;

    try {
      await updateWorkspaceMemberRole(
        requestWorkspaceId,
        target.userId._id,
        nextRole
      );
    } catch (err: unknown) {
      if (activeWorkspaceIdRef.current !== requestWorkspaceId) {
        roleUpdateRef.current = false;
        setUpdatingRoleUserId(null);
        return;
      }

      console.error("Failed to update member role:", err);
      setActionError(
        getApiErrorMessage(err, "Failed to update member role.")
      );
      roleUpdateRef.current = false;
      setUpdatingRoleUserId(null);
      return;
    }

    try {
      await fetchMembers(requestWorkspaceId);
      if (canViewInvitations) {
        await fetchInvitations(requestWorkspaceId).catch(() => {});
      }
      if (activeWorkspaceIdRef.current === requestWorkspaceId) {
        setNotice(
          `Updated ${target.userId.name}'s role to ${getRoleLabel(nextRole)}.`
        );
      }
    } catch {
      if (activeWorkspaceIdRef.current === requestWorkspaceId) {
        setNotice(
          `Updated ${target.userId.name}'s role to ${getRoleLabel(nextRole)}, but the member list could not be refreshed automatically.`
        );
      }
    } finally {
      roleUpdateRef.current = false;
      setUpdatingRoleUserId(null);
    }
  };

  const handleMemberRemoved = async (removedMember: WorkspaceMember) => {
    if (!workspaceId) return;

    setActionError("");
    const requestWorkspaceId = workspaceId;

    try {
      await fetchMembers(requestWorkspaceId);
      if (canViewInvitations) {
        await fetchInvitations(requestWorkspaceId).catch(() => {});
      }
      if (activeWorkspaceIdRef.current === requestWorkspaceId) {
        setNotice(
          `${removedMember.userId.name} was removed from ${currentWorkspace?.name}.`
        );
      }
    } catch {
      if (activeWorkspaceIdRef.current === requestWorkspaceId) {
        setNotice(
          `${removedMember.userId.name} was removed, but the member list could not be refreshed automatically.`
        );
      }
    }
  };

  return (
    <div className="flex min-h-svh bg-background">
      <AppSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />

        <main className="mx-auto flex w-full max-w-350 flex-col gap-6 px-4 py-6 md:px-6 lg:gap-8 lg:px-8 lg:py-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-1">
              <p className="font-mono text-xs text-muted-foreground">
                {currentWorkspace?.name || "Workspace"}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Team
              </h1>
              <p className="text-sm text-muted-foreground">
                {currentWorkspace
                  ? `${isLoading ? "Loading members..." : `${activeMemberCount} active ${activeMemberCount === 1 ? "member" : "members"} in ${currentWorkspace.name}`}`
                  : "Select a workspace to view team members."}
              </p>
            </div>

            {canInviteMembers && currentWorkspace && (
              <Button
                type="button"
                onClick={() => {
                  setNotice("");
                  setInviteDialogOpen(true);
                }}
              >
                <UserPlus aria-hidden="true" />
                Invite member
              </Button>
            )}
          </div>

          {visibleNotice && (
            <p
              role="status"
              className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
            >
              {visibleNotice}
            </p>
          )}

          {visibleActionError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {visibleActionError}
            </p>
          )}

          {invitesDisabledForNonOwner &&
            currentWorkspace &&
            (currentWorkspace.role === "owner" ||
              currentWorkspace.role === "admin") && (
              <p className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-muted-foreground">
                Member invitations are disabled for this organization. Only the
                organization owner can send or revoke invitations.
              </p>
            )}

          {!workspaceLoading && !currentWorkspace ? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                  >
                    <Users className="size-5" />
                  </span>
                  <div>
                    <CardTitle>No workspace selected</CardTitle>
                    <CardDescription>
                      Select or create a workspace from the header to view and
                      manage team members.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
            </Card>
          ) : isLoading ? (
            <Card>
              <CardHeader>
                <CardTitle>Members</CardTitle>
                <CardDescription>Loading workspace members...</CardDescription>
              </CardHeader>
            </Card>
          ) : visibleError ? (
            <Card>
              <CardHeader>
                <CardTitle>Members</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p
                  role="alert"
                  className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {visibleError}
                </p>
                {workspaceId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      fetchMembers(workspaceId).catch(() => {});
                    }}
                  >
                    Retry
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : visibleMembers.length === 0 ? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                  >
                    <Users className="size-5" />
                  </span>
                  <div>
                    <CardTitle>No active members</CardTitle>
                    <CardDescription>
                      There are no active members in this workspace yet.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              {canInviteMembers && (
                <CardContent>
                  <Button
                    type="button"
                    onClick={() => {
                      setNotice("");
                      setInviteDialogOpen(true);
                    }}
                  >
                    <UserPlus aria-hidden="true" />
                    Invite member
                  </Button>
                </CardContent>
              )}
            </Card>
          ) : (
            <Card>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Workspace members</CardTitle>
                    <CardDescription>
                      Active members of {currentWorkspace?.name}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="font-mono tabular-nums">
                    {activeMemberCount} active
                  </Badge>
                </div>
              </CardHeader>

              <div className="overflow-x-auto">
                <table className="w-full min-w-160 text-sm">
                  <caption className="sr-only">
                    Members of {currentWorkspace?.name} with role, status, and
                    join date
                  </caption>
                  <thead>
                    <tr className="border-b text-left text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      <th scope="col" className="px-5 py-2.5 font-medium">
                        Member
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        Role
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-medium"
                      >
                        Joined
                      </th>
                      {showActionsColumn && (
                        <th
                          scope="col"
                          className="px-5 py-2.5 text-right font-medium"
                        >
                          Actions
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMembers.map((member) => {
                      const memberUser = member.userId;
                      const isCurrentUser =
                        Boolean(user?._id) && memberUser._id === user?._id;
                      const editableRole = canChangeMemberRole(member);
                      const removable = canRemoveTargetMember(member);
                      const isUpdatingThisRole =
                        updatingRoleUserId === memberUser._id;

                      return (
                        <tr
                          key={member._id}
                          className="border-b transition-colors last:border-b-0 hover:bg-background"
                        >
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <Avatar>
                                {memberUser.profilePicture ? (
                                  <AvatarImage
                                    src={memberUser.profilePicture}
                                    alt={memberUser.name}
                                  />
                                ) : null}
                                <AvatarFallback className="bg-secondary text-xs font-medium text-secondary-foreground">
                                  {getInitials(memberUser.name)}
                                </AvatarFallback>
                              </Avatar>

                              <div className="flex min-w-0 flex-col">
                                <span className="flex items-center gap-2 truncate font-medium text-foreground">
                                  <span className="truncate">
                                    {memberUser.name}
                                  </span>
                                  {isCurrentUser && (
                                    <Badge variant="outline">You</Badge>
                                  )}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                  {memberUser.email}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            {editableRole ? (
                              <select
                                aria-label={`Role for ${memberUser.name}`}
                                value={
                                  member.role === "admin" ? "admin" : "member"
                                }
                                disabled={
                                  isUpdatingThisRole ||
                                  updatingRoleUserId !== null
                                }
                                onChange={(event) => {
                                  const nextRole = event.target
                                    .value as AssignableMemberRole;
                                  void handleRoleChange(member, nextRole);
                                }}
                                className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <option value="member">Member</option>
                                <option value="admin">Admin</option>
                              </select>
                            ) : (
                              <Badge
                                variant={
                                  member.role === "owner"
                                    ? "default"
                                    : "secondary"
                                }
                              >
                                {getRoleLabel(member.role)}
                              </Badge>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-0.5 text-xs text-foreground/80">
                              <span
                                aria-hidden="true"
                                className={
                                  member.status === "active"
                                    ? "size-1.5 rounded-full bg-success"
                                    : "size-1.5 rounded-full bg-warning"
                                }
                              />
                              {member.status === "active"
                                ? "Active"
                                : "Suspended"}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatJoinedDate(member.joinedAt)}
                          </td>
                          {showActionsColumn && (
                            <td className="px-5 py-3 text-right">
                              {removable ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={updatingRoleUserId !== null}
                                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`Remove ${memberUser.name}`}
                                  onClick={() => {
                                    setActionError("");
                                    setNotice("");
                                    setMemberToRemove(member);
                                  }}
                                >
                                  <Trash2 aria-hidden="true" />
                                  Remove
                                </Button>
                              ) : null}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {currentWorkspace && canViewInvitations && (
            <Card>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Pending invitations</CardTitle>
                    <CardDescription>
                      Outstanding email invitations for {currentWorkspace.name}
                    </CardDescription>
                  </div>
                  {!isInvitationsLoading && !visibleInvitationsError && (
                    <Badge
                      variant="secondary"
                      className="font-mono tabular-nums"
                    >
                      {visibleInvitations.length} pending
                    </Badge>
                  )}
                </div>
              </CardHeader>

              {isInvitationsLoading ? (
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground">
                    Loading pending invitations...
                  </p>
                </CardContent>
              ) : visibleInvitationsError ? (
                <CardContent className="space-y-3 py-6">
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                  >
                    {visibleInvitationsError}
                  </p>
                  {workspaceId && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        fetchInvitations(workspaceId, {
                          showLoading: true,
                        }).catch(() => {});
                      }}
                    >
                      Retry
                    </Button>
                  )}
                </CardContent>
              ) : visibleInvitations.length === 0 ? (
                <CardContent className="py-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                      >
                        <Mail className="size-4" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          No pending invitations
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Invited teammates will appear here until they accept,
                          decline, or the invitation expires.
                        </p>
                      </div>
                    </div>

                    {canInviteMembers && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setNotice("");
                          setInviteDialogOpen(true);
                        }}
                      >
                        <UserPlus aria-hidden="true" />
                        Invite member
                      </Button>
                    )}
                  </div>
                </CardContent>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-160 text-sm">
                    <caption className="sr-only">
                      Pending invitations for {currentWorkspace.name} with
                      invitee email, inviter, role, expiry date, and actions
                    </caption>
                    <thead>
                      <tr className="border-b text-left text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        <th scope="col" className="px-5 py-2.5 font-medium">
                          Invitee
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-medium">
                          Role
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-medium">
                          Invited by
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 text-right font-medium"
                        >
                          Expires
                        </th>
                        {canInviteMembers && (
                          <th
                            scope="col"
                            className="px-5 py-2.5 text-right font-medium"
                          >
                            Actions
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleInvitations.map((invitation) => {
                        const isRevokingThis =
                          revokingInvitationId === invitation._id;

                        return (
                          <tr
                            key={invitation._id}
                            className="border-b transition-colors last:border-b-0 hover:bg-background"
                          >
                            <td className="px-5 py-3">
                              <div className="flex flex-col">
                                <span className="font-medium text-foreground">
                                  {invitation.email}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  Pending acceptance
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <Badge variant="secondary">
                                {getRoleLabel(invitation.role)}
                              </Badge>
                            </td>
                            <td className="px-3 py-3">
                              {invitation.invitedBy ? (
                                <div className="flex flex-col">
                                  <span className="text-foreground">
                                    {invitation.invitedBy.name}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {invitation.invitedBy.email}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">
                                  Workspace administrator
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                              {formatJoinedDate(invitation.expiresAt)}
                            </td>
                            {canInviteMembers && (
                              <td className="px-5 py-3 text-right">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={revokingInvitationId !== null}
                                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={`Revoke invitation for ${invitation.email}`}
                                  onClick={() => {
                                    void handleRevokeInvitation(invitation);
                                  }}
                                >
                                  <XCircle aria-hidden="true" />
                                  {isRevokingThis ? "Revoking..." : "Revoke"}
                                </Button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </main>
      </div>

      {currentWorkspace && canInviteMembers && (
        <InviteMemberDialog
          key={`invite-${currentWorkspace._id}`}
          open={inviteDialogOpen}
          onOpenChange={setInviteDialogOpen}
          workspaceId={currentWorkspace._id}
          workspaceName={currentWorkspace.name}
          onInvitationSent={handleInvitationSent}
        />
      )}

      {currentWorkspace && (
        <RemoveMemberDialog
          key={`remove-${currentWorkspace._id}`}
          open={Boolean(memberToRemove)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              setMemberToRemove(null);
            }
          }}
          workspaceId={currentWorkspace._id}
          workspaceName={currentWorkspace.name}
          member={memberToRemove}
          onMemberRemoved={handleMemberRemoved}
        />
      )}
    </div>
  );
}

export default Team;
