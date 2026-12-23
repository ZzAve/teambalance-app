# TeamBalance — Domain Context

The shared language of TeamBalance. When code, issues, tests, or proposals name a
domain concept, use the term **exactly as defined here**. Don't drift to synonyms.
This file is grown lazily — terms are added as they get resolved (e.g. during
`/grill-with-docs`). Decisions live in `docs/adr/`.

## What TeamBalance is

A team-management app for sports clubs solving two jobs no single tool covers well:
**event attendance tracking** and a **shared money pool**. Started as a hobby tool for
two volleyball teams at Tovo Utrecht; being rebuilt to grow toward any-sport,
any-team, self-service (see [ADR-0001](docs/adr/0001-product-ambition-hobby-tool-built-to-grow.md)).

## Glossary

### Teams & people

- **Team** — A group of people who play together and share events and a money pool.
  Private/invite-only. The unit of tenancy (one tenant schema per team).
- **Active Team** — The one Team a request is scoped to. **Explicitly selected, never
  inferred**: carried on the session, chosen by the member (or by opening a team-scoped
  link), and remembered as their default between logins. A Member of several Teams has
  exactly one Active Team at a time; authorization for it comes either from their real
  membership or, for a **Platform Admin**, from **Act-as**
  ([ADR-0023](docs/adr/0023-active-team-explicit-tenant-resolution.md)).
  _Avoid_: current team, selected tenant, team context.
- **Member** — A person belonging to a Team. Has exactly one **Role** and at most one
  **Position**. Linked to at most one **Account**; one Account can be linked to Members of
  several Teams, at most one per Team.
- **Accountless Member** — A Member with no linked **Account**, added by an Admin so a Team can
  be set up before everyone has joined, or left behind when an Admin unlinks a Member's Account
  (any Member's, to correct a wrong link; the Member keeps its history, the Account loses the Team).
  An Account that already has a Member in the Team cannot be linked to a second one there. A full Member in every rule (Roster, Audience, Attendance,
  Money Pool); only what needs a login is missing. Any Member may set their Attendance; only Admins
  add, edit or remove them. Their **Role** is always **User** until an Account is linked.
  A state of a Member, not a separate kind of person — contrast **Substitute**, who never gets an Account.
  _Avoid_: placeholder, ghost member, dummy member.
- **Roster** — A Team's current **Members**. Unqualified "roster" always means this; an Event's fill
  picture is the **Event Roster**. _Avoid_: squad, member list.
- **Role** — A Member's permission tier within a Team: **Admin** or **User**. Every
  member has exactly one. _Avoid_: permission level, access level — and don't confuse it
  with **Position** (the DB column `role` holds this).
- **Position** — A team-defined playing position (e.g. Setter, Libero, Outside Hitter,
  Trainer). Sport-agnostic and configurable per team; drives the position-based attendee
  summary. A member has **at most one**; a member without one appears as **Unassigned**.
  Positions are managed per team by an Admin ([ADR-0013](docs/adr/0013-member-profile-position-role-management.md),
  amending [ADR-0009](docs/adr/0009-attendance-model-roles-in-audience-deferred.md)).
  _Avoid_: role, team_role.
- **Unassigned** — The bucket in the attendance summary for Members with no **Position**.
- **Shirt Number** — The number a Member or **Substitute** plays under in a Team: a whole number of
  up to three digits, where 7 and 07 are the same number. Optional and at most one. No two current
  Members of a Team share one, nor do two Substitutes; a Substitute may share a Member's.
  _Avoid_: jersey number, rugnummer, player number.
- **Personal Photo** — A person's own picture, independent of any Team. Never shown in a Team
  directly; it is the source a **Team Photo** can be copied from.
  _Avoid_: avatar, profile picture.
- **Team Photo** — The picture a Member is shown with inside one Team. Optional; either a copy of
  their **Personal Photo** taken at a moment in time, or a separate picture for that Team. A Member
  without one is shown by their initials, never by their Personal Photo. Leaving the Team discards it.
  _Avoid_: avatar, profile picture.
- **Substitute** — A person outside the Team whom the Team keeps on a reusable list and can call in
  for a specific Event. Not a **Member**: not on the **Roster**, no **Role**, no account, and never
  expected to respond. Appears on an Event only once someone adds them, and from then on carries an
  **Attendance State** like anyone else, so "asked" (Maybe) is distinguishable from "confirmed" (Attending);
  the UI says `Maybe`, and explains that it means asked.
  Has at most one **Position** and at most one **Shirt Number**. Any Member may add one to an Event; the list itself is kept by Admins.
  Taking a Substitute off the list removes them from every Event, past ones included, the same as a
  departed Member.
  _Avoid_: guest, reserve, invaller, substitute member.
- **Admin** — A Member whose **Role** is Admin: CRUD events, manage members, manage
  positions, promote/demote other members, configure integrations. Contrast with a plain
  **User**.
- **User** — A Member with baseline permissions: view events, manage attendance, view
  the money pool, top up. Means the **Role** only; the login identity is an **Account**.

### Events & attendance — *the heart of the app* ([ADR-0002](docs/adr/0002-attendance-is-the-core-pillar.md))

- **Event** — A scheduled team occurrence (training, match, social, misc). Generic
  model with a configurable **Event Type** — not separate Training/Match classes.
- **Event Type** — A configurable category of event. Drives icon/badge and filtering.
- **Reference** — A labeled, outbound URL an admin curates on an Event, pointing to a
  related external resource such as the Nevobo match page or the digital match form (DWF).
  Plural per event. Distinct from the Event's own shareable link (the deep link you send
  teammates) and from Magic/Invite Links. Surfaced to users as "Links" under an
  "Additional info" grouping. _Avoid_: Event Link, Attachment, Bookmark.
