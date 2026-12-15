import { vi } from 'vitest'

// Mock @/lib/db para evitar necessidade de DATABASE_URL nos testes
vi.mock('@/lib/db', () => ({
  pool: {
    query: vi.fn(() => Promise.resolve({ rows: [], rowCount: 0 })),
    end: vi.fn(() => Promise.resolve()),
  },
  db: {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          orderBy: vi.fn(() => Promise.resolve([])),
          limit: vi.fn(() => Promise.resolve([])),
        })),
      })),
    })),
    execute: vi.fn(() => Promise.resolve({ rows: [] })),
    insert: vi.fn(() => ({
      values: vi.fn(() => ({
        onConflictDoUpdate: vi.fn(() => Promise.resolve()),
      })),
    })),
  },
}))

// Mock next/headers para testes fora do contexto Next.js
vi.mock('next/headers', () => ({
  headers: vi.fn(() => new Headers()),
  cookies: vi.fn(() => ({
    get: vi.fn(() => undefined),
    has: vi.fn(() => false),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}))
