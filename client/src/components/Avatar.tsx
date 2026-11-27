import { useState } from "react";
import { initials } from "../lib/dates";

const SIZES = {
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
} as const;

export function Avatar({
  name,
  photo,
  size = "md",
  className = "",
}: {
  name: string;
  photo: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  if (photo && !broken) {
    return (
      <img
        src={photo}
        alt={name}
        width={SIZES[size].match(/h-(\d+)/) ? Number(SIZES[size].match(/h-(\d+)/)![1]) : 44}
        className={`shrink-0 rounded-full object-cover ring-1 ring-line ${SIZES[size]} ${className}`}
        loading="lazy"
        // A photo row can point at a file that no longer exists; show the
        // initials instead of a broken image.
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-primary-deep ring-1 ring-primary/15 ${SIZES[size]} ${className}`}
    >
      {initials(name)}
    </div>
  );
}
