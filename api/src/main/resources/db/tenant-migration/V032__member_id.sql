-- A Member has its own id (ADR-0051). Expand step of a two-deploy rollout: every tenant column that names a Member
-- gets a twin that holds the Member id (public.team_members.id), next to the old column that holds the Account id
-- (public.team_members.user_id). Nothing is renamed, dropped or overwritten, so the revision that runs before this
-- one keeps working on the expanded schema; a later migration drops the old columns.
--
-- A BEFORE INSERT OR UPDATE trigger per pair keeps the two equal in both directions: a revision that writes only the
-- old column gets the new one filled, and the other way round. Calendar links keep the Account id: they belong to the
-- Account's access, not to the Member.
--
-- One transaction per schema (Flyway): a failure rolls this schema back and stops the boot.
-- The ALTERs take an exclusive lock per table: if one cannot get it within 5 seconds the boot fails (and the old
-- revision keeps serving) instead of queueing every request behind it.
SET LOCAL lock_timeout = '5s';

ALTER TABLE attendances              ADD COLUMN member_id              UUID, ADD COLUMN changed_by_member_id UUID;
ALTER TABLE event_audience           ADD COLUMN member_id              UUID;
ALTER TABLE member_profiles          ADD COLUMN member_id              UUID;
ALTER TABLE member_photos            ADD COLUMN member_id              UUID;
ALTER TABLE member_payment_aliases   ADD COLUMN member_id              UUID;
ALTER TABLE out_of_pocket_expenses   ADD COLUMN paid_by_member_id      UUID;
ALTER TABLE substitute_attendances   ADD COLUMN changed_by_member_id   UUID;
ALTER TABLE events                   ADD COLUMN created_by_member_id   UUID;
ALTER TABLE substitutes              ADD COLUMN created_by_member_id   UUID;
ALTER TABLE bulletin_posts           ADD COLUMN author_member_id       UUID;
ALTER TABLE bulletin_post_edits      ADD COLUMN editor_member_id       UUID;
ALTER TABLE bunq_connection          ADD COLUMN connected_by_member_id UUID;

-- Account id -> Member id of THIS Team. In production a schema belongs to one Team, so the map has one row per
-- Account. The test and e2e fixtures point several Teams at `public` (see V007): one row per Account is picked,
-- oldest membership first, so the result does not depend on row order.
CREATE TEMP TABLE member_id_map ON COMMIT DROP AS
SELECT DISTINCT ON (tm.user_id) tm.user_id AS account_id, tm.id AS member_id
FROM   public.team_members tm
JOIN   public.teams t ON t.id = tm.team_id
WHERE  t.schema_name = current_schema()
ORDER  BY tm.user_id, tm.joined_at, tm.id;

-- A value with no map row (a Platform Admin's Account id, written as actor under Act-as) is copied as it is.
UPDATE attendances t              SET member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.user_id), t.user_id);
UPDATE attendances t              SET changed_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.changed_by), t.changed_by);
UPDATE event_audience t           SET member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.user_id), t.user_id);
UPDATE member_profiles t          SET member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.user_id), t.user_id);
UPDATE member_photos t            SET member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.user_id), t.user_id);
UPDATE member_payment_aliases t   SET member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.user_id), t.user_id);
UPDATE out_of_pocket_expenses t   SET paid_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.paid_by), t.paid_by);
UPDATE substitute_attendances t   SET changed_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.changed_by), t.changed_by);
UPDATE events t                   SET created_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.created_by), t.created_by);
UPDATE substitutes t              SET created_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.created_by), t.created_by);
UPDATE bulletin_posts t           SET author_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.author_id), t.author_id);
UPDATE bulletin_post_edits t      SET editor_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.editor_id), t.editor_id);
UPDATE bunq_connection t          SET connected_by_member_id = coalesce((SELECT m.member_id FROM member_id_map m WHERE m.account_id = t.connected_by), t.connected_by);

ALTER TABLE attendances              ALTER COLUMN member_id              SET NOT NULL, ALTER COLUMN changed_by_member_id SET NOT NULL;
ALTER TABLE event_audience           ALTER COLUMN member_id              SET NOT NULL;
ALTER TABLE member_profiles          ALTER COLUMN member_id              SET NOT NULL;
ALTER TABLE member_photos            ALTER COLUMN member_id              SET NOT NULL;
ALTER TABLE member_payment_aliases   ALTER COLUMN member_id              SET NOT NULL;
ALTER TABLE out_of_pocket_expenses   ALTER COLUMN paid_by_member_id      SET NOT NULL;
ALTER TABLE substitute_attendances   ALTER COLUMN changed_by_member_id   SET NOT NULL;
ALTER TABLE events                   ALTER COLUMN created_by_member_id   SET NOT NULL;
ALTER TABLE substitutes              ALTER COLUMN created_by_member_id   SET NOT NULL;
ALTER TABLE bulletin_posts           ALTER COLUMN author_member_id       SET NOT NULL;
ALTER TABLE bulletin_post_edits      ALTER COLUMN editor_member_id       SET NOT NULL;
ALTER TABLE bunq_connection          ALTER COLUMN connected_by_member_id SET NOT NULL;

