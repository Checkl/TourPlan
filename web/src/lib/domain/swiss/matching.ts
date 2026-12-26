/**
 * Größte Paarung in einem beliebigen Graphen (Edmonds' Blossom-Algorithmus).
 * adj[i][j] = i und j dürfen gepaart werden. Ergebnis: mate[i] = Partner oder -1.
 */
export function maxMatching(adj: boolean[][]): number[] {
  const n = adj.length;
  const mate = new Array<number>(n).fill(-1);
  // einfacher Start: jeder nimmt den ersten freien Partner
  for (let i = 0; i < n; i++) {
    if (mate[i] !== -1) continue;
    const j = adj[i].findIndex((ok, x) => ok && x !== i && mate[x] === -1);
    if (j !== -1) {
      mate[i] = j;
      mate[j] = i;
    }
  }

  const parent = new Array<number>(n);
  const base = new Array<number>(n);
  const lca = (a: number, b: number) => {
    const seen = new Set<number>();
    for (let v = a; ; v = parent[mate[v]]) {
      v = base[v];
      seen.add(v);
      if (mate[v] === -1) break;
    }
    for (let v = b; ; v = parent[mate[v]]) {
      v = base[v];
      if (seen.has(v)) return v;
    }
  };
  /** sucht einen Weg von root zu einem freien Knoten, der die Paarung vergrößert */
  const augment = (root: number): number => {
    const used = new Array<boolean>(n).fill(false);
    parent.fill(-1);
    for (let i = 0; i < n; i++) base[i] = i;
    used[root] = true;
    const queue = [root];
    for (let q = 0; q < queue.length; q++) {
      const v = queue[q];
      for (let to = 0; to < n; to++) {
        if (!adj[v][to] || to === v || base[v] === base[to] || mate[v] === to) continue;
        if (to === root || (mate[to] !== -1 && parent[mate[to]] !== -1)) {
          // ungerader Kreis: zu einem Knoten zusammenziehen
          const top = lca(v, to);
          const blossom = new Set<number>();
          const mark = (from: number, child: number) => {
            for (let x = from, c = child; base[x] !== top; x = parent[mate[x]]) {
              blossom.add(base[x]).add(base[mate[x]]);
              parent[x] = c;
              c = mate[x];
            }
          };
          mark(v, to);
          mark(to, v);
          for (let i = 0; i < n; i++) {
            if (!blossom.has(base[i])) continue;
            base[i] = top;
            if (!used[i]) {
              used[i] = true;
              queue.push(i);
            }
          }
        } else if (parent[to] === -1) {
          parent[to] = v;
          if (mate[to] === -1) return to;
          used[mate[to]] = true;
          queue.push(mate[to]);
        }
      }
    }
    return -1;
  };

  for (let i = 0; i < n; i++) {
    if (mate[i] !== -1) continue;
    for (let v = augment(i); v !== -1; ) {
      const pv = parent[v];
      const next = mate[pv];
      mate[v] = pv;
      mate[pv] = v;
      v = next;
    }
  }
  return mate;
}
