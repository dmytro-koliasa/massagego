---
issue: 398
grilled: true
---

# Backup and isolated restore drill

## Goal

Document and test restoration of a synthetic MassageGo database and files into an isolated environment without touching a working database, sending real notifications, or executing external actions. Production hosting and backup guarantees remain unverified until #173 is decided.

## Initial requirements

- Cover database relationships, booking constraints, file availability and deletion/retention reconciliation.
- Record the actual test date, responsible person, recovery time, data loss, results and next test without storing secrets or copies in GitHub.
- Agree on backup contents, retention, access, recovery objectives and testing cadence with the owner before implementation.
- Keep app encryption keys separate from database backups and account for MFA and private files.
- The recovery set includes the database and all uploaded files. Encryption keys and other secrets are kept separately in protected storage; verify their availability during recovery.
- Initial recovery-point objective: lose at most 24 hours of data. Treat this as unverified until the selected host and real backup schedule are tested.
- Initial recovery-time objective: restore service within four hours after an incident is detected. Measure the isolated drill and verify the objective again on the chosen host.
- Measure recovery through readiness to admit users, including database and file restore, integrity and booking-constraint checks, deletion replay and the decision on restored notifications; do not equate database import time with full recovery time.
- Proposed retention: 14 daily backup copies, subject to confirming deletion/retention requirements and the selected host's capabilities.
- Conduct an isolated recovery drill every three months and after significant storage changes, recording outcome and elapsed time.
- Record backup or validation failures, retry safely, monitor the age of the last successful copy, and alert the owner through a channel selected with the infrastructure. Do not claim alerting is active until verified.
- Never return a restored copy to users until deletions after the backup point have been replayed and verified. If a reliable deletion record or verification is missing, block go-live and escalate to the owner.
- Encrypt backups and store them separately from the running server, with access limited to the owner and designated responsible operator. Select storage and approve any cost separately.
- The project owner is initially responsible for backups, alerts and recovery; delegation to an administrator is a separate decision.
- Mark a database-and-files recovery set usable only after verifying that the referenced files needed for recovery are available. A mismatch is a failed backup and requires an owner alert.
- Keep notification delivery disabled after restoration until the owner reviews the restored queue and approves treatment of messages; never automatically send stale or previously sent messages.
- Perform the first drill exclusively with synthetic database records and synthetic files in a separate local container; do not copy real personal data or send real notifications.
- Maintain a protected, minimal deletion journal independent of the primary database and its backups. Select and implement its real storage after the infrastructure decision; without a verified journal, restored service must not go live.
- If the last verified recovery set is older than 24 hours, mark the RPO breached and alert the owner. Using such a set in an incident requires a separate owner decision acknowledging the potential loss.
- Exercise encryption and decryption of the synthetic backup set with a temporary test key; never use production keys. Remove the synthetic copies and test key after the drill.
- Include a synthetic deletion after backup creation in an independent test journal; after restoring, replay it and verify both the record and its file are removed. This does not establish a production deletion journal.
- Replayed deletions must respect open complaints and other active holds: erase or anonymize permitted data while retaining protected material only for authorized administrators until the hold is released.
- Keep #398 open after a successful local drill. Verify real backups, the independent deletion journal, alerting and recovery on the selected production infrastructure before real users and before completing the issue.
