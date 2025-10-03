import type { Request, Response } from 'express';

type NextFunction = (err?: any) => void;

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
  code?: string;
  detail?: string;
}

export class CustomError extends Error implements AppError {
  public statusCode: number;
  public isOperational: boolean;
  public code?: string;
  public detail?: string;

  constructor(message: string, statusCode: number = 500, code?: string, detail?: string) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.code = code;
    this.detail = detail;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Error types
export class DatabaseError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 500, 'DATABASE_ERROR', detail);
  }
}

export class ValidationError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 400, 'VALIDATION_ERROR', detail);
  }
}

export class AuthenticationError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 401, 'AUTHENTICATION_ERROR', detail);
  }
}

export class AuthorizationError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 403, 'AUTHORIZATION_ERROR', detail);
  }
}

export class NotFoundError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 404, 'NOT_FOUND_ERROR', detail);
  }
}

export class RateLimitError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 429, 'RATE_LIMIT_ERROR', detail);
  }
}

export class ExternalServiceError extends CustomError {
  constructor(message: string, detail?: string) {
    super(message, 502, 'EXTERNAL_SERVICE_ERROR', detail);
  }
}

// Logging levels
export const LogLevel = {
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug'
} as const;

export type LogLevel = typeof LogLevel[keyof typeof LogLevel];

// Enhanced logger
export class Logger {
  private static instance: Logger;
  private logLevel: LogLevel;

  private constructor() {
    this.logLevel = (process.env.LOG_LEVEL as LogLevel) || LogLevel.INFO;
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private shouldLog(level: LogLevel): boolean {
    const levels = [LogLevel.ERROR, LogLevel.WARN, LogLevel.INFO, LogLevel.DEBUG];
    const currentLevelIndex = levels.indexOf(this.logLevel);
    const messageLevelIndex = levels.indexOf(level);
    return messageLevelIndex <= currentLevelIndex;
  }

  private formatMessage(level: LogLevel, message: string, meta?: any): string {
    const timestamp = new Date().toISOString();
    const metaStr = meta ? ` | ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
  }

  public error(message: string, meta?: any): void {
    if (this.shouldLog(LogLevel.ERROR)) {
      console.error(this.formatMessage(LogLevel.ERROR, message, meta));
    }
  }

  public warn(message: string, meta?: any): void {
    if (this.shouldLog(LogLevel.WARN)) {
      console.warn(this.formatMessage(LogLevel.WARN, message, meta));
    }
  }

  public info(message: string, meta?: any): void {
    if (this.shouldLog(LogLevel.INFO)) {
      console.info(this.formatMessage(LogLevel.INFO, message, meta));
    }
  }

  public debug(message: string, meta?: any): void {
    if (this.shouldLog(LogLevel.DEBUG)) {
      console.debug(this.formatMessage(LogLevel.DEBUG, message, meta));
    }
  }
}

// Global error handler middleware
export function globalErrorHandler(
  error: AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const logger = Logger.getInstance();
  
  // Log the error
  logger.error('Unhandled error occurred', {
    message: error.message,
    stack: error.stack,
    statusCode: error.statusCode,
    code: error.code,
    detail: error.detail,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  // Determine status code
  const statusCode = error.statusCode || 500;
  
  // Prepare error response
  const errorResponse: any = {
    ok: false,
    error: error.message,
    timestamp: new Date().toISOString()
  };

  // Add additional details in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.detail = error.detail;
    errorResponse.code = error.code;
    errorResponse.stack = error.stack;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
}

// Async error wrapper
export function asyncHandler(fn: Function) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Request logging middleware
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const logger = Logger.getInstance();
  const start = Date.now();

  logger.info('Request received', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    contentType: req.get('Content-Type')
  });

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('Request completed', {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration: `${duration}ms`
    });
  });

  next();
}

// Performance monitoring
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private metrics: Map<string, number[]> = new Map();

  private constructor() {}

  public static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  public startTimer(operation: string): () => void {
    const start = Date.now();
    return () => {
      const duration = Date.now() - start;
      this.recordMetric(operation, duration);
    };
  }

  public recordMetric(operation: string, value: number): void {
    if (!this.metrics.has(operation)) {
      this.metrics.set(operation, []);
    }
    this.metrics.get(operation)!.push(value);
  }

  public getMetrics(): Record<string, { count: number; avg: number; min: number; max: number }> {
    const result: Record<string, { count: number; avg: number; min: number; max: number }> = {};
    
    for (const [operation, values] of this.metrics.entries()) {
      if (values.length > 0) {
        result[operation] = {
          count: values.length,
          avg: values.reduce((a, b) => a + b, 0) / values.length,
          min: Math.min(...values),
          max: Math.max(...values)
        };
      }
    }
    
    return result;
  }

  public resetMetrics(): void {
    this.metrics.clear();
  }
}

// Export logger instance
export const logger = Logger.getInstance();
export const performanceMonitor = PerformanceMonitor.getInstance();
