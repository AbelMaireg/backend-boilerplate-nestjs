import os from 'node:os';
import pino from 'pino';
import { prettyFactory } from 'pino-pretty';
import type { Provider } from '@nestjs/common';
import { LOGGER_MODULE_OPTIONS, PINO_LOGGER } from './logger.tokens.js';
import type { LoggerModuleOptions } from './logger-module-options.interface.js';
import { PinoTransportRef } from './pino-transport.ref.js';
import type { WideEventLogger } from './wide-event-logger.interface.js';

/**
 * In-process streams (pino.destination() / a synchronous pino-pretty formatter) rather
 * than pino.transport()'s worker-thread targets. A worker thread only signals 'ready' once
 * for the whole batch of targets, but each individual target stream inside it warms up on
 * its own schedule - with two targets, log lines issued immediately after 'ready' (e.g.
 * Nest's buffered bootstrap logs, flushed synchronously right after boot) were silently
 * dropped before the file target had actually opened its destination.
 *
 * The console target uses pino-pretty's synchronous prettyFactory() formatter (one string
 * in, one string out) written straight to process.stdout, rather than piping through a
 * Transform stream: a burst of many synchronous pino writes in one tick (same bootstrap
 * sequence) could get coalesced by Node's stream internals before reaching pino-pretty's
 * line parser, corrupting the framing. A direct synchronous call has no such buffering.
 */
export function buildPinoStreams(
  options: LoggerModuleOptions,
): pino.StreamEntry[] {
  const streams: pino.StreamEntry[] = [
    {
      level: options.level ?? 'info',
      stream: pino.destination({ dest: options.filePath, mkdir: true }),
    },
  ];

  if (options.console) {
    const format = prettyFactory({
      colorize: true,
      translateTime: 'SYS:standard',
      singleLine: true,
    });
    streams.push({
      level: options.level ?? 'info',
      stream: { write: (msg: string) => process.stdout.write(format(msg)) },
    });
  }

  return streams;
}

export function createPinoLogger(
  options: LoggerModuleOptions,
  transportRef: PinoTransportRef,
): WideEventLogger {
  const streams = buildPinoStreams(options);
  const [fileStream] = streams;

  const logger = pino(
    {
      level: options.level ?? 'info',
      base: {
        pid: process.pid,
        hostname: os.hostname(),
        service: options.serviceName ?? 'app',
        node_env: process.env.NODE_ENV ?? 'development',
        ...options.environment,
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    pino.multistream(streams),
  );

  transportRef.register(logger, fileStream.stream);
  return logger as WideEventLogger;
}

export const pinoLoggerProvider: Provider = {
  provide: PINO_LOGGER,
  useFactory: createPinoLogger,
  inject: [LOGGER_MODULE_OPTIONS, PinoTransportRef],
};
