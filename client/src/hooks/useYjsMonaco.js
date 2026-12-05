import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';

function isModelUsable(model) {
  if (!model) return false;
  if (typeof model.isDisposed === 'function' && model.isDisposed()) {
    return false;
  }
  return typeof model.getValue === 'function';
}

function withSuppressedYjsWarning(fn) {
  const origWarn = console.warn;
  const origError = console.error;
  const origLog = console.log;

  const isMissingHandlerMsg = (args) =>
    args.some((item) =>
      String(item ?? '').includes("Tried to remove event handler that doesn't exist")
    );

  console.warn = (...args) => {
    if (isMissingHandlerMsg(args)) return;
    origWarn.apply(console, args);
  };
  console.error = (...args) => {
    if (isMissingHandlerMsg(args)) return;
    origError.apply(console, args);
  };
  console.log = (...args) => {
    if (isMissingHandlerMsg(args)) return;
    origLog.apply(console, args);
  };

  try {
    return fn();
  } finally {
    console.warn = origWarn;
    console.error = origError;
    console.log = origLog;
  }
}

export function useYjsMonaco({
  editor,
  model,
  wsUrl,
  workspaceId,
  filePath,
  user,
  onPersist,
  debounceMs = 2000,
}) {
  const persistTimerRef = useRef(null);
  const onPersistRef = useRef(onPersist);
  onPersistRef.current = onPersist;
  const lastNonEmptyTextRef = useRef('');

  useEffect(() => {
    if (!editor || !isModelUsable(model) || !wsUrl || !workspaceId || !filePath) {
      return undefined;
    }

    const roomName = `${workspaceId}:${encodeURIComponent(filePath)}`;
    const ydoc = new Y.Doc();
    const ytext = ydoc.getText('monaco');
    let provider = null;
    let binding = null;
    let disposed = false;
    let isSynced = false;

    const getSafeEditorValue = () => {
      try {
        if (!isModelUsable(model)) return '';
        const val = model.getValue();
        return typeof val === 'string' ? val : '';
      } catch {
        return '';
      }
    };

    const ensureBinding = () => {
      if (disposed || binding || !editor || !isModelUsable(model) || !provider) {
        return;
      }
      withSuppressedYjsWarning(() => {
        try {
          binding = new MonacoBinding(
            ytext,
            model,
            new Set([editor]),
            provider.awareness
          );
        } catch {
          // Ignore binding race during rapid switch
        }
      });
    };

    const syncSeedAndBind = () => {
      if (disposed || !isModelUsable(model)) return;

      const currentVal = getSafeEditorValue();
      const hasEditorContent = currentVal.trim().length > 0;
      const yVal = ytext.toString();

      if (hasEditorContent) {
        lastNonEmptyTextRef.current = currentVal;
      } else if (yVal.trim().length > 0) {
        lastNonEmptyTextRef.current = yVal;
      }

      try {
        if (ytext.length === 0 && hasEditorContent) {
          ydoc.transact(() => {
            ytext.insert(0, currentVal);
          }, 'initial-seed');
        } else if (ytext.length > 0 && currentVal.length === 0 && yVal.length > 0) {
          if (typeof model.setValue === 'function') {
            model.setValue(yVal);
          }
        }
      } catch {
        // Ignore if model disposed during seed
      }

      // Seed ke baad binding attach karein taaki khali state overwrite na ho
      if (isSynced || ytext.length > 0 || hasEditorContent) {
        ensureBinding();
      }
    };

    const handleSyncEvent = (syncedState) => {
      if (disposed) return;
      if (syncedState) {
        isSynced = true;
      }
      syncSeedAndBind();
    };

    const handleDocUpdate = (_update, origin) => {
      if (disposed || origin === 'initial-seed' || !onPersistRef.current) return;

      const yCurrent = ytext.toString();
      if (yCurrent.trim().length > 0) {
        lastNonEmptyTextRef.current = yCurrent;
      }

      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = setTimeout(() => {
        if (disposed || !onPersistRef.current || !isModelUsable(model)) return;
        const nextText = ytext.toString();
        const editorText = getSafeEditorValue();

        // Khali text se backend ya backup ko overwrite na karein jab non-empty text maujood ho
        if (
          nextText.trim().length === 0 &&
          (editorText.trim().length > 0 || lastNonEmptyTextRef.current.trim().length > 0)
        ) {
          return;
        }

        onPersistRef.current(nextText);
      }, debounceMs);
    };

    withSuppressedYjsWarning(() => {
      try {
        provider = new WebsocketProvider(wsUrl, roomName, ydoc);
        provider.awareness.setLocalStateField('user', {
          name: user?.name || 'Developer',
          color: user?.color || '#38bdf8',
        });

        ydoc.on('update', handleDocUpdate);

        // Pehle local/editor content seed karein, phir sync aane par reconcile karein
        syncSeedAndBind();

        if (provider.synced) {
          handleSyncEvent(true);
        } else {
          provider.once('sync', () => handleSyncEvent(true));
        }

        // Agar sync event der se aaye ya na aaye to thori der baad binding ensure karein
        setTimeout(() => {
          if (!disposed) {
            syncSeedAndBind();
            ensureBinding();
          }
        }, 250);
      } catch {
        // Ignore initialization race during rapid file switch
      }
    });

    return () => {
      disposed = true;
      clearTimeout(persistTimerRef.current);

      withSuppressedYjsWarning(() => {
        try {
          ydoc.off('update', handleDocUpdate);
        } catch {}

        try {
          binding?.destroy();
        } catch {}

        try {
          provider?.destroy();
        } catch {}

        try {
          ydoc.destroy();
        } catch {}
      });
    };
  }, [editor, model, wsUrl, workspaceId, filePath, user?.name, user?.color, debounceMs]);
}