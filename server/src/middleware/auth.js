const jwt = require('jsonwebtoken');
const User = require('../models/User');

// 🔐 SECURITY: Enhanced JWT authentication middleware
exports.protect = async (req, res, next) => {
  let token;

  // Check for token in Authorization header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route',
      requiresAuth: true
    });
  }

  try {
    // Verify access token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Ensure it's an access token
    if (decoded.type !== 'access') {
      throw new Error('Invalid token type');
    }

    // Get user from database
    req.user = await User.findById(decoded.id);

    if (!req.user || !req.user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User account not found or inactive'
      });
    }

    // 🔐 SECURITY: Check if user's email is verified
    if (!req.user.isVerified) {
      return res.status(401).json({
        success: false,
        message: 'Please verify your email to access this resource',
        requiresVerification: true
      });
    }

    next();
  } catch (err) {
    console.error('Auth middleware error:', err.message);
    
    // Handle specific JWT errors
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
        requiresAuth: true
      });
    } else if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        requiresAuth: true,
        tokenExpired: true
      });
    }
    
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route',
      requiresAuth: true
    });
  }
};

// Optional auth for guest features
exports.optionalAuth = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      if (decoded.type === 'access') {
        req.user = await User.findById(decoded.id);
      }
    } catch (err) {
      // For optional auth, we don't fail on token errors
      req.user = null;
    }
  } else {
    req.user = null;
  }

  next();
};

// Role-based access control
exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user.role}' is not authorized to access this route`
      });
    }
    next();
  };
};
