const Event = require('../models/Event');
const { logActivity } = require('./activityController');
const {
  parseBoolean,
  isValidObjectId,
  isValidDateInput,
  isValidTimeString,
  pickFields,
} = require('../utils/validators');

const getEvents = async (_req, res, next) => {
  try {
    const events = await Event.find().sort({ date: 1, time: 1 });
    res.status(200).json({ success: true, count: events.length, data: events });
  } catch (err) {
    next(err);
  }
};

const getEventById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid event ID' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.status(200).json({ success: true, data: event });
  } catch (err) {
    next(err);
  }
};

const createEvent = async (req, res, next) => {
  try {
    const { title, description, date, time } = req.body;
    if (!title || !String(title).trim() || !date || !time) {
      return res.status(400).json({
        success: false,
        message: 'Event title, date, and time are required',
      });
    }
    if (!isValidDateInput(date)) {
      return res.status(400).json({ success: false, message: 'Invalid event date format' });
    }
    if (!isValidTimeString(String(time))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event time format. Use HH:MM (24h) or H:MM AM/PM.',
      });
    }

    const reminder = parseBoolean(req.body.reminder);
    if (reminder === null) {
      return res.status(400).json({
        success: false,
        message: 'reminder must be a boolean value (true or false)',
      });
    }

    const event = await Event.create({
      title: String(title).trim(),
      description: description || '',
      date,
      time: String(time).trim(),
      reminder: reminder ?? false,
    });

    await logActivity({
      activityType: 'CREATE',
      description: `Scheduled event "${event.title}"`,
      itemType: 'Event',
      itemId: event._id,
      title: event.title,
    });

    res.status(201).json({ success: true, message: 'Event created successfully', data: event });
  } catch (err) {
    next(err);
  }
};

const updateEvent = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid event ID' });
    }

    const updates = pickFields(req.body, ['title', 'description', 'date', 'time', 'reminder']);
    if (updates.title !== undefined) {
      if (!String(updates.title).trim()) {
        return res.status(400).json({ success: false, message: 'Event title cannot be empty' });
      }
      updates.title = String(updates.title).trim();
    }
    if (updates.date !== undefined && !isValidDateInput(updates.date)) {
      return res.status(400).json({ success: false, message: 'Invalid event date format' });
    }
    if (updates.time !== undefined && !isValidTimeString(String(updates.time))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event time format. Use HH:MM (24h) or H:MM AM/PM.',
      });
    }
    if (updates.reminder !== undefined) {
      const reminder = parseBoolean(updates.reminder);
      if (reminder === null) {
        return res.status(400).json({
          success: false,
          message: 'reminder must be a boolean value (true or false)',
        });
      }
      updates.reminder = reminder;
    }

    const event = await Event.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    await logActivity({
      activityType: 'UPDATE',
      description: `Updated event "${event.title}"`,
      itemType: 'Event',
      itemId: event._id,
      title: event.title,
    });

    res.status(200).json({ success: true, message: 'Event updated successfully', data: event });
  } catch (err) {
    next(err);
  }
};

const deleteEvent = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid event ID' });
    }
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    await logActivity({
      activityType: 'DELETE',
      description: `Deleted event "${event.title}"`,
      itemType: 'Event',
      itemId: event._id,
      title: event.title,
    });

    res.status(200).json({ success: true, message: 'Event deleted successfully', data: { id: event._id } });
  } catch (err) {
    next(err);
  }
};

module.exports = { getEvents, getEventById, createEvent, updateEvent, deleteEvent };
