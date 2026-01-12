import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type {
	AccountCredentials,
	MultiAccountConfig,
	AccountSwitchResult,
} from "../types.js";
import { refreshAccessToken, decodeJWT } from "./auth.js";
import { PLUGIN_NAME, JWT_CLAIM_PATH } from "../constants.js";

const ACCOUNTS_FILE = join(homedir(), ".opencode", "codex-accounts.json");
const DEFAULT_RATE_LIMIT_RESET_MS = 5 * 60 * 60 * 1000;

const DEFAULT_MULTI_ACCOUNT_CONFIG: MultiAccountConfig = {
	enabled: false,
	accounts: [],
	currentAccountIndex: 0,
	rotationStrategy: "sequential",
	autoRotateOnRateLimit: true,
	allAccountsLimitedBehavior: "error",
};

let cachedConfig: MultiAccountConfig | null = null;

export function loadAccountsConfig(): MultiAccountConfig {
	if (cachedConfig) return cachedConfig;

	try {
		if (!existsSync(ACCOUNTS_FILE)) {
			return DEFAULT_MULTI_ACCOUNT_CONFIG;
		}

		const content = readFileSync(ACCOUNTS_FILE, "utf-8");
		const config = JSON.parse(content) as Partial<MultiAccountConfig>;

		cachedConfig = {
			...DEFAULT_MULTI_ACCOUNT_CONFIG,
			...config,
		};
		return cachedConfig;
	} catch (error) {
		console.warn(
			`[${PLUGIN_NAME}] Failed to load accounts config:`,
			(error as Error).message
		);
		return DEFAULT_MULTI_ACCOUNT_CONFIG;
	}
}

export function saveAccountsConfig(config: MultiAccountConfig): void {
	try {
		writeFileSync(ACCOUNTS_FILE, JSON.stringify(config, null, 2), "utf-8");
		cachedConfig = config;
	} catch (error) {
		console.error(
			`[${PLUGIN_NAME}] Failed to save accounts config:`,
			(error as Error).message
		);
	}
}

export function getCurrentAccount(): AccountCredentials | null {
	const config = loadAccountsConfig();
	if (!config.enabled || config.accounts.length === 0) {
		return null;
	}

	const index = Math.min(config.currentAccountIndex, config.accounts.length - 1);
	return config.accounts[index] || null;
}

export function getAvailableAccounts(): AccountCredentials[] {
	const config = loadAccountsConfig();
	const now = Date.now();

	return config.accounts.filter((account) => {
		if (!account.isRateLimited) return true;
		if (account.rateLimitResetsAt && account.rateLimitResetsAt <= now) {
			account.isRateLimited = false;
			account.rateLimitResetsAt = undefined;
			return true;
		}
		return false;
	});
}

export function markAccountRateLimited(
	accountId: string,
	resetsAt?: number
): void {
	const config = loadAccountsConfig();
	const account = config.accounts.find((a) => a.id === accountId);

	if (account) {
		account.isRateLimited = true;
		account.rateLimitResetsAt = resetsAt || Date.now() + DEFAULT_RATE_LIMIT_RESET_MS;
		saveAccountsConfig(config);
		console.log(
			`[${PLUGIN_NAME}] Account ${accountId} marked as rate-limited until ${new Date(account.rateLimitResetsAt).toISOString()}`
		);
	}
}

