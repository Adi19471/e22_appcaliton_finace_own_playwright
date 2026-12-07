import { createPool, type Pool, type PoolOptions, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env';

/** Thin wrapper around a mysql2 connection pool. One instance per Playwright worker. */
export class DbClient {
  private readonly pool: Pool;

  constructor(options: PoolOptions = env.db) {
    this.pool = createPool({ ...options, connectionLimit: 5, waitForConnections: true });
  }

  /** Runs a SELECT and returns the rows. Always pass values through `params` (never string-concatenate). */
  async query<T extends RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
    const [rows] = await this.pool.query<T[]>(sql, params);
    return rows;
  }

  /** Runs INSERT / UPDATE / DELETE and returns insertId, affectedRows, etc. */
  async execute(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
    const [result] = await this.pool.query<ResultSetHeader>(sql, params);
    return result;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
