import dns from 'dns';
import mongoose from 'mongoose';
import config from './env.js';

export const connectDB = async () => {
  if (!config.mongoUri) {
    throw new Error('MONGO_URI environment variable is not defined. Please configure server/.env');
  }

  try {
    const conn = await mongoose.connect(config.mongoUri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    const isSrvDnsError =
      config.mongoUri.startsWith('mongodb+srv://') &&
      /querySrv|ECONNREFUSED|ESERVFAIL|ETIMEOUT/i.test(error.message);

    if (!isSrvDnsError) {
      throw error;
    }

    // Windows / ISP DNS resolvers often block SRV lookups; fall back to public DNS
    console.warn('SRV DNS lookup failed, retrying MongoDB connection with public DNS (8.8.8.8, 1.1.1.1)...');
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    const conn = await mongoose.connect(config.mongoUri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  }
};
