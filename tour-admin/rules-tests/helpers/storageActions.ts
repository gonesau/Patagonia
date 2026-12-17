import type { RulesTestContext } from "@firebase/rules-unit-testing";

const SAMPLE_CONTENT = new Uint8Array([9, 8, 7]);
const SAMPLE_METADATA = { contentType: "application/octet-stream" };

export async function readStorageFile(context: RulesTestContext, path: string): Promise<void> {
  await context.storage().ref(path).getMetadata();
}

export async function writeStorageFile(context: RulesTestContext, path: string): Promise<void> {
  await context.storage().ref(path).put(SAMPLE_CONTENT, SAMPLE_METADATA);
}

export async function deleteStorageFile(context: RulesTestContext, path: string): Promise<void> {
  await context.storage().ref(path).delete();
}
