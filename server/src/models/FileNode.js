import mongoose from 'mongoose';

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

// Prevent duplicate paths inside the same workspace and speed up folder/path lookups
FileNodeSchema.index({ workspaceId: 1, path: 1 }, { unique: true });
FileNodeSchema.index({ workspaceId: 1, parentPath: 1, nodeType: 1 });

FileNodeSchema.pre('save', function syncDerivedFields(next) {
  const normalized = (this.path || '').replace(/^\/+|\/+$/g, '');
  this.path = normalized;

  const parts = normalized.split('/').filter(Boolean);
  this.name = parts[parts.length - 1] || normalized;
  this.parentPath = parts.slice(0, -1).join('/');

  if (this.nodeType === 'file') {
    this.sizeBytes = Buffer.byteLength(this.content || '', 'utf8');
  }
  next();
});

export default mongoose.model('FileNode', FileNodeSchema);