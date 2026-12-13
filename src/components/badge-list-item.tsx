import type { ReactNode } from "react";

const variants = {
  gradient: "border-transparent bg-gradient-to-br from-[color-mix(in_srgb,var(--accent)_72%,white)] to-[color-mix(in_srgb,var(--accent)_78%,black)] px-3.5 py-1.5 text-sm font-semibold text-white dark:from-[color-mix(in_srgb,var(--accent)_60%,#2a1840)] dark:to-[color-mix(in_srgb,var(--accent)_36%,#0c0814)] dark:text-white/95",
  outline: "border-accent px-3 py-1 text-sm text-foreground",
};

export function BadgeListItem({
  children,
  variant = "gradient",
  className = "",
}: {
  children: ReactNode;
  variant?: keyof typeof variants;
  className?: string;
}) {
  return (
    <li className={`rounded-full border ${variants[variant]} ${className}`.trim()}>
      {children}
    </li>
  );
}
