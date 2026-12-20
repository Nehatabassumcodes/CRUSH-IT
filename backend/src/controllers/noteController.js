const Note = require('../models/Note');
const Category = require('../models/Category');
const { logActivity } = require('./activityController');
const { parseBoolean, isValidObjectId, pickFields } = require('../utils/validators');
const { persistUploadedFile, deleteStoredFile } = require('../utils/storage');

const getNotes = async (req, res, next) => {
  try {
    const filter = { deletedAt: null };
    if (req.query.type) filter.noteType = req.query.type;
    if (req.query.category) {
      if (!isValidObjectId(req.query.category)) {
        return res.status(400).json({ success: false, message: 'Invalid category ID' });
      }
      filter.category = req.query.category;
    }

    if (req.query.favourite !== undefined) {
      const fav = parseBoolean(req.query.favourite);
      if (fav === null) {
        return res.status(400).json({ success: false, message: 'favourite must be true or false' });
      }
      filter.isFavourite = fav;
    }

    if (req.query.archived !== undefined) {
      const arch = parseBoolean(req.query.archived);
      if (arch === null) {
        return res.status(400).json({ success: false, message: 'archived must be true or false' });
      }
      filter.isArchived = arch;
    }

    if (req.query.q) {
      filter.$or = [
        { title: { $regex: req.query.q, $options: 'i' } },
        { content: { $regex: req.query.q, $options: 'i' } },
      ];
    }

    const notes = await Note.find(filter)
      .populate('category', 'name colour')
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, count: notes.length, data: notes });
  } catch (err) {
    next(err);
  }
};

const getTrashedNotes = async (_req, res, next) => {
  try {
    const notes = await Note.find({ deletedAt: { $ne: null } })
      .populate('category', 'name colour')
      .sort({ deletedAt: -1 });

    res.status(200).json({ success: true, count: notes.length, data: notes });
  } catch (err) {
    next(err);
  }
};

const getNoteById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid note ID' });
    }
    const note = await Note.findById(req.params.id).populate('category', 'name colour');
    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found' });
    }
    res.status(200).json({ success: true, data: note });
  } catch (err) {
    next(err);
  }
};

const createNote = async (req, res, next) => {
  try {
    const { title, content, noteType, category, fileUrl } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Note title is required' });
    }
    if (category) {
      if (!isValidObjectId(category)) {
        return res.status(400).json({ success: false, message: 'Invalid category ID' });
      }
      const exists = await Category.exists({ _id: category });
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Referenced category not found' });
      }
    }

    const isFavourite = parseBoolean(req.body.isFavourite);
    const isArchived = parseBoolean(req.body.isArchived);
    if (isFavourite === null || isArchived === null) {
      return res.status(400).json({
        success: false,
        message: 'isFavourite and isArchived must be boolean values',
      });
    }

    const uploaded = await persistUploadedFile(req, 'notes');
    const note = await Note.create({
      title: String(title).trim(),
      content: content || '',
      noteType: noteType || 'Text',
      category: category || null,
      fileUrl: uploaded ? uploaded.url : fileUrl || null,
      filePublicId: uploaded ? uploaded.publicId : null,
      fileResourceType: uploaded ? uploaded.resourceType : null,
      isFavourite: isFavourite ?? false,
      isArchived: isArchived ?? false,
      deletedAt: null,
    });

    await logActivity({
      activityType: uploaded ? 'UPLOAD' : 'CREATE',
      description: `Created note "${note.title}"`,
      itemType: 'Note',
      itemId: note._id,
      title: note.title,
    });

    res.status(201).json({ success: true, message: 'Note created successfully', data: note });
  } catch (err) {
    next(err);
  }
};