-- The keys of the old columns, mirrored on the new ones: the app upserts on these.
CREATE UNIQUE INDEX uq_attendances_event_member    ON attendances (event_id, member_id);
CREATE UNIQUE INDEX uq_event_audience_event_member ON event_audience (event_id, member_id);
CREATE UNIQUE INDEX uq_member_profiles_member      ON member_profiles (member_id);
CREATE UNIQUE INDEX uq_member_photos_member        ON member_photos (member_id);
CREATE INDEX idx_attendances_member                ON attendances (member_id);
CREATE INDEX member_payment_aliases_member_idx     ON member_payment_aliases (member_id);

COMMENT ON COLUMN attendances.changed_by_member_id            IS 'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';
COMMENT ON COLUMN events.created_by_member_id                 IS 'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';
COMMENT ON COLUMN substitute_attendances.changed_by_member_id IS 'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';
COMMENT ON COLUMN substitutes.created_by_member_id            IS 'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';
COMMENT ON COLUMN bulletin_post_edits.editor_member_id        IS 'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';

-- Sync trigger. TG_ARGV = (old column, new column). Insert: whichever side is missing is filled from the other. Update:
-- the side that changed is copied to the other; when both changed, the new column (Member id) wins. A BEFORE trigger
-- runs ahead of the NOT NULL check, so a revision may leave out the column it does not know.
-- Account id -> Member id is looked up in the Team that owns the schema of the row; a value that matches no Member (a
-- Platform Admin acting as) passes through unchanged in both directions.
CREATE FUNCTION member_id_sync() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE
    old_col text := TG_ARGV[0];
    new_col text := TG_ARGV[1];
    j       jsonb := to_jsonb(NEW);
    old_v   uuid  := (j ->> old_col)::uuid;
    new_v   uuid  := (j ->> new_col)::uuid;
    prev    jsonb;
    set_old boolean;
    set_new boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        set_new := new_v IS NULL AND old_v IS NOT NULL;
        set_old := old_v IS NULL AND new_v IS NOT NULL;
    ELSE
        prev := to_jsonb(OLD);
        set_old := new_v IS DISTINCT FROM (prev ->> new_col)::uuid;
        set_new := NOT set_old AND old_v IS DISTINCT FROM (prev ->> old_col)::uuid;
    END IF;

    IF set_new THEN
        new_v := coalesce(
            (SELECT tm.id FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
             WHERE t.schema_name = TG_TABLE_SCHEMA AND tm.user_id = old_v ORDER BY tm.joined_at, tm.id LIMIT 1),
            old_v);
        NEW := jsonb_populate_record(NEW, jsonb_build_object(new_col, new_v));
    ELSIF set_old THEN
        old_v := coalesce(
            (SELECT tm.user_id FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id
             WHERE t.schema_name = TG_TABLE_SCHEMA AND tm.id = new_v LIMIT 1),
            new_v);
        NEW := jsonb_populate_record(NEW, jsonb_build_object(old_col, old_v));
    END IF;
    RETURN NEW;
END
$fn$;

CREATE TRIGGER member_id_sync_member BEFORE INSERT OR UPDATE OF user_id, member_id ON attendances FOR EACH ROW EXECUTE FUNCTION member_id_sync('user_id', 'member_id');
CREATE TRIGGER member_id_sync_changed_by BEFORE INSERT OR UPDATE OF changed_by, changed_by_member_id ON attendances FOR EACH ROW EXECUTE FUNCTION member_id_sync('changed_by', 'changed_by_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF user_id, member_id ON event_audience FOR EACH ROW EXECUTE FUNCTION member_id_sync('user_id', 'member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF user_id, member_id ON member_profiles FOR EACH ROW EXECUTE FUNCTION member_id_sync('user_id', 'member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF user_id, member_id ON member_photos FOR EACH ROW EXECUTE FUNCTION member_id_sync('user_id', 'member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF user_id, member_id ON member_payment_aliases FOR EACH ROW EXECUTE FUNCTION member_id_sync('user_id', 'member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF paid_by, paid_by_member_id ON out_of_pocket_expenses FOR EACH ROW EXECUTE FUNCTION member_id_sync('paid_by', 'paid_by_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF changed_by, changed_by_member_id ON substitute_attendances FOR EACH ROW EXECUTE FUNCTION member_id_sync('changed_by', 'changed_by_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF created_by, created_by_member_id ON events FOR EACH ROW EXECUTE FUNCTION member_id_sync('created_by', 'created_by_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF created_by, created_by_member_id ON substitutes FOR EACH ROW EXECUTE FUNCTION member_id_sync('created_by', 'created_by_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF author_id, author_member_id ON bulletin_posts FOR EACH ROW EXECUTE FUNCTION member_id_sync('author_id', 'author_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF editor_id, editor_member_id ON bulletin_post_edits FOR EACH ROW EXECUTE FUNCTION member_id_sync('editor_id', 'editor_member_id');
CREATE TRIGGER member_id_sync BEFORE INSERT OR UPDATE OF connected_by, connected_by_member_id ON bunq_connection FOR EACH ROW EXECUTE FUNCTION member_id_sync('connected_by', 'connected_by_member_id');
