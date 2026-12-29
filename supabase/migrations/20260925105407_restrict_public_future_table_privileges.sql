-- CBC M2: restrict defaults for tables created by postgres in public.
-- Only future public tables are affected. No existing table or managed schema
-- is changed. This intentionally leaves service_role and postgres untouched.
BEGIN;

DO $$
DECLARE
  expected_grants integer;
BEGIN
  -- Per-schema REVOKE cannot override privileges granted globally.
  IF EXISTS (
    SELECT 1
    FROM pg_default_acl d
    JOIN pg_roles owner_role ON owner_role.oid = d.defaclrole
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    LEFT JOIN pg_roles grantee ON grantee.oid = a.grantee
    WHERE owner_role.rolname = 'postgres'
      AND d.defaclnamespace = 0
      AND d.defaclobjtype = 'r'
      AND (a.grantee = 0 OR grantee.rolname IN ('anon', 'authenticated'))
      AND a.privilege_type IN
          ('REFERENCES', 'TRIGGER', 'TRUNCATE', 'MAINTAIN')
  ) THEN
    RAISE EXCEPTION 'Global default grants require separate review';
  END IF;

  SELECT count(*) INTO expected_grants
  FROM pg_default_acl d
  JOIN pg_roles owner_role ON owner_role.oid = d.defaclrole
  JOIN pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL aclexplode(d.defaclacl) a
  JOIN pg_roles grantee ON grantee.oid = a.grantee
  WHERE owner_role.rolname = 'postgres'
    AND n.nspname = 'public'
    AND d.defaclobjtype = 'r'
    AND grantee.rolname IN ('anon', 'authenticated')
    AND a.privilege_type IN
        ('REFERENCES', 'TRIGGER', 'TRUNCATE', 'MAINTAIN');

  IF expected_grants <> 8 THEN
    RAISE EXCEPTION 'Default privileges differ from reviewed CBC baseline';
  END IF;
END $$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE REFERENCES, TRIGGER, TRUNCATE, MAINTAIN
  ON TABLES FROM anon, authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_default_acl d
    JOIN pg_roles owner_role ON owner_role.oid = d.defaclrole
    JOIN pg_namespace n ON n.oid = d.defaclnamespace
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    JOIN pg_roles grantee ON grantee.oid = a.grantee
    WHERE owner_role.rolname = 'postgres'
      AND n.nspname = 'public'
      AND d.defaclobjtype = 'r'
      AND grantee.rolname IN ('anon', 'authenticated')
      AND a.privilege_type IN
          ('REFERENCES', 'TRIGGER', 'TRUNCATE', 'MAINTAIN')
  ) THEN
    RAISE EXCEPTION 'Unsafe public default privileges remain';
  END IF;
END $$;

COMMIT;
