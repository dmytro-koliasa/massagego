# Plan #374

1. Add optional unique delivery keys without rewriting legacy rows; apply migration only to isolated test DB after owner agrees to non-interactive generation.
2. Atomically persist booking and cancellation notifications; enqueue both channels and consult current preferences at delivery.
3. Select due reminders fairly, persist reminders atomically, and suppress stale or unauthorized deliveries.
4. Test duplicate prevention, retries, failures, slow providers, rollback, cancellation races, blocked/deleted recipients and legacy data.
5. Complete review, tests and delivery workflow; production migration requires separate approval.
