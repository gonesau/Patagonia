import {
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { loadFirestoreRules, loadStorageRules } from "./loadRules";
import { seedBase } from "./seedBase";

export const TEST_PROJECT_ID = "demo-patagonia";

const EMULATOR_HOST = "127.0.0.1";
const FIRESTORE_PORT = 8080;
const STORAGE_PORT = 9199;

export async function createTestEnvironment(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: { host: EMULATOR_HOST, port: FIRESTORE_PORT, rules: loadFirestoreRules() },
    storage: { host: EMULATOR_HOST, port: STORAGE_PORT, rules: loadStorageRules() },
  });
}

export function ctx(env: RulesTestEnvironment, uid: string): RulesTestContext {
  return env.authenticatedContext(uid, { email: `${uid}@test.com` });
}

async function resetEmulatorData(env: RulesTestEnvironment): Promise<void> {
  await env.clearFirestore();
  await env.clearStorage();
}

/**
 * Registers the lifecycle hooks of a rules suite and returns an accessor for the
 * environment. Data is re-seeded before every test so tests can mutate freely.
 */
export function useSeededRulesEnvironment(): () => RulesTestEnvironment {
  let environment: RulesTestEnvironment | undefined;

  beforeAll(async () => {
    environment = await createTestEnvironment();
  });

  afterAll(async () => {
    await environment?.cleanup();
  });

  beforeEach(async () => {
    const current = getEnvironmentOrThrow(environment);
    await resetEmulatorData(current);
    await seedBase(current);
  });

  return () => getEnvironmentOrThrow(environment);
}

function getEnvironmentOrThrow(environment: RulesTestEnvironment | undefined): RulesTestEnvironment {
  if (!environment) {
    throw new Error("Rules test environment is not initialized");
  }
  return environment;
}
