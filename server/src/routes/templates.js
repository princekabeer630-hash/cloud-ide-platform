// server/src/routes/templates.js
import { Router } from 'express';
import EnvironmentTemplate from '../models/EnvironmentTemplate.js';

const router = Router();

// GET /api/templates — List active environment templates
router.get('/', async (req, res, next) => {
  try {
    const filter = { isActive: true };
    if (req.query.runtime) {
      filter.runtime = req.query.runtime;
    }

    const templates = await EnvironmentTemplate.find(filter)
      .sort({ name: 1 })
      .lean();

    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

// GET /api/templates/:slug — Fetch a single template by slug
router.get('/:slug', async (req, res, next) => {
  try {
    const template = await EnvironmentTemplate.findOne({
      slug: req.params.slug,
      isActive: true,
    }).lean();

    if (!template) {
      return res.status(404).json({ error: 'Environment template not found' });
    }

    res.json({ template });
  } catch (err) {
    next(err);
  }
});

export default router;