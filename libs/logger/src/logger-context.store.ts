import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export interface WideEventContext extends Record<string, unknown> {
  request_id: string;
  start_time: number;
  method: string;
  url: string;
}

@Injectable()
export class LoggerContextStore {
  private readonly als = new AsyncLocalStorage<WideEventContext>();

  run<T>(initialContext: WideEventContext, callback: () => T): T {
    return this.als.run(initialContext, callback);
  }

  getStore(): WideEventContext | undefined {
    return this.als.getStore();
  }

  /** Merges fields into the active store. No-op outside a run() (e.g. bootstrap, background jobs). */
  set(fields: Record<string, unknown>): void {
    const store = this.als.getStore();
    if (!store) return;
    Object.assign(store, fields);
  }

  getRequestId(): string | undefined {
    return this.als.getStore()?.request_id;
  }
}
