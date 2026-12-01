// server/src/routes/execute.js
import express from 'express';
import { runScriptStream } from '../services/scriptExecutionService.js';

const router = express.Router();

router.post('/stream', async (req, res) => {
  const { runtime, code, stdin, timeoutMs } = req.body || {};

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendSse = (eventPayload) => {
    if (!res.writableEnded && !res.finished) {
      res.write(`data: ${JSON.stringify(eventPayload)}\n\n`);
    }
  };

  let executionCompleted = false;
  const abortController = new AbortController();

  const triggerAbort = () => {
    if (!executionCompleted && !res.writableEnded && !res.finished && !abortController.signal.aborted) {
      abortController.abort();
    }
  };

  req.on('aborted', triggerAbort);
  res.on('close', triggerAbort);

  try {
    await runScriptStream(
      { runtime, code, stdin, timeoutMs },
      {
        signal: abortController.signal,
        onEvent: sendSse,
      }
    );
    executionCompleted = true;
  } catch (err) {
    executionCompleted = true;
    sendSse({
      type: 'error',
      message: err.message || 'Execution failed.',
    });
  } finally {
    req.off('aborted', triggerAbort);
    res.off('close', triggerAbort);
    if (!res.writableEnded && !res.finished) {
      res.end();
    }
  }
});

export default router;