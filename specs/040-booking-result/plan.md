# Plan #376

1. Persist an opaque group ID and original count atomically on newly created booking rows. Old rows remain ungrouped; retention removes the last group metadata with the last row.
2. Add owner-scoped, no-store result and paginated history endpoints; reuse session-detail authorization and disclosure rules.
3. Redirect confirmed bookings to a durable result page, preserve uncertain-result handling, and add history to the client dashboard.
4. Verify migration, authorization, retention, cancellation, localization, accessibility and browser navigation on an isolated database and in a browser.
