import {
  LoggerContextStore,
  type WideEventContext,
} from './logger-context.store.js';

describe('LoggerContextStore', () => {
  let store: LoggerContextStore;

  beforeEach(() => {
    store = new LoggerContextStore();
  });

  const ctx = (requestId: string): WideEventContext => ({
    request_id: requestId,
    start_time: 0,
    method: 'GET',
    url: '/test',
  });

  it('getStore/getRequestId return undefined outside a run()', () => {
    expect(store.getStore()).toBeUndefined();
    expect(store.getRequestId()).toBeUndefined();
  });

  it('set() is a no-op outside a run()', () => {
    expect(() => store.set({ foo: 'bar' })).not.toThrow();
  });

  it('run() exposes the seeded context via getStore/getRequestId', () => {
    store.run(ctx('req-1'), () => {
      expect(store.getStore()).toMatchObject({ request_id: 'req-1' });
      expect(store.getRequestId()).toBe('req-1');
    });
  });

  it('set() merges fields into the active store', () => {
    store.run(ctx('req-1'), () => {
      store.set({ status_code: 200 });
      expect(store.getStore()).toMatchObject({
        request_id: 'req-1',
        status_code: 200,
      });
    });
  });

  it('isolates context across two concurrent run() calls', async () => {
    const seen: string[] = [];

    const task = (requestId: string) =>
      store.run(ctx(requestId), async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        seen.push(store.getRequestId()!);
        await new Promise((resolve) => setTimeout(resolve, 0));
        seen.push(store.getRequestId()!);
      });

    await Promise.all([task('req-a'), task('req-b')]);

    expect(seen.filter((id) => id === 'req-a')).toEqual(['req-a', 'req-a']);
    expect(seen.filter((id) => id === 'req-b')).toEqual(['req-b', 'req-b']);
  });
});
