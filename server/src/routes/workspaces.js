// server/src/routes/workspaces.js
import { Router } from 'express';
import mongoose from 'mongoose';
import Workspace from '../models/Workspace.js';
import EnvironmentTemplate from '../models/EnvironmentTemplate.js';
import FileNode from '../models/FileNode.js';
import { syncWorkspaceFiles } from '../services/sandboxManager.js';

const router = Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function slugifyName(name) {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'workspace';
}

async function generateUniqueSlug(name) {
  const baseSlug = slugifyName(name);
  const existing = await Workspace.exists({ slug: baseSlug });
  if (!existing) return baseSlug;

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${baseSlug}-${suffix}`;
}

// GET /api/workspaces — List workspaces
router.get('/', async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) {
      query.status = req.query.status;
    }

    const workspaces = await Workspace.find(query)
      .sort({ updatedAt: -1 })
      .lean();

    res.json({ workspaces });
  } catch (err) {
    next(err);
  }
});

// POST /api/workspaces — Create a workspace and seed its starter FileNodes from a template
router.post('/', async (req, res, next) => {
  try {
    const { name, templateSlug } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Workspace name is required' });
    }

    let template = null;
    if (templateSlug) {
      template = await EnvironmentTemplate.findOne({
        slug: templateSlug,
        isActive: true,
      }).lean();

      if (!template) {
        return res.status(404).json({ error: `Template '${templateSlug}' not found` });
      }
    } else {
      template = await EnvironmentTemplate.findOne({ isActive: true }).lean();
    }

    if (!template) {
      return res.status(400).json({
        error: 'No active environment template found. Seed templates before creating a workspace.',
      });
    }

    const slug = await generateUniqueSlug(name);

    const workspace = await Workspace.create({
      slug,
      name: name.trim(),
      ownerId: req.body.ownerId || 'default-owner',
      templateId: template._id,
      runtime: template.runtime || req.body.runtime || 'node',
      resourcePolicy: template.defaultResources || req.body.resourcePolicy || undefined,
    });

    let createdFiles = [];
    if (template.starterFiles?.length) {
      const starterDocs = template.starterFiles.map((file) => ({
        workspaceId: workspace._id,
        path: file.path,
        name: file.name || file.path.split('/').pop(),
        language: file.language || 'plaintext',
        content: file.content ?? '',
        isDirty: false,
      }));
      createdFiles = await FileNode.insertMany(starterDocs);

      await Workspace.findByIdAndUpdate(workspace._id, {
        $set: { fileCount: createdFiles.length },
      });
    }

    res.status(201).json({
      workspace: {
        ...workspace.toObject(),
        fileCount: createdFiles.length,
      },
      files: createdFiles,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/workspaces/:id — Get workspace details and its file tree nodes
router.get('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const workspace = await Workspace.findById(req.params.id).lean();
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const files = await FileNode.find({ workspaceId: workspace._id })
      .sort({ path: 1 })
      .lean();

    res.json({ workspace, files });
  } catch (err) {
    next(err);
  }
});

// POST /api/workspaces/:id/sync — Sync workspace FileNode records into /workspace in the active container
router.post('/:id/sync', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const workspace = await Workspace.findById(req.params.id).lean();
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const files = await FileNode.find({ workspaceId: workspace._id })
      .sort({ path: 1 })
      .lean();

    const syncResult = await syncWorkspaceFiles(req.params.id, files);

    res.json({
      ok: true,
      workspaceId: req.params.id,
      ...syncResult,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/workspaces/:id — Update workspace metadata, active file, or sandbox status
router.patch('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const allowedFields = ['name', 'status', 'activeFileId', 'openTabIds', 'resourcePolicy'];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const workspace = await Workspace.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    res.json({ workspace });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/workspaces/:id — Delete workspace and its file nodes
router.delete('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const workspace = await Workspace.findByIdAndDelete(req.params.id).lean();
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    await FileNode.deleteMany({ workspaceId: workspace._id });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;