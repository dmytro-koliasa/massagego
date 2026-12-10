import type { ReactNode } from 'react';

type FieldLabelSize = 'sm' | 'md';

const FIELD_LABEL_BASE = 'mb-1.5 block text-muted';

const FIELD_LABEL_SIZE: Record<FieldLabelSize, string> = {
	/** 14px / semibold — default product field captions. */
	sm: 'text-sm font-semibold',
	/** 16px / bold — emphasized captions (client profile). */
	md: 'text-base font-bold',
};

type FieldLabelProps = {
	children: ReactNode;
	/** Accent asterisk after the label text. */
	required?: boolean;
	/**
	 * `span` — inside a wrapping `<label>` (default).
	 * `label` — sibling of the control (`htmlFor` required for a11y).
	 * `legend` / `p` — fieldset heading or non-label caption.
	 */
	as?: 'span' | 'label' | 'legend' | 'p';
	htmlFor?: string;
	/** `sm` 14px semibold (default); `md` 16px bold. */
	size?: FieldLabelSize;
	className?: string;
};

/**
 * Shared form field caption above Input / Select / Phone / City (#314).
 * Bold by default so labels stay readable next to muted supporting hints.
 */
export function FieldLabel({
	children,
	required = false,
	as = 'span',
	htmlFor,
	size = 'sm',
	className = '',
}: FieldLabelProps) {
	const classes = [FIELD_LABEL_BASE, FIELD_LABEL_SIZE[size], className]
		.filter(Boolean)
		.join(' ');
	const content = (
		<>
			{children}
			{required ? (
				<span className='text-accent' aria-hidden>
					{' '}
					*
				</span>
			) : null}
		</>
	);

	if (as === 'label') {
		return (
			<label htmlFor={htmlFor} className={classes}>
				{content}
			</label>
		);
	}
	if (as === 'legend') {
		return <legend className={classes}>{content}</legend>;
	}
	if (as === 'p') {
		return <p className={classes}>{content}</p>;
	}
	return <span className={classes}>{content}</span>;
}
