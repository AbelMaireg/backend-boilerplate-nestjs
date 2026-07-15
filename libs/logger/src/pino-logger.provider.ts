import os from 'node:os';
import pino from 'pino';
import type { Provider } from '@nestjs/common';
import { LOGGER_MODULE_OPTIONS, PINO_LOGGER } from './logger.tokens.js';
import type { LoggerModuleOptions } from './logger-module-options.interface.js';
import { PinoTransportRef } from './pino-transport.ref.js';
import type { WideEventLogger } from './wide-event-logger.interface.js';

export function buildPinoTargets(
  options: LoggerModuleOptions,
): pino.TransportTargetOptions[] {
  const targets: pino.TransportTargetOptions[] = [
    {
      target: 'pino/file',
      level: options.level ?? 'info',
      options: { destination: options.filePath, mkdir: true },
    },
    // Future: append a further target here (e.g. { target: 'pino-loki', options: {...} })
    // purely from LoggerModuleOptions/env - no change needed in LoggerService/LoggingInterceptor.
    // Caveat: all targets share one worker thread, so a broken future target can take
    // down this file target too - revisit with pino.multistream() if that ever bites.
  ];

  if (options.console) {
    targets.push({
      target: 'pino-pretty',
      level: options.level ?? 'info',
      options: {
        destination: 1,
        colorize: true,
        translateTime: 'SYS:standard',
        singleLine: true,
      },
    });
  }

  return targets;
}

export function createPinoLogger(
  options: LoggerModuleOptions,
  transportRef: PinoTransportRef,
): WideEventLogger {
  const transport = pino.transport({ targets: buildPinoTargets(options) });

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
    transport,
  );

  transportRef.register(logger, transport);
  return logger as WideEventLogger;
}

export const pinoLoggerProvider: Provider = {
  provide: PINO_LOGGER,
  useFactory: createPinoLogger,
  inject: [LOGGER_MODULE_OPTIONS, PinoTransportRef],
};
