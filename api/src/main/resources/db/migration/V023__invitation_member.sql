-- ADR-0051: an invitation that names a Member is a Member Claim Link. Null for the team Invite Link and the
-- Admin handover link.
ALTER TABLE invitations
    ADD COLUMN member_id UUID NULL REFERENCES team_members(id);

CREATE INDEX idx_invitations_member ON invitations (member_id);
