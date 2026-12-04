// client/src/hooks/useLspClient.js
import { useEffect, useRef } from 'react';

function toFileUri(file) {
  const cleanPath = String(file?.path || file?.name || 'untitled')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  return `file:///workspace/${cleanPath}`;
}

function uriToRelativePath(uri) {
  if (typeof uri !== 'string') return '';
  if (uri.startsWith('file:///workspace/')) {
    return decodeURIComponent(uri.slice('file:///workspace/'.length))
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
  }
  try {
    const parsed = new URL(uri);
    const decoded = decodeURIComponent(parsed.pathname || '').replace(/\\/g, '/');
    const wsIdx = decoded.toLowerCase().indexOf('/workspace/');
    if (wsIdx !== -1) {
      return decoded.slice(wsIdx + '/workspace/'.length).replace(/^\/+/, '');
    }
    return decoded.replace(/^\/+/, '');
  } catch {
    return uri.replace(/^file:\/\//i, '').replace(/\\/g, '/').replace(/^\/+/, '');
  }
}

function mapCompletionKind(monaco, lspKind) {
  const Kind = monaco.languages.CompletionItemKind;
  const map = {
    1: Kind.Text,
    2: Kind.Method,
    3: Kind.Function,
    4: Kind.Constructor,
    5: Kind.Field,
    6: Kind.Variable,
    7: Kind.Class,
    8: Kind.Interface,
    9: Kind.Module,
    10: Kind.Property,
    11: Kind.Unit,
    12: Kind.Value,
    13: Kind.Enum,
    14: Kind.Keyword,
    15: Kind.Snippet,
    16: Kind.Color,
    17: Kind.File,
    18: Kind.Reference,
    19: Kind.Folder,
    20: Kind.EnumMember,
    21: Kind.Constant,
    22: Kind.Struct,
    23: Kind.Event,
    24: Kind.Operator,
    25: Kind.TypeParameter,
  };
  return map[lspKind] ?? Kind.Property;
}

function mapDiagnosticSeverity(monaco, lspSeverity) {
  const Severity = monaco.MarkerSeverity;
  switch (lspSeverity) {
    case 1:
      return Severity.Error;
    case 2:
      return Severity.Warning;
    case 3:
      return Severity.Info;
    case 4:
      return Severity.Hint;
    default:
      return Severity.Warning;
  }
}

function findModelForUri(monaco, targetUri) {
  if (!monaco?.editor || !targetUri) return null;
  const models = monaco.editor.getModels() || [];
  const targetRel = uriToRelativePath(targetUri).toLowerCase();

  return (
    models.find((m) => {
      const modelUri = m.uri?.toString() || '';
      if (modelUri === targetUri) return true;
      const modelRel = String(m.uri?.path || '')
        .replace(/^\/+/, '')
        .replace(/\\/g, '/')
        .toLowerCase();
      return Boolean(modelRel && targetRel && modelRel === targetRel);
    }) || null
  );
}

function toMonacoRange(lspRange) {
  const startLine = Math.max(1, (lspRange?.start?.line ?? 0) + 1);
  const startCol = Math.max(1, (lspRange?.start?.character ?? 0) + 1);
  const endLine = Math.max(startLine, (lspRange?.end?.line ?? startLine - 1) + 1);
  const endCol = Math.max(startCol, (lspRange?.end?.character ?? startCol) + 1);

  return {
    startLineNumber: startLine,
    startColumn: startCol,
    endLineNumber: endLine,
    endColumn: endCol,
  };
}

function normalizeDefinitionTargets(rawResult) {
  if (!rawResult) return [];
  const list = Array.isArray(rawResult) ? rawResult : [rawResult];
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      // LocationLink format
      if (entry.targetUri) {
        return {
          uri: entry.targetUri,
          range: entry.targetSelectionRange || entry.targetRange,
        };
      }
      // Standard Location format
      if (entry.uri && entry.range) {
        return {
          uri: entry.uri,
          range: entry.range,
        };
      }
      return null;
    })
    .filter(Boolean);
}

function clearAllLspMarkers(monaco) {
  if (!monaco?.editor) return;
  const models = monaco.editor.getModels() || [];
  models.forEach((model) => {
    monaco.editor.setModelMarkers(model, 'lsp', []);
  });
}

