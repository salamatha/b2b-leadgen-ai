import pg from 'pg';

const { Pool } = pg;

// Create database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function testLinkedInSessions() {
  console.log('🧪 Testing LinkedIn Sessions Table...\n');

  try {
    // Test 1: Check if table exists
    console.log('1. Checking if linkedin_sessions table exists...');
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'linkedin_sessions'
      );
    `);
    
    const tableExists = tableCheck.rows[0].exists;
    console.log(`   Table exists: ${tableExists ? '✅' : '❌'}`);
    
    if (!tableExists) {
      console.log('   ❌ linkedin_sessions table does not exist.');
      console.log('   📋 To create the table, run:');
      console.log('      psql $DATABASE_URL -f create-linkedin-sessions-enhanced.sql');
      console.log('      OR execute the SQL manually in your database.');
      return;
    }

    // Test 2: Check table structure
    console.log('\n2. Checking table structure...');
    const structureCheck = await pool.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'linkedin_sessions'
      ORDER BY ordinal_position;
    `);
    
    console.log('   Table columns:');
    structureCheck.rows.forEach(row => {
      console.log(`   - ${row.column_name}: ${row.data_type} ${row.is_nullable === 'NO' ? '(NOT NULL)' : ''}`);
    });

    // Test 3: Check if linkedin_login_screenshots table exists
    console.log('\n3. Checking if linkedin_login_screenshots table exists...');
    const screenshotsCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'linkedin_login_screenshots'
      );
    `);
    
    const screenshotsExists = screenshotsCheck.rows[0].exists;
    console.log(`   Screenshots table exists: ${screenshotsExists ? '✅' : '❌'}`);

    // Test 4: Check if view exists
    console.log('\n4. Checking if linkedin_sessions_with_screenshots view exists...');
    const viewCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.views 
        WHERE table_name = 'linkedin_sessions_with_screenshots'
      );
    `);
    
    const viewExists = viewCheck.rows[0].exists;
    console.log(`   View exists: ${viewExists ? '✅' : '❌'}`);

    // Test 5: Test view query
    if (viewExists) {
      console.log('\n5. Testing view query...');
      const viewTest = await pool.query(`
        SELECT * FROM linkedin_sessions_with_screenshots LIMIT 1;
      `);
      
      console.log(`   View query successful: ✅ (${viewTest.rows.length} rows)`);
      
      if (viewTest.rows.length > 0) {
        console.log('   Sample view columns:', Object.keys(viewTest.rows[0]));
      }
    }

    // Test 6: Check for sample data
    console.log('\n6. Checking for existing sessions...');
    const sessionCount = await pool.query(`
      SELECT COUNT(*) as count FROM linkedin_sessions;
    `);
    
    const count = parseInt(sessionCount.rows[0].count);
    console.log(`   Existing sessions: ${count}`);

    if (count > 0) {
      console.log('\n   Sample sessions:');
      const sampleSessions = await pool.query(`
        SELECT id, session_name, email, session_status, created_at 
        FROM linkedin_sessions 
        ORDER BY created_at DESC 
        LIMIT 3;
      `);
      
      sampleSessions.rows.forEach((session, index) => {
        console.log(`   ${index + 1}. ${session.session_name} (${session.session_status}) - ${session.email || 'No email'}`);
      });
    }

    // Test 7: Test RLS policies
    console.log('\n7. Checking RLS policies...');
    const rlsCheck = await pool.query(`
      SELECT policyname, permissive, roles, cmd, qual 
      FROM pg_policies 
      WHERE tablename = 'linkedin_sessions';
    `);
    
    if (rlsCheck.rows.length > 0) {
      console.log('   RLS policies:');
      rlsCheck.rows.forEach(policy => {
        console.log(`   - ${policy.policyname}: ${policy.cmd} for ${policy.roles.join(', ')}`);
      });
    } else {
      console.log('   No RLS policies found');
    }

    console.log('\n✅ LinkedIn Sessions table test completed successfully!');
    
    if (!tableExists || !screenshotsExists || !viewExists) {
      console.log('\n⚠️  Some components are missing. To create them:');
      console.log('   📋 Execute the SQL in create-linkedin-sessions-enhanced.sql');
      console.log('   🔗 Or run: psql $DATABASE_URL -f create-linkedin-sessions-enhanced.sql');
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      console.error('   💡 Database connection failed. Check your DATABASE_URL environment variable.');
    }
  } finally {
    await pool.end();
  }
}

testLinkedInSessions();
