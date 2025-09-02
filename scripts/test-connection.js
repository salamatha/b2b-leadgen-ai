// Test database connection
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';

// Load environment variables
config();

console.log('Environment variables loaded:');
console.log('DATABASE_URL:', process.env.DATABASE_URL ? 'Present' : 'Missing');
console.log('JWT_SECRET:', process.env.JWT_SECRET ? 'Present' : 'Missing');

async function testConnection() {
  const prisma = new PrismaClient();
  
  try {
    console.log('\nTesting database connection...');
    await prisma.$connect();
    console.log('✅ Database connection successful!');
    
    // Try to query a simple table
    const result = await prisma.$queryRaw`SELECT 1 as test`;
    console.log('✅ Database query successful:', result);
    
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    console.error('Error code:', error.code);
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();