- **Audience** — The set of Members expected to respond to an Event. Defaults to the
  whole Team; an admin may select a subset (e.g. referee duty). Non-audience members
  can see the event but aren't prompted. Powers the "Mine" filter. **Deferred in v1**:
  every event targets the whole team, so the summary denominator is the full roster
  ([ADR-0009](docs/adr/0009-attendance-model-roles-in-audience-deferred.md)).
- **Recurring Event** — A batch of concrete Events sharing a `recurring_group`, generated
  up front from a weekly/bi-weekly + weekday + date-range rule (the rule itself is **not**
  stored — series identity is group membership). Each occurrence is an ordinary,
  independently-editable Event; edits/deletes carry a *this / this-and-following / all*
  scope, and partial edits **split** the series into independent groups
  ([ADR-0014](docs/adr/0014-recurring-events-materialized-batch-split-season.md)).
- **Season** — A per-team date window (`season_start`–`season_end`) an admin configures.
  When set, Event writes with a start outside the window are rejected (unchanged starts
  grandfathered); narrowing the window only warns about existing events. Supplies default
  dates to recurring creation ([ADR-0014](docs/adr/0014-recurring-events-materialized-batch-split-season.md)).
- **Season Policy** — The rule for *which* Event starts must fall inside the **Season** and
  *when* it is enforced: a single create checks its new start; a recurring batch checks every
  generated start and is rejected whole on the first offender (nothing is written); a scoped
  edit checks only the occurrences whose start actually *moves*, **grandfathering** unchanged
  starts — so a title-only *all* edit is never rejected and an occurrence already outside a
  narrowed window stays editable. An unconfigured Season permits everything
  ([ADR-0014](docs/adr/0014-recurring-events-materialized-batch-split-season.md)).
