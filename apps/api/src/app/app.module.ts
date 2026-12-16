import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  BackendCoreModule,
  TenantContextMiddleware,
  databaseConfig,
  validateEnvironment,
} from '@nstack/backend-core';
import { BackendCommonModule, RequestIdMiddleware } from '@nstack/backend-common';
import { BackendFeaturesModule } from '@nstack/backend-features';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      validate: validateEnvironment,
    }),
    TypeOrmModule.forRootAsync(databaseConfig),
    BackendCoreModule,
    BackendCommonModule,
    BackendFeaturesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, TenantContextMiddleware).forRoutes('*');
  }
}
