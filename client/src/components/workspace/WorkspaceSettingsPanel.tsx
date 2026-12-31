import { useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { AlertTriangle, Building2, Layers, Trash2 } from "lucide-react";

import {
  deleteWorkspace,
  getWorkspaceById,
  updateWorkspace,
  type Workspace,
} from "@/api/workspaceApi";
import { useOrganization } from "@/context/OrganizationContext";
import { useWorkspace } from "@/context/workspaceContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return err.response?.data?.message || fallback;
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}

function getRoleBadgeLabel(role: Workspace["role"]): string {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Admin (read-only)";
  return "Member (read-only)";
}

export interface WorkspaceSettingsPanelProps {
  workspaceId: string;
  onDeleted?: (info: {
    deletedWorkspaceId: string;
    deletedWorkspaceName: string;
    activeWorkspaceRemoved: boolean;
    warning?: string;
  }) => void;
}

export function WorkspaceSettingsPanel({
  workspaceId,
  onDeleted,
}: WorkspaceSettingsPanelProps) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!workspaceId) {
      requestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    getWorkspaceById(workspaceId)
      .then((data) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setWorkspace(data.workspace);
        setLoadError("");
        setLoadedId(workspaceId);
      })
      .catch((err: unknown) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        console.error("Failed to fetch workspace details:", err);
        setWorkspace(null);
        setLoadError(
          getApiErrorMessage(err, "Failed to load workspace details.")
        );
        setLoadedId(workspaceId);
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const isLoading = Boolean(workspaceId) && loadedId !== workspaceId;

  if (!workspaceId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workspace settings</CardTitle>
          <CardDescription>Select a workspace to view settings.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workspace settings</CardTitle>
          <CardDescription>Loading workspace details...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workspace settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p
            role="alert"
            className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {loadError}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!workspace) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workspace settings</CardTitle>
          <CardDescription>
            Workspace not found or you no longer have access to it.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <WorkspaceSettingsForm
      key={workspace._id}
      workspace={workspace}
      onWorkspaceUpdated={(updated) => setWorkspace(updated)}
      onDeleted={onDeleted}
    />
  );
}

interface WorkspaceSettingsFormProps {
  workspace: Workspace;
  onWorkspaceUpdated: (workspace: Workspace) => void;
  onDeleted?: WorkspaceSettingsPanelProps["onDeleted"];
}

