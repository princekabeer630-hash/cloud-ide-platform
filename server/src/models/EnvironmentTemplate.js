import mongoose from 'mongoose';

const StarterFileSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    language: { type: String, required: true, default: 'plaintext' },
    content: { type: String, default: '' },
  },
  { _id: false }
);

const EnvironmentTemplateSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    runtime: {
      type: String,
      required: true,
      enum: ['node', 'python', 'cpp', 'react-vite', 'custom'],
    },
    dockerImage: { type: String, required: true, trim: true },
    defaultCommand: { type: String, default: '/bin/sh' },
    lspServer: { type: String, default: null },
    wasmFallbackSupported: { type: Boolean, default: false },
    defaultResources: {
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
    starterFiles: { type: [StarterFileSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('EnvironmentTemplate', EnvironmentTemplateSchema);