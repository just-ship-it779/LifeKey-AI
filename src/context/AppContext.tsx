import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type {
  UserProfile,
  MedicalDocument,
  TimelineEntry,
  ChatMessage,
  AgentActivity,
  SourceReference,
  DocumentType,
  ExtractedValue,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { fetchProfile, updateProfile as dbUpdateProfile } from '../lib/profileService';
import { fetchDocuments, uploadDocument as dbUploadDocument, updateDocument as dbUpdateDocument } from '../lib/documentService';
import { fetchTimeline } from '../lib/timelineService';
import { getOrCreateConversation, fetchMessages, insertMessage } from '../lib/chatService';
import {
  processDocument as apiProcessDocument,
  approveDocument as apiApproveDocument,
  checkHealth,
  fetchAgentActivity,
  setApiConfigured,
  mapExtractedValue,
  type ProcessDocumentResponse,
  type AgentApprovePayload,
} from '../lib/apiService';

// Demo data fallback (used when Supabase is not configured)
import { demoProfile, demoDocs, demoTimeline, demoInitialChat, demoAgentActivity } from '../data/demoData';
import { generateId } from '../utils/helpers';

// ─── Context shape ────────────────────────────────────────────────────────────
interface AppState {
  // Auth
  isAuthenticated: boolean;
  authLoading: boolean;          // true while Supabase session is being resolved
  supabaseUser: User | null;

  // Data
  profile: UserProfile;
  documents: MedicalDocument[];
  timeline: TimelineEntry[];
  chatMessages: ChatMessage[];
  agentActivity: AgentActivity[];

  // Data loading flags
  profileLoading: boolean;
  documentsLoading: boolean;
  timelineLoading: boolean;
  chatLoading: boolean;

  // Error state per domain
  profileError: string | null;
  documentsError: string | null;

  // UI
  sidebarCollapsed: boolean;

  // Feature flags
  isSupabaseConfigured: boolean;
  isApiConfigured: boolean;       // FastAPI backend reachable + Gemini configured
  apiHealthChecked: boolean;      // true once the health probe has completed (success or fail)
  apiHealth: { gemini_configured: boolean; supabase_configured: boolean; langgraph_configured?: boolean } | null;
}

interface AppContextValue extends AppState {
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  signup: (name: string, email: string, password: string) => Promise<{ error: string | null }>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  /**
   * Full AI processing pipeline.
   * Calls FastAPI /api/process, returns the extraction for user review.
   * Does NOT persist to DB — call addDocument after user approval.
   */
  processDocument: (
    file: File,
    documentTypeHint?: DocumentType,
    onProgress?: (step: string, pct: number) => void,
  ) => Promise<{ data: ProcessDocumentResponse | null; error: string | null }>;
  /**
   * Persist an approved document (after the user reviews the extraction).
   * When the API is configured this:
   *   1. Updates the medical_documents row in Supabase to 'verified'.
   *   2. Adds the doc to local state.
   * When not configured it creates a local stub.
   */
  addDocument: (params: {
    file: File;
    documentType: MedicalDocument['documentType'];
    documentDate: string;
    hospital?: string;
    doctor?: string;
    summary?: string;
    summaryBulletPoints?: string[];
    extractedValues?: ExtractedValue[];
    // Raw backend values (needed to send back for the save node)
    rawExtractedValues?: import('../lib/apiService').BackendExtractedValue[];
    tags?: string[];
    // Activity log from the agent workflow run
    activityLog?: import('../types').AgentActivity[];
    // If set, the row was already created by /api/agent/process — just approve it
    existingDocumentId?: string;
    storagePath?: string;
  }) => Promise<{ data: MedicalDocument | null; error: string | null }>;
  updateDocument: (id: string, updates: Partial<MedicalDocument>) => Promise<void>;
  addChatMessage: (msg: ChatMessage) => void;
  persistChatMessage: (role: 'user' | 'assistant', content: string, sources?: SourceReference[]) => Promise<ChatMessage | null>;
  setSidebarCollapsed: (val: boolean) => void;
  refreshDocuments: () => Promise<void>;
  refreshTimeline: () => Promise<void>;
  conversationId: string | null;
}

const AppContext = createContext<AppContextValue | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────
export function AppProvider({ children }: { children: ReactNode }) {
  // ── Auth state ──
  const [authLoading, setAuthLoading]       = useState(true);
  const [supabaseUser, setSupabaseUser]     = useState<User | null>(null);
  const [session, setSession]               = useState<Session | null>(null);

  // ── Data state ──
  const [profile, setProfile]               = useState<UserProfile>(demoProfile);
  const [documents, setDocuments]           = useState<MedicalDocument[]>(demoDocs);
  const [timeline, setTimeline]             = useState<TimelineEntry[]>(demoTimeline);
  const [chatMessages, setChatMessages]     = useState<ChatMessage[]>(demoInitialChat);
  const [agentActivity, setAgentActivity]   = useState<AgentActivity[]>(demoAgentActivity);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // ── Loading ──
  const [profileLoading, setProfileLoading]     = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [timelineLoading, setTimelineLoading]   = useState(false);
  const [chatLoading, setChatLoading]           = useState(false);

  // ── Errors ──
  const [profileError, setProfileError]     = useState<string | null>(null);
  const [documentsError, setDocumentsError] = useState<string | null>(null);

  // ── UI ──
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // ── API / AI feature flags ──
  const [_isApiConfigured, setIsApiConfigured] = useState(false);
  const [_apiHealthChecked, setApiHealthChecked] = useState(false); // true once probe completes
  const [apiHealth, setApiHealth] = useState<{ gemini_configured: boolean; supabase_configured: boolean } | null>(null);

  // ── Agent activity refresh ref to avoid duplicate calls ──
  const activityFetchedRef = React.useRef(false);

  // isAuthenticated is true when:
  // - a real Supabase user is signed in, OR
  // - the demo account is active (session.user.id === 'demo')
  const isAuthenticated = !!supabaseUser || (!!session && (session as unknown as { user: { id: string } }).user?.id === 'demo');

  // ─── Probe API health once on mount ─────────────────────────────────────────
  useEffect(() => {
    checkHealth().then(h => {
      if (h) {
        setApiHealth({
          gemini_configured: h.gemini_configured,
          supabase_configured: h.supabase_configured,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...(h.langgraph_configured !== undefined ? { langgraph_configured: h.langgraph_configured } : {}),
        } as { gemini_configured: boolean; supabase_configured: boolean; langgraph_configured?: boolean });
        const apiOk = h.status === 'ok';
        setIsApiConfigured(apiOk);
        setApiHealthChecked(true);
        setApiConfigured(apiOk); // sync the module-level flag used by SettingsPage + RecordsPage

        // Refresh agent activity from the real API once if backend is reachable
        if (apiOk && !activityFetchedRef.current) {
          activityFetchedRef.current = true;
          fetchAgentActivity(20).then(logs => {
            if (logs.length > 0) setAgentActivity(logs);
          });
        }
      }
    });
  }, []);

  // ─── Bootstrap Supabase auth session ────────────────────────────────────────
  useEffect(() => {
    if (!isSupabaseConfigured) {
      // No Supabase — stay in demo-only mode; don't lock the UI
      setAuthLoading(false);
      return;
    }

    // Get the current session synchronously if available
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSupabaseUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    // Listen for future auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setSupabaseUser(newSession?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // ─── Load user data when session is established ──────────────────────────────
  useEffect(() => {
    if (!supabaseUser) return;
    loadUserData(supabaseUser.id);
  }, [supabaseUser]);

  async function loadUserData(userId: string) {
    // Clear demo data immediately so a real user never sees sample records
    setDocuments([]);
    setTimeline([]);
    setChatMessages([]);
    // Reset profile to a blank skeleton — prevents demo "Arjun Sharma" from
    // flashing before the real Supabase profile row loads
    setProfile(prev => ({
      ...prev,
      id: userId,
      name: '',
      email: '',
      avatarInitials: '',
      bloodGroup: undefined,
      dateOfBirth: undefined,
      phone: undefined,
      address: undefined,
      emergencyContact: undefined,
      allergies: [],
      medications: [],
      conditions: [],
    }));

    setProfileLoading(true);
    setDocumentsLoading(true);
    setTimelineLoading(true);
    setChatLoading(true);

    // Parallel fetch: profile + documents + timeline
    const [profileResult, docsResult, timelineResult] = await Promise.all([
      fetchProfile(userId),
      fetchDocuments(userId),
      fetchTimeline(userId),
    ]);

    if (profileResult) {
      setProfile(profileResult);
      setProfileError(null);
    } else {
      setProfileError('Could not load your profile.');
    }
    setProfileLoading(false);

    if (docsResult.error) {
      setDocumentsError(docsResult.error);
    } else {
      setDocuments(docsResult.data);
      setDocumentsError(null);
    }
    setDocumentsLoading(false);

    if (!timelineResult.error) {
      setTimeline(timelineResult.data);
    }
    setTimelineLoading(false);

    // Load or create conversation, then fetch messages
    const convId = await getOrCreateConversation(userId);
    setConversationId(convId);

    if (convId) {
      const msgResult = await fetchMessages(convId);
      if (!msgResult.error && msgResult.data.length > 0) {
        setChatMessages(msgResult.data);
      }
      // If no messages yet, keep the welcome message from demoInitialChat
    }
    setChatLoading(false);
  }

  // ─── Auth actions ────────────────────────────────────────────────────────────
  const login = useCallback(async (email: string, password: string): Promise<{ error: string | null }> => {
    // Demo account — always bypass Supabase regardless of configuration
    if (email === 'demo@lifekey.ai') {
      setSession({ user: { id: 'demo', email } } as unknown as Session);
      setProfile(demoProfile);
      setDocuments(demoDocs);
      setTimeline(demoTimeline);
      setChatMessages(demoInitialChat);
      return { error: null };
    }

    if (!isSupabaseConfigured) {
      // No Supabase — accept any non-empty credentials as demo
      if (email) {
        setSession({ user: { id: 'demo', email } } as unknown as Session);
        return { error: null };
      }
      return { error: 'Please enter your email.' };
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured) {
      if (name && email) {
        const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        setProfile(prev => ({ ...prev, name, email, avatarInitials: initials }));
        setSession({ user: { id: 'demo', email } } as unknown as Session);
        return { error: null };
      }
      return { error: 'Please fill in all fields.' };
    }

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });

    if (error) return { error: error.message };

    // Profile row is created by the DB trigger; we reload after sign-in
    return { error: null };
  }, []);

  const logout = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    // Reset all state back to demo defaults
    setSupabaseUser(null);
    setSession(null);
    setProfile(demoProfile);
    setDocuments(demoDocs);
    setTimeline(demoTimeline);
    setChatMessages(demoInitialChat);
    setConversationId(null);
  }, []);

  // ─── Profile actions ─────────────────────────────────────────────────────────
  const updateProfile = useCallback(async (updates: Partial<UserProfile>) => {
    // Optimistic UI update
    setProfile(prev => ({
      ...prev,
      ...updates,
      avatarInitials: updates.name
        ? updates.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
        : prev.avatarInitials,
    }));

    if (isSupabaseConfigured && supabaseUser) {
      const { error } = await dbUpdateProfile(supabaseUser.id, updates);
      if (error) setProfileError(error);
    }
  }, [supabaseUser]);

  // ─── Document actions ────────────────────────────────────────────────────────

  /** Call FastAPI /api/process — returns extraction for user review (no DB write). */
  const processDocument = useCallback(async (
    file: File,
    documentTypeHint?: DocumentType,
    onProgress?: (step: string, pct: number) => void,
  ): Promise<{ data: ProcessDocumentResponse | null; error: string | null }> => {
    return apiProcessDocument(file, documentTypeHint, onProgress);
  }, []);

  const addDocument = useCallback(async (params: {
    file: File;
    documentType: MedicalDocument['documentType'];
    documentDate: string;
    hospital?: string;
    doctor?: string;
    summary?: string;
    summaryBulletPoints?: string[];
    extractedValues?: ExtractedValue[];
    rawExtractedValues?: import('../lib/apiService').BackendExtractedValue[];
    tags?: string[];
    activityLog?: AgentActivity[];
    existingDocumentId?: string;
    storagePath?: string;
  }): Promise<{ data: MedicalDocument | null; error: string | null }> => {
    // If we already have an API-created document ID, just approve it and build local state
    if (params.existingDocumentId) {
      const fileExt = params.file.name.toLowerCase();
      const fileType: 'pdf' | 'jpg' | 'png' = fileExt.endsWith('.pdf') ? 'pdf'
        : fileExt.endsWith('.png') ? 'png' : 'jpg';
      const payload: AgentApprovePayload = {
        workflow_run_id: params.existingDocumentId,
        document_id: params.existingDocumentId,
        document_type: params.documentType,
        document_date: params.documentDate,
        hospital: params.hospital,
        doctor: params.doctor,
        file_name: params.file.name,
        file_type: fileType,
        summary: params.summary,
        summary_bullet_points: params.summaryBulletPoints ?? [],
        extracted_values: params.rawExtractedValues ?? [],
        tags: params.tags ?? [],
        storage_path: params.storagePath ?? null,
        activity_log: params.activityLog ?? [],
      };
      const { ok, error, activity_log: newLogs } = await apiApproveDocument(payload);
      if (newLogs && newLogs.length > 0) {
        setAgentActivity(prev => [...newLogs, ...prev]);
      }
      if (!ok) return { data: null, error: error ?? 'Approval failed' };

      const doc: MedicalDocument = {
        id: params.existingDocumentId,
        userId: supabaseUser?.id ?? 'demo',
        fileName: params.file.name,
        fileType: params.file.name.toLowerCase().endsWith('.pdf') ? 'pdf'
          : params.file.name.toLowerCase().endsWith('.png') ? 'png' : 'jpg',
        fileSize: params.file.size,
        documentType: params.documentType,
        documentDate: params.documentDate,
        uploadedAt: new Date().toISOString(),
        hospital: params.hospital,
        doctor: params.doctor,
        verificationStatus: 'verified',
        summary: params.summary,
        extractedValues: params.extractedValues ?? [],
        tags: params.tags ?? [],
        storagePath: params.storagePath,
      };
      setDocuments(prev => [doc, ...prev]);
      return { data: doc, error: null };
    }

    if (!isSupabaseConfigured || !supabaseUser) {
      // Demo mode — create a local stub
      const stub: MedicalDocument = {
        id: generateId(),
        userId: 'demo',
        fileName: params.file.name,
        fileType: params.file.name.toLowerCase().endsWith('.pdf') ? 'pdf'
          : params.file.name.toLowerCase().endsWith('.png') ? 'png' : 'jpg',
        fileSize: params.file.size,
        documentType: params.documentType,
        documentDate: params.documentDate,
        uploadedAt: new Date().toISOString(),
        hospital: params.hospital,
        doctor: params.doctor,
        verificationStatus: 'pending',
        summary: params.summary ?? 'AI backend not configured — connect Supabase + FastAPI to enable real extraction.',
        extractedValues: params.extractedValues ?? [],
        tags: params.tags ?? [],
        storagePath: params.storagePath,
        isDemo: true,
      };
      setDocuments(prev => [stub, ...prev]);
      return { data: stub, error: null };
    }

    const result = await dbUploadDocument({
      userId: supabaseUser.id,
      file: params.file,
      documentType: params.documentType,
      documentDate: params.documentDate,
      hospital: params.hospital,
      doctor: params.doctor,
    });

    if (result.data) {
      setDocuments(prev => [result.data!, ...prev]);
    }

    return result;
  }, [supabaseUser]);

  const updateDocument = useCallback(async (id: string, updates: Partial<MedicalDocument>) => {
    // Optimistic UI
    setDocuments(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d));

    if (isSupabaseConfigured) {
      await dbUpdateDocument(id, updates);
    }
  }, []);

  // ─── Chat actions ─────────────────────────────────────────────────────────────
  const addChatMessage = useCallback((msg: ChatMessage) => {
    setChatMessages(prev => [...prev, msg]);
  }, []);

  const persistChatMessage = useCallback(async (
    role: 'user' | 'assistant',
    content: string,
    sources: SourceReference[] = []
  ): Promise<ChatMessage | null> => {
    const tempId = generateId();
    const tempMsg: ChatMessage = {
      id: tempId,
      role,
      content,
      timestamp: new Date().toISOString(),
      sources,
    };
    setChatMessages(prev => [...prev, tempMsg]);

    if (isSupabaseConfigured && supabaseUser && conversationId) {
      const { data } = await insertMessage(supabaseUser.id, conversationId, role, content, sources);
      if (data) {
        // Replace the temp message with the persisted one (real ID + timestamp)
        setChatMessages(prev => prev.map(m => m.id === tempId ? data : m));
        return data;
      }
    }

    return tempMsg;
  }, [supabaseUser, conversationId]);

  // ─── Refresh helpers ─────────────────────────────────────────────────────────
  const refreshDocuments = useCallback(async () => {
    if (!isSupabaseConfigured || !supabaseUser) return;
    setDocumentsLoading(true);
    const result = await fetchDocuments(supabaseUser.id);
    if (!result.error) setDocuments(result.data);
    setDocumentsLoading(false);
  }, [supabaseUser]);

  const refreshTimeline = useCallback(async () => {
    if (!isSupabaseConfigured || !supabaseUser) return;
    setTimelineLoading(true);
    const result = await fetchTimeline(supabaseUser.id);
    if (!result.error) setTimeline(result.data);
    setTimelineLoading(false);
  }, [supabaseUser]);

  return (
    <AppContext.Provider value={{
      // Auth
      isAuthenticated,
      authLoading,
      supabaseUser,

      // Data
      profile,
      documents,
      timeline,
      chatMessages,
      agentActivity,

      // Loading
      profileLoading,
      documentsLoading,
      timelineLoading,
      chatLoading,

      // Errors
      profileError,
      documentsError,

      // UI
      sidebarCollapsed,
      isSupabaseConfigured,
      isApiConfigured: _isApiConfigured,
      apiHealthChecked: _apiHealthChecked,
      apiHealth,

      // Actions
      login,
      signup,
      logout,
      updateProfile,
      processDocument,
      conversationId,
      addDocument,
      updateDocument,
      addChatMessage,
      persistChatMessage,
      setSidebarCollapsed,
      refreshDocuments,
      refreshTimeline,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
