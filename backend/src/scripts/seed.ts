import { normalizePhone } from '@tradebook/shared';
import { env } from '../config/env.js';
import { getFirebaseInitError, isFirebaseAdminReady } from '../config/firebase.js';
import { createUserAccount } from '../services/authService.js';
import { getUserProfileByPhone } from '../services/store.js';

/**
 * Seeds the initial Owner account strictly from environment variables.
 * NEVER hardcode credentials in source files.
 *
 * Usage:
 *   Set BOOTSTRAP_ADMIN_PHONE and BOOTSTRAP_ADMIN_PASSWORD in backend/.env
 *   then run: npm run seed
 */
const main = async () => {
  if (!isFirebaseAdminReady()) {
    console.error('❌ Cannot seed: Firebase Admin SDK is not ready.');
    console.error(getFirebaseInitError());
    process.exit(1);
  }

  const rawPhone = env.BOOTSTRAP_ADMIN_PHONE?.trim();
  const password = env.BOOTSTRAP_ADMIN_PASSWORD;
  const displayName = env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Zahid';

  if (!rawPhone || !password) {
    console.error(
      '❌ Missing BOOTSTRAP_ADMIN_PHONE or BOOTSTRAP_ADMIN_PASSWORD in environment variables.',
    );
    console.error(
      'Add them to backend/.env (gitignored) or pass them on the command line, then rerun `npm run seed`.',
    );
    process.exit(1);
  }

  if (password.length < 6) {
    console.error('❌ BOOTSTRAP_ADMIN_PASSWORD must be at least 6 characters.');
    process.exit(1);
  }

  const phone = normalizePhone(rawPhone);
  const existing = await getUserProfileByPhone(phone);
  if (existing) {
    console.log(`ℹ️  Owner account for ${phone} already exists (uid: ${existing.uid}). No changes made.`);
    process.exit(0);
  }

  const user = await createUserAccount({
    phone,
    password,
    displayName,
    role: 'owner',
    startingCapital: 0,
  });

  console.log('✅ Initial Owner account created successfully:');
  console.log(`   Name:  ${user.displayName}`);
  console.log(`   Phone: ${user.phone}`);
  console.log(`   Role:  ${user.role}`);
  console.log(`   UID:   ${user.uid}`);
  console.log('⚠️  Remember to change your password after your first sign-in.');
};

main().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
