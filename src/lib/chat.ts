// الدعم العلمي — the support chat between a paid subscriber and the admin.
//
// One table, x50_chat_messages (see supabase/chat.sql). Students read and write
// only their own rows; the admin reads every thread. Whether a student may post
// is decided by the database (RLS + x50_has_active_subscription), so a lapsed
// subscription can't send even if the UI were bypassed.

import { supabase } from './supabase'

/** The chat's title, used on the course page and in the admin panel. */
export const CHAT_TITLE = 'الدعم العلمي'

const TABLE = 'x50_chat_messages'

export interface ChatMessage {
  id: string
  user_id: string
  sender: 'student' | 'admin'
  body: string
  created_at: string
  read_by_student_at: string | null
  read_by_admin_at: string | null
}

export interface ChatThread {
  user_id: string
  name: string | null
  phone: string | null
  last_body: string
  last_at: string
  last_sender: 'student' | 'admin'
  unread: number
  days_left: number
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

/**
 * One account's own thread, oldest message first.
 *
 * The filter is explicit, not left to RLS: the admin account is allowed to
 * read every thread, so an unfiltered select would pour every student's
 * messages into whichever panel asked for them.
 */
export async function fetchMyMessages(userId: string): Promise<ChatMessage[]> {
  const { data, error } = await client()
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data as ChatMessage[]) ?? []
}

/** Post a message as the signed-in student. */
export async function sendStudentMessage(userId: string, body: string): Promise<ChatMessage> {
  const text = body.trim()
  if (!text) throw new Error('Empty message')
  const { data, error } = await client()
    .from(TABLE)
    .insert({ user_id: userId, sender: 'student', body: text })
    .select('*')
    .single()
  if (error) throw error
  return data as ChatMessage
}

/** Mark the admin's replies in my thread as read (no-op when already read). */
export async function markMyThreadRead(): Promise<void> {
  const { error } = await client().rpc('x50_chat_mark_read')
  if (error) throw error
}

// --- Admin side -----------------------------------------------------------

/** Every conversation, newest activity first, with names and unread counts. */
export async function fetchThreads(): Promise<ChatThread[]> {
  const { data, error } = await client().rpc('x50_chat_threads')
  if (error) throw error
  return (data as ChatThread[]) ?? []
}

/** One student's full thread, oldest message first. */
export async function fetchThread(userId: string): Promise<ChatMessage[]> {
  const { data, error } = await client()
    .from(TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data as ChatMessage[]) ?? []
}

/** Reply to a student as the admin. */
export async function sendAdminMessage(userId: string, body: string): Promise<ChatMessage> {
  const text = body.trim()
  if (!text) throw new Error('Empty message')
  const { data, error } = await client()
    .from(TABLE)
    .insert({ user_id: userId, sender: 'admin', body: text })
    .select('*')
    .single()
  if (error) throw error
  return data as ChatMessage
}

/** Mark one student's messages as read by the admin. */
export async function markThreadRead(userId: string): Promise<void> {
  const { error } = await client().rpc('x50_chat_admin_mark_read', { p_user: userId })
  if (error) throw error
}

/** How many messages are waiting for the admin across every thread. */
export async function fetchAdminUnreadCount(): Promise<number> {
  const threads = await fetchThreads()
  return threads.reduce((n, t) => n + (t.unread ?? 0), 0)
}
