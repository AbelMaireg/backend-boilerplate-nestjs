export interface WideEventLogger {
  info(event: Record<string, unknown>): void;
  error(event: Record<string, unknown>): void;
}
