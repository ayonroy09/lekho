import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./db";

export function uploadsDir() {
  const dir = join(dataDir, "uploads");
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function exportsDir() {
  const dir = join(dataDir, "exports");
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveUpload(id: string, bytes: Uint8Array) {
  const dir = uploadsDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.pdf`), bytes);
  return join(dir, `${id}.pdf`);
}

export function saveExport(id: string, bytes: Uint8Array) {
  const dir = exportsDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.docx`), bytes);
  return join(dir, `${id}.docx`);
}

export function hasFile(path: string | null | undefined) {
  return Boolean(path && existsSync(path));
}
