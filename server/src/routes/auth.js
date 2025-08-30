const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  register,
  login,
  logout,
  getMe,
  refreshToken,
  updateDetails,
  updatePassword
} = require('../controllers/authController');

const { protect } = require('../middleware/auth');

const router = express.Router();

// 🔧 ENHANCED: Environment-aware rate limiting
const createRateLimiter = (windowMs, max, message) => {
  // Skip rate limiting entirely in development
  if (process.env.NODE_ENV === 'development') {
    return (req, res, next) => {
      console.log('⚡ Rate limiting disabled in development mode');
      next();
    };
  }
  
  // Apply rate limiting in production/staging
  return rateLimit({
    windowMs,
    max,
    message: {
      success: false,
      message: message || 'Too many requests, please try again later.'
    },
    standardHeaders: true, // Return rate limit info in headers
    legacyHeaders: false,   // Disable deprecated headers
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: message || 'Too many requests, please try again later.',
        retryAfter: Math.round(req.rateLimit.resetTime / 1000),
        limit: req.rateLimit.limit,
        remaining: req.rateLimit.remaining
      });
    }
  });
};

// 🔐 SECURITY: Configurable rate limiters
const authLimiter = createRateLimiter(
  15 * 60 * 1000, // 15 minutes
  5,              // 5 attempts
  'Too many authentication attempts, please try again later.'
);

const generalLimiter = createRateLimiter(
  15 * 60 * 1000, // 15 minutes
  100,            // 100 requests
  'Too many requests, please try again later.'
);

const updateLimiter = createRateLimiter(
  60 * 60 * 1000, // 1 hour
  10,             // 10 updates
  'Too many profile updates, please try again later.'
);

// 📝 ROUTES: Public authentication routes
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/refresh', generalLimiter, refreshToken);

// 🔒 ROUTES: Protected routes
router.get('/logout', protect, logout);
router.get('/me', protect, getMe);
router.put('/updatedetails', protect, updateLimiter, updateDetails);
router.put('/updatepassword', protect, updateLimiter, updatePassword);

module.exports = router;
