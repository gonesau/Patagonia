import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function readRulesFile(fileName: string): string {
  const absolutePath = fileURLToPath(new URL(`../../${fileName}`, import.meta.url));
  return readFileSync(absolutePath, "utf8");
}

export function loadFirestoreRules(): string {
  return readRulesFile("firestore.rules");
}

export function loadStorageRules(): string {
  return readRulesFile("storage.rules");
}
