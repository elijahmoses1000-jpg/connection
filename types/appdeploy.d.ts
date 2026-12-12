// Local stand-ins for the AppDeploy SDK types, used only by `npm run typecheck` on a developer machine.
// AppDeploy injects the real @appdeploy/client and @appdeploy/sdk at build time.
declare module '@appdeploy/client' {
  export const api: {
    get(url: string, config?: { params?: Record<string, unknown> }): Promise<{ data: unknown }>;
    post(url: string, data?: unknown): Promise<{ data: unknown }>;
  };
}

declare module '@appdeploy/sdk' {
  export interface RouterContext {
    body: unknown;
    query: Record<string, string>;
    params: Record<string, string>;
    event: any;
  }
  export interface RouterResponse {
    statusCode: number;
    headers: Record<string, string>;
    body: string;
  }
  export type RouterMiddleware = (ctx: RouterContext) => Promise<RouterResponse | void> | RouterResponse | void;
  export function router(routes: Record<string, RouterMiddleware[]>): (event: any) => Promise<RouterResponse>;
  export function json(data: unknown, status?: number): RouterResponse;
  export function error(message: string, status?: number): RouterResponse;
  type ListItem<T> = Omit<T, 'id'> & { id: string; __appdeploy_ddb_id?: string };
  export const db: {
    add(table: string, records: Array<Record<string, unknown>>): Promise<Array<string | null>>;
    update(table: string, items: Array<{ id: string; record: Record<string, unknown> }>): Promise<boolean[]>;
    list<T = Record<string, any>>(
      table: string,
      options?: { limit?: number; nextToken?: string; appdeploy_system_id?: boolean },
    ): Promise<{ items: ListItem<T>[]; nextToken?: string }>;
    delete(table: string, ids: string[]): Promise<boolean[]>;
    get<T = Record<string, any>>(table: string, ids: string[], options?: { consistent?: boolean }): Promise<Array<T | null>>;
    readonly tx: {
      add(table: string, records: Array<Record<string, unknown>>): DbOperation<Array<string | null>>;
      update(
        table: string,
        items: Array<{ id: string; record: Record<string, unknown>; if?: Record<string, unknown> }>,
        options?: { patch?: boolean },
      ): DbOperation<boolean[]>;
      delete(table: string, ids: string[]): DbOperation<boolean[]>;
    };
    transact<const T extends readonly DbOperation<unknown>[]>(operations: T): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }>;
  };
  export interface DbOperation<T> extends PromiseLike<T> {
    catch: Promise<T>['catch'];
    finally: Promise<T>['finally'];
  }
  export interface IncrementValue {
    readonly __increment: true;
  }
  export function increment(amount: number): IncrementValue;
  export interface AppDatabaseSdkError extends Error {
    readonly code: string;
    readonly statusCode: number;
  }
  export function isAppDatabaseError(error: unknown): error is AppDatabaseSdkError;
  export const storage: {
    write(items: Array<{ path: string; content: string; contentType: string }>): Promise<boolean[]>;
    read(paths: string[]): Promise<Array<{ path: string; content: string | null }>>;
    url(paths: string[]): Promise<Array<{ path: string; url: string }>>;
    delete(paths: string[]): Promise<boolean[]>;
  };
  export const secrets: { readSecret(name: string): Promise<string>; listSecretNames(): Promise<string[]> };
  export const ai: {
    generate(options: {
      prompt?: string;
      system?: string;
      messages?: { role: 'user' | 'assistant'; content: string }[];
      maxTokens?: number;
      temperature?: number;
      thinkingMode?: 'NONE' | 'FAST' | 'DEEP';
    }): Promise<{ text: string }>;
    classify(options: {
      system?: string;
      prompt?: string;
      content: string;
      labels: string[];
      maxRetries?: number;
      temperature?: number;
    }): Promise<{ label: string }>;
  };
}
