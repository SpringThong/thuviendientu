# Security Spec for AIResponse

## Data Invariants
- `playbook_entries` must have valid structure.
- Anyone signed in can read `playbook_entries`.
- Anyone signed in can create a `playbook_entry` if it matches their UID.
- Anyone signed in can update the `rating` or `answer` of any entry, but let's restrict `answer` updates to either the creator or let's allow any signed in user to edit (like a wiki).
- Let's constrain updates: Any signed in user can increment/decrement `rating` securely. Any signed in user can edit `answer` to improve it.
- `createdBy` and `createdAt` must be immutable.
- `updatedAt` must be updated to `request.time`.

## Dirty Dozen Payloads
1. Null context.
2. Long question (DoS).
3. Spoofed ID/createdBy.
4. Bad types...

