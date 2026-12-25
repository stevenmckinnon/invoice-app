"use client";
import {
  Logout01Icon,
  Settings01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { toast } from "sonner";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useForgetPerson } from "@/hooks/use-forget-person";
import { signOut } from "@/lib/auth-client";
import { AVATAR_TINT_CLASS, avatarTintStyle } from "@/lib/avatar";
import { cn } from "@/lib/utils";

interface UserMenuProps {
  user: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  /** `header` shows the first name beside the avatar; `rail` is avatar-only
   *  until the rail expands, then a name + email row */
  variant?: "header" | "rail";
  side?: React.ComponentProps<typeof DropdownMenuContent>["side"];
  align?: React.ComponentProps<typeof DropdownMenuContent>["align"];
}

/** Shared by AppHeader and AppRail so the account menu can't drift between them */
export const UserMenu = ({
  user,
  variant = "header",
  side = "bottom",
  align = "end",
}: UserMenuProps) => {
  const isRail = variant === "rail";
  const initial = (user.name?.[0] || user.email?.[0] || "U").toUpperCase();

  const forgetPerson = useForgetPerson();

  const handleSignOut = async () => {
    // A refusal comes back as `error`; a request that never arrives throws
    const failed = await signOut().then(
      ({ error }) => error !== null,
      () => true,
    );
    if (failed) {
      toast.error("You're still signed in", {
        description: "Signing out didn't work. Check your connection and try again.",
      });
      return;
    }
    forgetPerson();
    // A hard redirect, so nothing of the session is left in memory
    window.location.href = "/auth/signin";
  };

  // The tint is keyed on the id so renaming yourself keeps your colour
  const avatar = (size: string) => (
    <Avatar className={size}>
      <AvatarImage src={user.image || undefined} alt="Profile photo" />
      <AvatarFallback
        className={cn("text-xs font-semibold", AVATAR_TINT_CLASS)}
        style={avatarTintStyle(user.id || user.email || "")}
      >
        {initial}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label="Account menu"
            className={cn(
              "h-9 gap-2 px-2",
              isRail &&
                "rail-expanded:w-full rail-expanded:justify-start rail-expanded:gap-3 rail-expanded:px-1.5 rounded-control size-10",
            )}
          />
        }
      >
        {avatar("size-7")}
        {isRail ? (
          <span className="rail-expanded:flex hidden min-w-0 flex-col text-left">
            <span className="truncate text-sm leading-tight font-medium">
              {user.name || "User"}
            </span>
            <span className="text-muted-foreground text-caption truncate leading-tight font-normal">
              {user.email}
            </span>
          </span>
        ) : (
          <span className="hidden text-sm sm:inline-block">
            {user.name?.split(" ")[0] || user.email}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-2">
            <div className="flex items-center gap-2.5">
              {avatar("size-8")}
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-foreground truncate text-sm font-medium">
                  {user.name || "User"}
                </p>
                <p className="text-muted-foreground text-caption truncate font-normal">
                  {user.email}
                </p>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={<Link href="/profile" className="cursor-pointer" />}
        >
          <HugeiconsIcon icon={UserIcon} />
          Your details
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<Link href="/settings" className="cursor-pointer" />}
        >
          <HugeiconsIcon icon={Settings01Icon} />
          Account
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Not red: signing out loses nothing, so it's an ordinary item */}
        <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer">
          <HugeiconsIcon icon={Logout01Icon} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
