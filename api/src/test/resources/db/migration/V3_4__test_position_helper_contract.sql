-- Test-only helper after the contract step (ADR-0051): member_profiles has no Account-id column any more, so the old
-- primary key on it is gone and one Account can be a Member twice in a schema. Replaces the V3_3 body (a new version
-- rather than an edit, so a warm local database does not trip Flyway's checksum validation).
--
-- The profile row is keyed by the Member's own id (team_members.id, random), never by the
-- Account id, so specs that need the Member id read it with tb_member_id().
-- p_member pins the Member id (a spec that needs to name it up front); NULL leaves it to the column default.
CREATE OR REPLACE FUNCTION public.tb_add_member(p_team uuid, p_user uuid, p_role text, p_label text, p_member uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_pos     uuid;
    v_schemas text[];
    v_schema  text;
BEGIN
    SELECT ARRAY(
        SELECT DISTINCT s FROM unnest(ARRAY[
            (SELECT schema_name FROM public.teams WHERE id = p_team),
            current_schema()
        ]) AS s
        WHERE s IS NOT NULL
          AND EXISTS (
              SELECT 1 FROM information_schema.tables
              WHERE table_schema = s AND table_name = 'member_profiles'
          )
    ) INTO v_schemas;

    IF p_label IS NOT NULL THEN
        INSERT INTO public.team_positions (team_id, label) VALUES (p_team, p_label)
            ON CONFLICT (team_id, lower(label)) DO NOTHING;
        SELECT id INTO v_pos FROM public.team_positions
            WHERE team_id = p_team AND lower(label) = lower(p_label);
    END IF;

    INSERT INTO public.team_members (id, team_id, user_id, role, position_id)
        VALUES (COALESCE(p_member, gen_random_uuid()), p_team, p_user, p_role, v_pos)
        ON CONFLICT (team_id, user_id) DO NOTHING;

    FOREACH v_schema IN ARRAY v_schemas LOOP
        IF p_label IS NOT NULL THEN
            EXECUTE format(
                'INSERT INTO %I.positions (id, label) VALUES (%L, %L) ON CONFLICT DO NOTHING',
                v_schema, v_pos, p_label
            );
        END IF;
        EXECUTE format(
            'INSERT INTO %I.member_profiles (member_id, display_name, position_id) ' ||
            'SELECT tm.id, u.display_name, (SELECT id FROM %I.positions WHERE lower(label) = lower(%L)) ' ||
            'FROM public.users u JOIN public.team_members tm ON tm.user_id = u.id AND tm.team_id = %L ' ||
            'WHERE u.id = %L ' ||
            'ON CONFLICT (member_id) DO NOTHING',
            v_schema, v_schema, COALESCE(p_label, ''), p_team, p_user
        );
    END LOOP;
END;
$$;
