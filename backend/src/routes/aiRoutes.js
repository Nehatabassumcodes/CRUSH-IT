const express = require('express');
const { assist, askNotes } = require('../controllers/aiController');

const router = express.Router();

router.post('/assist', assist);
router.post('/ask-notes', askNotes);

module.exports = router;
