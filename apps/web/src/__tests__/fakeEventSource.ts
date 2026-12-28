/** The browser's EventSource, with the server's side of it in the test's hands. */
export class FakeEventSource {
  static readonly CLOSED = 2;
  static all: FakeEventSource[] = [];
  static get last() {
    return FakeEventSource.all[FakeEventSource.all.length - 1];
  }

  readyState = 1;
  private readonly listeners = new Map<string, (message: MessageEvent<string>) => void>();

  constructor(readonly url: string) {
    FakeEventSource.all.push(this);
  }
  addEventListener(type: string, listener: (message: MessageEvent<string>) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** A message of the server's. One of a type nobody listens to is lost, as in a browser. */
  send(type: string, data: string) {
    this.listeners.get(type)?.({ data } as MessageEvent<string>);
  }
  /** The connection fails: for good when the server answers with an error. */
  fail({ forGood }: { forGood: boolean }) {
    this.readyState = forGood ? FakeEventSource.CLOSED : 0;
    this.send('error', '');
  }
}
