import type { PostgresAdapter } from '@payloadcms/db-postgres'

// Read-only by default. The explicit release command may apply only the reviewed
// additive coordinate change in production. Never run adapter push or the chain.
// Vercel keeps the current production deployment when this step fails.
if (process.env.VERCEL !== '1') {
  console.log('Vercel release check skipped outside Vercel.')
} else {
  let pool: PostgresAdapter['pool'] | undefined
  try {
    if (process.env.NODE_ENV !== 'production') {
      throw new Error('Production mode required')
    }
    if (!process.env.DATABASE_URI || !process.env.PAYLOAD_SECRET) {
      throw new Error('Server configuration missing')
    }
    const storeID = process.env.BLOB_READ_WRITE_TOKEN?.match(
      /^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i,
    )?.[1]
    if (storeID?.toLowerCase() !== '1qldjncltmptxwup') {
      throw new Error('Existing media store required')
    }

    const [{ getPayload }, { default: config }] = await Promise.all([
      import('payload'),
      import('../src/payload.config'),
    ])
    const payload = await getPayload({ config, disableDBConnect: true, disableOnInit: true })
    if (!payload.db.pg) throw new Error('PostgreSQL adapter required')
    // Reuse the existing adapter's driver without connecting Payload itself:
    // schema push, automatic DB creation, migrations, and onInit are never run.
    pool = new payload.db.pg.Pool({
      ...payload.db.poolOptions,
      max: 1,
      connectionTimeoutMillis: 15000,
    })
    if (
      process.argv.includes('--prepare-coordinates') &&
      process.env.VERCEL_ENV === 'production'
    ) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        // Transaction-local settings also work through transaction poolers;
        // do not send statement_timeout as an unsupported startup parameter.
        await client.query("SET LOCAL statement_timeout = '15s'")
        await client.query("SET LOCAL lock_timeout = '5s'")
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtext('rtm_project_coordinates_20261115'))",
        )
        // Inspect only schema metadata. Reject missing base tables and incompatible
        // pre-existing columns before making any changes to this populated DB.
        const schema = await client.query<{ table_name: string; column_name: string; data_type: string }>(`
          SELECT table_name, column_name, data_type
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name IN ('projects', '_projects_v')
        `)
        const requiredColumns = [
          { table: 'projects', name: 'globe_latitude' },
          { table: 'projects', name: 'globe_longitude' },
          { table: '_projects_v', name: 'version_globe_latitude' },
          { table: '_projects_v', name: 'version_globe_longitude' },
        ]
        for (const column of requiredColumns) {
          if (!schema.rows.some((row) => row.table_name === column.table && row.column_name === 'id')) {
            throw new Error('Required project tables are missing')
          }
          const existing = schema.rows.find(
            (row) => row.table_name === column.table && row.column_name === column.name,
          )
          if (existing && existing.data_type !== 'numeric') {
            throw new Error('Existing coordinate column has an incompatible type')
          }
        }
        const missing = requiredColumns.filter(
          (column) => !schema.rows.some(
            (row) => row.table_name === column.table && row.column_name === column.name,
          ),
        )
        if (missing.length) {
          // Exactly the additive up change from 20261115_081057, made repeatable
          // for databases whose baseline was previously managed using push.
          // No baseline adoption, migration-history write, content write, or down.
          await client.query(`
            ALTER TABLE "public"."projects" ADD COLUMN IF NOT EXISTS "globe_latitude" numeric;
            ALTER TABLE "public"."projects" ADD COLUMN IF NOT EXISTS "globe_longitude" numeric;
            ALTER TABLE "public"."_projects_v" ADD COLUMN IF NOT EXISTS "version_globe_latitude" numeric;
            ALTER TABLE "public"."_projects_v" ADD COLUMN IF NOT EXISTS "version_globe_longitude" numeric;
          `)
        }
        await client.query('COMMIT')
        console.log(`Coordinate release preparation passed (${missing.length} missing columns added).`)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    }
    // Fixed SELECT statements validate both published and draft schemas without
    // reading personal data, changing content, or touching migration history.
    await pool.query({
      text: `
        BEGIN READ ONLY;
        SET LOCAL statement_timeout = '15s';
        SELECT globe_latitude, globe_longitude FROM projects LIMIT 0;
        SELECT version_globe_latitude, version_globe_longitude FROM _projects_v LIMIT 0;
        SELECT prefix, _objectkey FROM media LIMIT 0;
        ROLLBACK;
      `,
    })
    console.log('Vercel release check passed: project schema and existing media store are ready.')
  } catch {
    console.error(
      'Vercel release preparation failed. Verify server secrets, database connectivity, and the reviewed project/media schema. No content was changed; the full migration chain was not run.',
    )
    process.exitCode = 1
  } finally {
    if (pool) await pool.end()
  }
}
