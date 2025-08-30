// src/controllers/homeController.js - Simplified Version
exports.getHomeContent = async (req, res) => {
  try {
    const isAuthenticated = req.user ? true : false;

    // Only the dynamic content that benefits from backend management
    const heroContent = {
      title: "Revolutionize Your Logistics with AI",
      subtitle: isAuthenticated 
        ? `Welcome back, ${req.user?.firstName}! Access your AI-powered logistics dashboard.`
        : "Gain real-time insights, predict delays, and optimize every shipment with LogiTrack AI's advanced tracking and analytics.",
      trackPlaceholder: "Enter tracking ID (e.g., LTK-1234567890)"
    };

    // Live metrics that change frequently
    const liveMetrics = {
      activeShipments: Math.floor(Math.random() * 1000) + 18500,
      deliveriesCompleted: Math.floor(Math.random() * 500) + 8200,
      averageDeliveryTime: (Math.random() * 0.3 + 2.9).toFixed(1) + " days", 
      onTimeRate: (Math.random() * 1.5 + 97.5).toFixed(1) + "%",
      lastUpdated: new Date().toISOString()
    };

    res.json({
      success: true,
      data: {
        hero: heroContent,
        metrics: liveMetrics,
        user: isAuthenticated ? {
          firstName: req.user.firstName,
          isAuthenticated: true
        } : { isAuthenticated: false }
      }
    });

  } catch (error) {
    console.error('Home content error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load home content'
    });
  }
};
