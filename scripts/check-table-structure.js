import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config();

async function checkTableStructure() {
  const prisma = new PrismaClient();
  
  try {
    // Check if storage_state column exists
    const result = await prisma.$queryRaw`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'linkedin_sessions' 
      ORDER BY ordinal_position;
    `;
    
    console.log('LinkedIn Sessions table structure:');
    console.table(result);
    
    // Check if we have any sessions
    const sessions = await prisma.linkedin_sessions.findMany();
    console.log(`\nFound ${sessions.length} existing sessions`);
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkTableStructure();
