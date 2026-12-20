const Category = require('../models/Category');
const { logActivity } = require('./activityController');
const { isValidObjectId, pickFields } = require('../utils/validators');

const getCategories = async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: categories.length, data: categories });
  } catch (err) {
    next(err);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const { name, description, colour } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const category = await Category.create({
      name: String(name).trim(),
      description: description || '',
      colour: colour || '#b8a9f5',
    });

    await logActivity({
      activityType: 'CREATE',
      description: `Created category "${category.name}"`,
      itemType: 'Category',
      itemId: category._id,
      title: category.name,
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: category,
    });
  } catch (err) {
    next(err);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }
    const updates = pickFields(req.body, ['name', 'description', 'colour']);
    if (updates.name !== undefined) {
      if (!String(updates.name).trim()) {
        return res.status(400).json({ success: false, message: 'Category name cannot be empty' });
      }
      updates.name = String(updates.name).trim();
    }

    const category = await Category.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    await logActivity({
      activityType: 'UPDATE',
      description: `Updated category "${category.name}"`,
      itemType: 'Category',
      itemId: category._id,
      title: category.name,
    });

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      data: category,
    });
  } catch (err) {
    next(err);
  }
};

const deleteCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    await logActivity({
      activityType: 'DELETE',
      description: `Deleted category "${category.name}"`,
      itemType: 'Category',
      itemId: category._id,
      title: category.name,
    });

    res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
      data: { id: category._id },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getCategories, createCategory, updateCategory, deleteCategory };
