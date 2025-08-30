// src/app.js - Add WebSocket support
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');

const connectDB = require('./config/database');

const app = express();

// ✅ CREATE HTTP SERVER AND SOCKET.IO
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Connect to MongoDB
connectDB();

// Security Middleware (UNCHANGED)
app.use(helmet());

// Rate limiting (UNCHANGED)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  }
});
app.use('/api', limiter);

// CORS Configuration (UNCHANGED)
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Body parsing middleware (UNCHANGED)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware (UNCHANGED)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ✅ MAKE IO AVAILABLE TO ROUTES
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Basic routes (UNCHANGED)
app.get('/', (req, res) => {
  res.json({
    message: 'LogiTrack API Server is running! 🚀',
    version: '1.0.0',
    environment: process.env.NODE_ENV,
    websocket: 'enabled'
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    websocket: io.engine.clientsCount + ' connected clients'
  });
});

// API Routes (UNCHANGED)
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tracking', require('./routes/tracking'));
app.use('/api/home', require('./routes/home'));

// ✅ WEBSOCKET CONNECTION HANDLING
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Join tracking room for real-time updates
  socket.on('joinTracking', (trackingId) => {
    socket.join(`tracking_${trackingId}`);
    console.log(`Client ${socket.id} joined tracking room: ${trackingId}`);
  });

  // Leave tracking room
  socket.on('leaveTracking', (trackingId) => {
    socket.leave(`tracking_${trackingId}`);
    console.log(`Client ${socket.id} left tracking room: ${trackingId}`);
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Global error handler (UNCHANGED)
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Something went wrong!'
  });
});

// 404 handler (UNCHANGED)
app.use('/*any', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl
  });
});

const PORT = process.env.PORT || 5000;

// ✅ USE SERVER.LISTEN INSTEAD OF APP.LISTEN
server.listen(PORT, () => {
  console.log(`
🚀 LogiTrack API Server is running!
📡 Port: ${PORT}
🌍 Environment: ${process.env.NODE_ENV}
📊 Database: Connected
🔗 WebSocket: Enabled
🔗 API Endpoints:
   • Authentication: http://localhost:${PORT}/api/auth
   • Tracking: http://localhost:${PORT}/api/tracking
   • Home: http://localhost:${PORT}/api/home
   • Health Check: http://localhost:${PORT}/health
  `);
});

module.exports = app;
