import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { join } from 'path';

// Load .env file
config();

// SSL is required for Neon Postgres (and any cloud provider).
// Auto-enable SSL when the host is Neon, or when DB_SSL=true.
// Explicitly set DB_SSL=false to disable (e.g. local non-SSL postgres).
const host = process.env.DB_HOST || 'localhost';
const isNeon = host.includes('neon.tech');
const sslEnabled = process.env.DB_SSL === 'false' ? false : (isNeon || process.env.DB_SSL === 'true');

export default new DataSource({
  type: 'postgres',
  host,
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ghana_pay',
  entities: [join(__dirname, '**', '*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
  synchronize: false,
  logging: true,
  ssl: sslEnabled ? { rejectUnauthorized: false } : false,
});
