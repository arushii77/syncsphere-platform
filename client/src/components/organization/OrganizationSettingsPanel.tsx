import { useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { AlertTriangle, Building2, Trash2 } from "lucide-react";

import {
  deleteOrganization,
  updateOrganization,
  type Organization,
} from "@/api/organizationApi";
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

const MAX_NAME_LENGTH = 100;
const MAX_LOGO_URL_LENGTH = 2048;

function isValidHttpsLogoUrl(value: string): boolean {
  if (
    value.length === 0 ||
    value.length > MAX_LOGO_URL_LENGTH ||
    /\s/.test(value)
  ) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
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

export interface OrganizationSettingsPanelProps {
  organizationId: string;
  onDeleted?: (info: {
    deletedOrganizationId: string;
    deletedOrganizationName: string;
    activeWorkspaceRemoved: boolean;
    warning?: string;
  }) => void;
}

export function OrganizationSettingsPanel({
  organizationId,
  onDeleted,
}: OrganizationSettingsPanelProps) {
  const {
    organizations,
    loading,
    error: contextError,
    isOrganizationOwner,
  } = useOrganization();

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Organization settings</CardTitle>
          <CardDescription>Loading organization details...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (contextError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Organization settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p
            role="alert"
            className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {contextError}
          </p>
        </CardContent>
      </Card>
    );
  }

  const organization = organizations.find((org) => org._id === organizationId);

  if (!organization) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Organization settings</CardTitle>
          <CardDescription>
            Organization not found or you no longer have access to it.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const isOwner = isOrganizationOwner(organization);

  return (
    <OrganizationSettingsForm
      key={organization._id}
      organization={organization}
      isOwner={isOwner}
      onDeleted={onDeleted}
    />
  );
}

interface OrganizationSettingsFormProps {
  organization: Organization;
  isOwner: boolean;
  onDeleted?: OrganizationSettingsPanelProps["onDeleted"];
}

function OrganizationSettingsForm({
  organization,
  isOwner,
  onDeleted,
}: OrganizationSettingsFormProps) {
  const { refreshOrganizations } = useOrganization();
  const { currentWorkspace, refreshWorkspaces } = useWorkspace();

  const [name, setName] = useState(organization.name);
  const [logo, setLogo] = useState(organization.logo || "");
  const [allowMemberInvites, setAllowMemberInvites] = useState(
    organization.settings?.allowMemberInvites ?? true
  );
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const savingRef = useRef(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deletingRef = useRef(false);

  const trimmedLogoForPreview = logo.trim();
  const canPreviewLogo =
    trimmedLogoForPreview.length > 0 &&
    isValidHttpsLogoUrl(trimmedLogoForPreview) &&
    !logoLoadFailed;

  const hasChanges =
    name.trim() !== organization.name ||
    logo.trim() !== (organization.logo || "") ||
    (isOwner &&
      allowMemberInvites !==
        (organization.settings?.allowMemberInvites ?? true));

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isOwner || savingRef.current || deletingRef.current) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedLogo = logo.trim();

    setSaveError("");
    setSaveMessage("");

    if (!trimmedName) {
      setSaveError("Organization name is required.");
      return;
    }

    if (trimmedName.length > MAX_NAME_LENGTH) {
      setSaveError(
        `Organization name cannot exceed ${MAX_NAME_LENGTH} characters.`
      );
      return;
    }

    if (trimmedLogo !== "" && !isValidHttpsLogoUrl(trimmedLogo)) {
      setSaveError(
        `Logo must be empty or a valid HTTPS URL (maximum ${MAX_LOGO_URL_LENGTH} characters).`
      );
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const response = await updateOrganization(organization._id, {
        name: trimmedName,
        logo: trimmedLogo,
        settings: { allowMemberInvites },
      });
      setName(response.organization.name);
      setLogo(response.organization.logo || "");
      setAllowMemberInvites(
        response.organization.settings?.allowMemberInvites ??
          allowMemberInvites
      );
      setLogoLoadFailed(false);
    } catch (err: unknown) {
      console.error("Organization update failed:", err);
      setSaveError(
        getApiErrorMessage(err, "Failed to update organization settings.")
      );
      savingRef.current = false;
      setSaving(false);
      return;
    }

    const [orgRefresh, workspaceRefresh] = await Promise.allSettled([
      refreshOrganizations(),
      refreshWorkspaces(),
    ]);

    const warnings: string[] = [];
    if (orgRefresh.status === "rejected") {
      console.error("Failed to refresh organizations:", orgRefresh.reason);
      warnings.push("organization list could not be refreshed");
    }
    if (workspaceRefresh.status === "rejected") {
      console.error("Failed to refresh workspaces:", workspaceRefresh.reason);
      warnings.push("workspace list could not be refreshed");
    }

    setSaveMessage(
      warnings.length > 0
        ? `Organization updated, but ${warnings.join(" and ")}.`
        : "Organization settings saved."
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

    if (confirmName.trim() !== organization.name) {
      setDeleteError("Please type the exact organization name to confirm.");
      return;
    }

    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");

    const activeWorkspaceRemoved =
      currentWorkspace?.organizationId?._id === organization._id;

    try {
      await deleteOrganization(organization._id);
    } catch (err: unknown) {
      console.error("Organization deletion failed:", err);
      setDeleteError(
        getApiErrorMessage(err, "Failed to delete organization.")
      );
      deletingRef.current = false;
      setDeleting(false);
      return;
    }

    setDeleteDialogOpen(false);
    setConfirmName("");

    const [orgRefresh, workspaceRefresh] = await Promise.allSettled([
      refreshOrganizations(),
      refreshWorkspaces(),
    ]);

    const warnings: string[] = [];
    if (orgRefresh.status === "rejected") {
      console.error(
        "Failed to refresh organizations after delete:",
        orgRefresh.reason
      );
      warnings.push("organization list could not be refreshed");
    }
    if (workspaceRefresh.status === "rejected") {
      console.error(
        "Failed to refresh workspaces after delete:",
        workspaceRefresh.reason
      );
      warnings.push("workspace list could not be refreshed");
    }

    deletingRef.current = false;
    setDeleting(false);

    onDeleted?.({
      deletedOrganizationId: organization._id,
      deletedOrganizationName: organization.name,
      activeWorkspaceRemoved,
      warning:
        warnings.length > 0
          ? `Organization "${organization.name}" was deleted, but ${warnings.join(" and ")}.`
          : undefined,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {canPreviewLogo ? (
                <img
                  src={trimmedLogoForPreview}
                  alt={`${organization.name} logo`}
                  onError={() => setLogoLoadFailed(true)}
                  className="size-10 rounded-lg border object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground"
                >
                  <Building2 className="size-5" />
                </span>
              )}

              <div>
                <CardTitle>{organization.name}</CardTitle>
                <CardDescription className="font-mono text-xs">
                  {organization.slug}
                </CardDescription>
              </div>
            </div>

            <Badge variant={isOwner ? "default" : "secondary"}>
              {isOwner ? "Owner" : "Member (read-only)"}
            </Badge>
          </div>
        </CardHeader>

        <form onSubmit={handleSave} noValidate>
          <CardContent className="space-y-5 py-4">
            <div className="space-y-2">
              <label
                htmlFor={`org-name-${organization._id}`}
                className="text-sm font-medium text-foreground"
              >
                Organization name
              </label>
              <Input
                id={`org-name-${organization._id}`}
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
                htmlFor={`org-logo-${organization._id}`}
                className="text-sm font-medium text-foreground"
              >
                Logo URL
              </label>
              <Input
                id={`org-logo-${organization._id}`}
                type="url"
                value={logo}
                onChange={(event) => {
                  setLogo(event.target.value);
                  setLogoLoadFailed(false);
                  setSaveError("");
                  setSaveMessage("");
                }}
                placeholder="https://example.com/logo.png"
                maxLength={MAX_LOGO_URL_LENGTH}
                disabled={!isOwner || saving || deleting}
              />
              <p className="text-xs text-muted-foreground">
                Leave empty or enter a valid HTTPS URL (maximum{" "}
                {MAX_LOGO_URL_LENGTH} characters).
              </p>
            </div>

            {isOwner ? (
              <div className="flex items-start justify-between gap-4 rounded-lg border bg-background p-3">
                <div className="space-y-0.5">
                  <label
                    htmlFor={`org-invites-${organization._id}`}
                    className="text-sm font-medium text-foreground"
                  >
                    Allow member invitations
                  </label>
                  <p className="text-xs text-muted-foreground">
                    When disabled, only the organization owner can add members
                    to workspaces in this organization.
                  </p>
                </div>

                <input
                  id={`org-invites-${organization._id}`}
                  type="checkbox"
                  checked={allowMemberInvites}
                  onChange={(event) => {
                    setAllowMemberInvites(event.target.checked);
                    setSaveError("");
                    setSaveMessage("");
                  }}
                  disabled={saving || deleting}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed"
                />
              </div>
            ) : (
              <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Only the organization owner can edit organization details or
                invitation settings.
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
              Deleting this organization permanently removes all workspaces and
              memberships inside it. This action cannot be undone.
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
              Delete organization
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
              <DialogTitle>Delete organization</DialogTitle>
              <DialogDescription>
                This will permanently delete{" "}
                <span className="font-medium text-foreground">
                  {organization.name}
                </span>
                , all of its workspaces, and all workspace memberships.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <label
                htmlFor={`confirm-delete-org-${organization._id}`}
                className="text-sm font-medium text-foreground"
              >
                Type{" "}
                <span className="font-mono text-xs">{organization.name}</span>{" "}
                to confirm
              </label>
              <Input
                id={`confirm-delete-org-${organization._id}`}
                type="text"
                value={confirmName}
                onChange={(event) => {
                  setConfirmName(event.target.value);
                  if (deleteError) setDeleteError("");
                }}
                placeholder={organization.name}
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
                disabled={
                  deleting || confirmName.trim() !== organization.name
                }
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
