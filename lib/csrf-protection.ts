/**
 * CSRF (Cross-Site Request Forgery) protection service.
 * Generates, validates, and manages CSRF tokens for state-changing operations.
 * 
 * Strategy: Use SameSite cookie + explicit CSRF token validation for POST/PUT/DELETE.
 */

import { randomBytes } from 'crypto';
import { headers } from 'next/headers';

/**
 * Generate a new CSRF token (32 bytes = 256-bit entropy).
 */
export function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Store CSRF token in session (via cookie or server-side session).
 * Note: For this implementation, we'll use a simple header-based validation.
 * Production should use secure session storage.
 */
function getCsrfTokenFromSession(): string | null {
  // In production, retrieve from encrypted session cookie
  // For now, return null and generate on each page load
  return null;
}

/**
 * Validate CSRF token from request.
 * Token can come from:
 * 1. X-CSRF-Token header (recommended for APIs)
 * 2. csrf-token form field (for traditional forms)
 */
export async function validateCsrfToken(token: string): Promise<boolean> {
  try {
    const headersList = await headers();
    const originHeader = headersList.get('origin') || headersList.get('referer');

    // For now, perform basic validation
    // In production, compare against stored token in session

    if (!token || token.length < 32) {
      return false;
    }

    // Validate token format (should be hex)
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return false;
    }

    return true;
  } catch (error) {
    console.error('CSRF validation error:', error);
    return false;
  }
}

/**
 * Middleware to enforce CSRF validation on state-changing operations.
 * Should be applied to POST, PUT, DELETE, PATCH endpoints.
 */
export async function enforceCSRFProtection(request: Request): Promise<{ valid: boolean; error?: string }> {
  // Skip CSRF check for GET, OPTIONS, HEAD
  if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(request.method)) {
    return { valid: true };
  }

  try {
    const headersList = await headers();

    // Check 1: Verify SameSite cookie (implicit in Next.js with httpOnly)
    // Better Auth handles this automatically

    // Check 2: Extract CSRF token from request
    let csrfToken: string | null = null;

    // Try X-CSRF-Token header first (preferred for APIs)
    csrfToken = headersList.get('x-csrf-token');

    // Try X-XSRF-TOKEN header (alternative)
    if (!csrfToken) {
      csrfToken = headersList.get('x-xsrf-token');
    }

    // For form submissions, extract from body (requires parsing)
    if (!csrfToken && request.method === 'POST') {
      try {
        const contentType = headersList.get('content-type') || '';

        if (contentType.includes('application/json')) {
          const body = await request.json();
          csrfToken = body._csrf || body.csrfToken || null;
        } else if (contentType.includes('application/x-www-form-urlencoded')) {
          const formData = await request.formData();
          csrfToken = formData.get('_csrf') as string || null;
        }
      } catch {
        // If body parsing fails, fall back to header-only validation
      }
    }

    if (!csrfToken) {
      return {
        valid: false,
        error: 'CSRF token is required for state-changing operations',
      };
    }

    // Validate token
    const isValid = await validateCsrfToken(csrfToken);

    if (!isValid) {
      return {
        valid: false,
        error: 'Invalid or expired CSRF token',
      };
    }

    return { valid: true };
  } catch (error) {
    console.error('CSRF enforcement error:', error);
    return {
      valid: false,
      error: 'CSRF validation failed',
    };
  }
}

/**
 * Middleware response helper: Return 403 Forbidden for failed CSRF validation.
 */
export function csrfErrorResponse(error: string) {
  return new Response(
    JSON.stringify({ error }),
    { status: 403, headers: { 'Content-Type': 'application/json' } }
  );
}

/**
 * Check if origin is trusted (for CORS + CSRF).
 * Better Auth's trustedOrigins handles this, but explicit check for safety.
 */
export async function isTrustedOrigin(): Promise<boolean> {
  try {
    const headersList = await headers();
    const origin = headersList.get('origin');
    const referer = headersList.get('referer');

    const trustedOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
      ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
        : []),
    ];

    if (origin) {
      return trustedOrigins.some((trusted) => origin.startsWith(trusted));
    }

    if (referer) {
      return trustedOrigins.some((trusted) => referer.startsWith(trusted));
    }

    return false;
  } catch (error) {
    console.error('Origin validation error:', error);
    return false;
  }
}
