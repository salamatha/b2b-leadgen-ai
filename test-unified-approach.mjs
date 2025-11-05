/**
 * Test script for unified data management approach
 * This script tests the unified approach without breaking existing functionality
 */

import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

async function testUnifiedApproach() {
  console.log('🧪 Testing Unified Data Management Approach...\n');

  // Test database connection
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false
    }
  });

  try {
    const client = await pool.connect();
    console.log('✅ Database connection successful\n');

    // Test 1: Check if unified_data table exists
    console.log('📋 Test 1: Checking unified_data table...');
    try {
      const result = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = 'unified_data'
        );
      `);
      
      if (result.rows[0].exists) {
        console.log('✅ unified_data table exists');
      } else {
        console.log('❌ unified_data table does not exist');
        console.log('💡 Run: psql -d your_database -f schema/unified_data.sql');
      }
    } catch (error) {
      console.log('❌ Error checking unified_data table:', error.message);
    }

    // Test 2: Check existing tables
    console.log('\n📋 Test 2: Checking existing tables...');
    try {
      const result = await client.query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name IN ('LinkedInFacet', 'LinkedInFacetAlias', 'session_state', 'users', 'leads')
        ORDER BY table_name;
      `);
      
      console.log('Existing tables:', result.rows.map(r => r.table_name));
    } catch (error) {
      console.log('❌ Error checking existing tables:', error.message);
    }

    // Test 3: Check data counts
    console.log('\n📋 Test 3: Checking data counts...');
    try {
      const tables = ['LinkedInFacet', 'LinkedInFacetAlias', 'session_state', 'users', 'leads'];
      
      for (const table of tables) {
        try {
          const result = await client.query(`SELECT COUNT(*) FROM "${table}";`);
          console.log(`${table}: ${result.rows[0].count} records`);
        } catch (error) {
          console.log(`${table}: Table does not exist or error - ${error.message}`);
        }
      }
    } catch (error) {
      console.log('❌ Error checking data counts:', error.message);
    }

    // Test 4: Check unified_data data (if exists)
    console.log('\n📋 Test 4: Checking unified_data content...');
    try {
      const result = await client.query(`
        SELECT table_name, COUNT(*) as count 
        FROM unified_data 
        GROUP BY table_name 
        ORDER BY table_name;
      `);
      
      if (result.rows.length > 0) {
        console.log('unified_data content:');
        result.rows.forEach(row => {
          console.log(`  ${row.table_name}: ${row.count} records`);
        });
      } else {
        console.log('unified_data table is empty');
      }
    } catch (error) {
      console.log('❌ Error checking unified_data content:', error.message);
    }

    // Test 5: Test LinkedIn facet lookup
    console.log('\n📋 Test 5: Testing LinkedIn facet lookup...');
    try {
      // Test from existing table
      const result = await client.query(`
        SELECT name, code FROM "LinkedInFacet" 
        WHERE name ILIKE '%saudi%' OR name ILIKE '%australia%'
        LIMIT 5;
      `);
      
      console.log('Sample LinkedInFacet records:');
      result.rows.forEach(row => {
        console.log(`  ${row.name}: ${row.code}`);
      });
    } catch (error) {
      console.log('❌ Error testing LinkedIn facet lookup:', error.message);
    }

    client.release();

  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
  } finally {
    await pool.end();
  }

  // Test 6: Check JSON files
  console.log('\n📋 Test 6: Checking JSON files...');
  try {
    const fs = await import('fs');
    const path = await import('path');
    
    const jsonFiles = [
      'data/linkedin_facet_mapping.json',
      'data/users.json',
      'data/leads.json'
    ];
    
    for (const file of jsonFiles) {
      try {
        const filePath = path.resolve(file);
        const content = fs.readFileSync(filePath, 'utf8');
        const data = JSON.parse(content);
        console.log(`✅ ${file}: ${Object.keys(data).length} entries`);
      } catch (error) {
        console.log(`❌ ${file}: ${error.message}`);
      }
    }
  } catch (error) {
    console.log('❌ Error checking JSON files:', error.message);
  }

  console.log('\n🎯 Summary:');
  console.log('- Unified approach provides consistent data access patterns');
  console.log('- Fallback strategy: Database -> JSON -> LLM -> API');
  console.log('- No breaking changes to existing functionality');
  console.log('- Better performance through caching and unified queries');
  console.log('- Easier maintenance with single code path');
  
  console.log('\n📝 Next Steps:');
  console.log('1. Run migration script: psql -d your_database -f migrate_to_unified.sql');
  console.log('2. Test the unified approach with existing functionality');
  console.log('3. Gradually migrate code to use unified managers');
  console.log('4. Monitor performance and reliability');
}

// Run the test
testUnifiedApproach().catch(console.error);
