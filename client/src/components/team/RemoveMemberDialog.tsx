import { useRef, useState } from "react";
import axios from "axios";

import {
  removeWorkspaceMember,
  type WorkspaceMember,
} from "@/api/memberApi";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RemoveMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
  member: WorkspaceMember | null;
  onMemberRemoved?: (removedMember: WorkspaceMember) => Promise<void> | void;
}

export function RemoveMemberDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  member,
  onMemberRemoved,
}: RemoveMemberDialogProps) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const removingRef = useRef(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (removingRef.current && !nextOpen) {
      return;
    }

    if (!nextOpen) {
      setError("");
    }

    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (!member || removingRef.current) {
      return;
    }

    removingRef.current = true;
    setRemoving(true);
    setError("");

    try {
      await removeWorkspaceMember(workspaceId, member.userId._id);
    } catch (err: unknown) {
      console.error("Failed to remove workspace member:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        setError(
          err.response?.data?.message ||
            "Failed to remove member from workspace."
        );
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError("Failed to remove member from workspace.");
      }

      removingRef.current = false;
      setRemoving(false);
      return;
    }

    const removedMember = member;
    setError("");
    onOpenChange(false);

    try {
      await onMemberRemoved?.(removedMember);
    } catch (refreshErr: unknown) {
      console.error(
        "Member removed, but refreshing member list failed:",
        refreshErr
      );
    } finally {
      removingRef.current = false;
      setRemoving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove member</DialogTitle>
          <DialogDescription>
            Are you sure you want to remove{" "}
            <span className="font-medium text-foreground">
              {member?.userId.name || "this member"}
            </span>
            {member?.userId.email ? ` (${member.userId.email})` : ""} from{" "}
            <span className="font-medium text-foreground">{workspaceName}</span>
            ? They will immediately lose access to this workspace.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p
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
            disabled={removing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={removing || !member}
          >
            {removing ? "Removing..." : "Remove member"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
