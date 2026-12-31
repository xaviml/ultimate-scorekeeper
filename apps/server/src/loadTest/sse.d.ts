/** The part we use of xk6-sse, a k6 extension that k6 downloads by itself. */
declare module 'k6/x/sse' {
  interface Client {
    on(type: 'event', handler: (event: { id: string; name: string; data: string }) => void): void;
    on(type: 'error', handler: () => void): void;
    close(): void;
  }
  interface Params {
    headers?: Record<string, string>;
    tags?: Record<string, string>;
  }
  const sse: {
    /** Blocks until the stream ends. `status` is 0 when no answer came. */
    open(url: string, params: Params, setUp: (client: Client) => void): { status: number };
  };
  export default sse;
}
