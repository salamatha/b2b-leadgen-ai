// Test database connection without Prisma client
import pkg from 'pg';
import dotenv from 'dotenv';

const { Pool } = pkg;
dotenv.config();

async function testDatabaseConnection() {
  console.log('Testing database connection...');
  
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: false
  });

  try {
    // Test basic connection
    const client = await pool.connect();
    console.log('✅ Database connection successful!');
    
    // Check if tables exist
    const tablesQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `;
    
    const tablesResult = await client.query(tablesQuery);
    console.log('\n📋 Existing tables:');
    tablesResult.rows.forEach(row => {
      console.log(`  - ${row.table_name}`);
    });
    
    // Check if LinkedInFacet table exists and has data
    try {
      const facetQuery = 'SELECT * FROM "LinkedInFacet" LIMIT 5;';
      const facetResult = await client.query(facetQuery);
      console.log('\n🔍 LinkedInFacet table data:');
      console.log(`  Found ${facetResult.rows.length} rows`);
      facetResult.rows.forEach(row => {
        console.log(`    - ${row.kind}: ${row.name} (${row.code})`);
      });
    } catch (error) {
      console.log('\n❌ LinkedInFacet table not found or empty');
      console.log('   This is expected if tables haven\'t been created yet');
    }
    
    // Check if LinkedInFacetAlias table exists and has data
    try {
      const aliasQuery = 'SELECT * FROM "LinkedInFacetAlias" LIMIT 5;';
      const aliasResult = await client.query(aliasQuery);
      console.log('\n🏷️ LinkedInFacetAlias table data:');
      console.log(`  Found ${aliasResult.rows.length} rows`);
      aliasResult.rows.forEach(row => {
        console.log(`    - Alias: ${row.alias} (normalized: ${row.normalized})`);
      });
    } catch (error) {
      console.log('\n❌ LinkedInFacetAlias table not found or empty');
    }
    
    client.release();
    
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
  } finally {
    await pool.end();
  }
}

testDatabaseConnection().catch(console.error);
