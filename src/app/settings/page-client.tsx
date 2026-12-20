"use client";
import { useRef, useState } from "react";

import {
  Camera01Icon,
  Delete02Icon,
  Loading02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";

import { FormSection } from "@/components/FormSection";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useThemeTransition } from "@/components/ui/shadcn-io/theme-toggle-button";
import { useRevokeSession, useSessions } from "@/hooks/use-sessions";
import { changePassword, signOut, useSession } from "@/lib/auth-client";
import { AVATAR_TINT_CLASS, avatarTintStyle } from "@/lib/avatar";
import { radioKeyTarget } from "@/lib/day-keyboard";
import { cn } from "@/lib/utils";

import { ConnectedApps } from "./ConnectedApps";
import { ExportData } from "./ExportData";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match system" },
] as const;

type ThemeChoice = (typeof THEMES)[number]["value"];

const SettingsPage = () => {
  const { startTransition } = useThemeTransition();
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    data: sessions = [],
    isLoading: loadingSessions,
    isError: sessionsFailed,
    refetch: refetchSessions,
    isRefetching: refetchingSessions,
  } = useSessions();
  const themeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const revokeSessionMutation = useRevokeSession();

  // Password Change State
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  // Account Deletion State
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteData, setDeleteData] = useState({
    password: "",
    confirmation: "",
  });

  // Photo Upload State
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  const handlePasswordChange = async () => {
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error("The new passwords don't match", {
        description: "Type the same new password in both boxes.",
      });
      return;
    }

    if (passwordData.newPassword.length < 8) {
      toast.error("That password is too short", {
        description: "Use at least 8 characters.",
      });
      return;
    }

    setChangingPassword(true);
    try {
      const result = await changePassword({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
        revokeOtherSessions: true, // Revoke other sessions for security
      });

      if (result.error) {
        toast.error("Your password wasn't changed", {
          description:
            result.error.message ||
            "Check your current password and try again.",
        });
        setChangingPassword(false);
        return;
      }

      toast.success("Password changed", {
        description: "You've been signed out everywhere else.",
      });

      setShowPasswordDialog(false);
      setPasswordData({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      queryClient.invalidateQueries({ queryKey: ["sessions"] }); // Refresh sessions list
    } catch (error) {
      console.error("Error changing password:", error);
      toast.error("Your password wasn't changed", {
        description: "Check your connection and try again.",
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRevokeSession = (sessionId: string) => {
    revokeSessionMutation.mutate(sessionId);
  };

  const handleDeleteAccount = async () => {
    if (deleteData.confirmation !== "DELETE MY ACCOUNT") {
      toast.error("Type DELETE MY ACCOUNT to confirm");
      return;
    }

    setDeletingAccount(true);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deleteData),
      });

      if (response.ok) {
        toast.success("Your account has been deleted");

        // Sign out, drop the deleted account's cached queries, and leave
        // settings out of history so Back can't return to it
        await signOut();
        queryClient.clear();
        router.replace("/");
      } else {
        const error = await response.json();
        toast.error("Your account wasn't deleted", {
          description: error.error,
        });
        setDeletingAccount(false);
      }
    } catch (error) {
      console.error("Error deleting account:", error);
      toast.error("Your account wasn't deleted", {
        description: "Check your connection and try again.",
      });
      setDeletingAccount(false);
    }
  };

  // Most specific first: Edge's agent says Chrome, and Chrome's says Safari
  const getBrowserInfo = (userAgent: string | null) => {
    if (!userAgent) return "Unknown browser";
    if (userAgent.includes("Caley")) return "Caley for iPhone";
    if (userAgent.includes("Edg")) return "Edge";
    if (userAgent.includes("Firefox")) return "Firefox";
    if (userAgent.includes("Chrome")) return "Chrome";
    if (userAgent.includes("Safari")) return "Safari";
    return "Unknown browser";
  };

  const handleThemeToggle = (theme: ThemeChoice) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTheme(theme);
      return;
    }
    // Inject animation styles for theme transitions
    const styleId = "theme-transition";
    document.getElementById(styleId)?.remove();
    const style = document.createElement("style");
    style.id = styleId;

    // Circle blur animation from theme toggle button
    const css = `
      @supports (view-transition-name: root) {
        ::view-transition-old(root) { 
          animation: none;
        }
        ::view-transition-new(root) {
          animation: circle-blur-expand 0.5s ease-out;
          transform-origin: center center;
          filter: blur(0);
        }
        @keyframes circle-blur-expand {
          from {
            clip-path: circle(0% at 50% 50%);
            filter: blur(4px);
          }
          to {
            clip-path: circle(150% at 50% 50%);
            filter: blur(0);
          }
        }
      }
    `;

    style.textContent = css;
    document.head.appendChild(style);

    // Clean up animation styles after transition
    setTimeout(() => {
      const styleEl = document.getElementById(styleId);
      if (styleEl) {
        styleEl.remove();
      }
    }, 3000);

    startTransition(() => {
      setTheme(theme);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/profile/photo", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        toast.success("Profile photo updated");
        // Reload the page to get updated session data
        window.location.reload();
      } else {
        const error = await response.json();
        toast.error("Your photo wasn't uploaded", {
          description: error.error,
        });
      }
    } catch (error) {
      console.error("Error uploading photo:", error);
      toast.error("Your photo wasn't uploaded", {
        description: "Check your connection and try again.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoDelete = async () => {
    setDeletingPhoto(true);
    try {
      const response = await fetch("/api/profile/photo", {
        method: "DELETE",
      });

      if (response.ok) {
        toast.success("Profile photo removed");
        // Reload the page to get updated session data
        window.location.reload();
      } else {
        const error = await response.json();
        toast.error("Your photo wasn't removed", {
          description: error.error,
        });
      }
    } catch (error) {
      console.error("Error deleting photo:", error);
      toast.error("Your photo wasn't removed", {
        description: "Check your connection and try again.",
      });
    } finally {
      setDeletingPhoto(false);
    }
  };

  const currentSessionId = session?.session?.id;

  if (!session?.user) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <HugeiconsIcon
          icon={Loading02Icon}
          className="text-muted-foreground size-6 animate-spin motion-reduce:animate-none"
          aria-label="Loading"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 p-6 py-10 md:pb-8">
      <PageHeader title="Account" />

      {/* You and this app: how it looks, your photo, how you sign in */}
      <Card className="gap-0 py-0">
        <FormSection title="Theme">
          {/* A radio group is one Tab stop; the arrows choose within it */}
          <div
            role="radiogroup"
            aria-label="Theme"
            className="bg-muted inset-ring-border inline-flex max-w-full gap-0.5 rounded-[10px] p-[3px] inset-ring"
            onKeyDown={(e) => {
              const index = THEMES.findIndex((t) => t.value === theme);
              const next = radioKeyTarget(
                THEMES.length,
                Math.max(index, 0),
                e.key,
              );
              if (next === null) return;
              e.preventDefault();
              handleThemeToggle(THEMES[next]!.value);
              themeRefs.current[next]?.focus();
            }}
          >
            {THEMES.map((option, index) => {
              const checked =
                theme === option.value || (!theme && option.value === "system");
              return (
                <button
                  key={option.value}
                  ref={(el) => {
                    themeRefs.current[index] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  onClick={() => handleThemeToggle(option.value)}
                  className={cn(
                    // 38px, so the track makes a 44px target
                    "focus-visible:ring-ring rounded-control h-[38px] px-3.5 text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-120 outline-none focus-visible:ring-2 motion-reduce:transition-none",
                    checked
                      ? "bg-card dark:bg-tile text-foreground shadow-raised"
                      : "text-foreground-2 hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </FormSection>

        <FormSection
          title="Profile photo"
          description="JPG, PNG or WebP, up to 512 KB. Resized to 128 × 128 px."
        >
          <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-14">
              <AvatarImage
                src={session.user.image || undefined}
                alt="Your profile photo"
              />
              <AvatarFallback
                className={cn("text-lg font-semibold", AVATAR_TINT_CLASS)}
                style={avatarTintStyle(session.user.id)}
              >
                {(session.user.name ||
                  session.user.email ||
                  "U")[0].toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-wrap gap-2">
              {/* A real label for the file input, so it's one Tab stop
                  with a name and a visible focus ring */}
              <label
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "focus-within:ring-ring focus-within:ring-offset-background cursor-pointer focus-within:ring-2 focus-within:ring-offset-2 max-sm:h-11",
                  uploadingPhoto && "pointer-events-none opacity-45",
                )}
              >
                <HugeiconsIcon icon={Camera01Icon} />
                {uploadingPhoto ? "Uploading…" : "Upload photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  disabled={uploadingPhoto}
                  className="sr-only"
                />
              </label>
              {session.user.image && (
                <Button
                  type="button"
                  variant="ghost"
                  className="max-sm:h-11"
                  disabled={deletingPhoto || uploadingPhoto}
                  onClick={handlePhotoDelete}
                >
                  {deletingPhoto ? (
                    <>
                      <HugeiconsIcon
                        icon={Loading02Icon}
                        className="animate-spin motion-reduce:animate-none"
                      />
                      Removing…
                    </>
                  ) : (
                    <>
                      <HugeiconsIcon icon={Delete02Icon} />
                      Remove
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </FormSection>

        <FormSection
          title="Email and password"
          description="Your email can't be changed."
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <p className="text-muted-foreground text-label">Email</p>
              <p className="font-medium break-all">{session.user.email}</p>
            </div>
            <Button
              onClick={() => setShowPasswordDialog(true)}
              variant="outline"
              className="max-sm:h-11"
            >
              Change password
            </Button>
          </div>
        </FormSection>
      </Card>

      {/* Where your account reaches: devices, apps, and a copy of it all */}
      <Card className="gap-0 py-0">
        <FormSection
          title="Where you're signed in"
          description="Revoking signs that device out."
        >
          {loadingSessions ? (
            <div className="text-muted-foreground flex items-center gap-2">
              <HugeiconsIcon
                icon={Loading02Icon}
                className="size-4 animate-spin motion-reduce:animate-none"
              />
              <span className="text-sm">Loading…</span>
            </div>
          ) : sessionsFailed ? (
            <LoadError
              title="Couldn't load where you're signed in"
              detail="Check your connection and try again."
              onRetry={() => void refetchSessions()}
              retrying={refetchingSessions}
            />
          ) : (
            <ul className="-my-3 divide-y">
              {/* This device first: it's the one you can't revoke */}
              {[...sessions]
                .sort(
                  (a, b) =>
                    Number(b.id === currentSessionId) -
                    Number(a.id === currentSessionId),
                )
                .map((sess) => {
                  const isCurrentSession = sess.id === currentSessionId;
                  const browser = getBrowserInfo(sess.userAgent);
                  const signedIn = format(
                    new Date(sess.createdAt),
                    "d MMM yyyy 'at' HH:mm",
                  );
                  return (
                    <li
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <p className="font-medium">{browser}</p>
                          {isCurrentSession && (
                            <span className="text-foreground-2 text-label flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="bg-primary size-[7px] rounded-full"
                              />
                              This device
                            </span>
                          )}
                        </div>
                        <p className="text-muted-foreground text-label mt-0.5 [overflow-wrap:anywhere] break-words">
                          Signed in {signedIn}
                          {sess.ipAddress ? ` · ${sess.ipAddress}` : ""}
                        </p>
                      </div>
                      {!isCurrentSession && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="max-sm:h-11"
                          aria-label={`Revoke ${browser}, signed in ${signedIn}`}
                          onClick={() => handleRevokeSession(sess.id)}
                          disabled={
                            revokeSessionMutation.isPending &&
                            revokeSessionMutation.variables === sess.id
                          }
                        >
                          Revoke
                        </Button>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </FormSection>

        <FormSection title="Connected apps">
          <ConnectedApps />
        </FormSection>

        <FormSection
          title="Your data"
          description="A JSON file of your details, clients, invoices, pencils and chats."
        >
          <ExportData />
        </FormSection>
      </Card>

      {/* Quiet until you mean it: the red is saved for the last step */}
      <Card className="gap-0 py-0">
        <FormSection
          title="Delete account"
          description="It can't be undone, so export your data first if you want a copy."
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <p className="text-foreground-2 max-w-[52ch] text-sm text-pretty">
              Deletes your account and everything in it: your details, clients,
              invoices, pencils and chats.
            </p>
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive max-sm:h-11"
              onClick={() => setShowDeleteDialog(true)}
            >
              Delete account
            </Button>
          </div>
        </FormSection>
      </Card>

      {/* Password Change Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              You&apos;ll stay signed in here and be signed out everywhere else.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={passwordData.currentPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    currentPassword: e.target.value,
                  })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={passwordData.newPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    newPassword: e.target.value,
                  })
                }
              />
              <p className="text-muted-foreground text-label">
                At least 8 characters
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="confirm-password">New password again</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={passwordData.confirmPassword}
                onChange={(e) =>
                  setPasswordData({
                    ...passwordData,
                    confirmPassword: e.target.value,
                  })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowPasswordDialog(false);
                setPasswordData({
                  currentPassword: "",
                  newPassword: "",
                  confirmPassword: "",
                });
              }}
              disabled={changingPassword}
            >
              Cancel
            </Button>
            <Button onClick={handlePasswordChange} disabled={changingPassword}>
              {changingPassword ? (
                <>
                  <HugeiconsIcon
                    icon={Loading02Icon}
                    className="animate-spin motion-reduce:animate-none"
                  />
                  Changing…
                </>
              ) : (
                "Change password"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Account Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              Your details, clients, invoices, pencils and chats are deleted,
              and you&apos;re signed out everywhere. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="delete-password">Your password</Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={deleteData.password}
                onChange={(e) =>
                  setDeleteData({ ...deleteData, password: e.target.value })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="delete-confirmation">
                Type &quot;DELETE MY ACCOUNT&quot; to confirm
              </Label>
              <Input
                id="delete-confirmation"
                value={deleteData.confirmation}
                onChange={(e) =>
                  setDeleteData({ ...deleteData, confirmation: e.target.value })
                }
                placeholder="DELETE MY ACCOUNT"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false);
                setDeleteData({ password: "", confirmation: "" });
              }}
              disabled={deletingAccount}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setShowDeleteDialog(false);
                setShowDeleteConfirm(true);
              }}
              disabled={
                !deleteData.password ||
                deleteData.confirmation !== "DELETE MY ACCOUNT"
              }
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Final Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account now?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything in it is deleted for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowDeleteConfirm(false);
                setDeleteData({ password: "", confirmation: "" });
              }}
              disabled={deletingAccount}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              disabled={deletingAccount}
              className={cn(
                buttonVariants({ variant: "destructive" }),
                "active:bg-destructive-hover",
              )}
            >
              {deletingAccount ? (
                <>
                  <HugeiconsIcon
                    icon={Loading02Icon}
                    className="animate-spin motion-reduce:animate-none"
                  />
                  Deleting…
                </>
              ) : (
                "Yes, delete my account"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SettingsPage;
