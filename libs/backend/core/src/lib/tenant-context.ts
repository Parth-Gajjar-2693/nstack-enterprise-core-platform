import { Injectable, NestMiddleware } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { NextFunction, Request, Response } from 'express';

export interface TenantContext {
  workspaceId: string | null;
  requestId: string;
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<TenantContext>();

  getContext(): TenantContext | undefined {
    return this.storage.getStore();
  }

  run<T>(context: TenantContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }
}

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(private readonly context: TenantContextService) {}

  use(request: Request, response: Response, next: NextFunction) {
    const header = request.header('x-workspace-id');
    const workspaceId = header && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(header.trim())
      ? header.trim()
      : null;
    this.context.run(
      { workspaceId, requestId: response.locals.requestId },
      () => next(),
    );
  }
}
