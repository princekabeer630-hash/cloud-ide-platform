import mongoose from 'mongoose';

function computeDerivedNodeFields({ rawPath, rawName, nodeType, content }) {
  const normalizedPath = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');

  const parts = normalizedPath.split('/').filter(Boolean);
  const name = String(rawName || '').trim() || parts[parts.length - 1] || normalizedPath;
  const parentPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
  const sizeBytes =
    nodeType === 'folder' ? 0 : Buffer.byteLength(String(content ?? ''), 'utf8');

  return {
    path: normalizedPath,
    name,
    parentPath,
    sizeBytes,
  };
}

const FileNodeSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    path: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    parentPath: {
      type: String,
      default: '',
      index: true,
    },
    nodeType: {
      type: String,
      enum: ['file', 'folder'],
      default: 'file',
    },
    language: {
      type: String,
      default: 'plaintext',
    },
    content: {
      type: String,
      default: '',
    },
    sizeBytes: {
      type: Number,
      default: 0,
    },
    sha256: {
      type: String,
      default: '',
    },
    // Optional CRDT binary snapshot for Week 4 Yjs pair-programming
    yjsState: {
      type: Buffer,
      default: null,
    },
    lastModifiedBy: {
      type: String,
      default: 'local-user',
    },
  },
  { timestamps: true }
);

FileNodeSchema.index({ workspaceId: 1, path: 1 }, { unique: true });
FileNodeSchema.index({ workspaceId: 1, parentPath: 1, nodeType: 1 });

FileNodeSchema.pre('validate', function syncBeforeValidate(next) {
  const derived = computeDerivedNodeFields({
    rawPath: this.path,
    rawName: this.name,
    nodeType: this.nodeType,
    content: this.content,
  });

  this.path = derived.path;
  this.name = derived.name;
  this.parentPath = derived.parentPath;
  if (this.nodeType === 'folder') {
    this.content = '';
  }
  this.sizeBytes = derived.sizeBytes;
  next();
});

export default mongoose.model('FileNode', FileNodeSchema);