import { useRef, useState, type FormEvent } from "react";
import axios from "axios";

import {
  createOrganization,
  type Organization,
} from "@/api/organizationApi";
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

const MAX_ORGANIZATION_NAME_LENGTH = 100;

export interface CreateOrganizationDialogResult {
  organization: Organization;
  workspaceId: string;
  switched: boolean;
  warning?: string;
}

interface CreateOrganizationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (result: CreateOrganizationDialogResult) => void;
}

export function CreateOrganizationDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateOrganizationDialogProps) {
  const { refreshOrganizations } = useOrganization();
  const { refreshWorkspaces, switchWorkspace } = useWorkspace();

  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

  const resetForm = () => {
    setName("");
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

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Organization name is required.");
      return;
    }

    if (trimmedName.length > MAX_ORGANIZATION_NAME_LENGTH) {
      setError(
        `Organization name cannot exceed ${MAX_ORGANIZATION_NAME_LENGTH} characters.`
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    let createdOrganization: Organization;
    let createdWorkspaceId: string;

    try {
      const response = await createOrganization({ name: trimmedName });
      createdOrganization = response.organization;
      createdWorkspaceId = response.workspace._id;
    } catch (err: unknown) {
      console.error("Organization creation failed:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        setError(
          err.response?.data?.message ||
            "Failed to create organization. Please try again."
        );
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError("Failed to create organization. Please try again.");
      }

      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    // Organization is now persisted. Close dialog before follow-up refreshes
    // and switching so partial failures never misreport creation as failed.
    resetForm();
    onOpenChange(false);

    const warnings: string[] = [];

    const [orgRefreshResult, workspaceRefreshResult] =
      await Promise.allSettled([
        refreshOrganizations(),
        refreshWorkspaces(),
      ]);

    if (orgRefreshResult.status === "rejected") {
      console.error(
        "Failed to refresh organizations after creation:",
        orgRefreshResult.reason
      );
      warnings.push("organization list could not be refreshed");
    }

    if (workspaceRefreshResult.status === "rejected") {
      console.error(
        "Failed to refresh workspaces after creation:",
        workspaceRefreshResult.reason
      );
      warnings.push("workspace list could not be refreshed");
    }

    let switched = false;

    try {
      await switchWorkspace(createdWorkspaceId);
      switched = true;
    } catch (switchErr: unknown) {
      console.error(
        "Organization created, but switching to default workspace failed:",
        switchErr
      );
      warnings.push(
        "could not switch to the new General workspace automatically"
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }

    onCreated?.({
      organization: createdOrganization,
      workspaceId: createdWorkspaceId,
      switched,
      warning:
        warnings.length > 0
          ? `Organization "${createdOrganization.name}" was created, but ${warnings.join(" and ")}.`
          : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create organization</DialogTitle>
          <DialogDescription>
            Create a new organization. A default General workspace will be set
            up automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="organization-name"
              className="text-sm font-medium text-foreground"
            >
              Organization name
            </label>

            <Input
              id="organization-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. Acme Corp"
              maxLength={MAX_ORGANIZATION_NAME_LENGTH}
              required
              disabled={submitting}
              autoFocus
              aria-invalid={Boolean(error)}
              aria-describedby={
                error ? "organization-name-error" : undefined
              }
            />

            <p className="text-xs text-muted-foreground">
              {name.trim().length}/{MAX_ORGANIZATION_NAME_LENGTH} characters
            </p>
          </div>

          {error && (
            <p
              id="organization-name-error"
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

            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create organization"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
