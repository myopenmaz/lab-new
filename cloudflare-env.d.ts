declare module "cloudflare:workers" {
  export const env: {
    DB: {
      prepare(query: string): { bind(...args: any[]): any; all<T = any>(): Promise<{ results: T[]; success: boolean }>; first<T = any>(): Promise<T | null>; run(): Promise<{ success: boolean }> };
      batch(statements: any[]): Promise<any[]>;
      exec(query: string): Promise<{ count: number; duration: number }>;
    };
    CBC_FILES: {
      list(options?: { limit?: number }): Promise<unknown>;
      put(key: string, value: any, options?: any): Promise<any>;
      get(key: string, options?: any): Promise<any>;
      head(key: string): Promise<any>;
      delete(key: string): Promise<void>;
      createMultipartUpload(key: string, options?: {httpMetadata?: {contentType?: string}}): Promise<{
        key: string;
        uploadId: string;
        uploadPart(partNumber: number, value: ArrayBuffer | ReadableStream): Promise<{partNumber: number;etag: string}>;
        complete(parts: Array<{partNumber: number;etag: string}>): Promise<unknown>;
        abort(): Promise<void>;
      }>;
      resumeMultipartUpload(key: string, uploadId: string): {
        uploadPart(partNumber: number, value: ArrayBuffer | ReadableStream): Promise<{partNumber: number;etag: string}>;
        complete(parts: Array<{partNumber: number;etag: string}>): Promise<unknown>;
        abort(): Promise<void>;
      };
    };
    CBC_ENV: string;
    CBC_LAB_SUPABASE_REF: string;
    SUPABASE_URL: string;
    SUPABASE_PUBLISHABLE_KEY: string;
    SUPABASE_SECRET_KEY?: string;
  };
}
