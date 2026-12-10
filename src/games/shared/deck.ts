/** Mezcla Fisher–Yates (no modifica el original). */
export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Mazo sin repeticiones hasta agotarse. */
export function createDeck<T>(items: readonly T[]) {
  let cards = shuffle(items);
  let index = -1;
  return {
    get total() {
      return cards.length;
    },
    get position() {
      return index + 1;
    },
    next(): T | null {
      index++;
      return index < cards.length ? cards[index] : null;
    },
    reset(): void {
      cards = shuffle(items);
      index = -1;
    },
  };
}
