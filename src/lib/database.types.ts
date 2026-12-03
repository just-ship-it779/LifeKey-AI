// ============================================================
// Supabase Database Types — mirrors the SQL schema exactly.
// Keep in sync with database/01_schema.sql
// ============================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          name: string;
          email: string;
          avatar_initials: string;
          blood_group: string | null;
          date_of_birth: string | null;
          phone: string | null;
          address: string | null;
          emergency_contact: Json | null;
          allergies: Json;
          medications: Json;
          conditions: Json;
          emergency_profile_enabled: boolean;
          emergency_approved_fields: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      medical_documents: {
        Row: {
          id: string;
          user_id: string;
          file_name: string;
          file_type: 'pdf' | 'jpg' | 'png';
          file_size: number;
          storage_path: string | null;
          document_type: string;
          document_date: string;
          hospital: string | null;
          doctor: string | null;
          verification_status: string;
          summary: string | null;
          extracted_values: Json;
          tags: string[];
          uploaded_at: string;
        };
        Insert: Omit<Database['public']['Tables']['medical_documents']['Row'], 'id' | 'uploaded_at'>;
        Update: Partial<Database['public']['Tables']['medical_documents']['Insert']>;
      };
      timeline_entries: {
        Row: {
          id: string;
          user_id: string;
          document_id: string;
          entry_date: string;
          document_type: string;
          title: string;
          hospital: string | null;
          doctor: string | null;
          summary: string;
          highlights: string[];
          verification_status: string;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['timeline_entries']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['timeline_entries']['Insert']>;
      };
      chat_conversations: {
        Row: {
          id: string;
          user_id: string;
          created_at: string;
          title: string | null;
        };
        Insert: Omit<Database['public']['Tables']['chat_conversations']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['chat_conversations']['Insert']>;
      };
      chat_messages: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          role: 'user' | 'assistant';
          content: string;
          sources: Json;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['chat_messages']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['chat_messages']['Insert']>;
      };
      agent_activity: {
        Row: {
          id: string;
          user_id: string;
          document_id: string | null;
          agent_name: string;
          action: string;
          status: string;
          details: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['agent_activity']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['agent_activity']['Insert']>;
      };
    };
  };
}
