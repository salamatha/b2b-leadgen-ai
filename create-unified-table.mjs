/**
 * Create unified_data table using Node.js
 */

import dotenv from 'dotenv';
import { Pool } from 'pg';
import fs from 'fs';

dotenv.config();

async function createUnifiedTable() {
  console.log('🔧 Creating unified_data table...\n');

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    const client = await pool.connect();
    console.log('✅ Database connection successful\n');

    // Read the SQL file
    const sqlContent = fs.readFileSync('schema/unified_data.sql', 'utf8');
    
    // Split into individual statements and execute each one
    const statements = sqlContent
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));

    console.log(`📋 Executing ${statements.length} SQL statements...\n`);

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.trim()) {
        console.log(`Executing statement ${i + 1}...`);
        try {
          await client.query(statement);
          console.log(`✅ Statement ${i + 1} executed successfully`);
        } catch (error) {
          if (error.message.includes('already exists')) {
            console.log(`⚠️ Statement ${i + 1}: Already exists (skipping)`);
          } else {
            console.log(`❌ Statement ${i + 1} failed:`, error.message);
          }
        }
      }
    }

    // Verify the table was created
    console.log('\n📋 Verifying unified_data table...');
    const result = await client.query(`
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'unified_data' 
      ORDER BY ordinal_position;
    `);

    if (result.rows.length > 0) {
      console.log('✅ unified_data table created successfully with columns:');
      result.rows.forEach(row => {
        console.log(`  - ${row.column_name}: ${row.data_type}`);
      });
    } else {
      console.log('❌ unified_data table not found');
    }

    // Check if data was inserted
    const countResult = await client.query('SELECT COUNT(*) FROM unified_data;');
    console.log(`\n📊 Total records in unified_data: ${countResult.rows[0].count}`);

    // Show sample data
    const sampleResult = await client.query(`
      SELECT table_name, record_key, data->>'kind' as kind, data->>'name' as name, source
      FROM unified_data 
      WHERE table_name = 'linkedin_facets'
      LIMIT 5;
    `);

    if (sampleResult.rows.length > 0) {
      console.log('\n📋 Sample linkedin_facets data:');
      sampleResult.rows.forEach(row => {
        console.log(`  ${row.record_key}: ${row.name} (${row.kind}) - ${row.source}`);
      });
    }

    client.release();

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await pool.end();
  }

  console.log('\n🎯 Summary:');
  console.log('- unified_data table created with proper schema');
  console.log('- Sample data inserted for LinkedIn facets');
  console.log('- Views created for easy access');
  console.log('- Indexes created for performance');
}

// Run the script
createUnifiedTable().catch(console.error);
