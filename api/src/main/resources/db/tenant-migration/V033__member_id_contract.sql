-- Contract step of the Member id rollout (ADR-0051; the expand step is V032). The Account-id column of each of the 13
-- pairs, the sync triggers and their function are dropped, and the unique indexes on the Member-id columns become the
-- keys the old columns had. The revision before this one never names an old column, so it keeps working while this runs.
--
-- One transaction per schema (Flyway): a failure rolls this schema back and stops the boot.
-- The ALTERs take an exclusive lock per table. All 12 tables are locked in one statement before any work. lock_timeout
-- applies to each lock wait, so that statement can wait up to about 12 x 5 seconds in total; if a lock is not had
-- within 5 seconds the boot fails (and the previous revision keeps serving) instead of queueing requests.
SET LOCAL lock_timeout = '5s';
LOCK TABLE attendances, event_audience, member_profiles, member_photos, member_payment_aliases, out_of_pocket_expenses,
    substitute_attendances, events, substitutes, bulletin_posts, bulletin_post_edits, bunq_connection
    IN ACCESS EXCLUSIVE MODE;

-- Guard: before the old columns go, each of them must be derivable from its new column: the Account of the Member in
-- the new column (in this Team), or the same value when the new column holds no Member id (a Platform Admin's Account
-- id written as Act-as actor). A pair that is not (written by hand, or with the triggers bypassed) stops the boot.
-- It runs before the repair pass: the triggers are active during the repair and would rewrite an old column to match
-- a repaired new one, hiding the mismatch. A value the repair would fix passes here when old and new agree.
DO $guard$
DECLARE
    c record;
    n bigint;
BEGIN
    FOR c IN SELECT * FROM (VALUES
        ('attendances', 'user_id', 'member_id'), ('attendances', 'changed_by', 'changed_by_member_id'),
        ('event_audience', 'user_id', 'member_id'), ('member_profiles', 'user_id', 'member_id'),
        ('member_photos', 'user_id', 'member_id'), ('member_payment_aliases', 'user_id', 'member_id'),
        ('out_of_pocket_expenses', 'paid_by', 'paid_by_member_id'),
        ('substitute_attendances', 'changed_by', 'changed_by_member_id'),
        ('events', 'created_by', 'created_by_member_id'), ('substitutes', 'created_by', 'created_by_member_id'),
        ('bulletin_posts', 'author_id', 'author_member_id'), ('bulletin_post_edits', 'editor_id', 'editor_member_id'),
        ('bunq_connection', 'connected_by', 'connected_by_member_id')
    ) AS v(tbl, old_col, new_col) LOOP
        EXECUTE format(
            'SELECT count(*) FROM %I x WHERE x.%I IS DISTINCT FROM coalesce(' ||
            '  (SELECT m.user_id FROM public.team_members m JOIN public.teams t ON t.id = m.team_id ' ||
            '   WHERE t.schema_name = current_schema() AND m.id = x.%I LIMIT 1), x.%I)',
            c.tbl, c.old_col, c.new_col, c.new_col) INTO n;
        IF n > 0 THEN
            RAISE EXCEPTION 'Member id contract: % row(s) of %.% are not the Account of %.%',
                n, c.tbl, c.old_col, c.tbl, c.new_col;
        END IF;
    END LOOP;
END
$guard$;

-- Repair pass: a new-column value that is still the Account id of a Member of this Team (a write that slipped past the
-- trigger) becomes that Member's id. Same map as V032. A Member id never equals an Account id, so repeating this is safe.
-- The number of rows it changed goes to the log (expected 0).
CREATE TEMP TABLE member_id_map ON COMMIT DROP AS
SELECT DISTINCT ON (tm.user_id) tm.user_id AS account_id, tm.id AS member_id
FROM   public.team_members tm
JOIN   public.teams t ON t.id = tm.team_id
WHERE  t.schema_name = current_schema()
ORDER  BY tm.user_id, tm.joined_at, tm.id;

