import dns from 'dns';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dns.setServers(['8.8.8.8', '8.8.4.4']);

dotenv.config();

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/brake_pad_copilot';

/**
 * Returns a log-safe description of a MongoDB URI: scheme, host(s) and database only.
 * Credentials and query options are never included.
 */
export const describeMongoUri = (uri) => {
  const match = /^(mongodb(?:\+srv)?:\/\/)(?:[^/]*@)?([^/?]*)(?:\/([^?]*))?/.exec(uri || '');
  if (!match) {
    return '<unparseable MongoDB URI>';
  }
  const [, scheme, hosts, database] = match;
  return `${scheme}${hosts}/${database || ''}`;
};

// Strips any credentials that a driver error message may echo back.
const redactCredentials = (text) => String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^/\s]*@/g, '$1***@');

export const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;
    
    // Attempt connection to target MONGODB_URI with 3s timeout
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 3000
    });
    console.log(`[Database] Connected to MongoDB host: ${conn.connection.host}, database: ${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`[Database] CRITICAL: Failed to connect to MongoDB at ${describeMongoUri(process.env.MONGODB_URI || DEFAULT_MONGODB_URI)}`);
    console.error(`[Database] Error: ${redactCredentials(error.message)}`);
    console.error('[Database] Application cannot start without a valid database connection.');
    process.exit(1);
  }
};

export const disconnectDB = async () => {
  try {
    await mongoose.disconnect();
    console.log('[Database] Disconnected from MongoDB.');
  } catch (error) {
    console.error(`[Database] Error during disconnect: ${error.message}`);
  }
};

export default connectDB;
