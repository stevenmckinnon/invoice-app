import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Back to where the person came from */
export const BackLink = ({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) => (
  <Button
    variant="ghost"
    size="sm"
    className={cn("mb-2 -ml-2.5", className)}
    nativeButton={false}
    render={
      <Link href={href} transitionTypes={["back"]}>
        <HugeiconsIcon icon={ArrowLeft01Icon} />
        {label}
      </Link>
    }
  />
);
