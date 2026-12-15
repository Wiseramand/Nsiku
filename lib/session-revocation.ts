/**
 * Session revocation and invalidation service.
 * Provides methods to revoke user sessions, detect compromised accounts, and enforce re-authentication.
 */

import { pool } from '@/lib/db';

interface SessionRevocationRecord {
  userId: string;
  revokedAt: Date;
  reason: string;
  ipAddress?: string;
  revokedByAdmin?: boolean;
}

/**
 * Revoke all active sessions for a user.
 * Used when user changes password, security incident detected, or user requests logout from all devices.
 */
export async function revokeUserSessions(
  userId: string,
  reason: string = 'User requested revocation',
  ipAddress?: string
): Promise<{ success: boolean; sessionsRevoked: number; error?: string }> {
  try {
    // Delete all active sessions for this user
    const result = await pool.query(
      `DELETE FROM "session"
       WHERE userId = $1`,
      [userId]
    );

    // Log revocation event
    console.log(`Revoked ${result.rowCount} sessions for user ${userId}: ${reason}`);

    return {
      success: true,
      sessionsRevoked: result.rowCount || 0,
    };
  } catch (error) {
    console.error('Session revocation error:', error);
    return {
      success: false,
      sessionsRevoked: 0,
      error: 'Failed to revoke sessions',
    };
  }
}

/**
 * Revoke specific session by token.
 * Used for logout functionality.
 */
export async function revokeSession(sessionToken: string): Promise<{ success: boolean; error?: string }> {
  try {
    const result = await pool.query(
      `DELETE FROM "session"
       WHERE token = $1`,
      [sessionToken]
    );

    if (result.rowCount === 0) {
      return { success: false, error: 'Session not found' };
    }

    console.log('Session revoked successfully');
    return { success: true };
  } catch (error) {
    console.error('Session revocation error:', error);
    return { success: false, error: 'Failed to revoke session' };
  }
}

/**
 * Revoke all sessions except the current one.
 * Used for "logout from all other devices" functionality.
 */
export async function revokeOtherSessions(
  userId: string,
  currentSessionToken: string
): Promise<{ success: boolean; sessionsRevoked: number; error?: string }> {
  try {
    const result = await pool.query(
      `DELETE FROM "session"
       WHERE userId = $1
       AND token != $2`,
      [userId, currentSessionToken]
    );

    console.log(`Revoked ${result.rowCount} other sessions for user ${userId}`);

    return {
      success: true,
      sessionsRevoked: result.rowCount || 0,
    };
  } catch (error) {
    console.error('Session revocation error:', error);
    return {
      success: false,
      sessionsRevoked: 0,
      error: 'Failed to revoke sessions',
    };
  }
}

/**
 * Check if a session is still valid and not revoked.
 * Additional check beyond Better Auth's built-in validation.
 */
export async function isSessionValid(sessionToken: string): Promise<boolean> {
  try {
    const result = await pool.query(
      `SELECT id FROM "session"
       WHERE token = $1
       AND expiresAt > NOW()`,
      [sessionToken]
    );

    return (result.rowCount ?? 0) > 0;
  } catch (error) {
    console.error('Session validation error:', error);
    return false;
  }
}

/**
 * Get active sessions for a user (for audit/device management).
 */
export async function getUserSessions(
  userId: string
): Promise<
  Array<{
    id: string;
    token: string;
    createdAt: Date;
    expiresAt: Date;
    userAgent?: string;
  }>
> {
  try {
    const result = await pool.query(
      `SELECT id, token, createdAt, expiresAt
       FROM "session"
       WHERE userId = $1
       AND expiresAt > NOW()
       ORDER BY createdAt DESC`,
      [userId]
    );

    return result.rows;
  } catch (error) {
    console.error('Get user sessions error:', error);
    return [];
  }
}

/**
 * Detect suspicious session activity.
 * Check for sessions from unusual locations/IPs.
 * Note: Requires tracking IP/location data with sessions.
 */
export async function detectSuspiciousActivity(
  userId: string,
  currentIp: string
): Promise<{ suspicious: boolean; reason?: string }> {
  try {
    // For now, this is a placeholder for future enhancement.
    // In production, track last N login IPs and detect geographic anomalies.

    const sessions = await getUserSessions(userId);

    if (sessions.length > 10) {
      return {
        suspicious: true,
        reason: 'Unusually high number of active sessions',
      };
    }

    return { suspicious: false };
  } catch (error) {
    console.error('Suspicious activity detection error:', error);
    return { suspicious: false };
  }
}

/**
 * Clean up expired sessions (run as periodic cron job).
 * Better Auth may handle this, but explicit cleanup ensures consistency.
 */
export async function cleanupExpiredSessions(): Promise<{ deleted: number; error?: string }> {
  try {
    const result = await pool.query(
      `DELETE FROM "session"
       WHERE expiresAt < NOW()`
    );

    console.log(`Cleaned up ${result.rowCount} expired sessions`);
    return { deleted: result.rowCount || 0 };
  } catch (error) {
    console.error('Session cleanup error:', error);
    return { deleted: 0, error: 'Failed to cleanup expired sessions' };
  }
}

/**
 * Enforce logout from all devices if account security is compromised.
 * Also notifies user (in production).
 */
export async function emergencyLogoutAllDevices(
  userId: string,
  reason: string = 'Security incident detected'
): Promise<{ success: boolean; sessionsRevoked: number; error?: string }> {
  try {
    // Revoke all sessions
    const revocation = await revokeUserSessions(userId, reason);

    if (revocation.success) {
      // In production: Send security alert email
      console.log(`Emergency logout executed for user ${userId}: ${reason}`);
    }

    return revocation;
  } catch (error) {
    console.error('Emergency logout error:', error);
    return {
      success: false,
      sessionsRevoked: 0,
      error: 'Failed to execute emergency logout',
    };
  }
}
