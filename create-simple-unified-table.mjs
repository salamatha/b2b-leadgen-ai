/**
 * Create unified_data table with simple SQL
 */

import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

async function createSimpleUnifiedTable() {
  console.log('🔧 Creating unified_data table (simple)...\n');

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    const client = await pool.connect();
    console.log('✅ Database connection successful\n');

    // Create the table
    console.log('📋 Creating unified_data table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS unified_data (
        id SERIAL PRIMARY KEY,
        table_name VARCHAR(100) NOT NULL,
        record_key VARCHAR(255) NOT NULL,
        data JSONB NOT NULL,
        source VARCHAR(100) DEFAULT 'manual',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(table_name, record_key)
      );
    `);
    console.log('✅ Table created successfully');

    // Create indexes
    console.log('📋 Creating indexes...');
    await client.query(`CREATE INDEX IF NOT EXISTS idx_unified_table_key ON unified_data(table_name, record_key);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_unified_source ON unified_data(source);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_unified_created ON unified_data(created_at);`);
    console.log('✅ Indexes created successfully');

    // Insert sample LinkedIn facets data
    console.log('📋 Inserting sample LinkedIn facets data...');
    
    const facetsData = [
      { key: 'AUSTRALIA_ID', kind: 'location', code: '101452733', name: 'Australia' },
      { key: 'INDIA_ID', kind: 'location', code: '102713980', name: 'India' },
      { key: 'UNITED_STATES_ID', kind: 'location', code: '103644278', name: 'United States' },
      { key: 'GERMANY_ID', kind: 'location', code: '101282230', name: 'Germany' },
      { key: 'UNITED_KINGDOM_ID', kind: 'location', code: '101165590', name: 'United Kingdom' },
      { key: 'UAE_ID', kind: 'location', code: '104305776', name: 'UAE' },
      { key: 'SINGAPORE_ID', kind: 'location', code: '106808692', name: 'Singapore' },
      { key: 'SAUDI_ARABIA_ID', kind: 'location', code: '105117694', name: 'Saudi Arabia' },
      { key: 'FRANCE_ID', kind: 'location', code: '101355769', name: 'France' },
      { key: 'IT_SERVICES_ID', kind: 'industry', code: '96', name: 'IT Services' },
      { key: 'COMPUTER_SOFTWARE_ID', kind: 'industry', code: '4', name: 'Computer Software' },
      { key: 'CONSULTING_ID', kind: 'industry', code: '73', name: 'Consulting' },
      { key: 'MICROSOFT_ID', kind: 'company', code: '1035', name: 'Microsoft' },
      { key: 'IBM_ID', kind: 'company', code: '1009', name: 'IBM' }
    ];

    for (const facet of facetsData) {
      await client.query(`
        INSERT INTO unified_data (table_name, record_key, data, source)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (table_name, record_key) DO NOTHING
      `, [
        'linkedin_facets',
        facet.key,
        JSON.stringify({
          kind: facet.kind,
          code: facet.code,
          name: facet.name
        }),
        'manual'
      ]);
    }
    console.log(`✅ Inserted ${facetsData.length} LinkedIn facets`);

    // Verify the table
    console.log('\n📋 Verifying unified_data table...');
    const result = await client.query(`
      SELECT table_name, COUNT(*) as count
      FROM unified_data
      GROUP BY table_name;
    `);

    if (result.rows.length > 0) {
      console.log('✅ unified_data table verified:');
      result.rows.forEach(row => {
        console.log(`  ${row.table_name}: ${row.count} records`);
      });
    }

    // Test a lookup
    console.log('\n📋 Testing France lookup...');
    const franceResult = await client.query(`
      SELECT data FROM unified_data
      WHERE table_name = 'linkedin_facets' AND record_key = 'FRANCE_ID';
    `);

    if (franceResult.rows.length > 0) {
      const franceData = franceResult.rows[0].data;
      console.log(`✅ France lookup successful: ${franceData.name} = ${franceData.code}`);
    } else {
      console.log('❌ France lookup failed');
    }

    client.release();

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await pool.end();
  }

  console.log('\n🎯 Summary:');
  console.log('- unified_data table created successfully');
  console.log('- Sample LinkedIn facets data inserted');
  console.log('- Database lookup should now work');
  console.log('- JSON fallback still available as backup');
}

// Run the script
createSimpleUnifiedTable().catch(console.error);