export function switchToNextAccount(): AccountSwitchResult {
	const config = loadAccountsConfig();

	if (!config.enabled || config.accounts.length === 0) {
		return {
			success: false,
			message: "Multi-account rotation is not enabled or no accounts configured",
		};
	}

	const availableAccounts = getAvailableAccounts();

	if (availableAccounts.length === 0) {
		const earliestReset = config.accounts
			.filter((a) => a.rateLimitResetsAt)
			.map((a) => a.rateLimitResetsAt!)
			.sort((a, b) => a - b)[0];

		if (config.allAccountsLimitedBehavior === "wait" && earliestReset) {
			const waitTime = Math.ceil((earliestReset - Date.now()) / 60000);
			return {
				success: false,
				message: `All accounts are rate-limited. Earliest reset in ${waitTime} minutes.`,
				earliestResetTime: earliestReset,
			};
		}

		return {
			success: false,
			message: "All accounts have reached their usage limits",
			earliestResetTime: earliestReset,
		};
	}

	let nextAccount: AccountCredentials;

	switch (config.rotationStrategy) {
		case "random":
			nextAccount =
				availableAccounts[Math.floor(Math.random() * availableAccounts.length)];
			break;

		case "least-used":
			nextAccount = availableAccounts.sort(
				(a, b) => (a.lastUsedAt || 0) - (b.lastUsedAt || 0)
			)[0];
			break;

		case "sequential":
		default:
			const currentIndex = config.currentAccountIndex;
			let nextIndex = (currentIndex + 1) % config.accounts.length;

			while (config.accounts[nextIndex]?.isRateLimited) {
				nextIndex = (nextIndex + 1) % config.accounts.length;
				if (nextIndex === currentIndex) break;
			}

			nextAccount = config.accounts[nextIndex];
			config.currentAccountIndex = nextIndex;
			break;
	}

	nextAccount.lastUsedAt = Date.now();
	saveAccountsConfig(config);

	console.log(`[${PLUGIN_NAME}] Switched to account: ${nextAccount.id}`);

	return {
		success: true,
		account: nextAccount,
		message: `Switched to account: ${nextAccount.id}`,
	};
}

export async function addAccount(
	accessToken: string,
	refreshToken: string,
	expiresAt: number
): Promise<AccountCredentials | null> {
	const decoded = decodeJWT(accessToken);
	const chatgptAccountId = decoded?.[JWT_CLAIM_PATH]?.chatgpt_account_id;

	if (!chatgptAccountId) {
		console.error(`[${PLUGIN_NAME}] Could not extract account ID from token`);
		return null;
	}

	const account: AccountCredentials = {
		id: chatgptAccountId,
		accessToken,
		refreshToken,
		expiresAt,
		chatgptAccountId,
		isRateLimited: false,
		lastUsedAt: Date.now(),
	};

	const config = loadAccountsConfig();
	const existingIndex = config.accounts.findIndex((a) => a.id === account.id);

	if (existingIndex >= 0) {
		config.accounts[existingIndex] = account;
		console.log(`[${PLUGIN_NAME}] Updated existing account: ${account.id}`);
	} else {
		config.accounts.push(account);
		console.log(`[${PLUGIN_NAME}] Added new account: ${account.id}`);
	}

	if (!config.enabled && config.accounts.length > 1) {
		config.enabled = true;
		console.log(`[${PLUGIN_NAME}] Multi-account rotation enabled`);
	}

	saveAccountsConfig(config);
	return account;
}

export async function refreshAccountToken(
	account: AccountCredentials
): Promise<AccountCredentials | null> {
	const result = await refreshAccessToken(account.refreshToken);

	if (result.type === "failed") {
		console.error(
			`[${PLUGIN_NAME}] Failed to refresh token for account: ${account.id}`
		);
		return null;
	}

	account.accessToken = result.access;
	account.refreshToken = result.refresh;
	account.expiresAt = result.expires;

	const config = loadAccountsConfig();
	const index = config.accounts.findIndex((a) => a.id === account.id);
	if (index >= 0) {
		config.accounts[index] = account;
		saveAccountsConfig(config);
	}

	return account;
}

export function isMultiAccountEnabled(): boolean {
	const config = loadAccountsConfig();
	return config.enabled && config.accounts.length > 1;
}

export function getAccountCount(): number {
	const config = loadAccountsConfig();
	return config.accounts.length;
}

export function clearAccountCache(): void {
	cachedConfig = null;
}
