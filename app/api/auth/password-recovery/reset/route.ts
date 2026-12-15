/**
 * Password recovery reset endpoint.
 * User submits recovery token and new password to complete recovery.
 * This endpoint validates the token is unused and not expired before allowing reset.
 */

import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import {
  getClientIp,
  logAuthAudit,
} from '@/lib/auth-middleware';
import {
  validateRecoveryToken,
  completePasswordRecovery,
} from '@/lib/password-recovery';

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const headersList = await headers();
    const userAgent = headersList.get('user-agent') || 'unknown';

    const body = await request.json();
    const { email, token, password, passwordConfirm } = body;

    // Validate inputs
    if (!email || !token || !password) {
      return NextResponse.json(
        { error: 'Email, token, and password are required' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Validate password confirmation
    if (password !== passwordConfirm) {
      return NextResponse.json(
        { error: 'Passwords do not match' },
        { status: 400 }
      );
    }

    // Validate password strength
    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long' },
        { status: 400 }
      );
    }

    // Validate token format (basic check)
    if (token.length < 32) {
      logAuthAudit({
        timestamp: new Date(),
        type: 'PASSWORD_RESET',
        email: normalizedEmail,
        ip,
        userAgent,
        status: 'failed',
        reason: 'Invalid token format',
      });

      return NextResponse.json(
        { error: 'Invalid recovery token' },
        { status: 400 }
      );
    }

    // Validate token and complete recovery
    const validation = await validateRecoveryToken(normalizedEmail, token);
    if (!validation.valid) {
      logAuthAudit({
        timestamp: new Date(),
        type: 'PASSWORD_RESET',
        email: normalizedEmail,
        ip,
        userAgent,
        status: 'failed',
        reason: validation.error,
      });

      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    // Note: Password hashing should be done securely.
    // Better Auth expects passwordHash to be bcrypt/argon2.
    // For now, this endpoint validates the token and marks it as used.
    // The actual password update requires integration with Better Auth's account update mechanism.

    const result = await completePasswordRecovery(normalizedEmail, token, password);

    if (!result.success) {
      logAuthAudit({
        timestamp: new Date(),
        type: 'PASSWORD_RESET',
        email: normalizedEmail,
        ip,
        userAgent,
        status: 'failed',
        reason: result.error,
        userId: result.userId,
      });

      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    logAuthAudit({
      timestamp: new Date(),
      type: 'PASSWORD_RESET',
      email: normalizedEmail,
      ip,
      userAgent,
      status: 'success',
      userId: result.userId,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Password has been reset successfully. You can now sign in with your new password.',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Password recovery reset error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
