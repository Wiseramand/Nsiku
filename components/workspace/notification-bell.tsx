'use client'

import { useEffect, useState, useRef } from 'react'
import { Bell, X, Check } from 'lucide-react'
import Link from 'next/link'

type Notification = {
  id: string
  title: string
  body: string
  notificationType: string
  taskId: string | null
  createdAt: Date
}

type NotificationBellProps = {
  tenantId: string
  userId: string
  userName: string
}

export function NotificationBell({ tenantId, userId, userName }: NotificationBellProps) {
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Buscar notificações
  async function fetchNotifications() {
    try {
      const response = await fetch(`/api/workspace/notifications?tenantId=${tenantId}&userId=${userId}`)
      if (response.ok) {
        const data = await response.json()
        setUnreadCount(data.unreadCount ?? 0)
        setNotifications(data.notifications ?? [])
      }
    } catch (error) {
      console.error('Erro ao buscar notificações:', error)
    }
  }

  // Marcar notificação como lida
  async function markAsRead(notificationId: string) {
    try {
      await fetch(`/api/workspace/notifications/${notificationId}`, { method: 'POST' })
      setNotifications(prev => prev.filter(n => n.id !== notificationId))
      setUnreadCount(prev => Math.max(0, prev - 1))
    } catch (error) {
      console.error('Erro ao marcar notificação como lida:', error)
    }
  }

  // Marcar todas como lidas
  async function markAllAsRead() {
    try {
      await fetch(`/api/workspace/notifications/mark-all-as-read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, userId }),
      })
      setUnreadCount(0)
      setNotifications([])
    } catch (error) {
      console.error('Erro ao marcar todas como lidas:', error)
    }
  }

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // Poll de notificações a cada 5 segundos
  useEffect(() => {
    fetchNotifications()

    pollIntervalRef.current = setInterval(fetchNotifications, 5000)
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    }
  }, [tenantId, userId])

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      <button
        onClick={() => {
          setIsOpen(!isOpen)
          if (!isOpen) fetchNotifications()
        }}
        style={{
          position: 'relative',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: '4px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        aria-label="Notificações"
        title={unreadCount > 0 ? `${unreadCount} ${unreadCount === 1 ? 'notificação não lida' : 'notificações não lidas'}` : 'Notificações'}
      >
        <Bell
          size={20}
          style={{
            color: unreadCount > 0 ? '#c8384a' : '#8a867c',
            transition: 'color 0.2s',
          }}
        />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              background: '#c8384a',
              color: 'white',
              borderRadius: '50%',
              width: '18px',
              height: '18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              fontWeight: 'bold',
              minWidth: '18px',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown de notificações */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            marginTop: '8px',
            background: 'white',
            border: '1px solid #e9e5dc',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            minWidth: '320px',
            maxWidth: '380px',
            maxHeight: '400px',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1000,
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid #f0ece3',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <strong style={{ fontSize: '12px', fontWeight: 600 }}>Notificações</strong>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '10px',
                  color: '#8a867c',
                  textDecoration: 'underline',
                }}
              >
                Marcar todas como lidas
              </button>
            )}
          </div>

          {/* Lista de notificações */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {notifications.length === 0 ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: '#85837d' }}>
                <p style={{ fontSize: '12px', margin: 0 }}>Sem notificações não lidas</p>
              </div>
            ) : (
              notifications.map(notification => (
                <div
                  key={notification.id}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #f0ece3',
                    background: '#fffefa',
                    display: 'flex',
                    gap: '12px',
                    alignItems: 'flex-start',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: '12px', display: 'block', marginBottom: '2px' }}>
                      {notification.title}
                    </strong>
                    <p style={{ fontSize: '11px', color: '#7e7b73', margin: 0, marginBottom: '4px' }}>
                      {notification.body}
                    </p>
                    <small style={{ fontSize: '9px', color: '#a09d94' }}>
                      {new Intl.DateTimeFormat('pt-AO', {
                        timeStyle: 'short',
                        dateStyle: 'short',
                      }).format(new Date(notification.createdAt))}
                    </small>
                  </div>
                  <button
                    onClick={() => markAsRead(notification.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#8a867c',
                    }}
                    title="Marcar como lida"
                  >
                    <Check size={16} />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: '1px solid #f0ece3' }}>
              <Link
                href="/workspace/notifications"
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#987944',
                  textDecoration: 'none',
                  textAlign: 'center',
                }}
              >
                Ver todas as notificações →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
