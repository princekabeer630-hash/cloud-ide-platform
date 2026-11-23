// server/src/config/db.js
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/forgecloud_ide';

export async function connectDB(uri = process.env.MONGODB_URI || DEFAULT_URI) {
  if (!uri || typeof uri !== 'string') {
    throw new Error('MONGODB_URI is missing or invalid.');
  }

  mongoose.connection.on('disconnected', () => {
    console.warn('[mongo] Disconnected from MongoDB');
  });

  mongoose.connection.on('reconnected', () => {
    console.log('[mongo] Reconnected to MongoDB');
  });

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[mongo] Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (err) {
    console.error(`[mongo] Connection failed: ${err.message}`);
    throw err;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log('[mongo] Disconnected cleanly');
  }
}