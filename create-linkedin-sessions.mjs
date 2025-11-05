import pg from 'pg';
import fs from 'fs';

const { Pool } = pg;

// Create database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function createLinkedInSessions() {
  console.log('🔧 Creating LinkedIn Sessions tables...\n');

  try {
    // Read the SQL file
    const sqlContent = fs.readFileSync('create-linkedin-sessions-enhanced.sql', 'utf8');
    
    // Split into individual statements (basic split on semicolon)
    const statements = sqlContent
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));

    console.log(`Found ${statements.length} SQL statements to execute`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.trim()) {
        try {
          console.log(`\n📝 Executing statement ${i + 1}...`);
          console.log(`   ${statement.substring(0, 100)}${statement.length > 100 ? '...' : ''}`);
          
          await pool.query(statement);
          console.log(`   ✅ Success`);
        } catch (error) {
          console.log(`   ⚠️  Warning: ${error.message}`);
          // Continue with other statements
        }
      }
    }

    // Verify tables were created
    console.log('\n🔍 Verifying table creation...');
    
    const tablesToCheck = ['linkedin_sessions', 'linkedin_login_screenshots'];
    const viewsToCheck = ['linkedin_sessions_with_screenshots'];

    for (const table of tablesToCheck) {
      const result = await pool.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        );
      `, [table]);
      
      const exists = result.rows[0].exists;
      console.log(`   ${table}: ${exists ? '✅' : '❌'}`);
    }

    for (const view of viewsToCheck) {
      const result = await pool.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.views 
          WHERE table_name = $1
        );
      `, [view]);
      
      const exists = result.rows[0].exists;
      console.log(`   ${view}: ${exists ? '✅' : '❌'}`);
    }

    console.log('\n✅ LinkedIn Sessions tables creation completed!');

  } catch (error) {
    console.error('❌ Error creating tables:', error.message);
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      console.error('   💡 Database connection failed. Check your DATABASE_URL environment variable.');
    }
  } finally {
    await pool.end();
  }
}

createLinkedInSessions();
