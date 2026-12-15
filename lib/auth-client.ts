'use client'

import { createAuthClient } from 'better-auth/react'
import { twoFactorClient } from 'better-auth/client/plugins'
import { createAuthLimiters, MemoryStore } from './rate-limiter'

// Client-side convenience limiter (per browser tab). The authoritative,
// distributed limit is enforced server-side in lib/auth-middleware.ts.
const { loginLimiter, signupLimiter } = createAuthLimiters(new MemoryStore())

const baseAuthClient = createAuthClient({
  plugins: [twoFactorClient()],
})

/**
 * Enhanced auth client with client-side rate limiting.
 * Applies rate limiting before forwarding to Better Auth.
 */
export const authClient = {
  ...baseAuthClient,
  signIn: {
    ...baseAuthClient.signIn,
    email: async (credentials: { email: string; password: string }) => {
      // Extract IP from browser (limited - actual IP validation happens server-side)
      const clientId = credentials.email.toLowerCase();
      
      // Check client-side rate limit
      const check = await loginLimiter.check(`login:client:${clientId}`);
      if (!check.allowed) {
        const waitSeconds = Math.ceil((check.retryAfterMs || 0) / 1000);
        throw new Error(
          `Too many login attempts. Please wait ${waitSeconds} seconds before trying again.`
        );
      }

      try {
        const result = await baseAuthClient.signIn.email(credentials);
        
        if (!result.error) {
          // Reset rate limit on successful login
          await loginLimiter.reset(`login:client:${clientId}`);
        } else {
          // Keep tracking failed attempts
          console.debug('Sign-in failed:', result.error);
        }
        
        return result;
      } catch (error) {
        throw error;
      }
    },
  },
  signUp: {
    ...baseAuthClient.signUp,
    email: async (credentials: { email: string; password: string; name: string; callbackURL?: string }) => {
      const clientId = credentials.email.toLowerCase();
      
      // Check client-side rate limit
      const check = await signupLimiter.check(`signup:client:${clientId}`);
      if (!check.allowed) {
        const waitSeconds = Math.ceil((check.retryAfterMs || 0) / 1000);
        throw new Error(
          `Too many signup attempts. Please wait ${waitSeconds} seconds before trying again.`
        );
      }

      try {
        const result = await baseAuthClient.signUp.email(credentials);
        
        if (!result.error) {
          // Reset rate limit on successful signup
          await signupLimiter.reset(`signup:client:${clientId}`);
        }
        
        return result;
      } catch (error) {
        throw error;
      }
    },
  },
  signOut: baseAuthClient.signOut,
  useSession: baseAuthClient.useSession,
  twoFactor: baseAuthClient.twoFactor,
}

export const { signIn, signUp, signOut, useSession, twoFactor } = authClient
