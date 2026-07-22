export interface RateLimitConsumeResult {
  allowed: boolean;
  limit: number;
  /** 0 when the request was over the limit. */
  remaining: number;
  /** ms until the window resets. */
  msBeforeNext: number;
}
