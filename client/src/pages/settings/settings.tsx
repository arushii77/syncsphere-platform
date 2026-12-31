import { useState } from "react";
import { Building2, Layers, Plus } from "lucide-react";

import { AppSidebar } from "@/components/dashboard/app-SideBar";
import { TopHeader } from "@/components/dashboard/top-header";
import { CreateOrganizationDialog } from "@/components/organization/CreateOrganizationDialog";
import { OrganizationSettingsPanel } from "@/components/organization/OrganizationSettingsPanel";
import { CreateWorkspaceDialog } from "@/components/workspace/CreateWorkspaceDialog";
import { WorkspaceSettingsPanel } from "@/components/workspace/WorkspaceSettingsPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useOrganization } from "@/context/OrganizationContext";
import { useWorkspace } from "@/context/workspaceContext";
import { cn } from "@/lib/utils";

type SettingsTab = "organizations" | "workspaces";

function getWorkspaceRoleLabel(role: "owner" | "admin" | "member"): string {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Admin";
  return "Member";
}

function Settings() {
  const { organizations, loading, error, isOrganizationOwner } =
    useOrganization();
  const {
    workspaces,
    currentWorkspace,
    loading: workspacesLoading,
    error: workspacesError,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<SettingsTab>("organizations");
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(
    null
  );
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createWorkspaceDialogOpen, setCreateWorkspaceDialogOpen] =
    useState(false);
  const [notice, setNotice] = useState("");

  const ownedOrganizations = organizations.filter((org) =>
    isOrganizationOwner(org)
  );
  const canCreateWorkspace = ownedOrganizations.length > 0;

  // Resolve the active selections without calling setState in an effect.
  const resolvedSelectedOrgId =
    selectedOrgId && organizations.some((org) => org._id === selectedOrgId)
      ? selectedOrgId
      : organizations.find(
          (org) => org._id === currentWorkspace?.organizationId?._id
        )?._id ||
        organizations[0]?._id ||
        null;

  const resolvedSelectedWorkspaceId =
    selectedWorkspaceId &&
    workspaces.some((workspace) => workspace._id === selectedWorkspaceId)
      ? selectedWorkspaceId
      : currentWorkspace?._id &&
          workspaces.some((workspace) => workspace._id === currentWorkspace._id)
        ? currentWorkspace._id
        : workspaces[0]?._id || null;

  return (
    <div className="flex min-h-svh bg-background">
      <AppSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader />

        <main className="mx-auto flex w-full max-w-350 flex-col gap-6 px-4 py-6 md:px-6 lg:gap-8 lg:px-8 lg:py-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Settings
              </h1>
              <p className="text-sm text-muted-foreground">
                Manage your organizations, workspaces, and invitation policies.
              </p>
            </div>

            {activeTab === "organizations" ? (
              <Button
                type="button"
                onClick={() => {
                  setNotice("");
                  setCreateDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                Create organization
              </Button>
            ) : canCreateWorkspace ? (
              <Button
                type="button"
                onClick={() => {
                  setNotice("");
                  setCreateWorkspaceDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                Create workspace
              </Button>
            ) : null}
          </div>

          <div
            role="tablist"
            aria-label="Settings sections"
            className="flex items-center gap-1 border-b"
          >
            <button
              type="button"
              role="tab"
              id="settings-tab-organizations"
              aria-selected={activeTab === "organizations"}
              aria-controls="settings-panel-organizations"
              onClick={() => {
                setNotice("");
                setActiveTab("organizations");
              }}
              className={cn(
                "inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                activeTab === "organizations"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Building2 aria-hidden="true" className="size-4" />
              Organizations
              {!loading && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {organizations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              id="settings-tab-workspaces"
              aria-selected={activeTab === "workspaces"}
              aria-controls="settings-panel-workspaces"
              onClick={() => {
                setNotice("");
                setActiveTab("workspaces");
              }}
              className={cn(
                "inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                activeTab === "workspaces"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Layers aria-hidden="true" className="size-4" />
              Workspaces
              {!workspacesLoading && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {workspaces.length}
                </span>
              )}
            </button>
          </div>

          {notice && (
            <p
              role="status"
              className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
            >
              {notice}
            </p>
          )}

          {activeTab === "organizations" ? (
            <section
              role="tabpanel"
              id="settings-panel-organizations"
              aria-labelledby="settings-tab-organizations"
            >
              {loading ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Organizations</CardTitle>
                    <CardDescription>Loading organizations...</CardDescription>
                  </CardHeader>
                </Card>
              ) : error ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Organizations</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p
                      role="alert"
                      className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    >
                      {error}
                    </p>
                  </CardContent>
                </Card>
              ) : organizations.length === 0 ? (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                      >
                        <Building2 className="size-5" />
                      </span>
                      <div>
                        <CardTitle>No organizations yet</CardTitle>
                        <CardDescription>
                          Create an organization to manage workspaces, team
                          members, and settings.
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Button
                      type="button"
                      onClick={() => {
                        setNotice("");
                        setCreateDialogOpen(true);
                      }}
                    >
                      <Plus aria-hidden="true" />
                      Create your first organization
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
                  <aside
                    aria-label="Organizations"
                    className="flex flex-col gap-2"
                  >
                    <p className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Organizations ({organizations.length})
                    </p>

                    <ul className="flex flex-col gap-1">
                      {organizations.map((org) => {
                        const isSelected = org._id === resolvedSelectedOrgId;
                        const isOwner = isOrganizationOwner(org);

                        return (
                          <li key={org._id}>
                            <button
                              type="button"
                              onClick={() => {
                                setNotice("");
                                setSelectedOrgId(org._id);
                              }}
                              aria-current={isSelected ? "true" : undefined}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                isSelected
                                  ? "border-primary/30 bg-accent text-accent-foreground font-medium"
                                  : "border-transparent bg-card text-foreground hover:border-border hover:bg-secondary/60"
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {org.name}
                              </span>
                              <Badge
                                variant={isOwner ? "default" : "secondary"}
                                className="shrink-0"
                              >
                                {isOwner ? "Owner" : "Member"}
                              </Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </aside>

                  <div className="min-w-0">
                    {resolvedSelectedOrgId && (
                      <OrganizationSettingsPanel
                        organizationId={resolvedSelectedOrgId}
                        onDeleted={({
                          deletedOrganizationId,
                          deletedOrganizationName,
                          activeWorkspaceRemoved,
                          warning,
                        }) => {
                          if (selectedOrgId === deletedOrganizationId) {
                            setSelectedOrgId(null);
                          }

                          if (warning) {
                            setNotice(warning);
                          } else if (activeWorkspaceRemoved) {
                            setNotice(
                              `Organization "${deletedOrganizationName}" was deleted. Your active workspace was removed — select or create another workspace to continue.`
                            );
                          } else {
                            setNotice(
                              `Organization "${deletedOrganizationName}" was deleted.`
                            );
                          }
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section
              role="tabpanel"
              id="settings-panel-workspaces"
              aria-labelledby="settings-tab-workspaces"
            >
              {workspacesLoading ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Workspaces</CardTitle>
                    <CardDescription>Loading workspaces...</CardDescription>
                  </CardHeader>
                </Card>
              ) : workspacesError ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Workspaces</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p
                      role="alert"
                      className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    >
                      {workspacesError}
                    </p>
                  </CardContent>
                </Card>
              ) : workspaces.length === 0 ? (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                      >
                        <Layers className="size-5" />
                      </span>
                      <div>
                        <CardTitle>No workspaces yet</CardTitle>
                        <CardDescription>
                          {canCreateWorkspace
                            ? "Create a workspace inside one of your organizations to get started."
                            : "Create an organization first or ask an organization owner to add you to a workspace."}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {canCreateWorkspace ? (
                      <Button
                        type="button"
                        onClick={() => {
                          setNotice("");
                          setCreateWorkspaceDialogOpen(true);
                        }}
                      >
                        <Plus aria-hidden="true" />
                        Create your first workspace
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => {
                          setNotice("");
                          setCreateDialogOpen(true);
                        }}
                      >
                        <Plus aria-hidden="true" />
                        Create organization
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
                  <aside
                    aria-label="Workspaces"
                    className="flex flex-col gap-2"
                  >
                    <p className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Workspaces ({workspaces.length})
                    </p>

                    <ul className="flex flex-col gap-1">
                      {workspaces.map((workspace) => {
                        const isSelected =
                          workspace._id === resolvedSelectedWorkspaceId;
                        const isActive =
                          workspace._id === currentWorkspace?._id;

                        return (
                          <li key={workspace._id}>
                            <button
                              type="button"
                              onClick={() => {
                                setNotice("");
                                setSelectedWorkspaceId(workspace._id);
                              }}
                              aria-current={isSelected ? "true" : undefined}
                              className={cn(
                                "flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                isSelected
                                  ? "border-primary/30 bg-accent text-accent-foreground font-medium"
                                  : "border-transparent bg-card text-foreground hover:border-border hover:bg-secondary/60"
                              )}
                            >
                              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="truncate">
                                  {workspace.name}
                                  {isActive ? " · Active" : ""}
                                </span>
                                <span className="truncate text-xs font-normal text-muted-foreground">
                                  {workspace.organizationId.name}
                                </span>
                              </span>
                              <Badge
                                variant={
                                  workspace.role === "owner"
                                    ? "default"
                                    : "secondary"
                                }
                                className="shrink-0"
                              >
                                {getWorkspaceRoleLabel(workspace.role)}
                              </Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </aside>

                  <div className="min-w-0">
                    {resolvedSelectedWorkspaceId && (
                      <WorkspaceSettingsPanel
                        workspaceId={resolvedSelectedWorkspaceId}
                        onDeleted={({
                          deletedWorkspaceId,
                          deletedWorkspaceName,
                          activeWorkspaceRemoved,
                          warning,
                        }) => {
                          if (selectedWorkspaceId === deletedWorkspaceId) {
                            setSelectedWorkspaceId(null);
                          }

                          if (warning) {
                            setNotice(warning);
                          } else if (activeWorkspaceRemoved) {
                            setNotice(
                              `Workspace "${deletedWorkspaceName}" was deleted. Your active workspace was removed — select or create another workspace to continue.`
                            );
                          } else {
                            setNotice(
                              `Workspace "${deletedWorkspaceName}" was deleted.`
                            );
                          }
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      <CreateOrganizationDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={(result) => {
          setSelectedOrgId(result.organization._id);
          setSelectedWorkspaceId(result.workspaceId);
          setNotice(
            result.warning ||
              `Organization "${result.organization.name}" created.`
          );
        }}
      />

      {canCreateWorkspace && (
        <CreateWorkspaceDialog
          open={createWorkspaceDialogOpen}
          onOpenChange={setCreateWorkspaceDialogOpen}
          defaultOrganizationId={resolvedSelectedOrgId ?? undefined}
          onCreated={(result) => {
            setSelectedWorkspaceId(result.workspace._id);
            setNotice(
              result.warning ||
                `Workspace "${result.workspace.name}" created.`
            );
          }}
        />
      )}
    </div>
  );
}

export default Settings;
