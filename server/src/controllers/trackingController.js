const Shipment = require('../models/Shipment');
const mongoose = require('mongoose');

// Create new shipment
const createShipment = async (req, res) => {
  try {
    const shipmentData = {
      ...req.body,
      userId: req.user ? req.user._id : null,
      metadata: {
        source: 'web',
        guestTracking: !req.user,
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.get('User-Agent')
      }
    };

    shipmentData.currentLocation = {
      address: shipmentData.origin.address,
      city: shipmentData.origin.city,
      state: shipmentData.origin.state,
      country: shipmentData.origin.country
    };

    shipmentData.history = [{
      event: 'Shipment Created',
      timestamp: new Date(),
      location: shipmentData.origin.address,
      description: 'Shipment created and pending pickup',
      status: 'pending'
    }];

    const estimatedDays = shipmentData.priority === 'overnight' ? 1 : 
                         shipmentData.priority === 'express' ? 2 : 5;
    shipmentData.timeline = {
      orderDate: new Date(),
      estimatedDelivery: new Date(Date.now() + estimatedDays * 24 * 60 * 60 * 1000)
    };

    const shipment = await Shipment.create(shipmentData);

    res.status(201).json({
      success: true,
      message: 'Shipment created successfully',
      data: shipment
    });
  } catch (error) {
    console.error('Create shipment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating shipment'
    });
  }
};

// Get shipment by tracking ID
const getShipment = async (req, res) => {
  try {
    const { trackingId } = req.params;
    const shipment = await Shipment.findOne({ 
      trackingId: trackingId.toUpperCase() 
    }).populate('userId', 'firstName lastName');

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: 'Shipment not found'
      });
    }

    res.json({
      success: true,
      data: shipment
    });
  } catch (error) {
    console.error('Get shipment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching shipment'
    });
  }
};

// Update shipment status
const updateShipmentStatus = async (req, res) => {
  try {
    const { trackingId } = req.params;
    const { status, location, description } = req.body;

    const shipment = await Shipment.findOne({ 
      trackingId: trackingId.toUpperCase() 
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: 'Shipment not found'
      });
    }

    shipment.status = status;

    if (location) {
      shipment.currentLocation = {
        address: location.address || shipment.currentLocation.address,
        city: location.city || shipment.currentLocation.city,
        state: location.state || shipment.currentLocation.state,
        country: location.country || shipment.currentLocation.country,
        lastUpdated: new Date()
      };
    }

    shipment.history.push({
      event: status,
      timestamp: new Date(),
      location: location?.address || shipment.currentLocation.address,
      description: description || '',
      status: status
    });

    const progressMap = {
      pending: 0,
      pickup_scheduled: 10,
      picked_up: 20,
      in_transit: 50,
      out_for_delivery: 80,
      delivered: 100,
      failed_delivery: 75,
      returned: 100,
      cancelled: 0,
      delayed: 50
    };
    shipment.progress = progressMap[status] || shipment.progress;

    if (status === 'delivered') {
      shipment.timeline.actualDelivery = new Date();
    }

    await shipment.save();

    res.json({
      success: true,
      message: 'Shipment status updated',
      data: shipment
    });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating shipment status'
    });
  }
};

// Add history event
const addHistoryEvent = async (req, res) => {
  try {
    const { trackingId } = req.params;
    const { event, location, description } = req.body;

    const shipment = await Shipment.findOne({ 
      trackingId: trackingId.toUpperCase() 
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: 'Shipment not found'
      });
    }

    shipment.history.push({
      event,
      timestamp: new Date(),
      location: location || shipment.currentLocation.address,
      description,
      status: shipment.status
    });

    await shipment.save();

    res.json({
      success: true,
      message: 'History event added',
      data: shipment.history[shipment.history.length - 1]
    });
  } catch (error) {
    console.error('Add history error:', error);
    res.status(500).json({
      success: false,
      message: 'Error adding history event'
    });
  }
};

