# Implementation plan #392

1. Minimize notification render and queue payloads, and fail closed on malformed legacy messages.
2. Protect legacy inbox reads and provide an explicit, preview-first cleanup command for existing stored data.
3. Verify both locales, events and channels, old queued messages and inbox rows, and cleanup behavior on an isolated database.
