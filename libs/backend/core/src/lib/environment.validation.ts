import { plainToInstance } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, validateSync } from 'class-validator';

enum Environment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV: Environment = Environment.Development;

  @IsInt()
  PORT = 3000;

  @IsString()
  API_PREFIX = 'api';

  @IsString()
  DATABASE_HOST = 'localhost';

  @IsInt()
  DATABASE_PORT = 5432;

  @IsString()
  DATABASE_USER = 'nstack';

  @IsString()
  DATABASE_PASSWORD = 'nstack';

  @IsString()
  DATABASE_NAME = 'nstack';

  @IsOptional()
  @IsIn(['true', 'false'])
  DATABASE_SSL = 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  DB_SYNCHRONIZE = 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  DB_LOGGING = 'false';

  @IsString()
  CORS_ORIGINS = 'http://localhost:4200';

  @IsOptional()
  @IsIn(['true', 'false'])
  SWAGGER_ENABLED = 'true';

  @IsIn(['debug', 'log', 'warn', 'error'])
  LOG_LEVEL = 'log';
}

export function validateEnvironment(config: Record<string, unknown>) {
  const normalized = {
    ...config,
    PORT: config.PORT === undefined ? undefined : Number(config.PORT),
    DATABASE_PORT: config.DATABASE_PORT === undefined ? undefined : Number(config.DATABASE_PORT),
  };
  const validated = plainToInstance(EnvironmentVariables, normalized, { enableImplicitConversion: true });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(`Environment validation failed: ${errors.map((error) => error.toString()).join('; ')}`);
  }
  return validated;
}
