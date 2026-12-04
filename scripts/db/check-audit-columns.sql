-- Read-only. Lists every Wealth table that is missing the GrowX audit columns or the wealth_audit_cols trigger (migration 0054).
-- Run after each migration; it should return 0 rows. Fix a table with: SELECT wealth_add_audit('table_name'); in a new migration.
-- Excluded on purpose: the migration ledger, the append-only audit log, the one-row data version counter and wealth_role_menus (it has updated_by and updated_at).
SELECT t.table_name,
       NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name = 'crtd_by')  AS missing_crtd_by,
       NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name = 'updt_by')  AS missing_updt_by,
       NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name IN ('created_at', 'crtd_dt')) AS missing_created_time,
       NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name IN ('updated_at', 'updt_dt')) AS missing_updated_time,
       NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = ('public.' || quote_ident(t.table_name))::regclass AND g.tgname = 'wealth_audit_cols') AS missing_trigger
FROM information_schema.tables t
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND t.table_name LIKE 'wealth\_%'
  AND t.table_name NOT IN ('wealth_schema_migrations', 'wealth_audit_log', 'wealth_data_version', 'wealth_role_menus')
  AND (NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name = 'crtd_by')
    OR NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name = 'updt_by')
    OR NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name IN ('created_at', 'crtd_dt'))
    OR NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = t.table_name AND c.column_name IN ('updated_at', 'updt_dt'))
    OR NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = ('public.' || quote_ident(t.table_name))::regclass AND g.tgname = 'wealth_audit_cols'))
ORDER BY t.table_name;

-- Duplicate time columns: a table must not have both created_at and crtd_dt (or updated_at and updt_dt). Should return 0 rows.
SELECT c1.table_name, 'created_at and crtd_dt' AS duplicated
FROM information_schema.columns c1 JOIN information_schema.columns c2 ON c2.table_schema = c1.table_schema AND c2.table_name = c1.table_name
WHERE c1.table_schema = 'public' AND c1.column_name = 'created_at' AND c2.column_name = 'crtd_dt'
UNION ALL
SELECT c1.table_name, 'updated_at and updt_dt'
FROM information_schema.columns c1 JOIN information_schema.columns c2 ON c2.table_schema = c1.table_schema AND c2.table_name = c1.table_name
WHERE c1.table_schema = 'public' AND c1.column_name = 'updated_at' AND c2.column_name = 'updt_dt';
