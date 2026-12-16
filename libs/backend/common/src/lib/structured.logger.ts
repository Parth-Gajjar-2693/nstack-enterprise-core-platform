import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class StructuredLogger implements LoggerService {
  log(message: unknown, context?: string) { this.write('log', message, context); }
  error(message: unknown, trace?: string, context?: string) { this.write('error', message, context, trace); }
  warn(message: unknown, context?: string) { this.write('warn', message, context); }
  debug(message: unknown, context?: string) { this.write('debug', message, context); }
  verbose(message: unknown, context?: string) { this.write('verbose', message, context); }

  private write(level: string, message: unknown, context?: string, trace?: string) {
    const entry = {
      level,
      timestamp: new Date().toISOString(),
      context,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      ...(trace ? { trace } : {}),
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  }
}
