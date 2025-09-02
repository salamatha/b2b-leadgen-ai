import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config();

async function checkExistingData() {
  const prisma = new PrismaClient();
  
  try {
    console.log('Checking existing data in linkedin_sessions table...');
    
    // Get all sessions
    const sessions = await prisma.linkedin_sessions.findMany();
    console.log(`Found ${sessions.length} sessions`);
    
    if (sessions.length > 0) {
      console.log('Sample session data:');
      sessions.forEach((session, index) => {
        console.log(`Session ${index + 1}:`);
        console.log(`  ID: ${session.id} (type: ${typeof session.id})`);
        console.log(`  User ID: ${session.user_id} (type: ${typeof session.user_id})`);
        console.log(`  Name: ${session.name}`);
        console.log(`  Email: ${session.email}`);
        console.log(`  Is Active: ${session.is_active}`);
        console.log(`  Created: ${session.created_at}`);
        console.log('---');
      });
    }
    
    // Check if there are any sessions with invalid data types
    try {
      const rawSessions = await prisma.$queryRaw`
        SELECT id, user_id, name, email, is_active, created_at 
        FROM linkedin_sessions 
        LIMIT 5;
      `;
      console.log('Raw database data:');
      console.table(rawSessions);
    } catch (error) {
      console.error('Error querying raw data:', error.message);
    }
    
  } catch (error) {
    console.error('Error checking existing data:', error.message);
    console.error('Error details:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkExistingData();
