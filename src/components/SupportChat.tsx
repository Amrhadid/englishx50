import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CHAT_TITLE,
  fetchMyMessages,
  markMyThreadRead,
  sendStudentMessage,
  type ChatMessage,
} from '../lib/chat'
import { UI } from '../lib/theme'

/**
 * الدعم العلمي — the support chat on the course page.
 *
 * Shown only to a paid subscriber with an active subscription (the caller
 * decides that; the database enforces it again on insert). It is a floating
 * button that opens a panel: the student writes, the admin answers from the
 * admin panel, and both sides see the same thread.
 */

const POLL_OPEN_MS = 10_000
const POLL_CLOSED_MS = 45_000

function timeLabel(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('ar-EG', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function SupportChat({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    try {
      const rows = await fetchMyMessages(userId)
      setMessages(rows)
      return rows
    } catch {
      // A failed poll keeps the last good list on screen.
      return null
    }
  }, [userId])

  // Poll so the admin's reply appears without the student reloading the page.
  useEffect(() => {
    let active = true
    load()
    const id = window.setInterval(() => {
      if (active) load()
    }, open ? POLL_OPEN_MS : POLL_CLOSED_MS)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [load, open])

  // Opening the panel counts as reading the admin's replies.
  useEffect(() => {
    if (!open) return
    markMyThreadRead()
      .then(() => load())
      .catch(() => {
        /* read receipt is cosmetic; ignore */
      })
  }, [open, load])

  // Keep the newest message in view.
  useEffect(() => {
    if (!open) return
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [open, messages.length])

  const unread = messages.filter(
    (m) => m.sender === 'admin' && !m.read_by_student_at,
  ).length

  const send = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    setError(null)
    try {
      const row = await sendStudentMessage(userId, text)
      setDraft('')
      setMessages((prev) => [...prev, row])
    } catch {
      setError('تعذّر إرسال الرسالة. حاول مرة أخرى.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div dir="rtl" className="fixed bottom-4 left-4 z-40 flex flex-col items-start gap-3 print:hidden">
      {open && (
        <div
          className="flex w-[min(370px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_18px_50px_rgba(20,23,31,0.18)]"
          style={{ border: `1px solid ${UI.line}` }}
        >
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ borderBottom: `1px solid ${UI.line}` }}
          >
            <div className="flex items-center gap-2">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-[15px]"
                style={{ backgroundColor: UI.pinkSoft }}
                aria-hidden="true"
              >
                💬
              </span>
              <span className="text-[15px] font-bold" style={{ color: UI.ink }}>
                {CHAT_TITLE}
              </span>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="إغلاق"
              className="rounded-full px-2 py-1 text-lg leading-none"
              style={{ color: UI.muted }}
            >
              ×
            </button>
          </div>

          <div
            ref={listRef}
            className="flex max-h-[46vh] min-h-[180px] flex-col gap-2 overflow-y-auto px-4 py-3"
            style={{ backgroundColor: UI.sand }}
          >
            {messages.length === 0 && (
              <p className="m-auto text-center text-[13px]" style={{ color: UI.muted }}>
                لا توجد رسائل بعد.
              </p>
            )}
            {messages.map((m) => {
              const mine = m.sender === 'student'
              return (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-[14px] leading-relaxed ${
                    mine ? 'self-start' : 'self-end'
                  }`}
                  style={
                    mine
                      ? { backgroundColor: UI.pinkSoft, color: UI.ink }
                      : { backgroundColor: '#FFFFFF', color: UI.ink, border: `1px solid ${UI.line}` }
                  }
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className="mt-1 text-[10px]" style={{ color: UI.muted }}>
                    {mine ? 'أنت' : CHAT_TITLE} · {timeLabel(m.created_at)}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="px-3 py-3" style={{ borderTop: `1px solid ${UI.line}` }}>
            {error && (
              <p className="mb-2 text-[12px]" style={{ color: '#B11D54' }}>
                {error}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
                rows={2}
                maxLength={2000}
                placeholder="اكتب رسالتك…"
                className="min-h-[44px] flex-1 resize-none rounded-2xl px-3 py-2 text-[14px] outline-none"
                style={{ border: `1px solid ${UI.line}`, color: UI.ink }}
              />
              <button
                onClick={send}
                disabled={sending || !draft.trim()}
                className="rounded-2xl px-4 py-3 text-[14px] font-bold disabled:opacity-50"
                style={{ backgroundColor: UI.pink, color: UI.ink }}
              >
                {sending ? '…' : 'إرسال'}
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex items-center gap-2 rounded-full px-5 py-3 text-[15px] font-bold shadow-[0_10px_24px_rgba(20,23,31,0.16)] transition hover:brightness-95"
        style={{ backgroundColor: UI.pink, color: UI.ink }}
      >
        <span aria-hidden="true">💬</span>
        {CHAT_TITLE}
        {unread > 0 && !open && (
          <span
            className="absolute -top-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12px] font-extrabold text-white"
            style={{ backgroundColor: UI.pinkInk }}
          >
            {unread}
          </span>
        )}
      </button>
    </div>
  )
}
