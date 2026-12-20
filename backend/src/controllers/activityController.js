const Activity = require('../models/Activity');

const logActivity = async ({ activityType, description, itemType, itemId, title }) => {
  try {
    await Activity.create({
      activityType,
      description,
      relatedItem: { itemType, itemId, title: title || '' },
    });
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
};

const getActivities = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const activities = await Activity.find()
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    res.status(200).json({
      success: true,
      count: activities.length,
      data: activities,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { logActivity, getActivities };
