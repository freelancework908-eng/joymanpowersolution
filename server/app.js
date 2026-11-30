import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import mediaRoutes from './routes/media.js';

export const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  let dbStatus = 'disconnected';
  let dbError = null;
  try {
    const { query } = await import('./db.js');
    await query('SELECT 1');
    dbStatus = 'connected';
  } catch (err) {
    dbError = err.message;
  }

  res.json({
    status: 'ok',
    service: 'Joy Manpower Solution API',
    database: {
      status: dbStatus,
      error: dbError
    },
    timestamp: new Date().toISOString()
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/media', mediaRoutes);

// 404 handler for unknown /api routes
app.all(/^\/api\/.*/, (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

export default app;
