import { useRef, useState, type FormEvent } from "react";
import axios from "axios";

import {
  createWorkspace,
  type WorkspaceDocument,
} from "@/api/workspaceApi";
import { useOrganization } from "@/context/OrganizationContext";
import { useWorkspace } from "@/context/workspaceContext";
import { Button } from "@/components/ui/button";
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

const MAX_WORKSPACE_NAME_LENGTH = 100;
const MAX_WORKSPACE_DESCRIPTION_LENGTH = 500;

export interface CreateWorkspaceDialogResult {
  workspace: WorkspaceDocument;
  switched: boolean;
  warning?: string;
}

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultOrganizationId?: string;
  onCreated?: (result: CreateWorkspaceDialogResult) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  defaultOrganizationId,
  onCreated,
}: CreateWorkspaceDialogProps) {
  const { organizations, isOrganizationOwner } = useOrganization();
  const { currentWorkspace, refreshWorkspaces, switchWorkspace } =
    useWorkspace();

  const ownedOrganizations = organizations.filter((org) =>
    isOrganizationOwner(org)
  );

  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

  const resolvedOrganizationId =
    ownedOrganizations.find((org) => org._id === selectedOrganizationId)?._id ||
    ownedOrganizations.find((org) => org._id === defaultOrganizationId)?._id ||
    ownedOrganizations.find(
      (org) => org._id === currentWorkspace?.organizationId?._id
    )?._id ||
    ownedOrganizations[0]?._id ||
    "";

  const resetForm = () => {
    setSelectedOrganizationId("");
    setName("");
    setDescription("");
    setError("");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (submittingRef.current && !nextOpen) {
      return;
    }

    if (!nextOpen) {
      resetForm();
    }

    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    if (!resolvedOrganizationId) {
      setError(
        "You must own an organization before creating a workspace."
      );
      return;
    }

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (!trimmedName) {
      setError("Workspace name is required.");
      return;
    }

    if (trimmedName.length > MAX_WORKSPACE_NAME_LENGTH) {
      setError(
        `Workspace name cannot exceed ${MAX_WORKSPACE_NAME_LENGTH} characters.`
      );
      return;
    }

    if (description.length > MAX_WORKSPACE_DESCRIPTION_LENGTH) {
      setError(
        `Description must be a string of maximum ${MAX_WORKSPACE_DESCRIPTION_LENGTH} characters.`
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    let createdWorkspace: WorkspaceDocument;

    try {
      const response = await createWorkspace({
        name: trimmedName,
        description: trimmedDescription,
        organizationId: resolvedOrganizationId,
      });
      createdWorkspace = response.workspace;
    } catch (err: unknown) {
      console.error("Workspace creation failed:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        setError(
          err.response?.data?.message || "Failed to create workspace."
        );
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError("Failed to create workspace.");
      }

      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    // Close dialog once persisted so downstream refresh/switch issues never
    // misreport creation as failed.
    resetForm();
    onOpenChange(false);

    const warnings: string[] = [];

    try {
      await refreshWorkspaces();
    } catch (refreshErr: unknown) {
      console.error(
        "Failed to refresh workspaces after creation:",
        refreshErr
      );
      warnings.push("workspace list could not be refreshed");
    }

    let switched = false;

    try {
      await switchWorkspace(createdWorkspace._id);
      switched = true;
    } catch (switchErr: unknown) {
      console.error(
        "Workspace created, but switching failed:",
        switchErr
      );
      warnings.push("could not switch to the new workspace automatically");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }

    onCreated?.({
      workspace: createdWorkspace,
      switched,
      warning:
        warnings.length > 0
          ? `Workspace "${createdWorkspace.name}" was created, but ${warnings.join(" and ")}.`
          : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create workspace</DialogTitle>
          <DialogDescription>
            Create a new workspace inside an organization you own.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {ownedOrganizations.length === 0 ? (
            <p
              role="alert"
              className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-muted-foreground"
            >
              Only organization owners can create workspaces. Create an
              organization first to continue.
            </p>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="create-workspace-org"
                className="text-sm font-medium text-foreground"
              >
                Organization
              </label>
              <select
                id="create-workspace-org"
                value={resolvedOrganizationId}
                onChange={(event) => {
                  setSelectedOrganizationId(event.target.value);
                  if (error) setError("");
                }}
                disabled={submitting}
                className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {ownedOrganizations.map((org) => (
                  <option key={org._id} value={org._id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="create-workspace-name"
              className="text-sm font-medium text-foreground"
            >
              Workspace name
            </label>
            <Input
              id="create-workspace-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. Engineering"
              maxLength={MAX_WORKSPACE_NAME_LENGTH}
              required
              disabled={submitting || ownedOrganizations.length === 0}
              autoFocus
              aria-invalid={Boolean(error && !name.trim())}
              aria-describedby={
                error ? "create-workspace-error" : undefined
              }
            />
            <p className="text-xs text-muted-foreground">
              {name.trim().length}/{MAX_WORKSPACE_NAME_LENGTH} characters
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="create-workspace-description"
              className="text-sm font-medium text-foreground"
            >
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </label>
            <Textarea
              id="create-workspace-description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (error) setError("");
              }}
              placeholder="What is this workspace for?"
              maxLength={MAX_WORKSPACE_DESCRIPTION_LENGTH}
              rows={3}
              disabled={submitting || ownedOrganizations.length === 0}
            />
            <p className="text-xs text-muted-foreground">
              {description.length}/{MAX_WORKSPACE_DESCRIPTION_LENGTH} characters
            </p>
          </div>

          {error && (
            <p
              id="create-workspace-error"
              role="alert"
              className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || ownedOrganizations.length === 0}
            >
              {submitting ? "Creating..." : "Create workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
