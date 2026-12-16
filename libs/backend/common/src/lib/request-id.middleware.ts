import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuid } from 'uuid';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction) {
    const header = request.header('x-request-id');
    const requestId = header?.trim() || uuid();
    response.setHeader('x-request-id', requestId);
    response.locals.requestId = requestId;
    next();
  }
}
