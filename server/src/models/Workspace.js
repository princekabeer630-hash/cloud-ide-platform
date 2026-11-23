
import mongoose from 'mongoose';

const ResourcePolicySchema = new mongoose.Schema(
  {
    cpuLimit: { type: Number, default: 1.0 },
    memoryMb: { type: Number, default: 512 },
    pidsLimit: { type: Number, default: 128 },
    idleTimeoutMinutes: { type: Number, default: 15 },
    networkMode: {
      type: String,
      enum: ['none', 'restricted', 'bridge'],
      default: 'restricted',
    },
  },
  { _id: false }
);

const SandboxStateSchema = new mongoose.Schema(
  {
    containerId: { type: String, default: null },
    status: {
      type: String,
      enum: ['stopped', 'provisioning', 'running', 'suspended', 'error'],
      default: 'stopped',
    },
    lastHealthCheckAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const WorkspaceSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    ownerId: {
      type: String,
      required: true,
      default: 'default-owner',
      index: true,
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EnvironmentTemplate',
      required: true,
    },
    runtime: {
      type: String,
      required: true,
      default: 'node',
    },
    resourcePolicy: {
      type: ResourcePolicySchema,
      default: () => ({}),
    },
    sandbox: {
      type: SandboxStateSchema,
      default: () => ({}),
    },
    editorState: {
      activeFilePath: { type: String, default: null },
      openTabPaths: { type: [String], default: [] },
    },
    fileCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

WorkspaceSchema.index({ ownerId: 1, updatedAt: -1 });

export default mongoose.model('Workspace', WorkspaceSchema);