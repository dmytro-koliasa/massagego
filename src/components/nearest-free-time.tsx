/** Same plaque the catalog card uses: accent when a slot exists, red when not. */
export function NearestFreeTime({
  hasFreeTime,
  label,
}: {
  hasFreeTime: boolean;
  label: string;
}) {
  return (
    <p
      className={
        hasFreeTime
          ? "text-sm font-medium text-[color:var(--accent)]"
          : "text-sm font-medium text-red-700 dark:text-red-400"
      }
    >
      {label}
    </p>
  );
}
