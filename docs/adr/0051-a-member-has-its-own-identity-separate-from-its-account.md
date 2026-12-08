# ADR-0051: A Member has its own identity, separate from its Account

- Status: Accepted
- Date: 2026-12-07
- Amends: [ADR-0026](0026-member-team-profile-owned-by-the-tenant.md) (`member_profiles` keyed by `user_id`)
- Relates to: [ADR-0033](0033-substitutes-are-not-members.md) (Substitutes are not Members),
  [ADR-0003](0003-trust-based-attendance-editing.md) (anyone may set anyone's attendance),
  [ADR-0024](0024-platform-admin-act-as.md) (the single-use Admin handover link)

## Context

A Team wants to be set up before everyone has joined: the Roster filled in, attendance kept for people
who have not signed in yet. Until now every Member was an **Account** in a Team. `public.team_members.user_id`
is required, and every tenant table that belongs to a Member (`attendances`, `member_profiles`, team
photos, payment aliases, calendar links) uses the Account id as the Member's id.

## Decision

**A Member has its own id. Its link to an Account is optional and can change.**

- An Admin adds an **Accountless Member**. It is a full Member in every rule: Roster, Audience, the
  expected total, Bulk Attend, Money Pool. Its **Role** is always User. Any Member sets its attendance
  (ADR-0003). Only Admins add, edit or remove it.
- An Account becomes linked through a **Member Claim Link**: one-time, made by an Admin for one Member,
  at most one live link per Member, expiring. It works for a new or an existing Account, and is refused
  for an Account that already has a Member in the Team. The mechanism reuses the single-use handover
  link of ADR-0024.
- An Admin can **Unlink** any other Member, except the last Admin. An Admin cannot unlink themselves. The Member keeps all
  team data and becomes accountless with the Role User. The Account leaves the Team: its Calendar
  links for the Team are deleted and the Team stops being its Active Team.
- Tenant rows that belong to a Member reference the Member id, not the Account id. Rows that belong to
  the Account's access (Calendar links, sessions) keep the Account id.

## Considered options

**An Accountless Member as a kind of Substitute.** Rejected: ADR-0033 separated Substitutes from Members
because they are not on the Roster and are never expected to respond. An Accountless Member is both.

**A placeholder Account (no email) per Accountless Member.** Rejected: it keeps the Account id as the
Member id, but fills the Identity context with Accounts nobody can sign in to, and linking becomes an
Account merge instead of setting one column.

**Claim by matching email, or "I am X" on the team Invite Link.** Deferred. Email matching needs an
email on the Member and silently links whoever owns it. "I am X" lets anyone with the team link take
someone's history unless an Admin approves it. Both can be added on top of the Member Claim Link later.

**Unlink only Members that started accountless.** Rejected: a wrong link can happen to any Member, and
Admins want one correction for all of them.

## Consequences

- The Member-keyed columns of every tenant table get a twin that holds the new Member id (`team_members.id`), in two
  deploys: the first adds the twins, fills them and keeps each pair equal with a trigger (the app uses the twins only);
  the second drops the Account-id columns and the triggers. No row is lost or changed in the process.
  `team_members.legacy_account_id` keeps the old Account id of every existing Member, so old Bunq
  top-ups stay attributed. Only the migration writes it.
- Leaving a Team still removes the Member and its data (unchanged). Unlink is the only way a Member
  outlives its Account.
- Merging two Members (one joined by Invite Link, one added accountless) is not supported. The Admin
  removes the duplicate.
- Substitutes still never get an Account, and cannot become Members yet.
