// server/src/seed/seedTemplates.js
import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import EnvironmentTemplate from '../models/EnvironmentTemplate.js';

export const STARTER_TEMPLATES = [
  {
    slug: 'node-20-api',
    name: 'Node.js REST API (Node.js 20 LTS)',
    description: 'Isolated Node.js 20 runtime pre-configured for HTTP APIs and backend workers.',
    runtime: 'node',
    dockerImage: 'node:20-alpine',
    defaultCommand: 'node src/index.js',
    lspServer: 'typescript-language-server',
    wasmFallbackSupported: false,
    defaultResources: {
      cpuLimit: 1.0,
      memoryMb: 512,
      pidsLimit: 128,
      idleTimeoutMinutes: 15,
      networkMode: 'restricted',
    },
    starterFiles: [
      {
        path: 'src/index.js',
        name: 'index.js',
        language: 'javascript',
        content: `import http from 'node:http';

const port = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', runtime: 'node-20-api' }));
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ForgeCloud Node.js 20 sandbox ready\\n');
});

server.listen(port, () => {
  console.log(\`Server listening on :\${port}\`);
});
`,
      },
      {
        path: 'package.json',
        name: 'package.json',
        language: 'json',
        content: `{
  "name": "forgecloud-node-api",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "start": "node src/index.js"
  }
}
`,
      },
      {
        path: 'README.md',
        name: 'README.md',
        language: 'markdown',
        content: `# Node.js REST API Sandbox\n\nStart the service with \`npm start\` and check \`/health\`.\n`,
      },
    ],
    isActive: true,
  },
  {
    slug: 'python-311-data',
    name: 'Python Data & Scripts (Python 3.11)',
    description: 'Lightweight Python 3.11 execution environment for scripts and data processing.',
    runtime: 'python',
    dockerImage: 'python:3.11-slim',
    defaultCommand: 'python3 src/main.py',
    lspServer: 'pyright-langserver',
    wasmFallbackSupported: true,
    defaultResources: {
      cpuLimit: 1.0,
      memoryMb: 1024,
      pidsLimit: 128,
      idleTimeoutMinutes: 15,
      networkMode: 'restricted',
    },
    starterFiles: [
      {
        path: 'src/main.py',
        name: 'main.py',
        language: 'python',
        content: `def main():
    samples = [12, 18, 25, 30, 42]
    average = sum(samples) / len(samples)
    print(f"Samples: {samples} | Average: {average:.2f}")


if __name__ == "__main__":
    main()
`,
      },
      {
        path: 'README.md',
        name: 'README.md',
        language: 'markdown',
        content: `# Python 3.11 Sandbox\n\nRun \`python3 src/main.py\` inside the workspace container.\n`,
      },
    ],
    isActive: true,
  },
  {
    slug: 'cpp-20-sandbox',
    name: 'C++20 Systems Sandbox (GCC 13 / C++20)',
    description: 'Sandboxed C++20 build environment with GCC/G++ and strict resource limits.',
    runtime: 'cpp',
    dockerImage: 'gcc:13-bookworm',
    defaultCommand: 'g++ -std=c++20 -O2 src/main.cpp -o /tmp/app && /tmp/app',
    lspServer: 'clangd',
    wasmFallbackSupported: false,
    defaultResources: {
      cpuLimit: 1.0,
      memoryMb: 512,
      pidsLimit: 64,
      idleTimeoutMinutes: 15,
      networkMode: 'none',
    },
    starterFiles: [
      {
        path: 'src/main.cpp',
        name: 'main.cpp',
        language: 'cpp',
        content: `#include <iostream>

int main() {
    std::cout << "ForgeCloud C++20 sandbox initialized.\\n";
    return 0;
}
`,
      },
      {
        path: 'README.md',
        name: 'README.md',
        language: 'markdown',
        content: `# C++20 Systems Sandbox\n\nCompile with \`g++ -std=c++20 -O2 src/main.cpp -o /tmp/app\` and execute.\n`,
      },
    ],
    isActive: true,
  },
];

async function seedTemplates() {
  await connectDB();

  for (const tpl of STARTER_TEMPLATES) {
    await EnvironmentTemplate.findOneAndUpdate(
      { slug: tpl.slug },
      { $set: tpl },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const count = await EnvironmentTemplate.countDocuments({ isActive: true });
  console.log(`[seed] Seeded/updated ${STARTER_TEMPLATES.length} templates (${count} active in DB).`);
}

seedTemplates()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });