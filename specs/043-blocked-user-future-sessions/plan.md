# Plan #396

1. Prepare the approved follow-up schema and generated migration; integrate its retention with booking cleanup.
2. Implement atomic blocking, future-session cancellation, availability, neutral notification and durable follow-up handling, using existing transaction locks and delivery safeguards.
3. Add protected admin preview and follow-up interfaces, including contact outcomes and delivery problems, in both locales.
4. Cover both roles, race conditions, no external channel, walk-ins, retention and notification uncertainty with meaningful tests. Run local checks and review the result.
5. Follow the agreed delivery workflow after the implementation is verified.
