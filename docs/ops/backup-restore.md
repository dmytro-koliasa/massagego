# Backup and recovery requirements

Issue #398 remains open until the production infrastructure and recovery process have been implemented and verified. The synthetic drill described below is not a production backup solution.

## Production controls to implement

- Back up the database and every uploaded file as a recoverable set. Check that referenced files are present; reject incomplete sets. Encrypt the copies and keep them off the application server, with access limited to the owner and designated operator. Keep application encryption keys and secrets separately in protected storage, and verify their availability during recovery.
- Retain 14 daily copies, subject to the final storage and retention decisions. The initial recovery-point objective is at most 24 hours of lost data. Monitor the age of the last verified set, record and retry failures safely, and alert the owner on failure or when the objective is breached. The alert channel and storage depend on the infrastructure decision in #173.
- The owner is initially responsible for backups, monitoring and recovery. Exercise recovery every three months and after significant storage changes, and record the results and next test date.
- Maintain a protected, minimal deletion journal independently of the primary database and its backups. Its production storage and implementation remain outstanding. Replay and verify deletions since the chosen backup, respecting open complaints and other active holds. Keep the restored service offline if the journal or verification is unavailable.
- Disable notification delivery during recovery. The owner must review the restored queue and decide how to handle it before delivery resumes; do not automatically send stale or previously delivered messages.
- The initial recovery-time objective is four hours from incident detection until users can safely return, including restoration, checks, deletion replay and the owner's notification decision. A database import alone does not satisfy this objective. Both objectives remain unverified until exercised on the selected production infrastructure.

## Synthetic local drill

From the repository root, run `node scripts/synthetic-restore-drill.mjs`. It requires a local Docker daemon, a previously cached `postgres:16-alpine` image and the project's installed dependencies. It refuses a remote Docker context and does not pull an image. It creates a network-isolated container, fresh synthetic databases and files, and a short-lived loopback database tunnel. The child application process is restricted to that tunnel and receives no production credentials.

The drill applies the project migrations, encrypts a synthetic database and file set using a temporary test key stored separately, checks corruption and missing-file detection, restores the set, verifies migrations and booking constraints, and exercises the actual account-deletion path against synthetic records. A separate synthetic journal models a post-snapshot deletion and the test checks the retained complaint evidence. The test also confirms that held notes are hidden from the masseur and that an unauthenticated admin request is rejected. All temporary test resources and the key are removed afterwards.

This test journal is not a production deletion journal. The archive format and temporary key handling are for this synthetic exercise only. The reported recovery time starts at a simulated incident and excludes real detection, production infrastructure and the owner's decisions; it cannot establish the production recovery-time objective. The drill deliberately demonstrates the loss of a synthetic record created after the snapshot; it does not establish the production recovery-point objective.
