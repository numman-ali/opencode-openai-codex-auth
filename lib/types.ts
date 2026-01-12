import type { Auth, Provider, Model } from "@opencode-ai/sdk";

/**
 * 单个账号的认证信息
 * Single account authentication information
 */
export interface AccountCredentials {
	/** 账号唯一标识（如邮箱或自定义名称） */
	id: string;
	/** OAuth access token */
	accessToken: string;
	/** OAuth refresh token */
	refreshToken: string;
	/** Token 过期时间戳 (毫秒) */
	expiresAt: number;
	/** ChatGPT 账号 ID（从 JWT 解析） */
	chatgptAccountId?: string;
	/** 账号是否已达到使用限额 */
	isRateLimited?: boolean;
	/** 限额重置时间戳 (毫秒) */
	rateLimitResetsAt?: number;
	/** 最后使用时间 */
	lastUsedAt?: number;
}

/**
 * 多账号配置
 * Multi-account configuration
 */
export interface MultiAccountConfig {
	/** 是否启用多账号轮换 */
	enabled: boolean;
	/** 账号列表 */
	accounts: AccountCredentials[];
	/** 当前使用的账号索引 */
	currentAccountIndex: number;
	/** 轮换策略: 'sequential' 顺序轮换, 'random' 随机选择, 'least-used' 最少使用优先 */
	rotationStrategy: 'sequential' | 'random' | 'least-used';
	/** 遇到限额后自动切换到下一个账号 */
	autoRotateOnRateLimit: boolean;
	/** 当所有账号都达到限额时的行为: 'error' 返回错误, 'wait' 等待最早解除限额的账号 */
	allAccountsLimitedBehavior: 'error' | 'wait';
}

/**
 * 账号切换结果
 * Account switch result
 */
export interface AccountSwitchResult {
	success: boolean;
	account?: AccountCredentials;
	message: string;
	/** 如果所有账号都被限额，最早解除限额的时间 */
	earliestResetTime?: number;
}

/**
 * Plugin configuration from ~/.opencode/openai-codex-auth-config.json
 */
export interface PluginConfig {
	/**
	 * Enable CODEX_MODE (Codex-OpenCode bridge prompt instead of tool remap)
	 * @default true
	 */
	codexMode?: boolean;
	/**
	 * 多账号配置
	 * Multi-account configuration for automatic rotation
	 */
	multiAccount?: MultiAccountConfig;
}

/**
 * User configuration structure from opencode.json
 */
export interface UserConfig {
	global: ConfigOptions;
	models: {
		[modelName: string]: {
			options?: ConfigOptions;
			variants?: Record<string, (ConfigOptions & { disabled?: boolean }) | undefined>;
			[key: string]: unknown;
		};
	};
}

/**
 * Configuration options for reasoning and text settings
 */
export interface ConfigOptions {
	reasoningEffort?: "none" | "minimal" | "low" | "medium" | "high" | "xhigh";
	reasoningSummary?: "auto" | "concise" | "detailed" | "off" | "on";
	textVerbosity?: "low" | "medium" | "high";
	include?: string[];
}

/**
 * Reasoning configuration for requests
 */
export interface ReasoningConfig {
	effort: "none" | "minimal" | "low" | "medium" | "high" | "xhigh";
	summary: "auto" | "concise" | "detailed" | "off" | "on";
}

/**
 * OAuth server information
 */
export interface OAuthServerInfo {
	port: number;
	ready: boolean;
	close: () => void;
	waitForCode: (state: string) => Promise<{ code: string } | null>;
}

/**
 * PKCE challenge and verifier
 */
export interface PKCEPair {
	challenge: string;
	verifier: string;
}

/**
 * Authorization flow result
 */
export interface AuthorizationFlow {
	pkce: PKCEPair;
	state: string;
	url: string;
}

/**
 * Token exchange success result
 */
export interface TokenSuccess {
	type: "success";
	access: string;
	refresh: string;
	expires: number;
}

/**
 * Token exchange failure result
 */
export interface TokenFailure {
	type: "failed";
}

/**
 * Token exchange result
 */
export type TokenResult = TokenSuccess | TokenFailure;

/**
 * Parsed authorization input
 */
export interface ParsedAuthInput {
	code?: string;
	state?: string;
}

/**
 * JWT payload with ChatGPT account info
 */
export interface JWTPayload {
	"https://api.openai.com/auth"?: {
		chatgpt_account_id?: string;
	};
	[key: string]: unknown;
}

/**
 * Message input item
 */
export interface InputItem {
	id?: string;
	type: string;
	role: string;
	content?: unknown;
	[key: string]: unknown;
}

/**
 * Request body structure
 */
export interface RequestBody {
	model: string;
	store?: boolean;
	stream?: boolean;
	instructions?: string;
	input?: InputItem[];
	tools?: unknown;
	reasoning?: Partial<ReasoningConfig>;
	text?: {
		verbosity?: "low" | "medium" | "high";
	};
	include?: string[];
	providerOptions?: {
		openai?: Partial<ConfigOptions> & { store?: boolean; include?: string[] };
		[key: string]: unknown;
	};
	/** Stable key to enable prompt-token caching on Codex backend */
	prompt_cache_key?: string;
	max_output_tokens?: number;
	max_completion_tokens?: number;
	[key: string]: unknown;
}

/**
 * SSE event data structure
 */
export interface SSEEventData {
	type: string;
	response?: unknown;
	[key: string]: unknown;
}

/**
 * Cache metadata for Codex instructions
 */
export interface CacheMetadata {
	etag: string | null;
	tag: string;
	lastChecked: number;
	url: string;
}

/**
 * GitHub release data
 */
export interface GitHubRelease {
	tag_name: string;
	[key: string]: unknown;
}

// Re-export SDK types for convenience
export type { Auth, Provider, Model };
