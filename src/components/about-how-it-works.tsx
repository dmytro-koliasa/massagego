import { Fragment } from "react";

type Step = {
	title: string;
	body: string;
};

type AboutHowItWorksProps = {
	heading: string;
	steps: readonly [Step, Step, Step];
};

function StepIcon({ index }: { index: 0 | 1 | 2 }) {
	const common = {
		viewBox: "0 0 64 64",
		className: "h-14 w-14 text-accent",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 2.5,
		strokeLinecap: "round" as const,
		strokeLinejoin: "round" as const,
		"aria-hidden": true as const,
	};

	if (index === 0) {
		return (
			<svg {...common}>
				<circle cx="32" cy="22" r="8" />
				<path d="M16 50c2.5-10 11-14 16-14s13.5 4 16 14" />
				<path d="M44 18h10M49 13v10" />
			</svg>
		);
	}

	if (index === 1) {
		return (
			<svg {...common}>
				<rect x="12" y="16" width="40" height="36" rx="6" />
				<path d="M12 28h40M24 12v8M40 12v8" />
				<path d="M24 38h6M34 38h6M24 46h16" />
			</svg>
		);
	}

	return (
		<svg {...common}>
			<circle cx="32" cy="32" r="20" />
			<path d="M22 33l7 7 13-14" />
		</svg>
	);
}

function ArrowAcross() {
	return (
		<svg
			viewBox="0 0 48 24"
			className="h-6 w-10 shrink-0 text-muted"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
		>
			<path d="M4 12h34" />
			<path d="M30 5l12 7-12 7" />
		</svg>
	);
}

function ArrowDown() {
	return (
		<svg
			viewBox="0 0 24 40"
			className="mx-auto h-8 w-5 text-muted"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
		>
			<path d="M12 4v26" />
			<path d="M5 22l7 10 7-10" />
		</svg>
	);
}

export function AboutHowItWorks({ heading, steps }: AboutHowItWorksProps) {
	return (
		<section className="mt-12" aria-labelledby="about-how-heading">
			<h2
				id="about-how-heading"
				className="text-center text-[22px] font-semibold text-foreground"
			>
				{heading}
			</h2>
			<ol className="mt-6 flex list-none flex-col gap-2 p-0 md:flex-row md:items-stretch md:gap-3">
				{steps.map((step, index) => (
					<Fragment key={step.title}>
						{index > 0 ? (
							<>
								<li className="flex justify-center md:hidden" aria-hidden>
									<ArrowDown />
								</li>
								<li
									className="hidden shrink-0 items-center md:flex"
									aria-hidden
								>
									<ArrowAcross />
								</li>
							</>
						) : null}
						<li className="flex min-w-0 flex-1">
							<div className="flex h-full w-full flex-col items-center rounded-2xl border border-surface-border bg-surface/40 px-4 py-5 text-center">
								<span className="sr-only">
									{index + 1}.{" "}
								</span>
								<StepIcon index={index as 0 | 1 | 2} />
								<p className="mt-3 text-lg font-semibold text-foreground">
									{step.title}
								</p>
								<p className="mt-1 text-lg leading-relaxed text-muted">
									{step.body}
								</p>
							</div>
						</li>
					</Fragment>
				))}
			</ol>
		</section>
	);
}
