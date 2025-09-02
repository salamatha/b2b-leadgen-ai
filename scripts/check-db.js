// Quick script to check if the database migration has been run
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

// Load environment variables from .env file
config();

async function checkDatabase() {
  const prisma = new PrismaClient();
  
  try {
    console.log("Checking database schema...");
    
    // Check if linkedin_sessions table exists and has the right structure
    const sessions = await prisma.linkedin_sessions.findMany({
      take: 1
    });
    
    console.log("✅ linkedin_sessions table exists");
    console.log("Sample session structure:", sessions.length > 0 ? Object.keys(sessions[0]) : "No sessions found");
    
    // Check if agents table has linkedin_session_id
    const agents = await prisma.agents.findMany({
      take: 1
    });
    
    console.log("✅ agents table exists");
    console.log("Sample agent structure:", agents.length > 0 ? Object.keys(agents[0]) : "No agents found");
    
  } catch (error) {
    console.error("❌ Database check failed:", error);
    console.error("Error details:", error.message);
    console.error("Error code:", error.code);
    
    if (error.message.includes("linkedin_sessions") || error.code === "P2021") {
      console.log("\n🔧 You need to run the database migration!");
      console.log("Go to your Supabase Dashboard → SQL Editor and run:");
      console.log("scripts/migrate-sessions-supabase.sql");
    } else if (error.code === "P1001") {
      console.log("\n🔧 Database connection failed!");
      console.log("Check your DATABASE_URL in .env file");
    }
  } finally {
    await prisma.$disconnect();
  }
}

checkDatabase();
