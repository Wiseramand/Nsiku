/**
 * Password recovery request endpoint.
 * User submits email to request a recovery token (sent via email in production).
 */

import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import {
  getClientIp,
  checkPasswordRecoveryRateLimit,
  logAuthAudit,
} from '@/lib/auth-middleware';
import { requestPasswordRecovery } from '@/lib/password-recovery';

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const headersList = await headers();
    const userAgent = headersList.get('user-agent') || 'unknown';

    const body = await request.json();
    const email = body.email?.toLowerCase().trim();

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Valid email address is required' },
        { status: 400 }
      );
    }

    // Apply rate limiting
    const rateLimitCheck = await checkPasswordRecoveryRateLimit(ip, email);
    if (!rateLimitCheck.allowed) {
      logAuthAudit({
        timestamp: new Date(),
        type: 'PASSWORD_RECOVERY_REQUEST',
        email,
        ip,
        userAgent,
        status: 'failed',
        reason: 'Rate limit exceeded',
      });

      return NextResponse.json(
        {
          error: 'Too many password recovery requests. Please try again later.',
          retryAfter: Math.ceil((rateLimitCheck.retryAfterMs || 0) / 1000),
        },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil((rateLimitCheck.retryAfterMs || 0) / 1000).toString(),
          },
        }
      );
    }

    // Request recovery token
    const result = await requestPasswordRecovery(email, ip);

    logAuthAudit({
      timestamp: new Date(),
      type: 'PASSWORD_RECOVERY_REQUEST',
      email,
      ip,
      userAgent,
      status: result.success ? 'success' : 'failed',
      reason: result.error,
    });

    // Always return success for security (don't enumerate emails)
    return NextResponse.json(
      {
        success: true,
        message: 'If this email exists in our system, you will receive a password recovery link.',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Password recovery request error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
