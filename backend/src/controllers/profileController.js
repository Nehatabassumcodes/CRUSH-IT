const Profile = require('../models/Profile');
const { logActivity } = require('./activityController');
const { pickFields } = require('../utils/validators');
const { persistUploadedFile, deleteStoredFile } = require('../utils/storage');

const getOrCreateProfile = async () => {
  return Profile.findOneAndUpdate(
    { singletonKey: 'default' },
    { $setOnInsert: { singletonKey: 'default', displayName: 'CRUSH IT User' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
};

const getProfile = async (_req, res, next) => {
  try {
    const profile = await getOrCreateProfile();
    res.status(200).json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const existing = await getOrCreateProfile();
    const updates = pickFields(req.body, ['displayName', 'email', 'bio', 'role', 'avatarUrl']);

    if (updates.displayName !== undefined) {
      if (!String(updates.displayName).trim()) {
        return res.status(400).json({ success: false, message: 'Display name cannot be empty' });
      }
      updates.displayName = String(updates.displayName).trim();
    }

    const uploaded = await persistUploadedFile(req, 'avatars');
    if (uploaded) {
      updates.avatarUrl = uploaded.url;
      updates.avatarPublicId = uploaded.publicId;
    }

    const updated = await Profile.findByIdAndUpdate(existing._id, updates, {
      new: true,
      runValidators: true,
    });

    if (uploaded && (existing.avatarUrl || existing.avatarPublicId)) {
      await deleteStoredFile({
        url: existing.avatarUrl,
        publicId: existing.avatarPublicId,
        resourceType: 'image',
      });
    }

    await logActivity({
      activityType: uploaded ? 'UPLOAD' : 'UPDATE',
      description: `Updated profile for "${updated.displayName}"`,
      itemType: 'Profile',
      itemId: updated._id,
      title: updated.displayName,
    });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getProfile, updateProfile };
