import { useRef, useState, type FormEvent } from "react";
import axios from "axios";

import {
  createWorkspaceInvitation,
  type CreatedWorkspaceInvitation,
} from "@/api/invitationApi";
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

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

export interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName: string;
  onInvitationSent?: (
    invitation: CreatedWorkspaceInvitation
  ) => Promise<void> | void;
}

export function InviteMemberDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  onInvitationSent,
}: InviteMemberDialogProps) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

  const resetForm = () => {
    setEmail("");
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

    const normalizedEmail = email.trim().toLowerCase();

    if (
      !normalizedEmail ||
      normalizedEmail.length > MAX_EMAIL_LENGTH ||
      !EMAIL_FORMAT_REGEX.test(normalizedEmail)
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    let createdInvitation: CreatedWorkspaceInvitation;

    try {
      const response = await createWorkspaceInvitation(workspaceId, {
        email: normalizedEmail,
      });
      createdInvitation = response.invitation;
    } catch (err: unknown) {
      console.error("Failed to send workspace invitation:", err);

      if (axios.isAxiosError<{ message?: string }>(err)) {
        if (err.response?.status === 429) {
          setError(
            err.response.data?.message ||
              "Too many invitations sent. Please try again later."
          );
        } else {
          setError(
            err.response?.data?.message ||
              "Failed to send workspace invitation."
          );
        }
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError("Failed to send workspace invitation.");
      }

      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    resetForm();
    onOpenChange(false);

    try {
      await onInvitationSent?.(createdInvitation);
    } catch (refreshErr: unknown) {
      console.error(
        "Invitation sent, but refreshing team data failed:",
        refreshErr
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite member</DialogTitle>
          <DialogDescription>
            Send an invitation email to join{" "}
            <span className="font-medium text-foreground">{workspaceName}</span>
            . Invitees receive the Member role after accepting.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="invite-member-email"
              className="text-sm font-medium text-foreground"
            >
              Email address
            </label>
            <Input
              id="invite-member-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError("");
              }}
              placeholder="teammate@company.com"
              maxLength={MAX_EMAIL_LENGTH}
              required
              disabled={submitting}
              autoFocus
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "invite-member-email-error" : undefined}
            />
          </div>

          {error && (
            <p
              id="invite-member-email-error"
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
              {submitting ? "Sending..." : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
