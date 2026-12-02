-- A team request is PENDING exactly when it has no decision: no decided_at and no decider. A decided
-- request always has decided_at; its decided_by_user_id may be NULL because that FK is ON DELETE SET NULL
-- when the deciding admin's account is deleted. Only a REJECTED request has a reject_reason and only an
-- APPROVED one links a creation code. No backfill: approve and reject have always set their columns in
-- one UPDATE and the insert sets none of them.
ALTER TABLE team_requests
    ADD CONSTRAINT team_requests_decision_check CHECK (
        (status = 'PENDING') = (decided_at IS NULL)
        AND (status <> 'PENDING' OR decided_by_user_id IS NULL)
        AND (status = 'REJECTED' OR reject_reason IS NULL)
        AND (status = 'APPROVED' OR creation_code_id IS NULL)
    );

-- Every new APPROVED request links its code. NOT VALID: rows approved before this migration may have lost
-- their code to the old ON DELETE SET NULL, and those are left as they are.
ALTER TABLE team_requests
    ADD CONSTRAINT team_requests_approved_code_check CHECK (status <> 'APPROVED' OR creation_code_id IS NOT NULL)
        NOT VALID;

-- A creation code minted by approving a request can no longer be deleted: ON DELETE SET NULL left the
-- request APPROVED with no code and no record of why. The app revokes such a code by expiring it instead.
ALTER TABLE team_requests
    DROP CONSTRAINT team_requests_creation_code_id_fkey,
    ADD CONSTRAINT team_requests_creation_code_id_fkey
        FOREIGN KEY (creation_code_id) REFERENCES team_creation_codes (id) ON DELETE RESTRICT;
