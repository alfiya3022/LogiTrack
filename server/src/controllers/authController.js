const User = require('../models/User');
const crypto = require('crypto');

// 🔐 SECURITY: Enhanced token management with cookies
const sendTokenResponse = (user, statusCode, res, message = '') => {
  // Generate tokens
  const accessToken = user.getSignedJwtToken();
  const refreshToken = user.generateRefreshToken(
    req.get('User-Agent'),
    req.ip || req.connection.remoteAddress
  );
  
  // Save refresh token to database
  user.save();
  
  // 🔐 SECURITY: HTTP-only cookie options (prevents XSS)
  const cookieOptions = {
    httpOnly: true, // Prevents XSS attacks
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
    sameSite: 'strict', // CSRF protection
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  
  // Set HTTP-only refresh token cookie
  res.cookie('refreshToken', refreshToken, cookieOptions);
  
  // User data (never send sensitive information)
  const userResponse = {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    company: user.company,
    role: user.role,
    isVerified: user.isVerified,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt
  };

  res.status(statusCode).json({
    success: true,
    message,
    accessToken, // Short-lived token sent in response body
    user: userResponse
  });
};

// @desc    Enhanced user registration with email verification
// @route   POST /api/auth/register  
// @access  Public
exports.register = async (req, res) => {
  try {
    const { firstName, lastName, email, password, confirmPassword, companyName, role } = req.body;
    
    // 🔐 SECURITY: Enhanced server-side validation
    if (!firstName || !lastName || !email || !password || !companyName) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields'
      });
    }
    
    // Password confirmation check
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false, 
        message: 'Passwords do not match'
      });
    }
    
    // 🔐 SECURITY: Password strength validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters with uppercase, lowercase, number, and special character'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // 🔐 SECURITY: Store IP for security tracking
    const userIP = req.ip || req.connection.remoteAddress;
    
    // Create user
    const user = await User.create({
      firstName,
      lastName,
      email: email.toLowerCase(),
      password,
      company: companyName,
      role,
      currentIP: userIP
    });

    // 🔐 SECURITY: Generate email verification token
    const verificationToken = user.getEmailVerificationToken();
    await user.save();
    
    // TODO: Send verification email (implement email service)
    console.log(`Email verification token: ${verificationToken}`);

    sendTokenResponse(user, 201, res, 'Registration successful! Please check your email to verify your account.');
    
  } catch (error) {
    console.error('Registration error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error during registration'
    });
  }
};

// @desc    Enhanced user login with security features
// @route   POST /api/auth/login
// @access  Public  
exports.login = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // 🔐 SECURITY: Find user and include password for comparison
    const user = await User.findOne({ 
      email: email.toLowerCase() 
    }).select('+password +loginAttempts +lockUntil');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // 🔐 SECURITY: Check if account is locked
    if (user.isLocked) {
      return res.status(423).json({
        success: false,
        message: 'Account temporarily locked due to too many failed login attempts. Please try again later.'
      });
    }

    // Store IP for security tracking
    user.currentIP = req.ip || req.connection.remoteAddress;

    // Check password with enhanced security
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // 🔐 SECURITY: Check if email is verified
    if (!user.isVerified) {
      return res.status(401).json({
        success: false,
        message: 'Please verify your email before logging in',
        requiresVerification: true
      });
    }

    sendTokenResponse(user, 200, res, 'Login successful');

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during login'
    });
  }
};

// @desc    Refresh access token using refresh token
// @route   POST /api/auth/refresh
// @access  Public (requires refresh token cookie)
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.cookies;
    
    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token not found'
      });
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
    
    // Find user and check if refresh token exists
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token'
      });
    }
    
    // Check if refresh token exists in database
    const tokenExists = user.refreshTokens.some(rt => 
      rt.token === refreshToken && rt.expiresAt > new Date()
    );
    
    if (!tokenExists) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token'
      });
    }

    // Generate new access token
    const accessToken = user.getSignedJwtToken();
    
    res.json({
      success: true,
      accessToken
    });

  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(401).json({
      success: false,
      message: 'Invalid refresh token'
    });
  }
};

