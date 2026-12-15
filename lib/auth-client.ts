'use client'

import { createAuthClient } from 'better-auth/react'
import { loginLimiter, signupLimiter } from './rate-limiter'

const baseAuthClient = createAuthClient()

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
      const check = loginLimiter.check(`login:client:${clientId}`);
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
          loginLimiter.reset(`login:client:${clientId}`);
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
    email: async (credentials: { email: string; password: string; name: string }) => {
      const clientId = credentials.email.toLowerCase();
      
      // Check client-side rate limit
      const check = signupLimiter.check(`signup:client:${clientId}`);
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
          signupLimiter.reset(`signup:client:${clientId}`);
        }
        
        return result;
      } catch (error) {
        throw error;
      }
    },
  },
  signOut: baseAuthClient.signOut,
  useSession: baseAuthClient.useSession,
}

export const { signIn, signUp, signOut, useSession } = authClient
