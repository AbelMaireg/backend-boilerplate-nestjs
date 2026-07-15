import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import type pino from 'pino';

type FlushableStream = ReturnType<typeof pino.destination>;

const FLUSH_TIMEOUT_MS = 5000;

@Injectable()
export class PinoTransportRef implements OnModuleDestroy {
  private logger?: pino.Logger;
  private stream?: FlushableStream;

  register(logger: pino.Logger, stream: FlushableStream): void {
    this.logger = logger;
    this.stream = stream;
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.logger || !this.stream) return;

    const stream = this.stream;
    this.logger.flush();

    await Promise.race([
      new Promise<void>((resolve) => {
        stream.on('close', () => resolve());
        stream.end();
      }),
      new Promise<void>((resolve) => setTimeout(resolve, FLUSH_TIMEOUT_MS)),
    ]);
  }
}
