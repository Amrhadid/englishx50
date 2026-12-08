import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CHAT_TITLE,
  fetchThread,
  fetchThreads,
  markThreadRead,
  sendAdminMessage,
  type ChatMessage,
  type ChatThread,
} from '../lib/chat'
import { toArabicDigits } from '../lib/theme'

/**
 * الدعم العلمي — the admin side of the support chat.
 *
 * Left: every student who has written, newest first, with an unread count.
 * Right: the selected thread and a reply box. Replies are written as the admin
 * and appear in the student's chat on the course page.
 */

const THREAD_POLL_MS = 30_000
const OPEN_POLL_MS = 10_000

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleString('ar-EG', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function AdminChat() {
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [selected, setSelected] = useState<ChatThread | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  const loadThreads = useCallback(async () => {
    try {
      const rows = await fetchThreads()
      setThreads(rows)
      return rows
    } catch {
      return null
    }
  }, [])

  const loadThread = useCallback(async (userId: string) => {
    try {
      const rows = await fetchThread(userId)
      setMessages(rows)
      return rows
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    loadThreads()
    const id = window.setInterval(loadThreads, THREAD_POLL_MS)
    return () => window.clearInterval(id)
  }, [loadThreads])

  // Keep the open thread fresh, and mark the student's messages read.
  useEffect(() => {
    if (!selected) return
    let active = true
    const tick = async () => {
      if (!active) return
      const rows = await loadThread(selected.user_id)
      if (active && rows) {
        await markThreadRead(selected.user_id).catch(() => {})
        loadThreads()
      }
    }
    tick()
    const id = window.setInterval(tick, OPEN_POLL_MS)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [selected, loadThread, loadThreads])

  useEffect(() => {
    if (!selected) return
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [selected, messages.length])

  const send = async () => {
    const text = draft.trim()
    if (!text || sending || !selected) return
    setSending(true)
    setError(null)
    try {
      const row = await sendAdminMessage(selected.user_id, text)
      setDraft('')
      setMessages((prev) => [...prev, row])
      loadThreads()
    } catch {
      setError('تعذّر إرسال الرسالة. حاول مرة أخرى.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div dir="rtl">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-extrabold" style={{ color: '#14171F' }}>
          {CHAT_TITLE}
        </h2>
        {selected && (
          <button
            onClick={() => {
              setSelected(null)
              setMessages([])
              setDraft('')
              loadThreads()
            }}
            className="rounded-full bg-[#f4f3f7] px-4 py-2 text-sm font-bold text-[#5b5670]"
          >
            كل المحادثات
          </button>
        )}
      </div>

      {!selected && (
        <div className="flex flex-col gap-2">
          {threads.length === 0 && (
            <p className="rounded-2xl border border-[#f0ecf8] p-6 text-center text-sm text-[#5b5670]">
              لا توجد محادثات بعد.
            </p>
          )}
          {threads.map((t) => (
            <button
              key={t.user_id}
              onClick={() => setSelected(t)}
              className="flex items-start justify-between gap-3 rounded-2xl border border-[#f0ecf8] bg-white p-4 text-right transition hover:bg-[#faf9fd]"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#14171F]">
                  {t.name || t.phone || t.user_id.slice(0, 8)}
                </p>
                <p className="mt-1 truncate text-[13px] text-[#5b5670]">
                  {t.last_sender === 'admin' ? 'أنت: ' : ''}
                  {t.last_body}
                </p>
                <p className="mt-1 text-[11px] text-[#8b8a97]">
                  {timeLabel(t.last_at)} · متبقي {toArabicDigits(Math.max(t.days_left, 0))} يوم
                </p>
              </div>
              {t.unread > 0 && (
                <span className="mt-1 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#D6006E] px-1 text-[12px] font-extrabold text-white">
                  {toArabicDigits(t.unread)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="rounded-2xl border border-[#f0ecf8] bg-white">
          <div className="border-b border-[#f0ecf8] px-4 py-3">
            <p className="text-sm font-extrabold text-[#14171F]">
              {selected.name || selected.phone || selected.user_id.slice(0, 8)}
            </p>
            {selected.phone && <p className="text-[12px] text-[#5b5670]" dir="ltr">{selected.phone}</p>}
          </div>

          <div
            ref={listRef}
            className="flex max-h-[52vh] min-h-[220px] flex-col gap-2 overflow-y-auto bg-[#F7F4F0] px-4 py-3"
          >
            {messages.length === 0 && (
              <p className="m-auto text-center text-[13px] text-[#5b5670]">لا توجد رسائل بعد.</p>
            )}
            {messages.map((m) => {
              const mine = m.sender === 'admin'
              return (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-[14px] leading-relaxed ${
                    mine ? 'self-start bg-[#FFE7F1]' : 'self-end border border-[#E7E3DE] bg-white'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words text-[#14171F]">{m.body}</p>
                  <p className="mt-1 text-[10px] text-[#8b8a97]">
                    {mine ? 'أنت' : 'الطالب'} · {timeLabel(m.created_at)}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="border-t border-[#f0ecf8] px-3 py-3">
            {error && <p className="mb-2 text-[12px] text-[#B11D54]">{error}</p>}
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
                placeholder="اكتب ردك…"
                className="min-h-[44px] flex-1 resize-none rounded-2xl border border-[#E7E3DE] px-3 py-2 text-[14px] text-[#14171F] outline-none"
              />
              <button
                onClick={send}
                disabled={sending || !draft.trim()}
                className="rounded-2xl bg-[#534AB7] px-4 py-3 text-[14px] font-bold text-white disabled:opacity-50"
              >
                {sending ? '…' : 'إرسال'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
