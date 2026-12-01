-- A team request is PENDING exactly when it has no decision: no decided_at and no decider. A decided
-- request always has decided_at; its decided_by_user_id may be NULL because that FK is ON DELETE SET NULL
-- when the deciding admin's account is deleted. No backfill: approve and reject have always set both
-- columns in one UPDATE and the insert sets neither.
ALTER TABLE team_requests
    ADD CONSTRAINT team_requests_decision_check CHECK (
        (status = 'PENDING') = (decided_at IS NULL)
        AND (status <> 'PENDING' OR decided_by_user_id IS NULL)
    );

-- A creation code minted by approving a request can no longer be deleted (revoked): ON DELETE SET NULL left
-- the request APPROVED with no code and no record of why. The app refuses the revoke with a 409 first.
ALTER TABLE team_requests
    DROP CONSTRAINT team_requests_creation_code_id_fkey,
    ADD CONSTRAINT team_requests_creation_code_id_fkey
        FOREIGN KEY (creation_code_id) REFERENCES team_creation_codes (id) ON DELETE RESTRICT;
