import 'reflect-metadata';
import { DataSource } from 'typeorm';

export default new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: Number(process.env.DATABASE_PORT || 5432),
  username: process.env.DATABASE_USER || 'nstack',
  password: process.env.DATABASE_PASSWORD || 'nstack',
  database: process.env.DATABASE_NAME || 'nstack',
  ssl: process.env.DATABASE_SSL === 'true'
    ? { rejectUnauthorized: process.env.NODE_ENV === 'production' }
    : false,
  entities: ['apps/api/src/**/*.entity.ts'],
  migrations: ['apps/api/src/database/migrations/*.ts'],
});
