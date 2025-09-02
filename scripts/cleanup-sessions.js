import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config();

async function cleanupSessions() {
  const prisma = new PrismaClient();
  
  try {
    console.log('Cleaning up existing sessions...');
    
    // Delete all existing sessions to start fresh
    const deletedSessions = await prisma.linkedin_sessions.deleteMany({});
    console.log(`Deleted ${deletedSessions.count} existing sessions`);
    
    console.log('✅ Database is now clean and ready for new sessions');
    
  } catch (error) {
    console.error('Error cleaning up sessions:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

cleanupSessions();