// Search shipments
const searchShipments = async (req, res) => {
  try {
    const { query = '', limit = 10 } = req.query;
    
    if (query.length < 3) {
      return res.json({ success: true, data: [] });
    }

    const regex = new RegExp(query, 'i');
    const criteria = {
      $or: [
        { trackingId: regex },
        { 'origin.address': regex },
        { 'destination.address': regex },
        { 'carrier.name': regex }
      ]
    };

    if (req.user) {
      criteria.userId = req.user._id;
    }

    const results = await Shipment.find(criteria)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    res.json({ success: true, data: results });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      success: false,
      message: 'Error searching shipments'
    });
  }
};

// Get recent searches
const getRecentSearches = async (req, res) => {
  try {
    if (!req.user) {
      return res.json({ success: true, data: [] });
    }

    const searches = await Shipment.find({
      $or: [
        { userId: req.user._id },
        { 'metadata.recentSearches': req.user._id }
      ]
    })
    .limit(10)
    .sort({ updatedAt: -1 })
    .select('trackingId status origin destination timeline');

    res.json({ success: true, data: searches });
  } catch (error) {
    console.error('Recent searches error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching recent searches'
    });
  }
};

// Report issue
const reportIssue = async (req, res) => {
  try {
    const { trackingId } = req.params;
    const { issue, description, contactEmail } = req.body;

    const shipment = await Shipment.findOne({ 
      trackingId: trackingId.toUpperCase() 
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: 'Shipment not found'
      });
    }

    if (!shipment.metadata.issues) {
      shipment.metadata.issues = [];
    }

    shipment.metadata.issues.push({
      issue,
      description,
      contactEmail,
      reportedAt: new Date(),
      resolved: false
    });

    shipment.history.push({
      event: 'Issue Reported',
      timestamp: new Date(),
      location: shipment.currentLocation.address,
      description: `Issue reported: ${issue}`,
      status: shipment.status
    });

    await shipment.save();

    res.json({
      success: true,
      message: 'Issue reported successfully',
      data: { trackingId: shipment.trackingId }
    });
  } catch (error) {
    console.error('Report issue error:', error);
    res.status(500).json({
      success: false,
      message: 'Error reporting issue'
    });
  }
};

// Get user shipments
const getUserShipments = async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const query = { userId: req.user._id };
    
    if (status && status !== 'all') {
      query.status = status;
    }

    const shipments = await Shipment.find(query)
      .limit(parseInt(limit))
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Shipment.countDocuments(query);

    res.json({
      success: true,
      count: shipments.length,
      total,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      },
      data: shipments
    });
  } catch (error) {
    console.error('Get user shipments error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching shipments'
    });
  }
};

// Get tracking analytics
const getTrackingAnalytics = async (req, res) => {
  try {
    const userId = req.user._id;

    const result = await Shipment.aggregate([
      { $match: { userId: mongoose.Types.ObjectId(userId) } },
      {
        $group: {
          _id: null,
          totalShipments: { $sum: 1 },
          deliveredShipments: {
            $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] }
          },
          inTransitShipments: {
            $sum: { $cond: [{ $eq: ['$status', 'in_transit'] }, 1, 0] }
          },
          delayedShipments: {
            $sum: { $cond: [{ $eq: ['$status', 'delayed'] }, 1, 0] }
          }
        }
      }
    ]);

    const data = result[0] || {
      totalShipments: 0,
      deliveredShipments: 0,
      inTransitShipments: 0,
      delayedShipments: 0
    };

    data.onTimeRate = data.totalShipments > 0 
      ? ((data.deliveredShipments / data.totalShipments) * 100).toFixed(1)
      : 0;

    res.json({ success: true, data });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching analytics'
    });
  }
};

// Export all functions
module.exports = {
  createShipment,
  getShipment,
  updateShipmentStatus,
  addHistoryEvent,
  searchShipments,
  getRecentSearches,
  reportIssue,
  getUserShipments,
  getTrackingAnalytics
};
