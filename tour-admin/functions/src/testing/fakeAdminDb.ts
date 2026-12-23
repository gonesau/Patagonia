type DocData = Record<string, unknown>;
type WhereOperator = "==" | "!=" | "in" | "<=" | "array-contains";

const COLLECTION_GROUP_PREFIX = "**/";

interface Filter {
  field: string;
  operator: WhereOperator;
  value: unknown;
}

interface StoredDoc {
  id: string;
  path: string;
  data: DocData;
}

function parentPathOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

function idOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function readField(data: DocData, fieldPath: string): unknown {
  let current: unknown = data;
  for (const segment of fieldPath.split(".")) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    current = (current as DocData)[segment];
  }
  return current;
}

function comparableValue(value: unknown): unknown {
  return value instanceof Date ? value.getTime() : value;
}

function isLessOrEqual(actual: unknown, limit: unknown): boolean {
  const left = comparableValue(actual);
  const right = comparableValue(limit);
  if (typeof left === "number" && typeof right === "number") {
    return left <= right;
  }
  return typeof left === "string" && typeof right === "string" && left <= right;
}

function matchesFilter(doc: StoredDoc, filter: Filter): boolean {
  const actual = filter.field === "__name__" ? doc.id : readField(doc.data, filter.field);
  if (filter.operator === "<=") {
    return isLessOrEqual(actual, filter.value);
  }
  if (filter.operator === "==") {
    return actual === filter.value;
  }
  if (filter.operator === "!=") {
    return actual !== filter.value;
  }
  if (filter.operator === "array-contains") {
    return Array.isArray(actual) && actual.includes(filter.value);
  }
  return Array.isArray(filter.value) && filter.value.includes(actual);
}

function createSnapshot(doc: StoredDoc | undefined, id: string) {
  return {
    id,
    exists: doc !== undefined,
    data: () => (doc ? { ...doc.data } : undefined),
  };
}

export class FakeAdminDb {
  private readonly store = new Map<string, DocData>();
  private autoId = 0;
  private transactionQueue: Promise<unknown> = Promise.resolve();

  reset(seed: Record<string, DocData> = {}): void {
    this.store.clear();
    this.autoId = 0;
    Object.entries(seed).forEach(([path, data]) => this.store.set(path, data));
  }

  read(path: string): DocData | undefined {
    return this.store.get(path);
  }

  listPaths(collectionPath: string): string[] {
    if (collectionPath.startsWith(COLLECTION_GROUP_PREFIX)) {
      const collectionId = collectionPath.slice(COLLECTION_GROUP_PREFIX.length);
      return [...this.store.keys()].filter((path) => idOf(parentPathOf(path)) === collectionId);
    }
    return [...this.store.keys()].filter((path) => parentPathOf(path) === collectionPath);
  }

  collection(path: string) {
    return new FakeQuery(this, path, [], undefined, undefined);
  }

  collectionGroup(collectionId: string) {
    return new FakeQuery(this, `${COLLECTION_GROUP_PREFIX}${collectionId}`, [], undefined, undefined);
  }

  doc(path: string) {
    return new FakeDocRef(this, path);
  }

  /** Serializa las transacciones: equivale al resultado de los reintentos por contencion de Firestore. */
  runTransaction<T>(work: (tx: FakeTransaction) => Promise<T>): Promise<T> {
    const execution = this.transactionQueue.then(async () => {
      const tx = new FakeTransaction();
      const result = await work(tx);
      await tx.commit();
      return result;
    });
    this.transactionQueue = execution.catch(() => undefined);
    return execution;
  }

  async listCollections(): Promise<Array<{ id: string }>> {
    const ids = new Set<string>();
    for (const path of this.store.keys()) {
      ids.add(path.split("/")[0]);
    }
    return [...ids].map((id) => ({ id }));
  }

  nextAutoId(): string {
    this.autoId += 1;
    return `auto-${this.autoId}`;
  }

  write(path: string, data: DocData): void {
    this.store.set(path, data);
  }

  remove(path: string): void {
    this.store.delete(path);
  }

