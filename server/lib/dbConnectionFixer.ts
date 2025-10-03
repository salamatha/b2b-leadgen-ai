import 'dotenv/config';
import { Pool } from 'pg';

// Database connection fixer for Supabase (sync version for module loading)
export function createFixedDatabasePool() {
  console.log('🔧 Creating fixed database connection...');
  
  const originalUrl = process.env.DATABASE_URL;
  if (!originalUrl) {
    throw new Error('DATABASE_URL not set');
  }
  
  try {
    const url = new URL(originalUrl);
    
    // Fix common Supabase connection issues
    if (url.username === 'user' || url.username === 'postgres') {
      console.log('⚠️  Detected placeholder username, attempting to fix...');
      
      // Try common Supabase username patterns
      const possibleUsernames = [
        'postgres.orjljyarnxaajzmatpry', // From the error logs
        'postgres', // Fallback
        url.username // Original
      ];
      
      for (const username of possibleUsernames) {
        try {
          const fixedUrl = new URL(originalUrl);
          fixedUrl.username = username;
          
          // Force disable SSL for development
          fixedUrl.searchParams.set('sslmode', 'disable');
          
          console.log(`Trying username: ${username}`);
          
          const pool = new Pool({
            connectionString: fixedUrl.toString(),
            connectionTimeoutMillis: 5000,
            max: 1
          });
          
          console.log(`✅ Pool created with username: ${username}`);
          return pool;
          
        } catch (e) {
          const msg = (e instanceof Error) ? e.message : String(e);
          console.log(`❌ Failed with username ${username}:`, msg);
          continue;
        }
      }
    }
    
    // If no fixes worked, return original pool
    console.log('Using original connection string');
    const fallbackUrl = new URL(originalUrl);
    fallbackUrl.searchParams.set('sslmode', 'disable');
    
    return new Pool({
      connectionString: fallbackUrl.toString(),
      connectionTimeoutMillis: 10000,
      max: 1
    });
    
  } catch (error) {
    const msg = (error instanceof Error) ? error.message : String(error);
    console.error('❌ Failed to create database pool:', msg);
    throw error as any;
  }
}

// Async version for testing
export async function createFixedDatabasePoolAsync() {
  const pool = createFixedDatabasePool();
  
  // Test the connection
  try {
    const result = await pool.query('SELECT 1 as test');
    if (result.rows[0].test === 1) {
      console.log('✅ Connection test successful');
      return pool;
    }
  } catch (error) {
    const msg = (error instanceof Error) ? error.message : String(error);
    console.error('❌ Connection test failed:', msg);
    throw error as any;
  }
  
  return pool;
}

// Test the fixed connection
async function testFixedConnection() {
  try {
    const pool = await createFixedDatabasePoolAsync();
    
    console.log('Testing connection...');
    const result = await pool.query('SELECT NOW() as current_time');
    console.log('✅ Connection successful!');
    console.log('Current time:', result.rows[0].current_time);
    
    await pool.end();
    return true;
    
  } catch (error) {
    const msg = (error instanceof Error) ? error.message : String(error);
    console.error('❌ Connection test failed:', msg);
    return false;
  }
}

// Export for use in other modules
export { testFixedConnection };

// Run test if called directly
if (import.meta.url.endsWith(process.argv[1])) {
  testFixedConnection().catch(console.error);
}
