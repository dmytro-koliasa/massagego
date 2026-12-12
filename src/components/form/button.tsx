import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Preloader } from "@/components/preloader";

export type ButtonSize = "xs" | "sm" | "md" | "lg";
export type ButtonVariant =
	| "primary"
	| "secondary"
	| "ghost"
	| "danger"
	| "dangerSolid";

type ButtonProps = {
	children: ReactNode;
	size?: ButtonSize;
	variant?: ButtonVariant;
	/** Stretch to parent width (auth / form submit rows). */
	fullWidth?: boolean;
	/**
	 * In-flight action: disables the control and shows the shared spinner in
	 * place of the label without changing button size (#332).
	 */
	loading?: boolean;
	/** Accessible name while `loading` (defaults to children when string). */
	loadingLabel?: string;
	className?: string;
	ref?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">;

const SIZE_CLASS: Record<ButtonSize, string> = {
	/** 28px — compact icon / chip actions */
	xs: "h-[var(--control-height-xs)] min-w-[var(--control-height-xs)] px-2 text-xs font-medium",
	/** 40px — removable labels / compact chrome (#326) */
	sm: "h-[var(--control-height-sm)] min-h-[var(--control-height-sm)] px-3 text-sm font-medium",
	/** 44px — default product chrome */
	md: "h-[var(--control-height)] px-4 text-sm font-medium",
	/** 48px — auth / legacy tall form submit */
	lg: "h-[var(--control-height-lg)] px-4 text-sm font-semibold tracking-[0.02em]",
};

const VARIANT_CLASS: Record<ButtonVariant, string> = {
	primary: "bg-accent text-accent-foreground hover:opacity-90",
	secondary:
		"border border-surface-border bg-background text-foreground hover:border-accent hover:text-accent",
	ghost: "text-muted hover:text-foreground",
	danger:
		"border border-red-600/50 text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40",
	dangerSolid: "bg-red-600 text-white hover:bg-red-700",
};

const SPINNER_CLASS: Record<ButtonSize, string> = {
	xs: "preloader-button h-3.5 w-3.5 border-2",
	sm: "preloader-button h-4 w-4 border-2",
	md: "preloader-button h-5 w-5 border-2",
	lg: "preloader-button h-5 w-5 border-2",
};

/**
 * Shared form / chrome button (#314).
 * Default size is 44px (`md`). Use `sm` (40px) for compact labels, `lg` (48px) for tall auth submits, `xs` (28px) for compact icon actions.
 *
 * Idle: children are direct flex items so caller `gap-*` (icon + label) works.
 * Loading: invisible clone keeps size; spinner overlays without reflow (#332).
 */
export function Button({
	children,
	size = "md",
	variant = "primary",
	fullWidth = false,
	loading = false,
	loadingLabel,
	type = "button",
	disabled,
	className = "",
	ref,
	...rest
}: ButtonProps) {
	const busy = Boolean(loading);
	const statusLabel =
		loadingLabel ??
		(typeof children === "string" || typeof children === "number"
			? String(children)
			: "Loading");

	return (
		<button
			ref={ref}
			type={type}
			disabled={disabled || busy}
			aria-busy={busy || undefined}
			className={[
				"relative box-border inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] transition disabled:cursor-not-allowed disabled:opacity-60",
				SIZE_CLASS[size],
				VARIANT_CLASS[variant],
				fullWidth ? "w-full" : "",
				className,
			]
				.filter(Boolean)
				.join(" ")}
			{...rest}
		>
			{busy ? (
				<>
					<span
						className="invisible inline-flex items-center justify-center gap-2"
						aria-hidden
					>
						{children}
					</span>
					<span className="pointer-events-none absolute inset-0 flex items-center justify-center">
						<Preloader className={SPINNER_CLASS[size]} label={statusLabel} />
					</span>
				</>
			) : (
				children
			)}
		</button>
	);
}
