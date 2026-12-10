import type { FormEventHandler, ReactNode } from 'react';

type SectionCardBaseProps = {
	children: ReactNode;
	/** Extra layout classes (`mt-8`, `scroll-mt-24`, `text-left`, …). */
	className?: string;
	id?: string;
	'aria-labelledby'?: string;
	'aria-label'?: string;
	/** `danger` — red border (delete-account). */
	tone?: 'default' | 'danger';
};

type SectionCardSectionProps = SectionCardBaseProps & {
	as?: 'section';
	onSubmit?: never;
	noValidate?: never;
	autoComplete?: never;
};

type SectionCardFormProps = SectionCardBaseProps & {
	as: 'form';
	onSubmit?: FormEventHandler<HTMLFormElement>;
	noValidate?: boolean;
	autoComplete?: string;
};

type SectionCardProps = SectionCardSectionProps | SectionCardFormProps;

/**
 * Full-width portal / public content section shell
 * (surface, radius, border, padding). Not for grid masseur cards or dialogs.
 * Tokens: `--section-card-*` in `globals.css`.
 */
export function SectionCard({
	children,
	className = '',
	id,
	'aria-labelledby': ariaLabelledBy,
	'aria-label': ariaLabel,
	tone = 'default',
	as = 'section',
	...rest
}: SectionCardProps) {
	const classes = [
		'section-card',
		tone === 'danger' ? 'section-card--danger' : '',
		className,
	]
		.filter(Boolean)
		.join(' ');

	if (as === 'form') {
		const formRest = rest as Pick<
			SectionCardFormProps,
			'onSubmit' | 'noValidate' | 'autoComplete'
		>;
		return (
			<form
				id={id}
				aria-labelledby={ariaLabelledBy}
				aria-label={ariaLabel}
				className={classes}
				onSubmit={formRest.onSubmit}
				noValidate={formRest.noValidate}
				autoComplete={formRest.autoComplete}
			>
				{children}
			</form>
		);
	}

	return (
		<section
			id={id}
			aria-labelledby={ariaLabelledBy}
			aria-label={ariaLabel}
			className={classes}
		>
			{children}
		</section>
	);
}
