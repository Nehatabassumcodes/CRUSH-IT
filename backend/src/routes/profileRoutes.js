const express = require('express');
const { uploadAvatar, verifyUploadedFile } = require('../middleware/upload');
const { getProfile, updateProfile } = require('../controllers/profileController');

const router = express.Router();

router.route('/')
  .get(getProfile)
  .put(uploadAvatar.single('avatar'), verifyUploadedFile, updateProfile);

module.exports = router;
