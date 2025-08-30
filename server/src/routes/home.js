const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({ 
    message: 'LogiTrack Home API is running!',
    status: 'active'
  });
});

module.exports = router;
