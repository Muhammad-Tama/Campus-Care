import pg from "pg";
import { env } from "./env.js";

const { Pool } = pg;

const useSsl =
  Boolean(env.db.connectionString) &&
  !/localhost|127\.0\.0\.1/i.test(env.db.connectionString);

export const pool = new Pool(
  env.db.connectionString
    ? {
        connectionString: env.db.connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        min: env.db.min,
        max: env.db.max,
      }
    : {
        host: env.db.host,
        port: env.db.port,
        database: env.db.database,
        user: env.db.user,
        password: env.db.password,
        min: env.db.min,
        max: env.db.max,
      }
);

/**
 * Run a parameterized SQL query on the pool.
 */
export function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Execute a callback inside a PostgreSQL transaction (BEGIN ... COMMIT / ROLLBACK).
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback failure when connection is already broken.
    }
    throw error;
  } finally {
    client.release();
  }
}
