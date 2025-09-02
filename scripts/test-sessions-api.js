// Test script to debug the sessions API
// Run with: node scripts/test-sessions-api.js

const fetch = require('node-fetch');

async function testSessionsAPI() {
  console.log('🧪 Testing LinkedIn Sessions API...');
  
  // You'll need to replace this with a real token from your app
  const token = 'YOUR_JWT_TOKEN_HERE';
  
  if (token === 'YOUR_JWT_TOKEN_HERE') {
    console.log('❌ Please replace the token with a real JWT token from your app');
    console.log('   You can get this from localStorage.getItem("token") in your browser');
    return;
  }
  
  try {
    const response = await fetch('http://localhost:4000/api/linkedin-sessions', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('📊 Response status:', response.status);
    console.log('📊 Response headers:', Object.fromEntries(response.headers.entries()));
    
    const data = await response.json();
    console.log('📊 Response data:', data);
    
    if (Array.isArray(data)) {
      console.log('✅ API returned an array with', data.length, 'sessions');
    } else {
      console.log('❌ API did not return an array:', typeof data);
    }
    
  } catch (error) {
    console.error('❌ Error testing API:', error);
  }
}

testSessionsAPI();
