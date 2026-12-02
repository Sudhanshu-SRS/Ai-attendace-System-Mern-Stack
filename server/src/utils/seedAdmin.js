import Admin from '../models/Admin.js';
import config from '../config/env.js';
import { connectDB } from '../config/db.js';
import { pathToFileURL } from 'url';

export const ensureDefaultAdmin = async () => {
  const existingCount = await Admin.countDocuments();
  if (existingCount > 0) {
    return null;
  }

  if (!config.adminEmail || !config.adminPassword) {
    console.warn(
      'No admin account found. Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env and run `npm run seed`.'
    );
    return null;
  }

  const admin = await Admin.create({
    name: config.adminName || 'Admin User',
    email: config.adminEmail,
    password: config.adminPassword,
    role: 'admin',
  });

  console.log(`Seeded default admin account: ${admin.email}`);
  return admin;
};

const runSeedCli = async () => {
  try {
    await connectDB();
    if (!config.adminEmail || !config.adminPassword) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured in server/.env');
    }

    const existing = await Admin.findOne({ email: config.adminEmail.toLowerCase().trim() });
    if (existing) {
      existing.name = config.adminName || existing.name;
      existing.password = config.adminPassword;
      await existing.save();
      console.log(`Admin updated successfully from .env: ${existing.email} (${existing.name})`);
      process.exit(0);
    }

    const admin = await Admin.create({
      name: config.adminName || 'Admin User',
      email: config.adminEmail,
      password: config.adminPassword,
      role: 'admin',
    });

    console.log(`Admin created successfully from .env: ${admin.email} (${admin.name})`);
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSeedCli();
}

