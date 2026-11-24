// server/src/routes/files.js
import { Router } from 'express';
import mongoose from 'mongoose';
import FileNode from '../models/FileNode.js';
import Workspace from '../models/Workspace.js';

const router = Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET /api/workspaces/:workspaceId/files — List all files in a workspace
router.get('/workspaces/:workspaceId/files', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.workspaceId)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const files = await FileNode.find({ workspaceId: req.params.workspaceId })
      .sort({ path: 1 })
      .lean();

    res.json({ files });
  } catch (err) {
    next(err);
  }
});

// POST /api/workspaces/:workspaceId/files — Create a new file node in a workspace
router.post('/workspaces/:workspaceId/files', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.workspaceId)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const workspaceExists = await Workspace.exists({ _id: req.params.workspaceId });
    if (!workspaceExists) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const { path, name, language, content } = req.body;
    const normalizedPath = (path || '').trim().replace(/^\/+/, '');
    if (!normalizedPath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const derivedName = (name || normalizedPath.split('/').pop() || '').trim();
    const file = await FileNode.create({
      workspaceId: req.params.workspaceId,
      path: normalizedPath,
      name: derivedName,
      language: language || 'plaintext',
      content: content ?? '',
      isDirty: false,
    });

    res.status(201).json({ file });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A file with that path already exists in this workspace' });
    }
    next(err);
  }
});

// PATCH /api/files/:fileId — Update file content, path, or dirty state
router.patch('/files/:fileId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid file ID' });
    }

    const updates = {};
    if (req.body.content !== undefined) updates.content = req.body.content;
    if (req.body.language !== undefined) updates.language = req.body.language;
    if (req.body.isDirty !== undefined) updates.isDirty = Boolean(req.body.isDirty);
    if (req.body.path !== undefined) {
      const cleanPath = String(req.body.path).trim().replace(/^\/+/, '');
      updates.path = cleanPath;
      updates.name = req.body.name ? String(req.body.name).trim() : cleanPath.split('/').pop();
    } else if (req.body.name !== undefined) {
      updates.name = String(req.body.name).trim();
    }

    const file = await FileNode.findByIdAndUpdate(
      req.params.fileId,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!file) {
      return res.status(404).json({ error: 'File node not found' });
    }

    res.json({ file });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate file path in workspace' });
    }
    next(err);
  }
});

// DELETE /api/files/:fileId — Delete a file node
router.delete('/files/:fileId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid file ID' });
    }

    const deleted = await FileNode.findByIdAndDelete(req.params.fileId).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'File node not found' });
    }

    res.json({ deleted: true, id: req.params.fileId });
  } catch (err) {
    next(err);
  }
});

export default router;