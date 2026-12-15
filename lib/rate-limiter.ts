/**
 * In-memory rate limiter with exponential backoff for authentication endpoints.
 * Tracks failed attempts per IP/identifier and applies progressive delays.
 * 
 * Production migration path: Replace with Upstash Redis for distributed systems.
 */

interface RateLimitEntry {
  attempts: number;
  firstAttemptTime: number;
  lastAttemptTime: number;
  backoffMultiplier: number;
  blocked: boolean;
  blockedUntil?: number;
}

interface RateLimitConfig {
  maxAttempts: number;
  windowMs: number; // Time window in milliseconds
  backoffMs: number; // Initial backoff duration
  backoffMultiplier: number; // Multiply backoff on each failure
  maxBackoffMs: number; // Cap on backoff duration
}

const DEFAULT_CONFIG: RateLimitConfig = {
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000, // 15 minutes
  backoffMs: 1000, // Start with 1 second
  backoffMultiplier: 2,
  maxBackoffMs: 15 * 60 * 1000, // Cap at 15 minutes
};

class RateLimiter {
  private store: Map<string, RateLimitEntry> = new Map();
  private config: RateLimitConfig;
  private cleanupInterval: NodeJS.Timeout;

  constructor(config: Partial<RateLimitConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    // Cleanup expired entries every 5 minutes
    this.cleanupInterval = setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  /**
   * Check if identifier is rate limited and increment attempt count.
   * Returns { allowed: boolean, retryAfterMs?: number }
   */
  check(identifier: string): { allowed: boolean; retryAfterMs?: number } {
    const now = Date.now();
    const entry = this.store.get(identifier);

    // No entry yet or window expired
    if (!entry || now - entry.firstAttemptTime > this.config.windowMs) {
      this.store.set(identifier, {
        attempts: 1,
        firstAttemptTime: now,
        lastAttemptTime: now,
        backoffMultiplier: 1,
        blocked: false,
      });
      return { allowed: true };
    }

    // Check if currently in backoff (exponential backoff active)
    if (entry.blocked && entry.blockedUntil) {
      if (now < entry.blockedUntil) {
        return {
          allowed: false,
          retryAfterMs: entry.blockedUntil - now,
        };
      } else {
        // Backoff period expired, unblock but reset with stricter limits
        entry.blocked = false;
        entry.blockedUntil = undefined;
      }
    }

    // Increment attempt counter
    entry.attempts += 1;
    entry.lastAttemptTime = now;

    // Check if exceeded max attempts
    if (entry.attempts > this.config.maxAttempts) {
      // Calculate exponential backoff
      const backoffDuration = Math.min(
        this.config.backoffMs * Math.pow(entry.backoffMultiplier, entry.attempts - this.config.maxAttempts),
        this.config.maxBackoffMs
      );

      entry.blocked = true;
      entry.blockedUntil = now + backoffDuration;
      entry.backoffMultiplier = Math.min(entry.backoffMultiplier + 1, 5); // Cap multiplier at 5

      return {
        allowed: false,
        retryAfterMs: backoffDuration,
      };
    }

    return { allowed: true };
  }

  /**
   * Reset rate limit for an identifier (e.g., after successful login).
   */
  reset(identifier: string): void {
    this.store.delete(identifier);
  }

  /**
   * Get current state of an identifier (for debugging/monitoring).
   */
  getState(identifier: string): RateLimitEntry | null {
    return this.store.get(identifier) || null;
  }

  /**
   * Clear all entries (for testing/emergency).
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Remove expired entries to prevent memory leaks.
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      // Remove if window has expired and not currently blocked
      if (now - entry.firstAttemptTime > this.config.windowMs && !entry.blocked) {
        this.store.delete(key);
      }
      // Remove if backoff period has long expired (1 hour)
      if (entry.blocked && entry.blockedUntil && now - entry.blockedUntil > 60 * 60 * 1000) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Destroy the limiter and cleanup intervals.
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}

// Singleton instances for different endpoints
const loginLimiter = new RateLimiter({
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
  backoffMs: 2000,
});

const signupLimiter = new RateLimiter({
  maxAttempts: 10,
  windowMs: 1 * 60 * 60 * 1000, // 1 hour window
  backoffMs: 5000,
});

const passwordRecoveryLimiter = new RateLimiter({
  maxAttempts: 3,
  windowMs: 1 * 60 * 60 * 1000, // 1 hour
  backoffMs: 5000,
});

export { RateLimiter, loginLimiter, signupLimiter, passwordRecoveryLimiter };
