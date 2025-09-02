import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config();

async function checkStorageState() {
  const prisma = new PrismaClient();
  
  try {
    console.log('Checking storage_state column...');
    
    // Check if storage_state column exists and has data
    const result = await prisma.$queryRaw`
      SELECT id, name, storage_state 
      FROM linkedin_sessions 
      LIMIT 1;
    `;
    
    console.log('Storage state data:');
    console.table(result);
    
    // Try to find sessions with null storage_state
    const nullStorageSessions = await prisma.$queryRaw`
      SELECT id, name, storage_state 
      FROM linkedin_sessions 
      WHERE storage_state IS NULL;
    `;
    
    console.log(`\nSessions with null storage_state: ${nullStorageSessions.length}`);
    if (nullStorageSessions.length > 0) {
      console.table(nullStorageSessions);
    }
    
  } catch (error) {
    console.error('Error checking storage_state:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkStorageState();
