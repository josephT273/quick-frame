import test from 'node:test';
import assert from 'node:assert/strict';
import { createSignedTelegramInitData, verifyTelegramInitData } from './telegram.ts';

const TEST_BOT_TOKEN = '123456789:TEST_TOKEN_FOR_UNIT_VERIFICATION_ONLY';

test('verifies valid Telegram WebApp initData HMAC-SHA256 signature', () => {
  const now = 1_760_000_000;
  const initData = createSignedTelegramInitData(
    { id: 987654321, first_name: 'Dawit', last_name: 'Tesfaye', username: 'dawit_eth' },
    TEST_BOT_TOKEN,
    now - 60
  );

  const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN, { nowSeconds: now });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.user.id, 987654321);
    assert.equal(result.user.first_name, 'Dawit');
    assert.equal(result.user.username, 'dawit_eth');
  }
});

test('rejects tampered Telegram initData', () => {
  const now = 1_760_000_000;
  const initData = createSignedTelegramInitData(
    { id: 1001, first_name: 'Hanna' },
    TEST_BOT_TOKEN,
    now - 10
  );
  const tampered = initData.replace('Hanna', 'Admin');

  const result = verifyTelegramInitData(tampered, TEST_BOT_TOKEN, { nowSeconds: now });
  assert.equal(result.ok, false);
});

test('rejects expired Telegram initData beyond maxAgeSeconds', () => {
  const now = 1_760_000_000;
  const initData = createSignedTelegramInitData(
    { id: 2002, first_name: 'Samuel' },
    TEST_BOT_TOKEN,
    now - 100_000
  );

  const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN, {
    nowSeconds: now,
    maxAgeSeconds: 3600,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /expired/i);
  }
});
