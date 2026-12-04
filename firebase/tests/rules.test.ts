import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ref, uploadString } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-dukaan-niti';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: readFileSync(resolve(__dirname, '../storage.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('Phase 0 default-deny security rules', () => {
  it('denies unauthenticated and authenticated Firestore reads and writes', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'businesses/biz_1')));
    await assertFails(setDoc(doc(anonDb, 'businesses/biz_1'), { name: 'Test Shop' }));

    const authDb = testEnv.authenticatedContext('user_1').firestore();
    await assertFails(getDoc(doc(authDb, 'users/user_1')));
    await assertFails(setDoc(doc(authDb, 'businesses/biz_1/ledgerEvents/ev_1'), { amount: 100 }));
  });

  it('denies Storage uploads for unauthenticated and authenticated users', async () => {
    const anonStorage = testEnv.unauthenticatedContext().storage();
    await assertFails(uploadString(ref(anonStorage, 'businesses/biz_1/bills/b1.jpg'), 'fake'));

    const authStorage = testEnv.authenticatedContext('user_1').storage();
    await assertFails(uploadString(ref(authStorage, 'businesses/biz_1/bills/b1.jpg'), 'fake'));
  });
});
