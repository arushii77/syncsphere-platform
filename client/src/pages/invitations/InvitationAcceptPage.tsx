import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";

import {
  acceptInvitation,
  declineInvitation,
  getInvitationByToken,
  type InvitationPreview,
} from "@/api/invitationApi";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { buildAuthPathWithReturnTo, getSafeReturnTo } from "@/lib/redirect";
import { cn } from "@/lib/utils";

interface ApiErrorInfo {
  status: number | null;
  message: string;
}

interface ActionResultState {
  type: "accepted" | "declined";
  message: string;
  workspaceName: string;
}

function getApiErrorInfo(err: unknown, fallback: string): ApiErrorInfo {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return {
      status: err.response?.status ?? null,
      message: err.response?.data?.message || fallback,
    };
  }

  if (err instanceof Error && err.message) {
    return {
      status: null,
      message: err.message,
    };
  }

  return {
    status: null,
    message: fallback,
  };
}

function formatExpiration(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Unknown";
  }

  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "O";
  return parts
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getStatusBadgeConfig(status: InvitationPreview["status"]): {
  label: string;
  className: string;
  description: string;
} {
  switch (status) {
    case "pending":
      return {
        label: "Pending Invitation",
        className: "border-violet-200 bg-violet-50 text-violet-700",
        description:
          "Review the workspace details below and choose whether to join.",
      };
    case "expired":
      return {
        label: "Expired",
        className: "border-amber-200 bg-amber-50 text-amber-800",
        description:
          "This invitation link has expired. Ask a workspace owner or admin to send a new invitation.",
      };
    case "revoked":
      return {
        label: "Revoked",
        className: "border-red-200 bg-red-50 text-red-700",
        description:
          "This invitation was revoked by a workspace administrator and can no longer be used.",
      };
    case "accepted":
      return {
        label: "Accepted",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
        description: "This invitation has already been accepted.",
      };
    case "declined":
      return {
        label: "Declined",
        className: "border-slate-200 bg-slate-100 text-slate-700",
        description: "This invitation has already been declined.",
      };
  }
}

function InvitationAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const { user, loading: authLoading } = useAuth();
  const { refreshWorkspaces, switchWorkspace } = useWorkspace();
  const { refreshOrganizations } = useOrganization();

  const currentUserId = user?._id ?? null;
  const trimmedToken = token?.trim() ?? "";
  const fallbackInvitationPath = trimmedToken
    ? `/invitations/${encodeURIComponent(trimmedToken)}`
    : "/dashboard";
  const currentInvitationPath = getSafeReturnTo(
    `${location.pathname}${location.search}${location.hash}`,
    fallbackInvitationPath
  );

  const loginPath = buildAuthPathWithReturnTo("/login", currentInvitationPath);
  const registerPath = buildAuthPathWithReturnTo(
    "/register",
    currentInvitationPath
  );
  const verifyEmailPath = buildAuthPathWithReturnTo(
    "/verify-email",
    currentInvitationPath
  );
  const authLinkState =
    currentInvitationPath !== "/dashboard"
      ? { returnTo: currentInvitationPath }
      : undefined;

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loadErrorState, setLoadErrorState] = useState<ApiErrorInfo | null>(
    null
  );

  const [submittingState, setSubmittingState] = useState<{
    action: "accept" | "decline";
    token: string;
  } | null>(null);
  const [actionErrorState, setActionErrorState] = useState<{
    token: string;
    userId: string | null;
    info: ApiErrorInfo;
  } | null>(null);
  const [actionResultState, setActionResultState] = useState<{
    token: string;
    result: ActionResultState;
  } | null>(null);
  const [syncWarningState, setSyncWarningState] = useState<{
    token: string;
    message: string;
  } | null>(null);

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    submittingRef.current = false;

    if (!trimmedToken) {
      requestIdRef.current += 1;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    getInvitationByToken(trimmedToken)
      .then((data) => {
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        setPreview(data.invitation);
        setLoadErrorState(null);
        setLoadedToken(trimmedToken);
        setRetrying(false);
      })
      .catch((err: unknown) => {
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        const info = getApiErrorInfo(
          err,
          "Unable to load invitation details. Please try again."
        );
        setPreview(null);
        setLoadErrorState(info);
        setLoadedToken(trimmedToken);
        setRetrying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [trimmedToken]);

  const isStaleToken = Boolean(trimmedToken) && loadedToken !== trimmedToken;
  const loading = Boolean(trimmedToken) && (isStaleToken || retrying);
  const visiblePreview = !trimmedToken || isStaleToken ? null : preview;
  const visibleLoadError = !trimmedToken
    ? { status: 400, message: "Invalid invitation link." }
    : isStaleToken
      ? null
      : loadErrorState;
  const submittingAction =
    submittingState && submittingState.token === trimmedToken
      ? submittingState.action
      : null;
  const visibleActionError =
    actionErrorState &&
    actionErrorState.token === trimmedToken &&
    actionErrorState.userId === currentUserId
      ? actionErrorState.info
      : null;
  const visibleActionResult =
    actionResultState && actionResultState.token === trimmedToken
      ? actionResultState.result
      : null;
  const visibleSyncWarning =
    syncWarningState && syncWarningState.token === trimmedToken
      ? syncWarningState.message
      : "";

  const handleRetry = async () => {
    if (!trimmedToken || retrying) {
      return;
    }

    const requestId = ++requestIdRef.current;
    setRetrying(true);
    setLoadErrorState(null);

    try {
      const data = await getInvitationByToken(trimmedToken);

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }

      setPreview(data.invitation);
      setLoadErrorState(null);
      setLoadedToken(trimmedToken);
    } catch (err: unknown) {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }

      const info = getApiErrorInfo(
        err,
        "Unable to load invitation details. Please try again."
      );
      setPreview(null);
      setLoadErrorState(info);
      setLoadedToken(trimmedToken);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setRetrying(false);
      }
    }
  };

  const handleAccept = async () => {
    if (
      !trimmedToken ||
      !visiblePreview ||
      visiblePreview.status !== "pending" ||
      !user ||
      !user.isEmailVerified ||
      submittingRef.current
    ) {
      return;
    }

    submittingRef.current = true;
    const targetToken = trimmedToken;
    const targetUserId = user._id;
    const currentRequestId = requestIdRef.current;

    setSubmittingState({ action: "accept", token: targetToken });
    setActionErrorState(null);
    setSyncWarningState(null);

    try {
      const response = await acceptInvitation(targetToken);

      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      const [workspacesRefresh, organizationsRefresh] =
        await Promise.allSettled([refreshWorkspaces(), refreshOrganizations()]);

      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      if (response.workspace?._id) {
        try {
          await switchWorkspace(response.workspace._id);
        } catch {
          // Non-fatal: membership was created and contexts refreshed.
        }
      }

      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      if (
        workspacesRefresh.status === "rejected" ||
        organizationsRefresh.status === "rejected"
      ) {
        setSyncWarningState({
          token: targetToken,
          message:
            "You joined the workspace, though some workspace data could not be refreshed automatically.",
        });
      }

      setPreview((prev) => (prev ? { ...prev, status: "accepted" } : prev));
      setActionResultState({
        token: targetToken,
        result: {
          type: "accepted",
          message: response.message || "Invitation accepted successfully.",
          workspaceName:
            response.workspace?.name || visiblePreview.workspace.name,
        },
      });
    } catch (err: unknown) {
      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      const info = getApiErrorInfo(
        err,
        "Unable to accept this invitation. Please try again."
      );
      setActionErrorState({
        token: targetToken,
        userId: targetUserId,
        info,
      });
    } finally {
      submittingRef.current = false;
      if (mountedRef.current && requestIdRef.current === currentRequestId) {
        setSubmittingState(null);
      }
    }
  };

  const handleDecline = async () => {
    if (
      !trimmedToken ||
      !visiblePreview ||
      visiblePreview.status !== "pending" ||
      !user ||
      !user.isEmailVerified ||
      submittingRef.current
    ) {
      return;
    }

    submittingRef.current = true;
    const targetToken = trimmedToken;
    const targetUserId = user._id;
    const currentRequestId = requestIdRef.current;

    setSubmittingState({ action: "decline", token: targetToken });
    setActionErrorState(null);

    try {
      const response = await declineInvitation(targetToken);

      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      setPreview((prev) => (prev ? { ...prev, status: "declined" } : prev));
      setActionResultState({
        token: targetToken,
        result: {
          type: "declined",
          message: response.message || "Invitation declined.",
          workspaceName: visiblePreview.workspace.name,
        },
      });
    } catch (err: unknown) {
      if (!mountedRef.current || requestIdRef.current !== currentRequestId) {
        return;
      }

      const info = getApiErrorInfo(
        err,
        "Unable to decline this invitation. Please try again."
      );
      setActionErrorState({
        token: targetToken,
        userId: targetUserId,
        info,
      });
    } finally {
      submittingRef.current = false;
      if (mountedRef.current && requestIdRef.current === currentRequestId) {
        setSubmittingState(null);
      }
    }
  };

  const statusMeta = visiblePreview
    ? getStatusBadgeConfig(visiblePreview.status)
    : null;
  const isBusy = submittingAction !== null;

  return (
    <div className="min-h-screen bg-[#f8f9fc] flex flex-col">
      <header className="h-20 flex items-center justify-between px-8 lg:px-16">
        <Link to={user ? "/dashboard" : "/"} className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center text-white font-bold text-xl">
            S
          </div>
          <span className="text-xl font-bold tracking-tight text-gray-900">
            SyncSphere
          </span>
        </Link>

        <div className="flex items-center gap-3 text-sm">
          {!authLoading &&
            (user ? (
              <Link
                to="/dashboard"
                className="font-semibold text-violet-600 hover:text-violet-700"
              >
                Go to Dashboard
              </Link>
            ) : (
              <Link
                to={loginPath}
                state={authLinkState}
                className="font-semibold text-violet-600 hover:text-violet-700"
              >
                Sign in
              </Link>
            ))}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-lg">
          {loading ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-violet-600 mb-3" />
                <p className="text-base font-semibold text-slate-900">
                  Loading invitation...
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  Verifying invitation details for this workspace.
                </p>
              </CardContent>
            </Card>
          ) : visibleLoadError || !visiblePreview ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="text-center pb-2">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                  <XCircle className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl text-slate-900">
                  {visibleLoadError?.status === 404
                    ? "Invitation Not Found"
                    : visibleLoadError?.status === 400
                      ? "Invalid Invitation"
                      : "Unable to Load Invitation"}
                </CardTitle>
                <CardDescription className="text-slate-600">
                  {visibleLoadError?.message ||
                    "This invitation link is invalid or is no longer available."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-center gap-3 pt-4">
                {trimmedToken &&
                  visibleLoadError?.status !== 400 &&
                  visibleLoadError?.status !== 404 && (
                    <Button
                      variant="outline"
                      onClick={() => void handleRetry()}
                    >
                      <RefreshCw className="h-4 w-4" />
                      Try Again
                    </Button>
                  )}

                {user ? (
                  <Button
                    className="bg-violet-600 hover:bg-violet-700 text-white"
                    onClick={() => navigate("/dashboard", { replace: true })}
                  >
                    Go to Dashboard
                  </Button>
                ) : (
                  <Link
                    to={loginPath}
                    state={authLinkState}
                    className={cn(
                      buttonVariants({ variant: "default" }),
                      "bg-violet-600 hover:bg-violet-700 text-white"
                    )}
                  >
                    Sign in
                  </Link>
                )}
              </CardContent>
            </Card>
          ) : visibleActionResult ? (
            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="text-center pb-3">
                <div
                  className={cn(
                    "mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl",
                    visibleActionResult.type === "accepted"
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  {visibleActionResult.type === "accepted" ? (
                    <CheckCircle2 className="h-6 w-6" />
                  ) : (
                    <XCircle className="h-6 w-6" />
                  )}
                </div>
                <CardTitle className="text-xl text-slate-900">
                  {visibleActionResult.type === "accepted"
                    ? `Joined ${visibleActionResult.workspaceName}`
                    : "Invitation Declined"}
                </CardTitle>
                <CardDescription className="text-slate-600">
                  {visibleActionResult.type === "accepted"
                    ? `${visibleActionResult.message} You now have access to ${visibleActionResult.workspaceName} in ${visiblePreview.organization.name}.`
                    : `You declined the invitation to ${visibleActionResult.workspaceName}.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {visibleSyncWarning && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                    {visibleSyncWarning}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button
                    className="bg-violet-600 hover:bg-violet-700 text-white"
                    onClick={() => navigate("/dashboard", { replace: true })}
                  >
                    Go to Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  {visibleActionResult.type === "accepted" && (
                    <Link
                      to="/team"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      View Team
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-slate-200/80 shadow-sm">
              <CardHeader className="space-y-3 pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-11 w-11 rounded-xl border border-slate-200">
                      <AvatarImage
                        src={visiblePreview.organization.logo || undefined}
                        alt={visiblePreview.organization.name}
                      />
                      <AvatarFallback className="rounded-xl bg-violet-100 text-violet-700 font-semibold">
                        {getInitials(visiblePreview.organization.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {visiblePreview.organization.name}
                        </span>
                      </div>
                      <CardTitle className="text-xl text-slate-900 truncate mt-0.5">
                        {visiblePreview.workspace.name}
                      </CardTitle>
                    </div>
                  </div>

                  {statusMeta && (
                    <Badge
                      variant="outline"
                      className={cn("shrink-0", statusMeta.className)}
                    >
                      {statusMeta.label}
                    </Badge>
                  )}
                </div>

                {visiblePreview.workspace.description && (
                  <CardDescription className="text-slate-600">
                    {visiblePreview.workspace.description}
                  </CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-slate-500">
                      <FolderKanban className="h-4 w-4 text-slate-400" />
                      Role
                    </span>
                    <Badge variant="secondary" className="capitalize">
                      {visiblePreview.role}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-slate-500">
                      <UserCheck className="h-4 w-4 text-slate-400" />
                      Invited by
                    </span>
                    <span className="font-medium text-slate-800 text-right">
                      {visiblePreview.invitedBy?.name ||
                        "Workspace administrator"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-slate-500">
                      <Mail className="h-4 w-4 text-slate-400" />
                      Invited email
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-800">
                      {visiblePreview.maskedEmail}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-slate-500">
                      <Clock className="h-4 w-4 text-slate-400" />
                      {visiblePreview.status === "expired"
                        ? "Expired on"
                        : "Expires"}
                    </span>
                    <span className="text-slate-700 text-right">
                      {formatExpiration(visiblePreview.expiresAt)}
                    </span>
                  </div>
                </div>

                {visiblePreview.status !== "pending" ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
                      {statusMeta?.description}
                    </div>
                    <div className="flex justify-end">
                      {user ? (
                        <Button
                          className="bg-violet-600 hover:bg-violet-700 text-white"
                          onClick={() =>
                            navigate("/dashboard", { replace: true })
                          }
                        >
                          Go to Dashboard
                        </Button>
                      ) : (
                        <Link
                          to={loginPath}
                          state={authLinkState}
                          className={cn(
                            buttonVariants({ variant: "default" }),
                            "bg-violet-600 hover:bg-violet-700 text-white"
                          )}
                        >
                          Sign in
                        </Link>
                      )}
                    </div>
                  </div>
                ) : authLoading ? (
                  <div className="flex items-center justify-center gap-2 py-3 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                    Checking your session...
                  </div>
                ) : !user ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-violet-200/80 bg-violet-50/70 px-3.5 py-3 text-sm text-slate-700">
                      Sign in or create an account using the invited email
                      address (
                      <span className="font-mono text-xs">
                        {visiblePreview.maskedEmail}
                      </span>
                      ) to accept or decline this invitation.
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <Link
                        to={loginPath}
                        state={authLinkState}
                        className={cn(
                          buttonVariants({ variant: "default", size: "lg" }),
                          "flex-1 bg-violet-600 hover:bg-violet-700 text-white"
                        )}
                      >
                        Sign in to Accept
                      </Link>
                      <Link
                        to={registerPath}
                        state={authLinkState}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "lg" }),
                          "flex-1"
                        )}
                      >
                        Create Account
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600 flex items-center justify-between gap-2">
                      <span>
                        Signed in as{" "}
                        <strong className="text-slate-900">{user.email}</strong>
                      </span>
                      <Link
                        to={loginPath}
                        state={authLinkState}
                        className="font-medium text-violet-600 hover:text-violet-700 shrink-0"
                      >
                        Switch account
                      </Link>
                    </div>

                    {!user.isEmailVerified && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900 space-y-2">
                        <div className="flex items-start gap-2">
                          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                          <span>
                            Please verify your email address before accepting or
                            declining this invitation.
                          </span>
                        </div>
                        <div>
                          <Link
                            to={verifyEmailPath}
                            state={{
                              email: user.email,
                              returnTo: currentInvitationPath,
                            }}
                            className="text-xs font-semibold text-amber-900 underline underline-offset-2"
                          >
                            Verify email address
                          </Link>
                        </div>
                      </div>
                    )}

                    {visibleActionError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 space-y-2">
                        <p>{visibleActionError.message}</p>
                        {visibleActionError.status === 403 && (
                          <Link
                            to={loginPath}
                            state={authLinkState}
                            className="inline-block text-xs font-semibold text-red-800 underline underline-offset-2"
                          >
                            Sign in with a different account
                          </Link>
                        )}
                        {visibleActionError.status === 409 && (
                          <div>
                            <Link
                              to="/dashboard"
                              className="inline-block text-xs font-semibold text-red-800 underline underline-offset-2"
                            >
                              Go to Dashboard
                            </Link>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="flex-1"
                        disabled={!user.isEmailVerified || isBusy}
                        onClick={() => void handleDecline()}
                      >
                        {submittingAction === "decline" ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Declining...
                          </>
                        ) : (
                          "Decline Invitation"
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="lg"
                        className="flex-1 bg-violet-600 hover:bg-violet-700 text-white"
                        disabled={!user.isEmailVerified || isBusy}
                        onClick={() => void handleAccept()}
                      >
                        {submittingAction === "accept" ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Accepting...
                          </>
                        ) : (
                          "Accept Invitation"
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}

export default InvitationAcceptPage;
