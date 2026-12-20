const express = require('express');
const { upload, verifyUploadedFile } = require('../middleware/upload');
const {
  getNotes,
  getTrashedNotes,
  getNoteById,
  createNote,
  updateNote,
  softDeleteNote,
  restoreNote,
  permanentDeleteNote,
} = require('../controllers/noteController');

const router = express.Router();

router.get('/trash', getTrashedNotes);

router.route('/')
  .get(getNotes)
  .post(upload.single('file'), verifyUploadedFile, createNote);

router.patch('/:id/restore', restoreNote);
router.delete('/:id/permanent', permanentDeleteNote);

router.route('/:id')
  .get(getNoteById)
  .put(upload.single('file'), verifyUploadedFile, updateNote)
  .delete(softDeleteNote);

module.exports = router;
