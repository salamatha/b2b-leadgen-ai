/**
 * Unified Database Connection Module
 * Single source of truth for all database connections across the application
 */

import { Pool } from 'pg';

export interface DatabaseConfig {
  connectionString?: string;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  ssl?: boolean | { rejectUnauthorized?: boolean };
  max?: number;
  connectionTimeoutMillis?: number;
}

export class DatabaseManager {
  private static instance: DatabaseManager;
  private pool: Pool | null = null;
  private connectionAttempts = 0;
  private maxRetries = 3;

  private constructor() {}

  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  /**
   * Get database pool with multiple fallback strategies
   */
  async getPool(): Promise<Pool> {
    // Check if pool exists and is still valid
    if (this.pool && !this.pool.ended) {
      return this.pool;
    }
    
    // Reset pool if it was ended
    if (this.pool && this.pool.ended) {
      this.pool = null;
    }

    const configs = this.getConnectionConfigs();
    
    for (let i = 0; i < configs.length; i++) {
      try {
        console.log(`[DB] Attempting connection method ${i + 1}...`);
        this.pool = new Pool(configs[i]);
        
        // Test the connection
        const client = await this.pool.connect();
        await client.query('SELECT 1');
        client.release();
        
        console.log(`[DB] ✅ Connection method ${i + 1} successful`);
        this.connectionAttempts = 0;
        return this.pool;
        
      } catch (error) {
        console.log(`[DB] ❌ Connection method ${i + 1} failed:`, (error as Error)?.message);
        if (this.pool) {
          await this.pool.end();
          this.pool = null;
        }
      }
    }

    throw new Error('All database connection methods failed');
  }

  /**
   * Get connection configurations in order of preference
   */
  private getConnectionConfigs(): DatabaseConfig[] {
    const originalUrl = process.env.DATABASE_URL || "postgresql://postgres.orjljyarnxaajzmatpry:b2bLeadGeneration@aws-1-ap-south-1.pooler.supabase.com:5432/postgres";
    console.log(`[DB] Using DATABASE_URL: ${originalUrl.replace(/:[^:@]*@/, ':***@')}`);

    const configs: DatabaseConfig[] = [
      // Method 1: Direct connection (port 5432, no pooler)
      {
        connectionString: originalUrl.replace('6543', '5432').replace('pooler.', ''),
        ssl: { rejectUnauthorized: false },
        max: 10,
        connectionTimeoutMillis: 5000
      },
      
      // Method 2: Original pooled connection
      {
        connectionString: originalUrl,
        ssl: { rejectUnauthorized: false },
        max: 10,
        connectionTimeoutMillis: 5000
      },
      
      // Method 3: Direct hostname (no aws prefix)
      {
        connectionString: originalUrl.replace('aws-1-ap-south-1.pooler.supabase.com', 'db.orjljyarnxaajzmatpry.supabase.co'),
        ssl: { rejectUnauthorized: false },
        max: 10,
        connectionTimeoutMillis: 5000
      }
    ];

    return configs;
  }

  /**
   * Execute a query with automatic retry
   */
  async query<T = any>(text: string, params?: any[]): Promise<{ rows: T[]; rowCount: number }> {
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const pool = await this.getPool();
        const result = await pool.query(text, params);
        return { rows: result.rows || [], rowCount: result.rowCount || 0 };
      } catch (error) {
        const errorMessage = (error as Error)?.message || '';
        console.log(`[DB] Query attempt ${attempt} failed:`, errorMessage);
        
        if (attempt === this.maxRetries) {
          throw error;
        }
        
        // Reset pool on connection error or "ended" error
        if (this.isConnectionError(error) || errorMessage.includes('ended')) {
          console.log(`[DB] Resetting pool due to error: ${errorMessage}`);
          this.pool = null;
          // Don't await getPool here - let next iteration get fresh pool
        }
        
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
    
    throw new Error('Query failed after all retry attempts');
  }

  /**
   * Get a client from the pool
   */
  async getClient() {
    const pool = await this.getPool();
    return pool.connect();
  }

  /**
   * Check if error is connection-related
   */
  private isConnectionError(error: any): boolean {
    const message = error?.message?.toLowerCase() || '';
    return message.includes('connection') || 
           message.includes('timeout') || 
           message.includes('network') ||
           message.includes('ssl') ||
           message.includes('certificate') ||
           message.includes('ended') ||
           message.includes('pool');
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  /**
   * Get connection status
   */
  async getStatus(): Promise<{ connected: boolean; method?: string; error?: string }> {
    try {
      await this.getPool();
      return { connected: true, method: 'unified' };
    } catch (error) {
      return { 
        connected: false, 
        error: (error as Error)?.message 
      };
    }
  }
}

// Export singleton instance
export const database = DatabaseManager.getInstance();

// Export convenience functions
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const result = await database.query<T>(text, params);
  return result.rows || [];
}

export async function queryOne<T = any>(text: string, params?: any[]): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] || null;
}

export async function execute(text: string, params?: any[]): Promise<void> {
  await database.query(text, params);
}
