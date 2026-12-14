import pg from 'pg';
import { readFile } from 'node:fs/promises';

const { Pool } = pg;
pg.types.setTypeParser(20, Number); // BIGINT → nombre JS
// NEON_DATABASE_URL (base gratuite sans date limite) passe avant la base Render du blueprint.
const url = (process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || 'postgres://postgres@localhost/swikna')
  .replace(/[?&]channel_binding=[^&]*/, '').replace(/\?&/, '?');
export const pool = new Pool({
  connectionString: url,
  max: 10,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

export const q = (text, params) => pool.query(text, params);
export const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;
export const many = async (text, params) => (await pool.query(text, params)).rows;

export async function migrate() {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}