const updateNote = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid note ID' });
    }

    const existing = await Note.findOne({ _id: req.params.id, deletedAt: null });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Active note not found' });
    }

    const updates = pickFields(req.body, [
      'title', 'content', 'noteType', 'category', 'fileUrl', 'isFavourite', 'isArchived',
    ]);

    if (updates.title !== undefined) {
      if (!String(updates.title).trim()) {
        return res.status(400).json({ success: false, message: 'Note title cannot be empty' });
      }
      updates.title = String(updates.title).trim();
    }

    if (updates.category !== undefined && updates.category !== null && updates.category !== '') {
      if (!isValidObjectId(updates.category)) {
        return res.status(400).json({ success: false, message: 'Invalid category ID' });
      }
      const exists = await Category.exists({ _id: updates.category });
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Referenced category not found' });
      }
    } else if (updates.category === '') {
      updates.category = null;
    }

    if (updates.isFavourite !== undefined) {
      const parsed = parseBoolean(updates.isFavourite);
      if (parsed === null) {
        return res.status(400).json({ success: false, message: 'isFavourite must be a boolean' });
      }
      updates.isFavourite = parsed;
    }

    if (updates.isArchived !== undefined) {
      const parsed = parseBoolean(updates.isArchived);
      if (parsed === null) {
        return res.status(400).json({ success: false, message: 'isArchived must be a boolean' });
      }
      updates.isArchived = parsed;
    }

    const uploaded = await persistUploadedFile(req, 'notes');
    if (uploaded) {
      updates.fileUrl = uploaded.url;
      updates.filePublicId = uploaded.publicId;
      updates.fileResourceType = uploaded.resourceType;
    }

    const note = await Note.findByIdAndUpdate(existing._id, updates, {
      new: true,
      runValidators: true,
    }).populate('category', 'name colour');

    if (uploaded && (existing.fileUrl || existing.filePublicId)) {
      await deleteStoredFile({
        url: existing.fileUrl,
        publicId: existing.filePublicId,
        resourceType: existing.fileResourceType,
      });
    }

    await logActivity({
      activityType: 'UPDATE',
      description: `Updated note "${note.title}"`,
      itemType: 'Note',
      itemId: note._id,
      title: note.title,
    });

    res.status(200).json({ success: true, message: 'Note updated successfully', data: note });
  } catch (err) {
    next(err);
  }
};

const softDeleteNote = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid note ID' });
    }
    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, deletedAt: null },
      { deletedAt: new Date() },
      { new: true }
    );
    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found or already in trash' });
    }

    await logActivity({
      activityType: 'DELETE',
      description: `Moved note "${note.title}" to trash`,
      itemType: 'Note',
      itemId: note._id,
      title: note.title,
    });

    res.status(200).json({ success: true, message: 'Note moved to trash', data: note });
  } catch (err) {
    next(err);
  }
};

const restoreNote = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid note ID' });
    }
    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, deletedAt: { $ne: null } },
      { deletedAt: null },
      { new: true }
    );
    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found in trash' });
    }

    await logActivity({
      activityType: 'RESTORE',
      description: `Restored note "${note.title}" from trash`,
      itemType: 'Note',
      itemId: note._id,
      title: note.title,
    });

    res.status(200).json({ success: true, message: 'Note restored from trash', data: note });
  } catch (err) {
    next(err);
  }
};

const permanentDeleteNote = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid note ID' });
    }
    const note = await Note.findOneAndDelete({
      _id: req.params.id,
      deletedAt: { $ne: null },
    });
    if (!note) {
      return res.status(404).json({
        success: false,
        message: 'Note not found in trash. Soft-delete it before permanently deleting.',
      });
    }

    if (note.fileUrl || note.filePublicId) {
      await deleteStoredFile({
        url: note.fileUrl,
        publicId: note.filePublicId,
        resourceType: note.fileResourceType,
      });
    }

    await logActivity({
      activityType: 'PERMANENT_DELETE',
      description: `Permanently deleted note "${note.title}"`,
      itemType: 'Note',
      itemId: note._id,
      title: note.title,
    });

    res.status(200).json({
      success: true,
      message: 'Note permanently deleted',
      data: { id: note._id },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getNotes,
  getTrashedNotes,
  getNoteById,
  createNote,
  updateNote,
  softDeleteNote,
  restoreNote,
  permanentDeleteNote,
};
