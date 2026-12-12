import type { Ref, TextareaHTMLAttributes } from 'react';

type TextareaProps = {
	/** Stretch to parent width (most form rows). */
	fullWidth?: boolean;
	className?: string;
	ref?: Ref<HTMLTextAreaElement>;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'>;

/**
 * Shared multiline control (#314 family). Plain `<textarea>` with the same
 * border / focus chrome as profile description and travel-note fields.
 */
export function Textarea({
	fullWidth = false,
	disabled,
	className = '',
	ref,
	...rest
}: TextareaProps) {
	return (
		<textarea
			ref={ref}
			disabled={disabled}
			className={[
				'box-border rounded-[var(--radius-control)] border border-surface-border bg-background/70 px-4 py-3 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60',
				// `block` avoids the ~6px baseline gap under inline/inline-block textareas in labels.
				fullWidth ? 'block w-full' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		/>
	);
}
