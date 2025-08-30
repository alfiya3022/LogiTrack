const express = require('express');
const {
  createShipment,
  getShipment,
  updateShipmentStatus,
  addHistoryEvent,
  searchShipments,
  getRecentSearches,
  reportIssue,
  getUserShipments,
  getTrackingAnalytics
} = require('../controllers/trackingController');

const { protect, optionalAuth } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');

const router = express.Router();

// Rate limiting
const trackingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: { success: false, message: 'Too many requests, please try again later.' }
});

const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many creation requests, please try again later.' }
});

// Public routes
router.get('/:trackingId', trackingLimiter, optionalAuth, getShipment);
router.post('/create', createLimiter, optionalAuth, createShipment);
router.post('/:trackingId/report', trackingLimiter, reportIssue);
router.get('/search/shipments', trackingLimiter, optionalAuth, searchShipments);

// Protected routes
router.get('/user/shipments', protect, getUserShipments);
router.get('/user/recent-searches', protect, getRecentSearches);
router.get('/user/analytics', protect, getTrackingAnalytics);

// Admin routes
router.put('/:trackingId/status', protect, updateShipmentStatus);
router.post('/:trackingId/history', protect, addHistoryEvent);

module.exports = router;