function WorkspaceSettingsForm({
  workspace,
  onWorkspaceUpdated,
  onDeleted,
}: WorkspaceSettingsFormProps) {
  const { refreshOrganizations } = useOrganization();
  const { currentWorkspace, refreshWorkspaces } = useWorkspace();

  const isOwner = workspace.role === "owner";

  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description || "");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const savingRef = useRef(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deletingRef = useRef(false);

  const hasChanges =
    name.trim() !== workspace.name ||
    description.trim() !== (workspace.description || "");

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isOwner || savingRef.current || deletingRef.current) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    setSaveError("");
    setSaveMessage("");

    if (!trimmedName) {
      setSaveError("Workspace name is required.");
      return;
    }

    if (trimmedName.length > MAX_NAME_LENGTH) {
      setSaveError(
        `Workspace name cannot exceed ${MAX_NAME_LENGTH} characters.`
      );
      return;
    }

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      setSaveError(
        `Description must be a string of maximum ${MAX_DESCRIPTION_LENGTH} characters.`
      );
      return;
    }

    savingRef.current = true;
    setSaving(true);

    let updatedDoc;

    try {
      const response = await updateWorkspace(workspace._id, {
        name: trimmedName,
        description: trimmedDescription,
      });
      updatedDoc = response.workspace;
    } catch (err: unknown) {
      console.error("Workspace update failed:", err);
      setSaveError(
        getApiErrorMessage(err, "Failed to update workspace settings.")
      );
      savingRef.current = false;
      setSaving(false);
      return;
    }

    setName(updatedDoc.name);
    setDescription(updatedDoc.description || "");

    onWorkspaceUpdated({
      ...workspace,
      name: updatedDoc.name,
      description: updatedDoc.description,
      settings: updatedDoc.settings,
      updatedAt: updatedDoc.updatedAt,
    });

    let refreshWarning = "";
    try {
      await refreshWorkspaces();
    } catch (refreshErr: unknown) {
      console.error("Failed to refresh workspaces:", refreshErr);
      refreshWarning = "workspace list could not be refreshed";
    }

    setSaveMessage(
      refreshWarning
        ? `Workspace updated, but ${refreshWarning}.`
        : "Workspace settings saved."
    );

    savingRef.current = false;
    setSaving(false);
  };

  const handleDeleteDialogChange = (nextOpen: boolean) => {
    if (deletingRef.current && !nextOpen) {
      return;
    }

    if (!nextOpen) {
      setConfirmName("");
      setDeleteError("");
    }

    setDeleteDialogOpen(nextOpen);
  };

  const handleDelete = async () => {
    if (!isOwner || deletingRef.current || savingRef.current) {
      return;
    }

    if (confirmName.trim() !== workspace.name) {
      setDeleteError("Please type the exact workspace name to confirm.");
      return;
    }

    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");

    const activeWorkspaceRemoved = currentWorkspace?._id === workspace._id;

    try {
      await deleteWorkspace(workspace._id);
    } catch (err: unknown) {
      console.error("Workspace deletion failed:", err);
      setDeleteError(
        getApiErrorMessage(err, "Failed to delete workspace.")
      );
      deletingRef.current = false;
      setDeleting(false);
      return;
    }

    setDeleteDialogOpen(false);
    setConfirmName("");

    const [workspaceRefresh, orgRefresh] = await Promise.allSettled([
      refreshWorkspaces(),
      refreshOrganizations(),
    ]);

    const warnings: string[] = [];
    if (workspaceRefresh.status === "rejected") {
      console.error(
        "Failed to refresh workspaces after delete:",
        workspaceRefresh.reason
      );
      warnings.push("workspace list could not be refreshed");
    }
    if (orgRefresh.status === "rejected") {
      console.error(
        "Failed to refresh organizations after delete:",
        orgRefresh.reason
      );
      warnings.push("organization list could not be refreshed");
    }

    deletingRef.current = false;
    setDeleting(false);

    onDeleted?.({
      deletedWorkspaceId: workspace._id,
      deletedWorkspaceName: workspace.name,
      activeWorkspaceRemoved,
      warning:
        warnings.length > 0
          ? `Workspace "${workspace.name}" was deleted, but ${warnings.join(" and ")}.`
          : undefined,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
              >
                <Layers className="size-5" />
              </span>

              <div>
                <CardTitle>{workspace.name}</CardTitle>
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Building2 aria-hidden="true" className="size-3.5" />
                  <span>{workspace.organizationId.name}</span>
                </CardDescription>
              </div>
            </div>

            <Badge variant={isOwner ? "default" : "secondary"}>
              {getRoleBadgeLabel(workspace.role)}
            </Badge>
          </div>
        </CardHeader>

        <form onSubmit={handleSave} noValidate>
          <CardContent className="space-y-5 py-4">
            <div className="space-y-2">
              <label
                htmlFor={`ws-name-${workspace._id}`}
                className="text-sm font-medium text-foreground"
              >
                Workspace name
              </label>
              <Input
                id={`ws-name-${workspace._id}`}
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSaveError("");
                  setSaveMessage("");
                }}
                maxLength={MAX_NAME_LENGTH}
                required
                disabled={!isOwner || saving || deleting}
                aria-invalid={Boolean(saveError && !name.trim())}
              />
              <p className="text-xs text-muted-foreground">
                {name.trim().length}/{MAX_NAME_LENGTH} characters
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor={`ws-description-${workspace._id}`}
                className="text-sm font-medium text-foreground"
              >
                Description
              </label>
              <Textarea
                id={`ws-description-${workspace._id}`}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setSaveError("");
                  setSaveMessage("");
                }}
                placeholder="What is this workspace for?"
                maxLength={MAX_DESCRIPTION_LENGTH}
                rows={3}
                disabled={!isOwner || saving || deleting}
              />
              <p className="text-xs text-muted-foreground">
                {description.length}/{MAX_DESCRIPTION_LENGTH} characters
              </p>
            </div>

            {!isOwner && (
              <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Only the workspace owner can edit workspace details or delete
                this workspace.
              </p>
            )}

            {saveError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {saveError}
              </p>
            )}

            {saveMessage && (
              <p
                role="status"
                className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
              >
                {saveMessage}
              </p>
            )}
          </CardContent>

          {isOwner && (
            <CardFooter className="justify-end gap-2">
              <Button
                type="submit"
                disabled={saving || deleting || !hasChanges}
              >
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </CardFooter>
          )}
        </form>
      </Card>

      {isOwner && (
        <Card className="ring-destructive/30">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle aria-hidden="true" className="size-4" />
              <CardTitle>Danger zone</CardTitle>
            </div>
            <CardDescription>
              Deleting this workspace permanently removes it and all workspace
              memberships. This action cannot be undone.
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-end">
            <Button
              type="button"
              variant="destructive"
              disabled={saving || deleting}
              onClick={() => {
                setDeleteError("");
                setConfirmName("");
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 aria-hidden="true" />
              Delete workspace
            </Button>
          </CardFooter>
        </Card>
      )}

      {isOwner && (
        <Dialog
          open={deleteDialogOpen}
          onOpenChange={handleDeleteDialogChange}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete workspace</DialogTitle>
              <DialogDescription>
                This will permanently delete{" "}
                <span className="font-medium text-foreground">
                  {workspace.name}
                </span>{" "}
                and all of its memberships.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <label
                htmlFor={`confirm-delete-ws-${workspace._id}`}
                className="text-sm font-medium text-foreground"
              >
                Type{" "}
                <span className="font-mono text-xs">{workspace.name}</span> to
                confirm
              </label>
              <Input
                id={`confirm-delete-ws-${workspace._id}`}
                type="text"
                value={confirmName}
                onChange={(event) => {
                  setConfirmName(event.target.value);
                  if (deleteError) setDeleteError("");
                }}
                placeholder={workspace.name}
                disabled={deleting}
                autoFocus
              />
            </div>

            {deleteError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {deleteError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDeleteDialogChange(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting || confirmName.trim() !== workspace.name}
                onClick={handleDelete}
              >
                {deleting ? "Deleting..." : "Confirm delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
