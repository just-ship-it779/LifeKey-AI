// ============================================================
// Chat Service — conversations + messages
// ============================================================
import { dbSelect, dbInsert, dbSelectOne, type SupaRow } from './db';
import type { ChatMessage, SourceReference } from '../types';

export function rowToMessage(row: SupaRow): ChatMessage {
  return {
    id:        row.id,
    role:      row.role as 'user' | 'assistant',
    content:   row.content,
    timestamp: row.created_at,
    sources:   (row.sources as SourceReference[]) ?? [],
  };
}

export async function getOrCreateConversation(userId: string): Promise<string | null> {
  const { data: existing } = await dbSelectOne('chat_conversations', q =>
    q.select('id').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).single()
  );
  if (existing?.id) return existing.id as string;

  const { data: created, error } = await dbInsert('chat_conversations', {
    user_id: userId,
    title: 'LifeKey AI Assistant',
  });
  if (error) return null;
  return created?.id as string ?? null;
}

export async function fetchMessages(conversationId: string): Promise<{ data: ChatMessage[]; error: string | null }> {
  const { data, error } = await dbSelect('chat_messages', q =>
    q.select('*').eq('conversation_id', conversationId).order('created_at', { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: data.map(rowToMessage), error: null };
}

export async function insertMessage(
  userId: string,
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  sources: SourceReference[] = []
): Promise<{ data: ChatMessage | null; error: string | null }> {
  const { data: row, error } = await dbInsert('chat_messages', {
    user_id:         userId,
    conversation_id: conversationId,
    role,
    content,
    sources,
  });
  if (error) return { data: null, error };
  return { data: row ? rowToMessage(row) : null, error: null };
}
