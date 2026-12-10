"use client";

import { SegmentedControl } from "@/components/segmented-control";

export function CompactLangTabs({
	ariaLabel,
	value,
	onChange,
	enLabel,
	ukLabel,
}: {
	ariaLabel: string;
	value: "en" | "uk";
	onChange: (value: "en" | "uk") => void;
	enLabel: string;
	ukLabel: string;
}) {
	return (
		<SegmentedControl
			size='compact'
			ariaLabel={ariaLabel}
			value={value}
			onChange={onChange}
			options={[
				{ value: "uk", label: ukLabel },
				{ value: "en", label: enLabel },
			]}
		/>
	);
}