export function useLspClient({
  wsBaseUrl,
  workspaceId,
  language,
  activeFile,
  monacoRef,
  editorRef,
  monacoReady = false,
  onOpenDefinitionFile = null,
}) {
  const socketRef = useRef(null);
  const nextIdRef = useRef(1);
  const pendingRef = useRef(new Map());
  const readyRef = useRef(false);

  const activeFileRef = useRef(activeFile);
  activeFileRef.current = activeFile;

  const onOpenDefinitionFileRef = useRef(onOpenDefinitionFile);
  onOpenDefinitionFileRef.current = onOpenDefinitionFile;

  const docVersionsRef = useRef(new Map());
  const openedUrisRef = useRef(new Set());
  const lastContentRef = useRef(new Map());

  const notifyRpcRef = useRef(null);

  useEffect(() => {
    const supported = ['javascript', 'typescript', 'python', 'cpp', 'c'];
    if (!wsBaseUrl || !workspaceId || !language || !supported.includes(language)) {
      return;
    }

    const wsOrigin = wsBaseUrl.replace(/^http/, 'ws').replace(/\/+$/, '');
    const wsUrl = `${wsOrigin}/api/lsp?workspaceId=${encodeURIComponent(
      workspaceId
    )}&language=${encodeURIComponent(language)}`;

    let disposed = false;
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;
    readyRef.current = false;
    docVersionsRef.current.clear();
    openedUrisRef.current.clear();
    lastContentRef.current.clear();

    const monaco = monacoRef?.current;

    const applyDiagnostics = (params) => {
      if (disposed || !monaco?.editor || !params?.uri) return;
      const model = findModelForUri(monaco, params.uri);
      if (!model) return;

      const rawDiagnostics = Array.isArray(params.diagnostics) ? params.diagnostics : [];
      const markers = rawDiagnostics.map((diag) => {
        const range = toMonacoRange(diag.range);
        return {
          severity: mapDiagnosticSeverity(monaco, diag.severity),
          message: diag.message || 'Diagnostic message',
          source: diag.source || language,
          code: diag.code != null ? String(diag.code) : undefined,
          ...range,
        };
      });

      monaco.editor.setModelMarkers(model, 'lsp', markers);
    };

    const sendRpc = (method, params, timeoutMs = 8000) => {
      if (disposed || ws.readyState !== WebSocket.OPEN) {
        return Promise.resolve(null);
      }
      const id = nextIdRef.current++;
      ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
      return new Promise((resolve) => {
        pendingRef.current.set(id, resolve);
        setTimeout(() => {
          if (pendingRef.current.has(id)) {
            pendingRef.current.delete(id);
            resolve(null);
          }
        }, timeoutMs);
      });
    };

    const notifyRpc = (method, params) => {
      if (!disposed && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ jsonrpc: '2.0', method, params }));
      }
    };

    notifyRpcRef.current = notifyRpc;

    const sendDidOpenForCurrentFile = () => {
      const file = activeFileRef.current;
      if (!file) return;
      const uri = toFileUri(file);
      const text = file.content ?? '';
      const version = 1;

      docVersionsRef.current.set(uri, version);
      openedUrisRef.current.add(uri);
      lastContentRef.current.set(uri, text);

      notifyRpc('textDocument/didOpen', {
        textDocument: {
          uri,
          languageId: language,
          version,
          text,
        },
      });
    };

    ws.onopen = async () => {
      if (disposed) {
        ws.close(1000, 'Disposed before open');
        return;
      }

      await sendRpc('initialize', {
        processId: null,
        rootUri: 'file:///workspace',
        capabilities: {
          textDocument: {
            synchronization: {
              dynamicRegistration: false,
              willSave: false,
              willSaveWaitUntil: false,
              didSave: false,
            },
            publishDiagnostics: {
              relatedInformation: true,
              tagSupport: { valueSet: [1, 2] },
            },
            completion: {
              completionItem: {
                snippetSupport: false,
                documentationFormat: ['markdown', 'plaintext'],
              },
            },
            hover: { contentFormat: ['markdown', 'plaintext'] },
            definition: { linkSupport: true },
          },
        },
      });

      if (disposed || ws.readyState !== WebSocket.OPEN) return;
      notifyRpc('initialized', {});
      readyRef.current = true;
      sendDidOpenForCurrentFile();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (typeof msg.id === 'number' && pendingRef.current.has(msg.id)) {
          const resolve = pendingRef.current.get(msg.id);
          pendingRef.current.delete(msg.id);
          resolve(msg.result ?? null);
          return;
        }

        if (msg.method === 'textDocument/publishDiagnostics') {
          applyDiagnostics(msg.params);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      readyRef.current = false;
      clearAllLspMarkers(monaco);
    };

    const disposables = [];

    if (monaco) {
      disposables.push(
        monaco.languages.registerCompletionItemProvider(language, {
          triggerCharacters: ['.', ':', '>', '/'],
          provideCompletionItems: async (model, position) => {
            const currentFile = activeFileRef.current;
            if (disposed || !readyRef.current || !currentFile) {
              return { suggestions: [] };
            }

            const uri = toFileUri(currentFile);
            const res = await sendRpc('textDocument/completion', {
              textDocument: { uri },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            });

            const items = Array.isArray(res) ? res : res?.items || [];
            const word = model.getWordUntilPosition(position);
            const range = {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn: word.startColumn,
              endColumn: word.endColumn,
            };

            return {
              incomplete: Boolean(res?.isIncomplete),
              suggestions: items.map((item) => {
                const insertText =
                  item.textEdit?.newText ?? item.insertText ?? item.label;
                const docText =
                  typeof item.documentation === 'string'
                    ? item.documentation
                    : item.documentation?.value || '';
                return {
                  label: item.label,
                  kind: mapCompletionKind(monaco, item.kind),
                  detail: item.detail || '',
                  documentation: docText,
                  insertText,
                  range,
                };
              }),
            };
          },
        })
      );

      disposables.push(
        monaco.languages.registerHoverProvider(language, {
          provideHover: async (_model, position) => {
            const currentFile = activeFileRef.current;
            if (disposed || !readyRef.current || !currentFile) return null;

            const uri = toFileUri(currentFile);
            const res = await sendRpc('textDocument/hover', {
              textDocument: { uri },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            });

            const contents = res?.contents;
            const text =
              typeof contents === 'string'
                ? contents
                : Array.isArray(contents)
                ? contents
                    .map((c) => (typeof c === 'string' ? c : c?.value || ''))
                    .filter(Boolean)
                    .join('\n')
                : contents?.value || '';

            if (!text) return null;
            return { contents: [{ value: text }] };
          },
        })
      );

      disposables.push(
        monaco.languages.registerDefinitionProvider(language, {
          provideDefinition: async (_model, position) => {
            const currentFile = activeFileRef.current;
            if (disposed || !readyRef.current || !currentFile) return null;

            const currentUri = toFileUri(currentFile);
            const res = await sendRpc('textDocument/definition', {
              textDocument: { uri: currentUri },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            });

            const targets = normalizeDefinitionTargets(res);
            if (targets.length === 0) return null;

            const first = targets[0];
            const firstRange = toMonacoRange(first.range);
            const targetRelPath = uriToRelativePath(first.uri).toLowerCase();
            const currentRelPath = uriToRelativePath(currentUri).toLowerCase();

            // If definition lives in a different workspace file, open/focus it and reveal the target range
            if (targetRelPath && targetRelPath !== currentRelPath) {
              const targetModel = findModelForUri(monaco, first.uri);
              const editor = editorRef?.current;

              if (typeof onOpenDefinitionFileRef.current === 'function') {
                onOpenDefinitionFileRef.current(targetRelPath, firstRange);
              }

              if (targetModel && editor) {
                editor.setModel(targetModel);
                editor.setSelection(firstRange);
                editor.revealRangeInCenter(firstRange);
              }
            }

            return targets.map((t) => ({
              uri: monaco.Uri.parse(t.uri),
              range: toMonacoRange(t.range),
            }));
          },
        })
      );
    }

    return () => {
      disposed = true;
      readyRef.current = false;
      notifyRpcRef.current = null;
      disposables.forEach((d) => d.dispose());
      clearAllLspMarkers(monaco);
      pendingRef.current.forEach((resolve) => resolve(null));
      pendingRef.current.clear();

      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'LSP session closed');
      }

      if (socketRef.current === ws) {
        socketRef.current = null;
      }
    };
  }, [wsBaseUrl, workspaceId, language, monacoRef, editorRef, monacoReady]);

  useEffect(() => {
    const file = activeFile;
    const notifyRpc = notifyRpcRef.current;
    if (!file || !readyRef.current || !notifyRpc) return;

    const uri = toFileUri(file);
    const nextText = file.content ?? '';

    if (!openedUrisRef.current.has(uri)) {
      const version = 1;
      docVersionsRef.current.set(uri, version);
      openedUrisRef.current.add(uri);
      lastContentRef.current.set(uri, nextText);

      notifyRpc('textDocument/didOpen', {
        textDocument: {
          uri,
          languageId: language,
          version,
          text: nextText,
        },
      });
      return;
    }

    const prevText = lastContentRef.current.get(uri);
    if (prevText === nextText) return;

    const nextVersion = (docVersionsRef.current.get(uri) || 1) + 1;
    docVersionsRef.current.set(uri, nextVersion);
    lastContentRef.current.set(uri, nextText);

    notifyRpc('textDocument/didChange', {
      textDocument: {
        uri,
        version: nextVersion,
      },
      contentChanges: [{ text: nextText }],
    });
  }, [activeFile, activeFile?.id, activeFile?.path, activeFile?.content, language]);
}