const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const controller = require('./operations.controller');

router.post('/events', verifyToken, controller.recordEvent);
module.exports = router;
