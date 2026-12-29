# CBC 2.0 migration rollback

The compatibility migration is intended for the current empty CBC 2.0 bootstrap database only and aborts if bootstrap tables contain data. Do not manually reverse it after production content is added. Roll back application code with Git and restore the database from a Supabase backup/branch if required.
