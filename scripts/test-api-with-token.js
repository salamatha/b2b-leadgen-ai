import { config } from 'dotenv';
import jwt from 'jsonwebtoken';

config();

// Create a test JWT token
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const testToken = jwt.sign({ uid: "test-user-id" }, JWT_SECRET);

console.log('Test JWT token:', testToken);

// Test the API with the token
const response = await fetch('http://localhost:4000/api/linkedin-sessions', {
  headers: {
    'Authorization': `Bearer ${testToken}`
  }
});

console.log('Response status:', response.status);
const data = await response.json();
console.log('Response data:', data);
