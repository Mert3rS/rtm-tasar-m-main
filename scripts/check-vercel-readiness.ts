import type { PostgresAdapter } from '@payloadcms/db-postgres'

// A read-only production release gate. Migrations are reviewed and applied separately.
// Vercel keeps the current production deployment when this check fails.
if (process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'production') {
  console.log('Production readiness check skipped outside Vercel production.')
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
      'Vercel production readiness check failed. Verify server configuration, database connectivity, and the reviewed project/media schema. This check performs no schema or content writes.',
    )
    process.exitCode = 1
  } finally {
    if (pool) await pool.end()
  }
}
