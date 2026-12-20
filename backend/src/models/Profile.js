const mongoose = require('mongoose');

const profileSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'default',
      unique: true,
      immutable: true,
      select: false,
    },
    displayName: {
      type: String,
      required: [true, 'Display name is required'],
      trim: true,
      maxlength: [80, 'Display name cannot exceed 80 characters'],
      default: 'CRUSH IT User',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: [160, 'Email cannot exceed 160 characters'],
      match: [/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    bio: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Bio cannot exceed 400 characters'],
    },
    role: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Role cannot exceed 80 characters'],
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: null,
      maxlength: [500, 'Avatar URL cannot exceed 500 characters'],
    },
    avatarPublicId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Profile', profileSchema);
