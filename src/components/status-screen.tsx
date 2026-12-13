import { mainContentProps } from "@/lib/main-content";

/** Centered message used by the 404 and error pages (#226). */
export const statusPrimaryClass =
  "inline-flex h-11 items-center justify-center rounded-lg bg-accent px-5 text-sm font-medium text-accent-foreground transition hover:opacity-90";
export const statusSecondaryClass =
  "inline-flex h-11 items-center justify-center rounded-lg border border-surface-border px-5 text-sm font-medium text-foreground transition hover:border-accent";

export function StatusScreen({
  eyebrow,
  title,
  message,
  children,
}: {
  eyebrow?: string;
  title: string;
  message: string;
  children: React.ReactNode;
}) {
  return (
    <main {...mainContentProps} className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-[15px] py-16 text-center">
      {eyebrow ? (
        <p className="mb-3 font-display text-[74px] leading-none font-semibold text-muted md:text-[106px]">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="font-display text-3xl tracking-[-0.03em] text-foreground">
        {title}
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-muted">{message}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {children}
      </div>
    </main>
  );
}
