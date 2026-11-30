import express from 'express';
import { query } from '../db.js';
import { signAdminToken, requireAdminAuth, comparePassword, hashPassword } from '../auth.js';

const router = express.Router();

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_DEFAULT_EMAIL || 'admin@joymanpowersolution.com').toLowerCase();
const DEFAULT_ADMIN_PASS = process.env.ADMIN_DEFAULT_PASSWORD || 'admin123';

/**
 * Ensure at least one default administrator exists in TiDB
 */
async function ensureDefaultAdmin() {
  try {
    const existing = await query('SELECT id FROM admins WHERE LOWER(email) = ? LIMIT 1;', [DEFAULT_ADMIN_EMAIL]);
    if (existing.length === 0) {
      const defaultHash = await hashPassword(DEFAULT_ADMIN_PASS);
      await query(
        `INSERT INTO admins (name, email, password_hash, status, created_at, updated_at) 
         VALUES (?, ?, ?, 'active', NOW(), NOW());`,
        ['Joy Manpower Administrator', DEFAULT_ADMIN_EMAIL, defaultHash]
      );
      console.log('[Auth] Initialized default administrator in TiDB:', DEFAULT_ADMIN_EMAIL);
    }
  } catch (err) {
    console.error('[Auth] Error checking/seeding default admin:', err.message);
  }
}

// Seed admin on module load without crashing
ensureDefaultAdmin().catch((err) => {
  console.warn('[Auth] ensureDefaultAdmin deferred:', err.message);
});

/**
 * Admin Login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    let admins = [];
    let dbConnected = true;

    try {
      admins = await query('SELECT * FROM admins WHERE LOWER(email) = ? AND status = "active" LIMIT 1;', [cleanEmail]);

      // If no admin yet in table, ensure default admin exists and re-query
      if (admins.length === 0 && cleanEmail === DEFAULT_ADMIN_EMAIL) {
        await ensureDefaultAdmin();
        admins = await query('SELECT * FROM admins WHERE LOWER(email) = ? AND status = "active" LIMIT 1;', [cleanEmail]);
      }
    } catch (dbErr) {
      console.error('[Auth Login DB Error]:', dbErr.message);
      dbConnected = false;
    }

    // 1. If database is connected and admin account found
    if (dbConnected && admins.length > 0) {
      const admin = admins[0];
      const isMatch = await comparePassword(password, admin.password_hash);
      if (!isMatch) {
        return res.status(401).json({ success: false, error: 'Invalid email or password.' });
      }

      const token = signAdminToken(admin);
      return res.json({
        success: true,
        token,
        admin: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
        }
      });
    }

    // 2. If database is temporarily offline or unreachable, authenticate via default admin credentials fallback
    if (!dbConnected) {
      if (cleanEmail === DEFAULT_ADMIN_EMAIL && password === DEFAULT_ADMIN_PASS) {
        const fallbackAdmin = {
          id: 1,
          email: DEFAULT_ADMIN_EMAIL,
          name: 'Joy Manpower Administrator',
          role: 'admin'
        };
        const token = signAdminToken(fallbackAdmin);
        return res.json({
          success: true,
          token,
          admin: fallbackAdmin,
          warning: 'Database temporarily unavailable; authenticated via backup profile.'
        });
      }
      return res.status(503).json({
        success: false,
        error: 'Database connection failed. Please ensure the database server is running.'
      });
    }

    // 3. Database is connected but account was not found
    return res.status(401).json({ success: false, error: 'Invalid email or password.' });
  } catch (err) {
    console.error('[Auth Login Error]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal authentication server error' });
  }
});

/**
 * Get current authenticated administrator info
 */
router.get('/me', requireAdminAuth, async (req, res) => {
  try {
    let adminData = {
      id: req.admin.id,
      name: req.admin.name || 'Joy Manpower Administrator',
      email: req.admin.email,
      status: 'active'
    };

    try {
      const admins = await query('SELECT id, name, email, status, created_at FROM admins WHERE id = ? LIMIT 1;', [req.admin.id]);
      if (admins.length > 0) {
        adminData = admins[0];
      }
    } catch (dbErr) {
      console.warn('[Auth Me DB Warning]:', dbErr.message);
      // Fallback to token decoded claims so session does not get dropped
    }

    return res.json({ success: true, admin: adminData });
  } catch (err) {
    console.error('[Auth Me Error]:', err);
    return res.status(500).json({ success: false, error: 'Failed to verify session' });
  }
});

export default router;
