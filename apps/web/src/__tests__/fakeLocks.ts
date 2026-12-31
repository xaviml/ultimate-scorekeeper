/** As much of the Web Locks API as the app uses: one holder a name, which can be stolen. */
export class FakeLocks {
  private readonly held = new Map<string, { otherTab: boolean; lose: (e: Error) => void }>();
  /** Whether this tab has taken a lock the other one had. */
  takenFromOtherTab = false;

  reset() {
    this.held.clear();
    this.takenFromOtherTab = false;
  }

  request(
    name: string,
    { steal, ifAvailable }: { steal?: boolean; ifAvailable?: boolean },
    hold: (lock: object | null) => unknown,
    otherTab = false,
  ): Promise<unknown> {
    const holder = this.held.get(name);
    if (holder && ifAvailable) return Promise.resolve().then(() => hold(null));
    if (holder && steal) {
      if (holder.otherTab) this.takenFromOtherTab = true;
      holder.lose(new DOMException('Stolen', 'AbortError'));
    }
    return new Promise((resolve, reject) => {
      this.held.set(name, { otherTab, lose: reject });
      void Promise.resolve(hold({ name })).then((value) => {
        if (this.held.get(name)?.lose === reject) this.held.delete(name);
        resolve(value);
      }, reject);
    });
  }

  async query() {
    return { held: [...this.held.keys()].map((name) => ({ name })) };
  }

  async otherTabTakes(gameId: string) {
    const name = `ultimate-scorekeeper:game:${gameId}`;
    void this.request(name, { steal: true }, () => new Promise(() => {}), true).catch(() => {});
  }
}
