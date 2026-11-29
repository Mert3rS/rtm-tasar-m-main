import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Additive only: project coordinates override the related city's marker without changing existing data.
// Local development uses adapter push; do not run the migration chain on that database.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "globe_latitude" numeric;
  ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "globe_longitude" numeric;
  ALTER TABLE "_projects_v" ADD COLUMN IF NOT EXISTS "version_globe_latitude" numeric;
  ALTER TABLE "_projects_v" ADD COLUMN IF NOT EXISTS "version_globe_longitude" numeric;`)
}

// Rollback removes only the optional project-level coordinates; city coordinates remain intact.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "projects" DROP COLUMN "globe_latitude";
  ALTER TABLE "projects" DROP COLUMN "globe_longitude";
  ALTER TABLE "_projects_v" DROP COLUMN "version_globe_latitude";
  ALTER TABLE "_projects_v" DROP COLUMN "version_globe_longitude";`)
}
