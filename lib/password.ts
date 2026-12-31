import { APP_NAME } from './constants';

// NIST SP 800-63B-4: at least 15 characters when the password is the only
// check, and no rules about which kinds of characters
export const PASSWORD_MIN_LENGTH = 15;

// bcrypt ignores everything after this
export const PASSWORD_MAX_BYTES = 72;

const ROWS = [
  '01234567890123456789',
  'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz',
  'qwertyuiopasdfghjklzxcvbnm',
  '1qaz2wsx3edc4rfv5tgb6yhn7ujm',
];

const COMMON_WORDS = [
  'password',
  'passw0rd',
  'qwertyuiop',
  'qwerty',
  'letmein',
  'welcome',
  'iloveyou',
  'administrator',
  'admin',
  'changeme',
  'trustno1',
  'correcthorsebatterystaple',
  '1234567890',
  '123456789',
  '12345678',
  '123456',
  '12345',
];

const simplify = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Whether a password is long enough but still among the first to be guessed.
// `personal` is what someone may know about the user, such as their email
export function isEasyPassword(password: string, personal: string[] = []) {
  let rest = simplify(password);

  // The same few characters again and again
  if (new Set(rest).size < 5) return true;
  for (let size = 1; size <= 8; size++) {
    if ([...rest].every((letter, i, all) => letter === all[i % size])) {
      return true;
    }
  }

  // Along the keyboard, or the alphabet, in either direction
  const backwards = [...rest].reverse().join('');
  if (ROWS.some((row) => row.includes(rest) || row.includes(backwards))) {
    return true;
  }

  // Little else than words that are guessed first. The longest go first, as
  // some contain others
  const words = [APP_NAME, ...personal, ...COMMON_WORDS]
    .map(simplify)
    .filter((word) => word.length >= 3)
    .sort((a, b) => b.length - a.length);
  for (const word of words) rest = rest.replaceAll(word, '');

  return rest.length < 6;
}
