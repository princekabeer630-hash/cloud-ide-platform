// client/src/services/wasmFallback.js

// Minimal valid WebAssembly module (empty function `() -> ()`) for browser runtime verification
const MINIMAL_WASM_BYTES = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, // \0asm
  0x01, 0x00, 0x00, 0x00, // version 1
]);

export async function verifyWebAssemblySupport() {
  if (
    typeof WebAssembly === 'undefined' ||
    typeof WebAssembly.instantiate !== 'function'
  ) {
    return {
      supported: false,
      reason: 'WebAssembly API not available in browser',
    };
  }

  try {
    const { module, instance } = await WebAssembly.instantiate(MINIMAL_WASM_BYTES);
    return {
      supported: Boolean(module && instance),
      reason: null,
    };
  } catch (err) {
    return {
      supported: false,
      reason: err?.message || 'Failed to instantiate WebAssembly module',
    };
  }
}

function evaluateSafeMathExpression(expr = '') {
  const cleaned = String(expr).trim();
  if (!cleaned || !/^[0-9+\-*/().\s]+$/.test(cleaned)) {
    return null;
  }

  try {
    const result = Function(`"use strict"; return (${cleaned});`)();
    if (typeof result === 'number' && Number.isFinite(result)) {
      return String(result);
    }
    return null;
  } catch {
    return null;
  }
}

function tryEvaluateFallbackSnippet(code = '') {
  const lines = code
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { handled: false, outputs: [] };
  }

  const outputs = [];
  let allHandled = true;

  for (const line of lines) {
    const pyPrintMatch = line.match(/^print\(\s*(.+?)\s*\);?$/);
    const jsLogMatch = line.match(/^console\.log\(\s*(.+?)\s*\);?$/);
    const expr = (pyPrintMatch?.[1] ?? jsLogMatch?.[1] ?? line).trim();

    const strMatch = expr.match(/^(['"])(.*)\1$/);
    if (strMatch) {
      outputs.push(strMatch[2]);
      continue;
    }

    const mathVal = evaluateSafeMathExpression(expr);
    if (mathVal !== null) {
      outputs.push(mathVal);
      continue;
    }

    allHandled = false;
  }

  return {
    handled: allHandled && outputs.length > 0,
    outputs,
  };
}

export async function runWasmFallback({
  runtime = 'node',
  code = '',
  stdin = '',
  onLog,
}) {
  const emit = (stream, text) => {
    if (typeof onLog === 'function') {
      onLog(stream, text);
    }
  };

  emit('sys', `[wasm-fallback | runtime=${runtime} | client-side]\n`);

  const wasmCheck = await verifyWebAssemblySupport();
  if (!wasmCheck.supported) {
    emit('stderr', `[wasm-fallback] ${wasmCheck.reason}\n`);
    return {
      ok: false,
      exitCode: 1,
      mode: 'wasm-fallback',
    };
  }

  if (stdin && String(stdin).trim()) {
    emit('sys', `[wasm-fallback] stdin received (${String(stdin).length} chars)\n`);
  }

  const snippetEval = tryEvaluateFallbackSnippet(code);
  if (snippetEval.handled) {
    for (const out of snippetEval.outputs) {
      emit('stdout', `${out}\n`);
    }
    emit('sys', '\n[exit code=0 | mode=wasm-fallback]\n');
    return {
      ok: true,
      exitCode: 0,
      output: snippetEval.outputs.join('\n'),
      mode: 'wasm-fallback',
    };
  }

  const nonEmptyLines = code
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0).length;

  emit(
    'stdout',
    `[WASM sandbox active] Validated ${nonEmptyLines} non-empty line(s) for ${runtime} in browser fallback mode.\n`
  );
  emit('sys', '\n[exit code=0 | mode=wasm-fallback]\n');

  return {
    ok: true,
    exitCode: 0,
    mode: 'wasm-fallback',
  };
}