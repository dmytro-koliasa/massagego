# Plan #398

1. Inspect actual schema, file storage, constraints, deletion/retention rules and local tools without accessing real user data.
2. Design a reproducible synthetic-only isolated database and file backup/restore drill, with authenticated encryption and a separate simulated deletion journal.
3. Restore to a distinct isolated target, verify links, booking exclusion constraints, file checksums, deletion replay and held materials; suppress external delivery.
4. Record measured timing, simulated data loss, limitations and next drill; securely remove synthetic copies, key and temporary environment.
5. Document proposed production backup and recovery controls as unverified until #173; keep #398 open pending real infrastructure and deletion journal verification.
