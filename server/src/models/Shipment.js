const mongoose = require('mongoose');

const shipmentSchema = new mongoose.Schema({
  trackingId: {
    type: String,
    unique: true,
    uppercase: true
  },
  userId: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    default: null
  },
  status: {
    type: String,
    enum: [
      'pending',
      'pickup_scheduled', 
      'picked_up',
      'in_transit',
      'out_for_delivery',
      'delivered',
      'failed_delivery',
      'returned',
      'cancelled',
      'delayed'
    ],
    default: 'pending'
  },
  priority: {
    type: String,
    enum: ['standard', 'express', 'overnight'],
    default: 'standard'
  },
  origin: {
    address: { type: String, required: true },
    city: String,
    state: String,
    country: String,
    postalCode: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  destination: {
    address: { type: String, required: true },
    city: String,
    state: String,
    country: String,
    postalCode: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  currentLocation: {
    address: String,
    city: String,
    state: String,
    country: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    lastUpdated: { type: Date, default: Date.now }
  },
  carrier: {
    name: {
      type: String,
      enum: ['DHL', 'FedEx', 'UPS', 'USPS', 'LogiTrack', 'Other'],
      required: true
    },
    service: String,
    trackingUrl: String
  },
  package: {
    weight: Number,
    dimensions: {
      length: Number,
      width: Number,
      height: Number,
      unit: { type: String, default: 'cm' }
    },
    description: String,
    value: Number,
    fragile: { type: Boolean, default: false }
  },
  timeline: {
    orderDate: { type: Date, default: Date.now },
    estimatedDelivery: Date,
    actualDelivery: Date,
    estimatedTransitTime: Number // in hours
  },
  progress: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  history: [{
    event: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    location: String,
    description: String,
    status: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  }],
  metadata: {
    source: { type: String, default: 'web' },
    guestTracking: { type: Boolean, default: false },
    ipAddress: String,
    userAgent: String,
    recentSearches: [{ type: mongoose.Schema.ObjectId, ref: 'User' }],
    lastSearched: Date,
    issues: [{
      issue: String,
      description: String,
      contactEmail: String,
      reportedAt: Date,
      resolved: { type: Boolean, default: false },
      resolution: String
    }]
  }
}, {
  timestamps: true
});

// Indexes for performance
shipmentSchema.index({ trackingId: 1 });
shipmentSchema.index({ userId: 1, createdAt: -1 });
shipmentSchema.index({ status: 1 });
shipmentSchema.index({ 'timeline.estimatedDelivery': 1 });

// Generate unique tracking ID
shipmentSchema.pre('save', async function(next) {
  if (!this.trackingId) {
    let isUnique = false;
    let trackingId;
    
    while (!isUnique) {
      const randomString = Math.random().toString(36).substring(2, 12).toUpperCase();
      trackingId = `LTK-${randomString}`;
      
      const existingShipment = await this.constructor.findOne({ trackingId });
      if (!existingShipment) {
        isUnique = true;
      }
    }
    
    this.trackingId = trackingId;
  }
  
  // Update progress based on status
  const statusProgressMap = {
    'pending': 0,
    'pickup_scheduled': 10,
    'picked_up': 20,
    'in_transit': 50,
    'out_for_delivery': 80,
    'delivered': 100,
    'failed_delivery': 75,
    'returned': 100,
    'cancelled': 0,
    'delayed': 50
  };
  
  this.progress = statusProgressMap[this.status] || 0;
  next();
});

// Virtual for delivery status
shipmentSchema.virtual('isDelivered').get(function() {
  return this.status === 'delivered';
});

// Virtual for estimated vs actual delivery comparison
shipmentSchema.virtual('deliveryPerformance').get(function() {
  if (!this.timeline.actualDelivery || !this.timeline.estimatedDelivery) {
    return null;
  }
  
  const estimated = new Date(this.timeline.estimatedDelivery);
  const actual = new Date(this.timeline.actualDelivery);
  const diffInDays = Math.ceil((actual - estimated) / (1000 * 60 * 60 * 24));
  
  return {
    onTime: diffInDays <= 0,
    daysLate: Math.max(0, diffInDays),
    daysEarly: Math.max(0, -diffInDays)
  };
});

module.exports = mongoose.model('Shipment', shipmentSchema);
