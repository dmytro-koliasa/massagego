# Notification privacy cleanup (#392)

The application hides legacy inbox text and removes sensitive fields from delivery output before the cleanup runs. The cleanup updates stored inbox and outbox records without changing the schema.

1. Ensure all old application and notification workers have stopped and the privacy-safe version is active. Wait for any older in-flight delivery to finish. Previously delivered messages cannot be recalled.
2. Set DATABASE_URL explicitly for the target database. Do not print it or message contents.
3. Preview candidate counts: `node scripts/cleanup-notification-privacy.mjs`.
4. With explicit authorization for the target environment, run `node scripts/cleanup-notification-privacy.mjs --apply`.
5. Preview again and check delivery and inbox behavior on synthetic data. Outbox counts include already sanitized rows because all delivery records are candidates; legacy inbox count should be zero after successful cleanup.

The command performs an atomic transaction and rolls back on error. It preserves delivery status and read state except that malformed pending, processing and failed outbox messages are marked dead. It does not affect externally delivered copies, backups, or notification types unrelated to booking. Never apply it to production without separate owner approval.
