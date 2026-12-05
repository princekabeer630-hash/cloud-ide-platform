// server/src/ws/yjsSocket.js
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;
const ROOM_CLEANUP_MS = 30_000;

const rooms = new Map();

function getOrCreateRoom(roomName) {
  let room = rooms.get(roomName);
  if (room) {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    return room;
  }

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  const conns = new Map(); // ws -> Set<number> clientIds

  const onDocUpdate = (update, origin) => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const payload = encoding.toUint8Array(encoder);

    for (const clientWs of conns.keys()) {
      if (clientWs !== origin && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
  };

  const onAwarenessUpdate = ({ added, updated, removed }, origin) => {
    const changed = added.concat(updated, removed);
    if (changed.length === 0) return;

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, changed)
    );
    const payload = encoding.toUint8Array(encoder);

    for (const clientWs of conns.keys()) {
      if (clientWs !== origin && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    }
  };

  doc.on('update', onDocUpdate);
  awareness.on('update', onAwarenessUpdate);

  room = {
    name: roomName,
    doc,
    awareness,
    conns,
    cleanupTimer: null,
    destroy() {
      doc.off('update', onDocUpdate);
      awareness.off('update', onAwarenessUpdate);
      awareness.destroy();
      doc.destroy();
      rooms.delete(roomName);
    },
  };

  rooms.set(roomName, room);
  return room;
}

function scheduleRoomCleanup(room) {
  if (room.conns.size > 0 || room.cleanupTimer) return;
  room.cleanupTimer = setTimeout(() => {
    if (room.conns.size === 0) {
      room.destroy();
    }
  }, ROOM_CLEANUP_MS);
}

function sendSyncStep1(ws, doc) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MSG_SYNC);
  syncProtocol.writeSyncStep1(encoder, doc);
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(encoding.toUint8Array(encoder));
  }
}

function sendCurrentAwareness(ws, awareness) {
  const states = Array.from(awareness.getStates().keys());
  if (states.length === 0) return;
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MSG_AWARENESS);
  encoding.writeVarUint8Array(
    encoder,
    awarenessProtocol.encodeAwarenessUpdate(awareness, states)
  );
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(encoding.toUint8Array(encoder));
  }
}

function handleClientMessage(ws, room, rawData) {
  const buf =
    rawData instanceof ArrayBuffer
      ? new Uint8Array(rawData)
      : Array.isArray(rawData)
      ? Buffer.concat(rawData)
      : new Uint8Array(rawData);

  const decoder = decoding.createDecoder(buf);
  const msgType = decoding.readVarUint(decoder);

  if (msgType === MSG_SYNC) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.readSyncMessage(decoder, encoder, room.doc, ws);

    if (encoding.length(encoder) > 1 && ws.readyState === WebSocket.OPEN) {
      ws.send(encoding.toUint8Array(encoder));
    }
  } else if (msgType === MSG_AWARENESS) {
    const update = decoding.readVarUint8Array(decoder);
    awarenessProtocol.applyAwarenessUpdate(room.awareness, update, ws);
  }
}

export function attachYjsWebSocket(server, { pathPrefix = '/yjs' } = {}) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (!pathname.startsWith(`${pathPrefix}/`) && pathname !== pathPrefix) {
      return;
    }

    const rawRoom =
      pathname === pathPrefix
        ? reqUrl.searchParams.get('room') || 'default'
        : pathname.slice(pathPrefix.length + 1);
    const roomName = decodeURIComponent(rawRoom).trim();

    if (!roomName) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.binaryType = 'arraybuffer';
      const room = getOrCreateRoom(roomName);
      room.conns.set(ws, new Set());

      sendSyncStep1(ws, room.doc);
      sendCurrentAwareness(ws, room.awareness);

      ws.on('message', (data) => {
        try {
          handleClientMessage(ws, room, data);
        } catch (err) {
          console.error(`[yjs] Error handling message in room "${roomName}":`, err.message);
        }
      });

      ws.on('close', () => {
        const clientIds = room.conns.get(ws);
        room.conns.delete(ws);
        if (clientIds && clientIds.size > 0) {
          awarenessProtocol.removeAwarenessStates(
            room.awareness,
            Array.from(clientIds),
            ws
          );
        }
        scheduleRoomCleanup(room);
      });

      ws.on('error', () => {
        room.conns.delete(ws);
        scheduleRoomCleanup(room);
      });
    });
  });

  return wss;
}