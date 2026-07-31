import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';

function getErrorCodeForStatus(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'ERR_BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'ERR_UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'ERR_FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'ERR_NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'ERR_CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'ERR_RATE_LIMIT_EXCEEDED';
    default:
      return status >= 500 ? 'ERR_INTERNAL_SERVER' : 'ERR_API_ERROR';
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { correlationId?: string }>();

    const correlationId =
      request.correlationId ||
      (request.headers[CORRELATION_ID_HEADER] as string) ||
      'n/a';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';
    let errorCode = 'ERR_INTERNAL_SERVER';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      errorCode = getErrorCodeForStatus(status);
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, any>;
        message = resp.message || exception.message;
        error = resp.error || exception.name;
        if (resp.errorCode) errorCode = resp.errorCode;
        if (resp.details) details = resp.details;
      } else {
        message = exceptionResponse as string;
        error = exception.name;
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `[${correlationId}] Unhandled exception on ${request.method} ${request.url}: ${exception.message}`,
        exception.stack,
      );
    }

    const payload = {
      success: false,
      statusCode: status,
      errorCode,
      error,
      message,
      details,
      timestamp: new Date().toISOString(),
      path: request.url,
      correlationId,
    };

    if (status >= 500) {
      this.logger.error(`[${correlationId}] 500 Internal Error: ${JSON.stringify(payload)}`);
    } else {
      this.logger.warn(`[${correlationId}] ${status} ${request.method} ${request.url} - ${JSON.stringify(message)}`);
    }

    response.status(status).json(payload);
  }
}
