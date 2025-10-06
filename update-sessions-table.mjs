import pg from 'pg';

const { Pool } = pg;

// Create database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false // Disable SSL for local development
});

async function updateSessionsTable() {
  console.log('🔧 Updating LinkedIn Sessions table...\n');

  try {
    // Test connection first
    console.log('🔍 Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');

    // Read the SQL file
    const fs = await import('fs');
    const sqlContent = fs.readFileSync('update-linkedin-sessions-table.sql', 'utf8');
    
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

    // Verify the table structure
    console.log('\n🔍 Verifying table structure...');
    const columns = await pool.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'linkedin_sessions'
      ORDER BY ordinal_position;
    `);
    
    console.log('Current table columns:');
    columns.rows.forEach(row => {
      console.log(`   - ${row.column_name}: ${row.data_type} ${row.is_nullable === 'NO' ? '(NOT NULL)' : ''}`);
    });

    // Check if view exists
    const viewCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.views 
        WHERE table_name = 'linkedin_sessions_with_screenshots'
      );
    `);
    
    const viewExists = viewCheck.rows[0].exists;
    console.log(`\nView exists: ${viewExists ? '✅' : '❌'}`);

    console.log('\n✅ LinkedIn Sessions table update completed!');

  } catch (error) {
    console.error('❌ Error updating table:', error.message);
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      console.error('   💡 Database connection failed. Check your DATABASE_URL environment variable.');
    } else if (error.message.includes('password must be a string')) {
      console.error('   💡 Database authentication issue. Check your DATABASE_URL format.');
    }
  } finally {
    await pool.end();
  }
}

updateSessionsTable();
