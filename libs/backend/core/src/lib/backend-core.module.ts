import { Module } from '@nestjs/common';
import { TenantContextMiddleware, TenantContextService } from './tenant-context';

@Module({
	controllers: [],
	providers: [TenantContextService, TenantContextMiddleware],
	exports: [TenantContextService, TenantContextMiddleware],
})
export class BackendCoreModule {}
