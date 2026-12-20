require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');

const noteRoutes = require('./src/routes/noteRoutes');
const profileRoutes = require('./src/routes/profileRoutes');
const categoryRoutes = require('./src/routes/categoryRoutes');
const taskRoutes = require('./src/routes/taskRoutes');
const eventRoutes = require('./src/routes/eventRoutes');
const activityRoutes = require('./src/routes/activityRoutes');
const aiRoutes = require('./src/routes/aiRoutes');

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5500')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      const corsError = new Error(`Origin ${origin} is not allowed by CORS policy`);
      corsError.statusCode = 403;
      return callback(corsError, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'CRUSH IT API is running',
    storageDriver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
  });
});

app.use('/api/notes', noteRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/ai', aiRoutes);

// Serve frontend files
const frontendPath = path.join(__dirname, '../frontend');
app.use(express.static(frontendPath));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`CRUSH IT backend listening on http://localhost:${PORT}`);
  });
});
