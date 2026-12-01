INSERT INTO public.teams (id, name, slug, schema_name)
VALUES ('e2e00000-0000-0000-0000-000000000001', 'E2E Test Team', 'e2e-test-team', 'team_test')
ON CONFLICT DO NOTHING;

INSERT INTO public.users (id, email, display_name)
VALUES ('e2e00000-0000-0000-0000-000000000002', 'e2e@example.com', 'E2E Tester')
ON CONFLICT DO NOTHING;

INSERT INTO public.team_members (id, team_id, user_id, role, onboarded_at)
VALUES (
    'e2e00000-0000-0000-0000-000000000003',
    'e2e00000-0000-0000-0000-000000000001',
    'e2e00000-0000-0000-0000-000000000002',
    'ADMIN',
    now()
)
ON CONFLICT (id) DO UPDATE SET onboarded_at = EXCLUDED.onboarded_at;

INSERT INTO public.team_creation_codes (code, consumed_at, consumed_by_user_id)
VALUES ('E2E-CREATE-TEAM', NULL, NULL)
ON CONFLICT (code) DO UPDATE SET consumed_at = NULL, consumed_by_user_id = NULL;

INSERT INTO team_test.events (uuid, event_type_id, title, description, start_time, end_time, location, created_by)
SELECT
    'e2e00000-0000-0000-0000-000000000004',
    et.id,
    'E2E Training',
    'Seeded for the change-attendance e2e flow',
    now() + interval '7 days',
    now() + interval '7 days 2 hours',
    'E2E Sporthal',
    'e2e00000-0000-0000-0000-000000000002'
FROM team_test.event_types et
WHERE et.name = 'Training'
ON CONFLICT DO NOTHING;

INSERT INTO public.users (id, email, display_name)
VALUES ('e2e00000-0000-0000-0000-000000000006', 'e2e-teammate@example.com', 'E2E Teammate')
ON CONFLICT DO NOTHING;

INSERT INTO public.team_members (id, team_id, user_id, role, onboarded_at)
VALUES (
    'e2e00000-0000-0000-0000-000000000007',
    'e2e00000-0000-0000-0000-000000000001',
    'e2e00000-0000-0000-0000-000000000006',
    'USER',
    now()
)
ON CONFLICT (id) DO UPDATE SET onboarded_at = EXCLUDED.onboarded_at;

DELETE FROM team_test.attendances WHERE uuid = 'e2e00000-0000-0000-0000-000000000005';

INSERT INTO public.teams (id, name, slug, schema_name)
VALUES ('e2e00000-0000-0000-0000-000000000011', 'E2E Second Team', 'e2e-second-team', 'team_test_two')
ON CONFLICT DO NOTHING;

INSERT INTO public.users (id, email, display_name)
VALUES ('e2e00000-0000-0000-0000-000000000012', 'e2e-second@example.com', 'E2E Second Admin')
ON CONFLICT DO NOTHING;

INSERT INTO public.team_members (id, team_id, user_id, role, onboarded_at)
VALUES (
    'e2e00000-0000-0000-0000-000000000013',
    'e2e00000-0000-0000-0000-000000000011',
    'e2e00000-0000-0000-0000-000000000012',
    'ADMIN',
    now()
)
ON CONFLICT (id) DO UPDATE SET onboarded_at = EXCLUDED.onboarded_at;

INSERT INTO team_test_two.events (uuid, event_type_id, title, description, start_time, end_time, location, created_by)
SELECT
    'e2e00000-0000-0000-0000-000000000014',
    et.id,
    'E2E Second Team Match',
    'Seeded so the second Team''s events list is distinguishable from the first',
    now() + interval '8 days',
    now() + interval '8 days 2 hours',
    'E2E Second Sporthal',
    'e2e00000-0000-0000-0000-000000000012'
FROM team_test_two.event_types et
WHERE et.name = 'Match'
ON CONFLICT DO NOTHING;

INSERT INTO public.users (id, email, display_name)
VALUES ('e2e00000-0000-0000-0000-000000000021', 'platform@example.com', 'E2E Platform Operator')
ON CONFLICT DO NOTHING;
