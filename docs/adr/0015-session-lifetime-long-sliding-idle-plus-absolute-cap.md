# ADR-0015: Session lifetime — sliding idle (2 weeks) + absolute cap (30 days)

- Status: Accepted
- Date: 2026-07-26
- Builds on: ADR-0022 (JDBC-backed sessions), ADR-0008 (session-based auth)
- See also: ADR-0012 (Spring Security — session fixation; implemented 2026-10-10)

## Context

ADR-0022 made sessions durable (Postgres-backed, survive a restart). This ADR sets *how long*
a login lasts. Logging in is a magic-link email round-trip — enough friction that users
experience it as a hassle — so the product goal is to **stay logged in for a long time** and
re-authenticate rarely, while still bounding how long any single login (and therefore a leaked
session cookie) remains usable.

Spring Session natively provides only a **sliding idle timeout** (`MAX_INACTIVE_INTERVAL`,
refreshed on every request). It has **no absolute/maximum-lifetime** concept, and the session
cookie is a browser-session cookie (cleared when the browser closes) unless a max-age is set.

## Decision

Three settings, layered:

1. **Sliding idle timeout — 2 weeks.** `server.servlet.session.timeout: 14d`. A session stays
   valid as long as it is used at least once every 2 weeks; each request slides the window.
   Native Spring Session.

2. **Persistent cookie — 30 days.** `server.servlet.session.cookie.max-age: 30d`. Without this the
   cookie is dropped on browser close, forcing re-login for no security gain. Set to the absolute
   cap so the cookie never expires *before* the server-side session could. Native (Spring Boot maps
   `server.servlet.session.cookie.*` onto Spring Session's cookie serializer). Cookie stays
   `HttpOnly` + prod `Secure`/`SameSite=Lax` (ADR-0022).

3. **Absolute lifetime cap — 30 days.** Enforced by `SessionUserContextFilter` (not Spring
   Session, which cannot do it): if `now − session.creationTime > teambalance.session.absolute-timeout`
   (default `30d`), the filter invalidates the session and the request is unauthenticated, forcing a
   fresh magic-link login. This caps a *continuously active* session and bounds the useful life of a
   stolen cookie.

Effective session end = **min(14 days since last use, 30 days since login)**.

**Device fingerprinting: considered and deferred.** Binding a session to IP/User-Agent is not a
Spring default, is brittle for the mobile/roaming users this app serves (IP rotation would force the
very re-logins we are trying to avoid), and offers weak protection against a determined attacker. The
proportionate, established controls are used instead: `HttpOnly` + `Secure` + `SameSite=Lax` cookies,
the absolute cap above, server-side invalidation on logout, and session-ID rotation on login
(session-fixation protection, ADR-0012). Revisit only if a concrete threat warrants it.

## Consequences

- Users stay logged in across browser restarts for weeks; a fresh login is needed only after 2 weeks
  of inactivity or 30 days since the last login, whichever comes first.
- The absolute cap is ~10 lines of app code (a `Clock` + a `Duration` in `SessionUserContextFilter`),
  unit-tested via an injected clock. It is the one piece that is not framework-native — a deliberate,
  small deviation because no Spring mechanism provides an absolute session lifetime.
- Interaction with ADR-0012: session-fixation rotation creates a new session (new `creationTime`),
  which resets the absolute clock — expected and acceptable, since rotation happens only at login.
  Implemented that way on purpose: sign-in invalidates the old session and starts a new one rather than
  calling `changeSessionId()`, which would keep the old `creationTime`.
- **Expired-row cleanup vs scale-to-zero is a non-issue.** Spring Session's `@Scheduled` cleanup job
  only runs while the container is up, so at `min-instances = 0` it pauses when scaled to zero and
  resumes on the next cold start. This does not affect correctness or security: an expired session is
  rejected at *read* time (`JdbcIndexedSessionRepository` returns null and deletes it), independent of
  the cleanup job. The job only reclaims table space, which is negligible at this scale. Left at the
  default cadence; no external scheduler is warranted.
- Larger `MAX_INACTIVE_INTERVAL` (14d = 1,209,600s) and a 30-day cookie mean a session row and its
  cookie live longer; storage impact is trivial for the current audience.

## Amendment (2026-12-15)

Lowered from 28d idle / 90d absolute (cookie 90d) to 14d idle / 30d absolute (cookie 30d), to
shorten how long a leaked cookie stays usable. Sessions created before the change keep their stored
28d idle interval in `SPRING_SESSION`, but the 30d absolute cap applies to them at once.
