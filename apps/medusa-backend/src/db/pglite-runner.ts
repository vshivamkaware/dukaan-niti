import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { Pool } from 'pg';

export interface EmbeddedPostgresHandle {
  connectionString: string;
  pool: Pool;
  stop: () => Promise<void>;
}

/**
 * Starts a real PostgreSQL wire-protocol server backed by PGlite on 127.0.0.1.
 * Used for zero-config local Windows dev and automated CI Postgres/Medusa tests
 * whenever an external DATABASE_URL Postgres server is not running.
 */
export async function startEmbeddedPostgres(options?: {
  port?: number;
  dataDir?: string;
}): Promise<EmbeddedPostgresHandle> {
  const port = options?.port ?? 5439;
  const db = new PGlite(options?.dataDir);
  await db.waitReady;

  const socketServer = new PGLiteSocketServer({
    db,
    host: '127.0.0.1',
    port,
    maxConnections: 10,
  });
  await socketServer.start();

  const connectionString = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
  const pool = new Pool({ connectionString });

  return {
    connectionString,
    pool,
    stop: async () => {
      await pool.end();
      await socketServer.stop();
      await db.close();
    },
  };
}
