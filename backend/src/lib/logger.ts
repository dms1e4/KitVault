import type { FastifyLoggerOptions } from 'fastify';
import type { AppConfig } from '../config.js';

export const LOG_REDACTED = '[REDACTED]';

// Wildcard su tutti gli header: copre cookie, authorization, set-cookie,
// x-setup-token, x-csrf-token, x-apisports-key e header sensibili futuri.
export const LOG_REDACT_PATHS = [
  'req.headers.*',
  'res.headers.*',
  'headers.*',
  '*.headers.*',
  '*.*.headers.*',
  'password',
  '*.password',
  '*.*.password',
  'token',
  '*.token',
  '*.*.token',
  'apiFootballKey',
  '*.apiFootballKey',
  '*.*.apiFootballKey',
];

export function stripRequestQuery(url: string | undefined): string {
  if (!url) return '';
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

type LoggerStream = { write(msg: string): void };

export function createLoggerOptions(
  config: Pick<AppConfig, 'env' | 'logLevel'>,
  stream?: LoggerStream,
): FastifyLoggerOptions & Record<string, unknown> {
  const options: FastifyLoggerOptions & Record<string, unknown> = {
    level: config.logLevel,
    redact: { paths: LOG_REDACT_PATHS, censor: LOG_REDACTED },
    serializers: {
      // I log richiesta contengono solo metodo, path senza query e stato:
      // niente IP/porta, header, body o parametri di ricerca.
      req(raw) {
        return {
          method: raw.method,
          url: stripRequestQuery(raw.url),
        };
      },
      res(reply) {
        return { statusCode: reply.statusCode };
      },
      err(error) {
        const code = (error as { code?: unknown }).code;
        return {
          type: error.name || 'Error',
          ...(typeof code === 'string' ? { code } : {}),
          message: error.message,
          stack: error.stack ?? '',
        };
      },
    },
  };
  if (stream) {
    options.stream = stream;
  } else if (config.env === 'development') {
    options.transport = {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
    };
  }
  return options;
}
