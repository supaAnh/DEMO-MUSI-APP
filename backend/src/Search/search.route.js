const express = require('express');
const router = express.Router();
const searchController = require('./search.controller');
const { searchRateLimit } = require('../middleware/rate-limit.middleware');

router.use(searchRateLimit);

router.get('/', searchController.searchAll);
router.get('/explore/libraries', searchController.getExploreLibraries);
router.get('/explore/items', searchController.getExploreItems);
router.get('/explore', searchController.getExploreContent);

module.exports = router;
