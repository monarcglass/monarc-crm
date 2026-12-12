import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where file bytes live. Everything goes through this one interface so the
 * local-disk store used for building and testing can be swapped for cloud
 * storage in Sydney (e.g. Amazon S3 ap-southeast-2) without changing callers.
 */
export interface FileStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array>;
}

class LocalDiskStorage implements FileStorage {
  constructor(private root: string) {}

  private resolve(key: string) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(key)) throw new Error("Bad storage key");
    return path.join(this.root, key);
  }

  async put(key: string, bytes: Uint8Array) {
    await mkdir(this.root, { recursive: true });
    await writeFile(this.resolve(key), bytes, { flag: "wx" });
  }

  async get(key: string) {
    return readFile(this.resolve(key));
  }
}

let storage: FileStorage | null = null;

export function fileStorage(): FileStorage {
  storage ??= new LocalDiskStorage(process.env.FILE_STORAGE_DIR || path.join(process.cwd(), "storage"));
  return storage;
}
