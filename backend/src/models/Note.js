const mongoose = require('mongoose');

const NOTE_TYPES = [
  'Text',
  'Voice',
  'Audio',
  'Image',
  'Video',
  'AI',
  'Checklist',
  'Link',
];

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Note title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    content: {
      type: String,
      default: '',
      trim: true,
    },
    noteType: {
      type: String,
      enum: {
        values: NOTE_TYPES,
        message: `Note type must be one of: ${NOTE_TYPES.join(', ')}`,
      },
      default: 'Text',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    fileUrl: {
      type: String,
      default: null,
      trim: true,
    },
    filePublicId: {
      type: String,
      default: null,
      trim: true,
    },
    fileResourceType: {
      type: String,
      default: null,
      trim: true,
    },
    isFavourite: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  }
);

noteSchema.index({ title: 'text', content: 'text' });

module.exports = mongoose.model('Note', noteSchema);
module.exports.NOTE_TYPES = NOTE_TYPES;
