-- Attendance History (ADR-0052): one row per Attendance Change. Rows go when their Event goes.
CREATE TABLE attendance_changes (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id             BIGINT      NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    member_id            UUID        NOT NULL,
    state                VARCHAR(20) NOT NULL,
    changed_by_member_id UUID        NOT NULL,
    changed_at           TIMESTAMPTZ NOT NULL,
    CONSTRAINT attendance_changes_valid_state CHECK (state IN ('ATTENDING', 'MAYBE', 'ABSENT', 'NOT_RESPONDED'))
);
CREATE INDEX idx_attendance_changes_event_member ON attendance_changes (event_id, member_id, id);
COMMENT ON COLUMN attendance_changes.changed_by_member_id IS
    'Member id; a Platform Admin under Act-as has no Member, so its Account id is written';

-- Every existing answer is the first entry of its history. A stored NOT_RESPONDED row is not an answer.
INSERT INTO attendance_changes (event_id, member_id, state, changed_by_member_id, changed_at)
SELECT event_id, member_id, state, changed_by_member_id, updated_at
FROM attendances
WHERE state <> 'NOT_RESPONDED';
