import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

test('loadConfig sets safe Gemini defaults and parses numeric budgets', () => {
  const cfg = loadConfig({
    AI_API_KEY: 'test-key-placeholder',
    TELEGRAM_AI_INTERNAL_SECRET: 'internal-secret-1234567890'
  });

  assert.equal(cfg.provider, 'google');
  assert.equal(cfg.model, 'gemini-3.5-flash-lite');
  assert.equal(cfg.maxOutputTokens, 450);
  assert.equal(cfg.maxSteps, 4);
  assert.equal(cfg.maxTurnsPerUserDay, 50);
  assert.equal(cfg.maxTokensPerUserDay, 60000);
  assert.equal(cfg.maxTokensPerDayGlobal, 500000);
});

test('loadConfig rejects invalid provider and non-positive budgets', () => {
  assert.throws(() => loadConfig({ AI_PROVIDER: 'unknown-llm' }));
  assert.throws(() => loadConfig({ AI_MAX_STEPS: '0' }));
});
