import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('CODEX_BASE_URL override', () => {
	const originalEnv = process.env.CODEX_BASE_URL;

	beforeEach(() => {
		delete process.env.CODEX_BASE_URL;
		vi.resetModules();
	});

	afterEach(() => {
		if (originalEnv === undefined) {
			delete process.env.CODEX_BASE_URL;
		} else {
			process.env.CODEX_BASE_URL = originalEnv;
		}
		vi.resetModules();
	});

	it('defaults to the ChatGPT backend when unset', async () => {
		const { CODEX_BASE_URL } = await import('../lib/constants.js');
		expect(CODEX_BASE_URL).toBe('https://chatgpt.com/backend-api');
	});

	it('honors CODEX_BASE_URL when set, for routing through a local proxy', async () => {
		process.env.CODEX_BASE_URL = 'http://127.0.0.1:8787/backend-api';
		vi.resetModules();
		const { CODEX_BASE_URL } = await import('../lib/constants.js');
		expect(CODEX_BASE_URL).toBe('http://127.0.0.1:8787/backend-api');
	});
});
