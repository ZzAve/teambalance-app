-- A Member has its own id (ADR-0051): team_members.id. Until now the Account id (user_id) stood in for it in every
-- tenant table. Tenant migration V032 adds a Member-id column next to each of them (the old ones are dropped later).
--
-- legacy_account_id keeps the Account id a Member had at this migration. Top-up descriptions on Bunq payments made
-- before then hold it and cannot be rewritten, so PaymentAttribution still resolves them through this column.
-- It is written here and nowhere else: a Member created later (an Account that rejoins as a new Member) never
-- gets one, so it cannot take over an old id.
ALTER TABLE team_members ADD COLUMN legacy_account_id UUID NULL;

UPDATE team_members SET legacy_account_id = user_id;

ALTER TABLE team_members ADD CONSTRAINT uq_team_members_legacy_account UNIQUE (team_id, legacy_account_id);
