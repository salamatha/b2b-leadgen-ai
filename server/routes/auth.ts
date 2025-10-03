import express from 'express';

const router = express.Router();

// Simple login endpoint
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  
  // Simple validation
  if (!email || !password) {
    return res.status(400).json({
      ok: false,
      error: 'Email and password are required'
    });
  }
  
  // For now, accept any email/password combination
  // In production, you'd validate against a database
  res.json({
    ok: true,
    message: 'Login successful',
    user: {
      id: '1',
      email: email,
      name: 'Demo User'
    },
    token: 'demo-token-' + Date.now()
  });
});

// Simple logout endpoint
router.post('/logout', (req, res) => {
  res.json({
    ok: true,
    message: 'Logout successful'
  });
});

// Simple user info endpoint
router.get('/me', (req, res) => {
  res.json({
    ok: true,
    user: {
      id: '1',
      email: 'demo@example.com',
      name: 'Demo User'
    }
  });
});

export default router;
