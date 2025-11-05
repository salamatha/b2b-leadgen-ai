const { Pool } = require('pg');

const OLD_ID = process.env.OLD_ID || 'de329cf8-dbf9-485c-afa0-ab83278f883d';
const NEW_ID = process.env.NEW_ID || '36e77ed3-6661-475a-af1d-46cf92251ef3';

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres.orjljyarnxaajzmatpry:b2bLeadGeneration@aws-1-ap-south-1.pooler.supabase.com:5432/postgres',
    ssl: { rejectUnauthorized: false }
  });

  const client = await pool.connect();
  try {
    console.log('OLD_ID:', OLD_ID);
    console.log('NEW_ID:', NEW_ID);

    const sql = "SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'user_id' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name";
    const tablesRes = await client.query(sql);
    const tables = tablesRes.rows.map(r => r.table_name);
    console.log('Tables with user_id column:', tables);

    await client.query('BEGIN');
    const summary = [];

    for (const table of tables) {
      try {
        const check = await client.query(`SELECT COUNT(*) AS cnt FROM ${table} WHERE user_id = $1`, [OLD_ID]);
        const toUpdate = parseInt(check.rows[0].cnt || '0', 10);
        if (toUpdate > 0) {
          const upd = await client.query(`UPDATE ${table} SET user_id = $1 WHERE user_id = $2`, [NEW_ID, OLD_ID]);
          summary.push({ table, updated: upd.rowCount });
          console.log(`Updated ${upd.rowCount} row(s) in ${table}`);
        } else {
          summary.push({ table, updated: 0 });
        }
      } catch (e) {
        console.warn(`Skipped ${table}: ${e.message}`);
      }
    }

    await client.query('COMMIT');

    console.log('\nSummary (table: updated_rows):');
    for (const s of summary) console.log(`${s.table}: ${s.updated}`);
  } catch (e) {
    console.error('Error, rolling back:', e.message);
    try { await client.query('ROLLBACK'); } catch {}
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => { console.error(err); process.exit(1); });
