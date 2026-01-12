# Multi-Account Rotation

This feature allows you to configure multiple Codex accounts and automatically rotate between them when one reaches its usage limit.

## Quick Start

### 1. Login with multiple accounts

Run the `/connect` command multiple times with different accounts:

```bash
# Login with first account
opencode
/connect  # Select OpenAI OAuth, login with account1@example.com

# Login with second account (will be added to rotation)
/connect  # Select OpenAI OAuth, login with account2@example.com
```

Each successful login automatically adds the account to the rotation pool.

### 2. Manual Configuration (Optional)

Create or edit `~/.opencode/codex-accounts.json`:

```json
{
  "enabled": true,
  "accounts": [],
  "currentAccountIndex": 0,
  "rotationStrategy": "sequential",
  "autoRotateOnRateLimit": true,
  "allAccountsLimitedBehavior": "error"
}
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | boolean | `false` | Enable multi-account rotation |
| `accounts` | array | `[]` | List of account credentials (auto-populated) |
| `currentAccountIndex` | number | `0` | Current active account index |
| `rotationStrategy` | string | `"sequential"` | How to select next account |
| `autoRotateOnRateLimit` | boolean | `true` | Auto-switch on rate limit |
| `allAccountsLimitedBehavior` | string | `"error"` | What to do when all accounts are limited |

### Rotation Strategies

- `sequential`: Round-robin through accounts in order
- `random`: Randomly select an available account
- `least-used`: Prefer accounts that were used least recently

### All Accounts Limited Behavior

- `error`: Return an error immediately
- `wait`: Return info about when the earliest account will be available

## How It Works

1. When a request hits a rate limit (HTTP 429), the plugin:
   - Marks the current account as rate-limited
   - Extracts the reset time from response headers
   - Switches to the next available account
   - Retries the request (up to 5 times)

2. Rate-limited accounts automatically become available again after their reset time.

3. The plugin logs all account switches for debugging:
   ```
   [openai-codex-plugin] Rate limit hit, switching to account: xxx
   [openai-codex-plugin] Retrying with account xxx (attempt 1/5)
   ```

## Security Notes

- Account credentials are stored locally in `~/.opencode/codex-accounts.json`
- This file contains OAuth tokens - keep it secure
- Do not share or commit this file to version control

## Troubleshooting

### Accounts not rotating

1. Check if multi-account is enabled:
   ```bash
   cat ~/.opencode/codex-accounts.json | grep enabled
   ```

2. Verify you have multiple accounts:
   ```bash
   cat ~/.opencode/codex-accounts.json | grep -c "accessToken"
   ```

### All accounts show as rate-limited

The plugin respects the reset times from Codex. Check:
```bash
cat ~/.opencode/codex-accounts.json | grep rateLimitResetsAt
```

To manually reset all accounts:
```bash
# Delete the file to start fresh
rm ~/.opencode/codex-accounts.json
```

## API Reference

The plugin exports these functions for programmatic use:

```typescript
import { 
  addAccount,
  getCurrentAccount,
  switchToNextAccount,
  markAccountRateLimited,
  isMultiAccountEnabled,
  getAccountCount,
} from "opencode-openai-codex-auth/lib/auth/account-manager.js";
```
