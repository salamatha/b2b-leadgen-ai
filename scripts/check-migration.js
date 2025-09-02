import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config();

async function checkMigration() {
  const prisma = new PrismaClient();
  
  try {
    // Check all columns in the table
    const result = await prisma.$queryRaw`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns 
      WHERE table_name = 'linkedin_sessions' 
      ORDER BY ordinal_position;
    `;
    
    console.log('All columns in linkedin_sessions table:');
    console.table(result);
    
    // Try to query storage_state specifically
    try {
      const storageCheck = await prisma.$queryRaw`
        SELECT storage_state FROM linkedin_sessions LIMIT 1;
      `;
      console.log('\n✅ storage_state column exists and is accessible');
    } catch (error) {
      console.log('\n❌ storage_state column issue:', error.message);
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkMigration();
