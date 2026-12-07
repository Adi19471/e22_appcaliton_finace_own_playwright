import * as path from 'node:path';
import { config as loadDotenv } from 'dotenv';

// Load <project root>/.env no matter which folder the tests are started from.
loadDotenv({ path: path.resolve(__dirname, '../../.env'), quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable "${name}". Copy .env.example to .env and fill it in.`);
  }
  return value;
}

/** Typed, single source of truth for every environment setting the framework uses. */
export const env = {
  uiBaseUrl: process.env.UI_BASE_URL || 'http://localhost:5173',
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:8000',
  appRoot: process.env.APP_ROOT || '',
  admin: {
    username: required('ADMIN_USERNAME'),
    password: required('ADMIN_PASSWORD'),
  },
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: required('DB_USER'),
    password: process.env.DB_PASSWORD ?? '1234',
    database: process.env.DB_NAME || 'sri_balaji_finance',
  },
};
