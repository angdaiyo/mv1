export interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta: Record<string, unknown>;
}

export interface D1BoundStatement {
  bind(...values: unknown[]): D1BoundStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  get<T = unknown>(): Promise<T | null>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1BoundStatement;
}

export interface KVNamespace {
  get<T = string>(key: string, options?: { type?: "text" | "json" | "arrayBuffer" }): Promise<T | null>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: Record<string, unknown>,
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  DB: D1Database;
  CACHE?: KVNamespace;
  ADMIN_SESSION_SECRET: string;
}
