/**
 * Session revocation endpoint.
 * Allows users to logout from all devices or revoke specific sessions.
 */

import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { revokeUserSessions, revokeOtherSessions, getUserSessions } from '@/lib/session-revocation';

/**
 * GET: List active sessions for the current user.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const sessions = await getUserSessions(session.user.id);

    return NextResponse.json(
      {
        sessions: sessions.map((s) => ({
          id: s.id,
          createdAt: s.createdAt,
          expiresAt: s.expiresAt,
          // Don't expose full token for security
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Get sessions error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST: Revoke sessions.
 * Query params:
 * - action: 'all' (revoke all sessions), 'others' (revoke all except current), 'specific' (revoke by id)
 * - sessionId: (required for 'specific' action)
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user?.id || !session?.session?.token) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { action, sessionId } = await request.json();

    if (!action) {
      return NextResponse.json(
        { error: 'Action is required' },
        { status: 400 }
      );
    }

    let result;

    if (action === 'all') {
      // Revoke all sessions (user will be logged out everywhere)
      result = await revokeUserSessions(
        session.user.id,
        'User requested logout from all devices'
      );
    } else if (action === 'others') {
      // Revoke all sessions except current
      result = await revokeOtherSessions(
        session.user.id,
        session.session.token
      );
    } else {
      return NextResponse.json(
        { error: 'Invalid action' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: result.success,
        message: result.success
          ? `${result.sessionsRevoked} session(s) revoked`
          : result.error,
      },
      { status: result.success ? 200 : 500 }
    );
  } catch (error) {
    console.error('Session revocation error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
