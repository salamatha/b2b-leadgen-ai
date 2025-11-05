import pg from 'pg';

const { Pool } = pg;

// Create database connection with better error handling
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false // Disable SSL for local development
});

async function createSessionsTables() {
  console.log('🔧 Creating LinkedIn Sessions tables...\n');

  try {
    // Test connection first
    console.log('🔍 Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');

    // Create linkedin_sessions table
    console.log('📝 Creating linkedin_sessions table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS linkedin_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        session_name VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        storage_state JSONB NOT NULL,
        browser_data JSONB,
        profile_data JSONB,
        session_status VARCHAR(50) DEFAULT 'active' CHECK (session_status IN ('active', 'inactive', 'expired', 'error')),
        last_used_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, session_name)
      );
    `);
    console.log('✅ linkedin_sessions table created');

    // Create linkedin_login_screenshots table
    console.log('📝 Creating linkedin_login_screenshots table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS linkedin_login_screenshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id UUID NOT NULL,
        step_number INTEGER NOT NULL,
        step_name VARCHAR(255) NOT NULL,
        screenshot_path VARCHAR(500) NOT NULL,
        screenshot_data BYTEA,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(session_id, step_number)
      );
    `);
    console.log('✅ linkedin_login_screenshots table created');

    // Create indexes
    console.log('📝 Creating indexes...');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_user_id ON linkedin_sessions(user_id);');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_status ON linkedin_sessions(session_status);');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_linkedin_sessions_last_used ON linkedin_sessions(last_used_at);');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_linkedin_login_screenshots_session_id ON linkedin_login_screenshots(session_id);');
    console.log('✅ Indexes created');

    // Create view
    console.log('📝 Creating view...');
    await pool.query(`
      CREATE OR REPLACE VIEW linkedin_sessions_with_screenshots AS
      SELECT 
        ls.id,
        ls.user_id,
        ls.session_name,
        ls.email,
        ls.session_status,
        ls.last_used_at,
        ls.expires_at,
        ls.created_at,
        ls.updated_at,
        COUNT(lls.id) as screenshot_count,
        COALESCE(json_agg(
          json_build_object(
            'step_number', lls.step_number,
            'step_name', lls.step_name,
            'screenshot_path', lls.screenshot_path,
            'timestamp', lls.timestamp
          ) ORDER BY lls.step_number
        ) FILTER (WHERE lls.id IS NOT NULL), '[]'::json) as screenshots
      FROM linkedin_sessions ls
      LEFT JOIN linkedin_login_screenshots lls ON ls.id = lls.session_id
      GROUP BY ls.id, ls.user_id, ls.session_name, ls.email, ls.session_status, 
               ls.last_used_at, ls.expires_at, ls.created_at, ls.updated_at;
    `);
    console.log('✅ View created');

    // Verify tables
    console.log('\n🔍 Verifying table creation...');
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_name IN ('linkedin_sessions', 'linkedin_login_screenshots')
      ORDER BY table_name;
    `);
    
    console.log('Created tables:');
    tables.rows.forEach(row => {
      console.log(`  ✅ ${row.table_name}`);
    });

    const views = await pool.query(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_name = 'linkedin_sessions_with_screenshots';
    `);
    
    if (views.rows.length > 0) {
      console.log(`  ✅ ${views.rows[0].table_name} (view)`);
    }

    console.log('\n🎉 LinkedIn Sessions tables created successfully!');

  } catch (error) {
    console.error('❌ Error creating tables:', error.message);
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      console.error('   💡 Database connection failed. Check your DATABASE_URL environment variable.');
    } else if (error.message.includes('password must be a string')) {
      console.error('   💡 Database authentication issue. Check your DATABASE_URL format.');
    }
  } finally {
    await pool.end();
  }
}

createSessionsTables();