- **Attendance** — A Member's response to an Event. One of four **Attendance States**.
- **Attendance State** — `Attending` (green), `Maybe` (gold), `Absent` (red),
  `Not Responded` (default, no response yet). The semantic colors are fixed brand
  identity. These are the payload and code names; the UI says the same four states in the
  member's own words — `Going` / `Maybe` / `Can't` / `Not responded` on controls, filters, rows
  and chips (the hero included, [ADR-0041](docs/adr/0041-hero-offers-all-three-answers-in-the-control-words.md)),
  and `You're in` / `You said maybe` / `You're out` / `Respond` on the card's answer pill.
  A **Substitute**'s states are said in the same words. Prose uses the same root: a member has
  *responded* or *not responded*, never *replied*.
  _Avoid_: I'm in, Can't go, Can't make it, Awaiting, Asked, and a bare "out" as a label.
- **Event Attendance** — The resolved attendance picture of a single Event: every current
  Member paired with their **Attendance State** for that Event (their response, or
  **Not Responded** when they haven't answered). Derived from the *current* roster, so a
  Member who joins after the Event appears as Not Responded and a departed Member drops out,
  even if they once responded (per [ADR-0009](docs/adr/0009-attendance-model-roles-in-audience-deferred.md)).
  The summary counts, the roster, and the attending-**Position** breakdown are all views of
  this one picture. **Substitutes** added to the Event are part of it too, but never count toward
  the expected total and are never Not Responded. _Avoid_: attendance list, attendance snapshot.
- **Attendance Change** — A write that changes a Member's **Attendance** on an Event — its
  **Attendance State**, or who set it: the new state, who set it and when. Every such write counts — the
  toggle, **Bulk Attend** and its Undo, an Admin's reset, and a **Platform Admin** under **Act-as**. A
  Member taking over the state a teammate set is a *confirmation*; a write that changes neither is not
  an Attendance Change.
- **Attendance History** — The **Attendance Changes** of one Member on one Event, newest first. Shown
  in the UI as "History" / "Geschiedenis". Contrast **Event Attendance**, which is only the current
  picture. _Avoid_: audit log, log, timeline.
- **Season Overview** — The current **Attendance State** of every Member on every Event in the
  **Season**: many **Event Attendances** side by side, not how answers changed over time.
  _Avoid_: history, record, attendance history.
- **Event Roster** — Whether an Event has *enough* of the right people, as opposed to who answered
  what (**Event Attendance**). Computed server-side into one **Roster State** so the arithmetic has a
  single tested home. Distinct from a Team's **Roster** — this one is about a single Event's fill.
  An attending **Substitute** fills a spot exactly like an attending Member.
  _Avoid_: lineup (that is one Roster State), readiness, roster status.
- **Roster State** — The Event Roster's verdict, one of seven: `CRITICAL` (a targeted **Position** has
  nobody), `SPOTS_OPEN` (a targeted Position is short but not empty), `LINEUP_SET` (every targeted
  Position covered), `HEADCOUNT_SHORT` / `HEADCOUNT_FULL` (no Position targets, judged against a
  headcount), `TALLY_ONLY` (tracking on, nothing to fall short of) and `OFF` (not tracked — a social).
  Position targets always win over a headcount. `TALLY_ONLY` and `OFF` are deliberately **not**
  verdicts: presenting either as one would invent a judgement the team never asked for.
- **Turnout** — The member-facing banding of **Roster State** into four legible bands —
  `Missing a position`, `Spots open`, `Covered`, `No target set` — answering "where am I most needed?".
  A total partition: every Event sits in exactly one band, which is what lets the events filter offer
  it as a dimension ([ADR-0029](docs/adr/0029-event-list-filters-partition-and-everything-follows-them.md)).
  _Avoid_: roster issue, readiness, needs attention.
- **Calendar link** — A member's personal, unauthenticated **webcal** subscription URL for one Team's
  Events: `…/api/calendar/{slug}/{token}.ics`, which a phone's calendar app polls hourly so the team's
  schedule sits beside the rest of their week. Belongs to one (user, Team) membership and lives in the
  **Tenant schema**. Created explicitly with an optional label, at most **three per Member per Team**
  (expired ones counted), expires after **one year** with no renewal, and can be **edited** (label and
  options, never the token or the expiry) or **deleted** — your own only, with no admin view and no
  admin control, because it is a personal credential rather than team data. The token is the whole credential: it is stored hashed for lookup and
  encrypted for re-display (the ADR-0025 pattern), and the feed re-checks membership on every fetch, so
  leaving the Team stops it. Carries only the subscriber's own **Attendance State** as a `✓`/`?`/`✗`
  prefix — never a roster, attendees or teammate names. Each link has options: which of the
  subscriber's own answers its feed includes (the feed is filtered by that answer, unanswered counting
  as not responded), which **Event Types** it includes (every type, new ones included, unless the link
  lists some; archived types are never filtered out), whether titles wear the prefix, and an optional
  suffix on the calendar's name; the create form offers them as the **Me** and **Partner** presets
  ([ADR-0040](docs/adr/0040-calendar-link-personalisation.md)). Blocked under **Act-as**
  ([ADR-0039](docs/adr/0039-calendar-links-webcal-feed.md)). _Avoid_: calendar feed (that is what the
  link *serves*), iCal link, calendar subscription, calendar token. Distinct from a **Reference** (an
  admin's outbound link *on* an Event) and from **Magic/Invite Links**.
- **Refresh Cadence** — How often a **Calendar link**'s feed asks a calendar app to come back, banded by
  how far off the soonest *future* **Event** is: `Relaxed` (12h) when nothing is within three days or
  there is nothing at all, `Closing` (6h) inside three days, `Near` (3h) inside 36 hours, `Imminent`
  (1h) inside 12 hours. Boundaries belong to the calmer band, and past Events never tighten it.
  Advisory — a client honours it as a hint at best
  ([ADR-0039](docs/adr/0039-calendar-links-webcal-feed.md)). _Avoid_: polling interval, TTL,
  refresh rate, sync frequency.
- **Attendance Toggle** — The core daily interaction: a Member sets their state on an
  event. Editable by others today (trust-based) — see
  [ADR-0003](docs/adr/0003-trust-based-attendance-editing.md).
- **Bulk Attend** — The one-action shortcut where a Member sets their **Attendance State**
  to **Attending** for every Event they're currently at **Not Responded** on. It is
  deliberately narrow: **Attending-only** (never Maybe/Absent), **non-destructive** (only
  ever *creates* response rows for blanks — it never overwrites an existing response, so it's
  safe to re-tap as new events appear), **future-only** (past events are skipped), and scoped
  **per Event Type**: one button per type that currently has blanks, each naming its own scope
  ("Attend 12 trainings", "Attend 3 matches"), so no filtering is needed to make a legible tap
  ([ADR-0021](docs/adr/0021-bulk-attend-one-button-per-event-type.md) amends the original
  "currently shown" scoping; the **Event Type** filter still narrows what is on screen, and so
  what the buttons cover).
  Self-in-practice (no UI to Bulk Attend for others, though the endpoint stays trust-based per
  [ADR-0003](docs/adr/0003-trust-based-attendance-editing.md)) and **reversible** (an Undo
  deletes exactly the rows it just created). Surfaced as **"Attend N <type>"** buttons that
  disappear when nothing is left to fill. Contrast with the per-event **Attendance Toggle**.
  _Avoid_: Accept All, Attend All (overclaims — it's all *shown, unanswered, future*), Bulk RSVP.

### Bulletin board ([ADR-0050](docs/adr/0050-bulletin-board-markdown-posts-with-an-edit-audit.md))

- **Bulletin Board** — The Team's notices: messages an **Admin** posts for all **Members**, such as a
  rotation for taking the balls home or a clubhouse closing time. Shown at the top of the Team page.
  _Avoid_: news feed, announcements, chat (Members cannot reply).
- **Post** — One message on the Bulletin Board, written in Markdown by an Admin. Records its author and
  every **Edit** (who and when, not the old text). _Avoid_: notice, message, announcement.

### Money pool

- **Money Pool** — A team's shared pot of money, backed by a real bank account (Bunq).
  Built on trust, not individual debt tracking. **Optional per team**: an Admin switches it
  on or off; it is on by default. Switched off, the Team has no Money tab. Switched on but
  without a **Bunq Connection**, Members see a preview of the feature and Admins see the
  way to connect ([ADR-0007](docs/adr/0007-money-pool-v1-scope.md), [ADR-0042](docs/adr/0042-money-pool-bunq-oauth-connection-held-in-memory.md)).
- **Bunq Connection** — The access an Admin grants the Team to one of their Bunq accounts,
  by signing in to Bunq and approving it. The Money Pool shows that one account. Bunq
  remains the record of every payment; the app keeps none of them, only a **Receipt** per expense.
  An **Out-of-pocket Expense** is not a Bunq payment and is the one thing the app records itself.
  _Avoid_: Bunq integration, Bunq config, API key.
- **Receipt** — A picture of what an expense (an outgoing payment) was spent on. Any Member adds,
  replaces or removes it; every Member can see it. One per expense, stored under Bunq's payment id
  ([ADR-0044](docs/adr/0044-receipts-on-expenses-stored-by-bunq-payment-id.md)).
  _Avoid_: Attachment, invoice, proof.
- **Out-of-pocket Expense** — Something a Member paid for the Team with their own money. The Member
  (or an Admin for them) records the amount, the date and what it was for, and is asked for a
  **Receipt**. It counts as an expense of the pool and as that Member's contribution of the same
  amount, so the balance does not change and nobody has to be paid back. Stored by the app, not by Bunq,
  and usable without a **Bunq Connection**: the Money Pool then shows these expenses alone, without a
  balance. The amount is read from the photo of the Receipt as a suggestion
  ([ADR-0048](docs/adr/0048-out-of-pocket-expenses-stored-by-the-app.md),
  [ADR-0049](docs/adr/0049-receipt-total-read-in-the-browser.md)).
  _Avoid_: Reimbursement, declaration, manual payment, cash payment.
- **Payment Alias** — How a Member appears on Bunq payments: a name, an IBAN or both, several
  per Member. It lets the Money Pool say which Member a payment came from. Seen and edited only by
  the Member and Team Admins; unique within the Team; deleted when the Member leaves. The app keeps
  no payments but keeps this ([ADR-0046](docs/adr/0046-member-payment-aliases.md)).
- **Beer Counter** — The current balance translated into an approximate number of
  beers, using an admin-configurable beer price (e.g. €2.70/beer).
- **Top-up** — A Member adding money to the pool. Preset amounts (€10/€20/€50) or
  custom, opening a bunq.me deep link (mobile-first, no QR). The payment's description
  names the app, the Team and the Member, and carries the Member's id, so both the payer and
  the Team can tell whose contribution it was and to which Team.
  Offered only while the pool is Connected: the connected account is where the money goes (ADR-0048).
- **Hall of Fame (Toppers 🏆)** / **Hall of Shame (Floppers 🐷)** — Side-by-side
  contributor rankings over a period (last 30 days or full season).

### Identity & onboarding ([ADR-0008](docs/adr/0008-auth-magic-link-and-shareable-invite.md), [ADR-0011](docs/adr/0011-add-google-signin-verified-email-linking.md))

- **Account** — A person's login identity: an email they prove with a **Magic Link** (or a passkey).
  Belongs to no Team; it is linked to the **Members** that person is in each Team.
  _Avoid_: user (that is a **Role**), login, profile.
- **Magic Link** — A one-time, passwordless login link sent to a member's email, and **the sole
  authentication method**: it proves control of an email, which is the only proof v1 accepts —
  deliberately no passwords and no third-party OAuth ([ADR-0008](docs/adr/0008-auth-magic-link-and-shareable-invite.md);
  Google Sign-In was dropped, [ADR-0034](docs/adr/0034-drop-google-signin-magic-link-only.md)).
  Sessions are server-side and stored in Postgres via Spring Session JDBC
  (the `SESSION` cookie), so they survive a container restart / cold start / redeploy
  ([ADR-0022](docs/adr/0022-jdbc-backed-shared-sessions-survive-restart.md), supersedes ADR-0010).
  _Avoid_: OAuth login, social login, password.
- **Invite Link** — A single shareable link an admin generates to onboard members into
  an existing Team. Clicking it → enter email → Magic Link → joined. One link, many
  joiners; can expire/rotate. Carries the **Role** it grants on acceptance — ordinarily
  **User**, but an **Admin**-granting link is how a memberless Team gets its first Admin
  ([ADR-0024](docs/adr/0024-platform-admin-act-as.md)). Joining completes when the **Magic
  Link** is verified, not when the invite page is submitted, so it does not matter where the
  email is opened ([ADR-0031](docs/adr/0031-invite-travels-with-the-magic-link-request.md)).
- **Member Claim Link** — A one-time link an **Admin** makes for one **Accountless Member**. The
  Account that uses it, new or existing, becomes linked to that Member and joins the Team as them.
  At most one live link per Member; making a new one revokes the old one; it expires. Refused for an
  Account that already has a Member in the Team. Contrast **Invite Link**, which makes a new Member.
  _Avoid_: personal invite, claim code.
- **Unlink** — An Admin removing the link between a Member and its Account. The Member stays, with
  its history, as an **Accountless Member** with the **Role** User; the Account is no longer in the
  Team. Allowed on any other Member, never on the Admin's own and never on the last Admin.
- **Team creation** — Provisioning a new Team. Self-service: a logged-in, teamless user
  creates their Team from a name + slug + one-time **creation code**, which provisions the
  tenant schema inline (see [ADR-0019](docs/adr/0019-self-service-team-onboarding.md)).
  Back-office onboarding is now just minting a creation code. A **Platform Admin** may also
  create a Team **memberless** — no founding Admin — and hand it over with an Admin-granting
  **Invite Link** ([ADR-0024](docs/adr/0024-platform-admin-act-as.md)).

- **Team Request** — A signed-in user's request for a Team: a team name and what they would use TeamBalance
  for. One open request per user: pending, or approved with a creation code that is unused and unexpired.
  A **Platform Admin** approves it, which mints a **creation code** (valid 30 days) for the requester, or
  rejects it with an optional reason
  ([ADR-0047](docs/adr/0047-team-requests-in-the-app.md)). The code stays the only gate to a tenant schema.

### Platform & integrations

- **Platform Admin** — A platform-level identity that operates *across* Teams: mints creation
  codes, and enters Teams via **Act-as**. Held by an allowlist (`teambalance.platform-admins`),
  fail-closed. Structurally **teamless** — a Platform Admin is never a **Member** of any Team,
  so a human who both runs the platform and plays keeps two separate accounts. Not a **Role**:
  **Admin** is a Member's tier *within* a Team, and the two are unrelated.
  _Avoid_: platform owner, superadmin, owner, god mode.
- **Act-as** — An explicitly entered, time-boxed state in which a **Platform Admin** operates
  inside one Team as if they were an Admin of it. Full read *and* write. Always visible while
  active, always exited deliberately, and always recorded — see **Act-as Record**
  ([ADR-0024](docs/adr/0024-platform-admin-act-as.md)). _Avoid_: impersonation, spy mode,
  support mode, sudo.
- **Virtual Member** — The synthesized **Admin** authorization a **Platform Admin** holds inside
  a Team during **Act-as**. Exists only for the duration of the request: no `team_members` row is
  ever written, so a Virtual Member never appears on the roster, in an **Event Attendance**
  denominator, in the **Position** breakdown, or in the **Hall of Shame**.
  _Avoid_: ghost member, shadow admin, temporary member.
- **Act-as Record** — The account, readable by a Team's **Admins**, of when a **Platform Admin**
  had access inside that Team. Scoped to the **Act-as** session rather than to individual rows,
  because most tenant tables carry no authorship column — so it records that access *happened*,
  never what came of it, and is worded accordingly ("worked in your team", never "made changes").
  Attributes the actor generically (the TeamBalance owner, not a named person), while the underlying
  `created_by` keeps the real user id for forensics. Lives on the Admin-only team settings page,
  collapsed until opened ([ADR-0024](docs/adr/0024-platform-admin-act-as.md) §4). _Avoid_: audit log
  (that is the separate, broader feature), access log, trail.
- **Tenant schema** — Per-team Postgres schema holding events, attendances,
  transactions, etc.
- **Platform schema** (`public`) — Cross-team data: users, teams, team_members,
  invitations.
- **Bunq** — The banking API backing the Money Pool. Abstracted behind a port so it
  isn't load-bearing in the domain (per ADR-0001).
- **Nevobo** — Dutch volleyball federation; source of external league standings
  (Competition context).
- **Match Feed** — A team's Nevobo poule programme feed and the team's name in it
  ([ADR-0047](docs/adr/0047-nevobo-match-feed-compared-daily-findings-computed-on-read.md)). Read once a
  day. Its **Feed Matches** are compared with the team's Events: a linked Event that differs is a
  **Mismatch** (start time, location or opponent); a Feed Match with no Event is **Missing**.
  _Avoid_: sync (nothing is written to the events), import.

### UI words per language ([ADR-0043](docs/adr/0043-dutch-and-english-react-i18next-language-on-the-user.md))

The terms above are the names in code, payloads and docs, and they stay English. The UI says them
in the user's language. A Dutch word on an _Avoid_ list above (rugnummer, invaller) is avoided in
code and docs only; in the Dutch UI it is the right word.

| Term | en (UI) | nl (UI) |
|---|---|---|
| Attendance State — control, filter, row, chip | Going / Maybe / Can't / Not responded | Aanwezig / Misschien / Afwezig / Geen reactie |
| Attendance State — card answer pill | You're in / You said maybe / You're out / Respond | Je bent erbij / Je zei misschien / Je bent er niet bij / Reageer |
| Attendance State — hero status, mid-sentence | you're in / you said maybe / you're out / you haven't responded | je bent erbij / je zei misschien / je bent er niet bij / je hebt nog niet gereageerd |
| Shirt Number | Shirt number | Rugnummer |
| Substitute | Substitute | Invaller |
| Money Pool | Money pool | Teampot |
| Top-up | Top up / Top-up | Inleggen / Inleg |
| Position | Position | Positie |
| Event | Event | Event |
| Match / Training | Match / Training | Wedstrijd / Training |
| Match Feed | Match feed | Wedstrijdfeed |
| Bulletin Board | Bulletin board | Prikbord |
| Post | Post | Bericht |

User content (event titles, team names, Position names, notes) is never translated.

### Architecture (hexagonal) ([ADR-0018](docs/adr/0018-enforce-hexagonal-architecture-with-flock-detekt.md))

The backend is hexagonal (ports & adapters). These boundaries are enforced by the build
(flock-detekt rulesets on `:api:detekt`), not just by convention. The four source layers under
`com.github.zzave.teambalance.api` are **domain**, **application**, **infrastructure**, and
**interfaces**.

- **Domain** — Entities, value objects, and domain events. Framework-free: no Spring, jOOQ, or
  other framework imports. The innermost layer; depends on nothing else here.
- **Application** — Use cases (the `*Service` orchestrators) and the **port** interfaces they
  need. Also framework-free (this is the stricter half of [ADR-0018](docs/adr/0018-enforce-hexagonal-architecture-with-flock-detekt.md)):
  a service is a constructor-injected plain class, not a Spring `@Service`.
- **Port** — An interface, owned by the domain/application side, describing something the
  application needs from the outside world (`EventRepository`, `EmailGateway`, `CurrentUserGateway`).
  Named with a `Repository`, `Gateway`, `Port`, or `Client` suffix. The dependency-inversion seam:
  the application depends on the port, never on the adapter. _Avoid_: interface, service interface.
- **Adapter** — A concrete implementation of a **port** living in **infrastructure** (a jOOQ
  repository, the Bunq client, an email sender). Named `*Adapter` or `*Impl`. Adapters talk to the
  domain through ports, never directly to one another. _Avoid_: implementation, provider, gateway
  (a gateway is the *port*, its adapter is the implementation).
- **Value Object** — A domain type that replaces a raw primitive with a meaningful, type-safe one
  — a Kotlin `@JvmInline value class` wrapping a single value (`EventId(UUID)`, `Email(String)`).
  Converted to/from its primitive **only at the edges** (the jOOQ record mapping in the adapters and the Wirespec DTO
  mapper); the Wirespec contract and DB schema are unchanged. _Avoid_: wrapper, id class.
- **Composition Root** — The single Spring `@Configuration` in **infrastructure** that constructs
  the framework-free application services from their ports. The **only** place autowiring happens
  for those services; keeps the domain/application layers Spring-free. _Avoid_: DI config, wiring,
  bean config (when specifically meaning this root).
- **Passkey** — A WebAuthn credential a person registered from a signed-in session, with which they can sign
  in on `/login` without an email. Belongs to the person, not a Team; listed and removed only by its owner
  on the Account tab. Never creates an account. _Avoid_: WebAuthn key, security key (that is one kind of
  authenticator), biometric login.
