export const LANGUAGE_TEMPLATES = [
  {
    id: 'node-20',
    name: 'Node.js 20 LTS',
    runtime: 'node:20-alpine',
    description: 'Fast JavaScript/TypeScript backend & script sandbox',
    defaultMemoryMb: 256,
    defaultCpuCores: 0.5,
  },
  {
    id: 'python-312',
    name: 'Python 3.12',
    runtime: 'python:3.12-slim',
    description: 'Clean environment for scripts, automation & data tasks',
    defaultMemoryMb: 512,
    defaultCpuCores: 1.0,
  },
  {
    id: 'cpp-gcc',
    name: 'C++ 20 (GCC)',
    runtime: 'gcc:13-bookworm',
    description: 'Compiled systems & algorithmic execution container',
    defaultMemoryMb: 256,
    defaultCpuCores: 0.5,
  },
];

export const INITIAL_WORKSPACES = [
  {
    id: 'ws-api-gateway',
    name: 'Distributed Auth Service',
    templateId: 'node-20',
    language: 'Node.js 20 LTS',
    status: 'Ready',
    lastEdited: '12 mins ago',
    memoryMb: 256,
    cpuCores: 0.5,
  },
  {
    id: 'ws-log-parser',
    name: 'Telemetry Stream Analyzer',
    templateId: 'python-312',
    language: 'Python 3.12',
    status: 'Sleeping',
    lastEdited: '2 hours ago',
    memoryMb: 512,
    cpuCores: 1.0,
  },
];