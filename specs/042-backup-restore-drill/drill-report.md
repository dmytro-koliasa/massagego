# Synthetic recovery drill, 16 December 2026

- Responsible: project owner; local execution and checks performed by the assistant.
- Snapshot: 22:21:26 Kyiv time. Checks finished at 22:21:35 Kyiv time.
- Result: passed using only synthetic records and files in a network-isolated local PostgreSQL container. Temporary resources and the separate test key were removed by the drill.
- Simulated recovery from incident to completed automated checks: 6.114 seconds. This excludes real incident detection, production infrastructure setup and the owner's notification decision, so the four-hour production objective remains unverified.
- Snapshot age at simulated incident: 3.396 seconds. One deliberately created post-snapshot synthetic record was lost; the 24-hour production objective remains unverified.
- Verified: encrypted archive and separate test key; rejection of tampering and a missing restored file; file checksums and references; migration history; restored booking overlap constraints; actual account deletion replayed from the test journal; retention of open complaint evidence and hiding the held note from the masseur; unauthenticated admin access denied; external delivery blocked.
- Next drill: by 16 March 2027, and after any significant storage change. Repeat on the selected production infrastructure using an appropriately isolated procedure before relying on it.

Real backup storage, monitoring and alerts, the independent production deletion journal, and end-to-end production recovery remain to be implemented and verified. The service must not return to users after a restore without verified deletion replay and the owner's notification decision.
