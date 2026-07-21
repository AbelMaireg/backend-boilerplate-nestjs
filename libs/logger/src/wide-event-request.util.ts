import type { WideEventContext } from './logger-context.store.js';

/**
 * Key used to stash the active `WideEventContext` directly on the raw request object.
 *
 * `AsyncLocalStorage` propagates reliably through the async continuation that starts inside
 * `LoggerContextStore.run()` - that's how `LoggerService.addContext()` reaches the current
 * request's context from arbitrary application code. It does NOT reliably survive the hop from
 * the interceptor's RxJS Observable erroring out to Nest's own exception-filter dispatch: a
 * global exception filter that calls `getStore()` sees no active scope even for a request the
 * interceptor is actively handling, which previously caused every thrown error to be logged
 * twice, under two different request ids (once correctly by the interceptor, once again by the
 * filter believing the request was never instrumented).
 *
 * The raw request object, unlike the ALS scope, is the exact same reference Nest hands to both
 * the interceptor and the filter for one HTTP request, so it is the reliable handoff instead.
 */
export const WIDE_EVENT_REQUEST_CONTEXT = Symbol('wideEventRequestContext');

export interface WideEventRequestCarrier {
  [WIDE_EVENT_REQUEST_CONTEXT]?: WideEventContext;
}