// @desc    Enhanced logout with token cleanup
// @route   POST /api/auth/logout
// @access  Private
exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.cookies;
    
    if (refreshToken) {
      // Remove refresh token from database
      const user = await User.findById(req.user.id);
      if (user) {
        user.revokeRefreshToken(refreshToken);
        await user.save();
      }
    }
    
    // Clear refresh token cookie
    res.clearCookie('refreshToken');
    
    res.json({
      success: true,
      message: 'Logged out successfully'
    });
    
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Error during logout'
    });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    res.json({
      success: true,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        company: user.company,
        role: user.role,
        isVerified: user.isVerified,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

module.exports = exports;

// Add these to your existing authController.js

// @desc    Update user details (name, email, company)
// @route   PUT /api/auth/updatedetails
// @access  Private
exports.updateDetails = async (req, res) => {
  try {
    const { firstName, lastName, email, company } = req.body;
    const userId = req.user.id;

    // 🔐 SECURITY: Validate input
    if (!firstName || !lastName || !email || !company) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields'
      });
    }

    // 🔐 SECURITY: Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address'
      });
    }

    // 🔐 SECURITY: Check if new email already exists (if email is changing)
    const user = await User.findById(userId);
    if (email.toLowerCase() !== user.email) {
      const existingUser = await User.findOne({ 
        email: email.toLowerCase(),
        _id: { $ne: userId } // Exclude current user
      });
      
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Email already in use by another account'
        });
      }
    }

    // Update user details
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.toLowerCase().trim(),
        company: company.trim(),
        // 🔐 SECURITY: If email changed, require re-verification
        ...(email.toLowerCase() !== user.email && { isVerified: false })
      },
      {
        new: true,
        runValidators: true
      }
    );

    // 🔐 SECURITY: Log the update for audit trail
    console.log(`User ${userId} updated profile details at ${new Date().toISOString()}`);

    // Send response (never include sensitive data)
    res.json({
      success: true,
      message: email.toLowerCase() !== user.email 
        ? 'Profile updated successfully. Please verify your new email address.'
        : 'Profile updated successfully',
      user: {
        id: updatedUser._id,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        email: updatedUser.email,
        company: updatedUser.company,
        role: updatedUser.role,
        isVerified: updatedUser.isVerified,
        lastLogin: updatedUser.lastLogin,
        createdAt: updatedUser.createdAt
      },
      requiresVerification: email.toLowerCase() !== user.email
    });

  } catch (error) {
    console.error('Update details error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while updating profile'
    });
  }
};

// @desc    Update user password
// @route   PUT /api/auth/updatepassword  
// @access  Private
exports.updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;
    const userId = req.user.id;

    // 🔐 SECURITY: Validate input
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide current password, new password, and confirmation'
      });
    }

    // 🔐 SECURITY: Check password confirmation
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: 'New passwords do not match'
      });
    }

    // 🔐 SECURITY: Strong password validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters with uppercase, lowercase, number, and special character'
      });
    }

    // 🔐 SECURITY: Prevent same password
    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from current password'
      });
    }

    // Get user with current password
    const user = await User.findById(userId).select('+password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // 🔐 SECURITY: Verify current password
    const isCurrentPasswordCorrect = await user.matchPassword(currentPassword);
    if (!isCurrentPasswordCorrect) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Update password (will be hashed by pre-save middleware)
    user.password = newPassword;
    
    // 🔐 SECURITY: Revoke all existing refresh tokens (force re-login on other devices)
    user.refreshTokens = [];
    
    await user.save();

    // 🔐 SECURITY: Log password change for audit trail
    console.log(`User ${userId} changed password at ${new Date().toISOString()}`);

    res.json({
      success: true,
      message: 'Password updated successfully. You have been logged out of other devices for security.',
      forceLogout: true // Frontend should handle this
    });

  } catch (error) {
    console.error('Update password error:', error);
    
    if (error.message.includes('Account temporarily locked')) {
      return res.status(423).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while updating password'
    });
  }
};
