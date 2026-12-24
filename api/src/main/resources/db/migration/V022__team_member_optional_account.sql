-- ADR-0051: a Member may have no Account. UNIQUE(team_id, user_id) stays: Postgres treats NULLs as distinct.
ALTER TABLE team_members ALTER COLUMN user_id DROP NOT NULL;

-- Nobody can sign in as a Member without an Account, so it is never an Admin. The service refuses first (NO_ACCOUNT).
ALTER TABLE team_members ADD CONSTRAINT ck_team_members_admin_has_account CHECK (user_id IS NOT NULL OR role = 'USER');
