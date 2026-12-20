const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema(
  {
    activityType: {
      type: String,
      required: true,
      enum: [
        'CREATE',
        'UPDATE',
        'DELETE',
        'RESTORE',
        'PERMANENT_DELETE',
        'UPLOAD',
        'FAVOURITE',
        'ARCHIVE',
      ],
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    relatedItem: {
      itemType: {
        type: String,
        enum: ['Note', 'Category', 'Task', 'Event', 'Profile'],
        required: true,
      },
      itemId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
      },
      title: {
        type: String,
        default: '',
      },
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
);

module.exports = mongoose.model('Activity', activitySchema);
