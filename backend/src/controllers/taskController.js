const Task = require('../models/Task');
const Category = require('../models/Category');
const { logActivity } = require('./activityController');
const { isValidObjectId, isValidDateInput, pickFields } = require('../utils/validators');

const getTasks = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;
    if (req.query.category) {
      if (!isValidObjectId(req.query.category)) {
        return res.status(400).json({ success: false, message: 'Invalid category ID' });
      }
      filter.category = req.query.category;
    }

    const tasks = await Task.find(filter)
      .populate('category', 'name colour')
      .sort({ dueDate: 1, createdAt: -1 });

    res.status(200).json({ success: true, count: tasks.length, data: tasks });
  } catch (err) {
    next(err);
  }
};

const getTaskById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid task ID' });
    }
    const task = await Task.findById(req.params.id).populate('category', 'name colour');
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    res.status(200).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};

const createTask = async (req, res, next) => {
  try {
    const { title, description, priority, status, dueDate, category } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Task title is required' });
    }
    if (dueDate && !isValidDateInput(dueDate)) {
      return res.status(400).json({ success: false, message: 'Invalid dueDate format' });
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

    const task = await Task.create({
      title: String(title).trim(),
      description: description || '',
      priority: priority || 'Medium',
      status: status || 'Pending',
      dueDate: dueDate || null,
      category: category || null,
    });

    await logActivity({
      activityType: 'CREATE',
      description: `Created task "${task.title}"`,
      itemType: 'Task',
      itemId: task._id,
      title: task.title,
    });

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: task,
    });
  } catch (err) {
    next(err);
  }
};

const updateTask = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid task ID' });
    }
    const updates = pickFields(req.body, [
      'title', 'description', 'priority', 'status', 'dueDate', 'category',
    ]);
    if (updates.title !== undefined) {
      if (!String(updates.title).trim()) {
        return res.status(400).json({ success: false, message: 'Task title cannot be empty' });
      }
      updates.title = String(updates.title).trim();
    }
    if (updates.dueDate !== undefined && updates.dueDate !== null && updates.dueDate !== '') {
      if (!isValidDateInput(updates.dueDate)) {
        return res.status(400).json({ success: false, message: 'Invalid dueDate format' });
      }
    } else if (updates.dueDate === '') {
      updates.dueDate = null;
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

    const task = await Task.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).populate('category', 'name colour');

    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    await logActivity({
      activityType: 'UPDATE',
      description: `Updated task "${task.title}"`,
      itemType: 'Task',
      itemId: task._id,
      title: task.title,
    });

    res.status(200).json({
      success: true,
      message: 'Task updated successfully',
      data: task,
    });
  } catch (err) {
    next(err);
  }
};

const deleteTask = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid task ID' });
    }
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    await logActivity({
      activityType: 'DELETE',
      description: `Deleted task "${task.title}"`,
      itemType: 'Task',
      itemId: task._id,
      title: task.title,
    });

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
      data: { id: task._id },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getTasks, getTaskById, createTask, updateTask, deleteTask };