DO $repair$
DECLARE
    c record;
    n bigint;
    total bigint := 0;
BEGIN
    FOR c IN SELECT * FROM (VALUES
        ('attendances', 'member_id'), ('attendances', 'changed_by_member_id'), ('event_audience', 'member_id'),
        ('member_profiles', 'member_id'), ('member_photos', 'member_id'), ('member_payment_aliases', 'member_id'),
        ('out_of_pocket_expenses', 'paid_by_member_id'), ('substitute_attendances', 'changed_by_member_id'),
        ('events', 'created_by_member_id'), ('substitutes', 'created_by_member_id'), ('bulletin_posts', 'author_member_id'),
        ('bulletin_post_edits', 'editor_member_id'), ('bunq_connection', 'connected_by_member_id')
    ) AS v(tbl, col) LOOP
        EXECUTE format('UPDATE %I t SET %I = m.member_id FROM member_id_map m WHERE t.%I = m.account_id', c.tbl, c.col, c.col);
        GET DIAGNOSTICS n = ROW_COUNT;
        total := total + n;
    END LOOP;
    RAISE NOTICE 'Member id contract: repaired % row(s) in schema %', total, current_schema();
END
$repair$;

DROP TRIGGER member_id_sync_member ON attendances;
DROP TRIGGER member_id_sync_changed_by ON attendances;
DROP TRIGGER member_id_sync ON event_audience;
DROP TRIGGER member_id_sync ON member_profiles;
DROP TRIGGER member_id_sync ON member_photos;
DROP TRIGGER member_id_sync ON member_payment_aliases;
DROP TRIGGER member_id_sync ON out_of_pocket_expenses;
DROP TRIGGER member_id_sync ON substitute_attendances;
DROP TRIGGER member_id_sync ON events;
DROP TRIGGER member_id_sync ON substitutes;
DROP TRIGGER member_id_sync ON bulletin_posts;
DROP TRIGGER member_id_sync ON bulletin_post_edits;
DROP TRIGGER member_id_sync ON bunq_connection;
DROP FUNCTION member_id_sync();

-- The keys of the old columns, by name (their names are reused below), then the columns.
ALTER TABLE event_audience  DROP CONSTRAINT event_audience_pkey;
ALTER TABLE member_profiles DROP CONSTRAINT member_profiles_pkey;
ALTER TABLE member_photos   DROP CONSTRAINT member_photos_pkey;
ALTER TABLE attendances     DROP CONSTRAINT attendances_event_id_user_id_key;

ALTER TABLE attendances              DROP COLUMN user_id, DROP COLUMN changed_by;
ALTER TABLE event_audience           DROP COLUMN user_id;
ALTER TABLE member_profiles          DROP COLUMN user_id;
ALTER TABLE member_photos            DROP COLUMN user_id;
ALTER TABLE member_payment_aliases   DROP COLUMN user_id;
ALTER TABLE out_of_pocket_expenses   DROP COLUMN paid_by;
ALTER TABLE substitute_attendances   DROP COLUMN changed_by;
ALTER TABLE events                   DROP COLUMN created_by;
ALTER TABLE substitutes              DROP COLUMN created_by;
ALTER TABLE bulletin_posts           DROP COLUMN author_id;
ALTER TABLE bulletin_post_edits      DROP COLUMN editor_id;
ALTER TABLE bunq_connection          DROP COLUMN connected_by;

-- The unique indexes of V032 become the keys.
ALTER TABLE event_audience  ADD CONSTRAINT event_audience_pkey  PRIMARY KEY USING INDEX uq_event_audience_event_member;
ALTER TABLE member_profiles ADD CONSTRAINT member_profiles_pkey PRIMARY KEY USING INDEX uq_member_profiles_member;
ALTER TABLE member_photos   ADD CONSTRAINT member_photos_pkey   PRIMARY KEY USING INDEX uq_member_photos_member;
ALTER TABLE attendances     ADD CONSTRAINT attendances_event_id_member_id_key UNIQUE USING INDEX uq_attendances_event_member;
