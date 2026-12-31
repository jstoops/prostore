import { isEasyPassword } from '@/lib/password';
import { signUpFormSchema } from '@/lib/validators';

describe('isEasyPassword', () => {
  it.each([
    'aaaaaaaaaaaaaaaaaaaa',
    'abcabcabcabcabcabc',
    'horse7horse7horse7',
    '123456789012345',
    '543210987654321',
    'qwertyuiopasdfghjkl',
    'PasswordPassword1!',
    'Password123456789!',
    'correct horse battery staple',
    'prostore-prostore-1',
    'jane.smith-jane.smith',
    'janesmithpassword99',
  ])('refuses %s', (password) => {
    expect(isEasyPassword(password, ['Jane', 'jane.smith'])).toBe(true);
  });

  it.each([
    'purple kettle walks north',
    'V7#kq9!zLm2@xWp4',
    'mein Fahrrad ist grün',
    '猫が窓から空を見ている午後の時間',
    'my password hides a green otter',
  ])('accepts %s', (password) => {
    expect(isEasyPassword(password, ['Jane', 'jane.smith'])).toBe(false);
  });
});

describe('a new password', () => {
  const messages = (password: string) => {
    const result = signUpFormSchema.safeParse({
      name: 'Jane Doe',
      email: 'jane@example.com',
      password,
      confirmPassword: password,
    });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };
  const long = (length: number) =>
    'purple kettle walks north '.repeat(4).slice(0, length - 1) + '!';

  it('has 15 characters to 72 bytes', () => {
    expect(messages('purple kettle!')).toEqual(['Password must be at least 15 characters']);
    expect(messages('purple kettles!')).toEqual([]);
    expect(messages(long(72))).toEqual([]);
    expect(messages(long(73))).toEqual(['Password is too long']);
    expect(messages('é'.repeat(37))).toContain('Password is too long');
  });

  it('is not easy to guess', () => {
    expect(messages('passwordpassword')).toEqual([expect.stringContaining('easy to guess')]);
    expect(messages('jane jane doe 12345')).toEqual([expect.stringContaining('easy to guess')]);
  });
});
