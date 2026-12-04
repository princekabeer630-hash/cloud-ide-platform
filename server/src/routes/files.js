// server/src/routes/files.js
import { Router } from 'express';
import mongoose from 'mongoose';
import FileNode from '../models/FileNode.js';
import Workspace from '../models/Workspace.js';

const router = Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function normalizeRelPath(value) {
  return String(value || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/workspaces/:workspaceId/files — List all files & folders in a workspace
router.get('/workspaces/:workspaceId/files', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.workspaceId)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const files = await FileNode.find({ workspaceId: req.params.workspaceId })
      .sort({ nodeType: -1, path: 1 })
      .lean();

    res.json({ files });
  } catch (err) {
    next(err);
  }
});

// POST /api/workspaces/:workspaceId/files — Create a new file or folder node
router.post('/workspaces/:workspaceId/files', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.workspaceId)) {
      return res.status(400).json({ error: 'Invalid workspace ID' });
    }

    const workspaceExists = await Workspace.exists({ _id: req.params.workspaceId });
    if (!workspaceExists) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const rawType = req.body.nodeType ?? req.body.type ?? 'file';
    const nodeType = rawType === 'folder' ? 'folder' : 'file';

    const normalizedPath = normalizeRelPath(req.body.path || req.body.name);
    if (!normalizedPath) {
      return res.status(400).json({ error: 'Path or name is required' });
    }

    const parts = normalizedPath.split('/').filter(Boolean);
    const derivedName = String(req.body.name || parts[parts.length - 1] || '').trim();
    const parentPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
    const content = nodeType === 'folder' ? '' : (req.body.content ?? '');
    const sizeBytes = nodeType === 'folder' ? 0 : Buffer.byteLength(String(content), 'utf8');

    const file = await FileNode.create({
      workspaceId: req.params.workspaceId,
      path: normalizedPath,
      name: derivedName,
      parentPath,
      nodeType,
      language: nodeType === 'folder' ? 'plaintext' : (req.body.language || 'plaintext'),
      content,
      sizeBytes,
      lastModifiedBy: req.body.lastModifiedBy || 'local-user',
    });

    res.status(201).json({ file });
  } catch (err) {
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ error: 'A file or folder with that path already exists in this workspace' });
    }
    next(err);
  }
});

// PATCH /api/files/:fileId — Update file content, rename/move file or folder
router.patch('/files/:fileId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid file ID' });
    }

    const existing = await FileNode.findById(req.params.fileId);
    if (!existing) {
      return res.status(404).json({ error: 'File node not found' });
    }

    const oldPath = existing.path;
    const updates = {};

    if (existing.nodeType !== 'folder' && req.body.content !== undefined) {
      updates.content = String(req.body.content);
      updates.sizeBytes = Buffer.byteLength(updates.content, 'utf8');
    }

    if (req.body.language !== undefined) {
      updates.language = req.body.language;
    }

    if (req.body.lastModifiedBy !== undefined) {
      updates.lastModifiedBy = req.body.lastModifiedBy;
    }

    let nextPath = oldPath;
    if (req.body.path !== undefined || req.body.name !== undefined) {
      if (req.body.path !== undefined) {
        nextPath = normalizeRelPath(req.body.path);
      } else if (req.body.name !== undefined) {
        const cleanName = normalizeRelPath(req.body.name);
        nextPath = existing.parentPath ? `${existing.parentPath}/${cleanName}` : cleanName;
      }

      if (!nextPath) {
        return res.status(400).json({ error: 'Invalid target path or name' });
      }

      const nextParts = nextPath.split('/').filter(Boolean);
      updates.path = nextPath;
      updates.name =
        req.body.name && !String(req.body.name).includes('/')
          ? String(req.body.name).trim()
          : nextParts[nextParts.length - 1];
      updates.parentPath = nextParts.length > 1 ? nextParts.slice(0, -1).join('/') : '';
    }

    const updated = await FileNode.findByIdAndUpdate(
      req.params.fileId,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    // If a folder was renamed/moved, update all descendant nodes under oldPath/
    if (existing.nodeType === 'folder' && nextPath !== oldPath) {
      const prefixRegex = new RegExp(`^${escapeRegex(oldPath)}/`);
      const descendants = await FileNode.find({
        workspaceId: existing.workspaceId,
        path: { $regex: prefixRegex },
      });

      for (const child of descendants) {
        const updatedChildPath = child.path.replace(prefixRegex, `${nextPath}/`);
        const childParts = updatedChildPath.split('/').filter(Boolean);
        await FileNode.updateOne(
          { _id: child._id },
          {
            $set: {
              path: updatedChildPath,
              name: childParts[childParts.length - 1],
              parentPath: childParts.slice(0, -1).join('/'),
            },
          }
        );
      }
    }

    res.json({ file: updated });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate file or folder path in workspace' });
    }
    next(err);
  }
});

// DELETE /api/files/:fileId — Delete a file or folder (and descendants if folder)
router.delete('/files/:fileId', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid file ID' });
    }

    const deleted = await FileNode.findByIdAndDelete(req.params.fileId).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'File node not found' });
    }

    let deletedDescendants = 0;
    if (deleted.nodeType === 'folder' && deleted.path) {
      const prefixRegex = new RegExp(`^${escapeRegex(deleted.path)}/`);
      const result = await FileNode.deleteMany({
        workspaceId: deleted.workspaceId,
        path: { $regex: prefixRegex },
      });
      deletedDescendants = result.deletedCount || 0;
    }

    res.json({
      deleted: true,
      id: req.params.fileId,
      deletedDescendants,
    });
  } catch (err) {
    next(err);
  }
});

export default router;