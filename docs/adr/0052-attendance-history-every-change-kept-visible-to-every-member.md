# ADR-0052: Attendance History: every change kept, visible to every Member

- Status: Accepted
- Date: 2026-12-23
- Amends: [ADR-0003](0003-trust-based-attendance-editing.md) (trust-based attendance editing), [ADR-0029](0029-event-list-filters-partition-and-everything-follows-them.md) ("Set by someone else" is an on/off toggle, neither a group that splits all Events (§1) nor an isolate-first chip (§3); it combines with the other filters by AND)
- Relates to: [ADR-0024](0024-platform-admin-act-as.md) (Act-as), [ADR-0009](0009-attendance-model-roles-in-audience-deferred.md) (Event Attendance follows the current roster), [ADR-0050](0050-bulletin-board-markdown-posts-with-an-edit-audit.md) (edit audit on Posts)

## Context

Any Member may set any Member's Attendance (ADR-0003). The app stores only the latest answer, who set it
and when. Members ask "I said I was going, why am I on Can't?", and the only answer the app can give is
the last setter. ADR-0003 recorded the actor "so a permission layer and audit can be added later". This
is that later.

## Decision

**Every Attendance Change is kept, and every Member can see the Attendance History of every Member.**

- **A new tenant table holds one row per Attendance Change**: event, member, new state, who set it, when.
  The current-answer table stays as it is; the history is written next to it in the same transaction.
- **What counts as a change**: a write that changes the state or who set it. That covers the toggle,
  Bulk Attend and its Undo, an Admin's reset (recorded as Not Responded, by that Admin), and writes under
  Act-as. A Member taking over a teammate's answer without changing it is kept as a *confirmation*. A
  write that changes neither is not kept.
- **Act-as is named.** A change made under Act-as shows as "Platform Admin", the same openness as the
  Act-as Record.
- **Existing answers become the first entry.** The migration writes one row per existing answer from its
  current state, setter and time, so the history is never empty for an answer that exists.
- **Lifetime follows the Event.** Deleting an Event deletes its history. A Member who leaves drops out of
  the history as they drop out of Event Attendance (ADR-0009); changes they made to others stay, shown as
  "a teammate". Nothing else expires.
- **Read on request.** A separate endpoint returns one Member's history on one Event. Event detail does
  not carry it.

## Considered Options

- **Only the latest setter (today).** Cannot answer "what did I say before?".
- **History visible to Admins only.** Rejected: the question comes from the Member whose answer
  changed, and trust-based editing (ADR-0003) works because everyone can see who did what.
- **Record every write, also no-ops.** Rejected: re-tapping the same answer would fill the history with
  entries that say nothing.

## Consequences

- Every write path to attendances must also write the history; a path that forgets it leaves a gap
  nobody notices. The repository adapter is the one place that writes both.
- The table grows with every change and is only cleaned up when Events are deleted. For a team's size
  that stays small.
- Substitute answers have no history yet. That is a separate decision.