  docsIn(collectionPath: string): StoredDoc[] {
    return this.listPaths(collectionPath)
      .map((path) => ({ id: idOf(path), path, data: this.store.get(path) as DocData }))
      .sort((left, right) => left.id.localeCompare(right.id));
  }
}

export class FakeDocRef {
  readonly id: string;

  constructor(
    private readonly db: FakeAdminDb,
    readonly path: string,
  ) {
    this.id = idOf(path);
  }

  collection(name: string) {
    return this.db.collection(`${this.path}/${name}`);
  }

  async get() {
    const data = this.db.read(this.path);
    return createSnapshot(data ? { id: this.id, path: this.path, data } : undefined, this.id);
  }

  async set(data: DocData, options?: { merge?: boolean }): Promise<void> {
    const previous = options?.merge ? (this.db.read(this.path) ?? {}) : {};
    this.db.write(this.path, { ...previous, ...data });
  }

  async create(data: DocData): Promise<void> {
    if (this.db.read(this.path)) {
      throw new Error("ALREADY_EXISTS");
    }
    this.db.write(this.path, { ...data });
  }

  async update(data: DocData): Promise<void> {
    const previous = this.db.read(this.path);
    if (!previous) {
      throw new Error("NOT_FOUND");
    }
    this.db.write(this.path, { ...previous, ...data });
  }

  async delete(): Promise<void> {
    this.db.remove(this.path);
  }
}

/** Aplica las escrituras al confirmar, igual que Firestore: todas las lecturas ven el estado previo. */
export class FakeTransaction {
  private readonly pendingWrites: Array<() => Promise<void>> = [];

  get(target: FakeDocRef | FakeQuery) {
    return target.get();
  }

  set(ref: FakeDocRef, data: DocData, options?: { merge?: boolean }): this {
    this.pendingWrites.push(() => ref.set(data, options));
    return this;
  }

  update(ref: FakeDocRef, data: DocData): this {
    this.pendingWrites.push(() => ref.update(data));
    return this;
  }

  delete(ref: FakeDocRef): this {
    this.pendingWrites.push(() => ref.delete());
    return this;
  }

  async commit(): Promise<void> {
    for (const write of this.pendingWrites) {
      await write();
    }
  }
}

export class FakeQuery {
  constructor(
    private readonly db: FakeAdminDb,
    private readonly path: string,
    private readonly filters: Filter[],
    private readonly maxResults: number | undefined,
    private readonly startAfterId: string | undefined,
  ) {}

  doc(id?: string) {
    return new FakeDocRef(this.db, `${this.path}/${id ?? this.db.nextAutoId()}`);
  }

  async add(data: DocData) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }

  where(field: string, operator: WhereOperator, value: unknown): FakeQuery {
    return new FakeQuery(
      this.db,
      this.path,
      [...this.filters, { field, operator, value }],
      this.maxResults,
      this.startAfterId,
    );
  }

  orderBy(): FakeQuery {
    return this;
  }

  limit(count: number): FakeQuery {
    return new FakeQuery(this.db, this.path, this.filters, count, this.startAfterId);
  }

  startAfter(cursor: string | { id: string }): FakeQuery {
    const cursorId = typeof cursor === "string" ? cursor : cursor.id;
    return new FakeQuery(this.db, this.path, this.filters, this.maxResults, cursorId);
  }

  async get() {
    let docs = this.db.docsIn(this.path).filter((doc) => this.filters.every((f) => matchesFilter(doc, f)));
    const cursor = this.startAfterId;
    if (cursor !== undefined) {
      docs = docs.filter((doc) => doc.id.localeCompare(cursor) > 0);
    }
    if (this.maxResults !== undefined) {
      docs = docs.slice(0, this.maxResults);
    }
    const snapshots = docs.map((doc) => ({ ...createSnapshot(doc, doc.id), ref: new FakeDocRef(this.db, doc.path) }));
    return { docs: snapshots, size: snapshots.length, empty: snapshots.length === 0 };
  }
}

export const fakeAdminDb = new FakeAdminDb();
