export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      prediction_training: {
        Row: {
          data: NonNullable<Json>
          kind: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          kind: string
          updated_at?: string
          user_id: string
        }
        Update: {
          data?: NonNullable<Json>
          kind?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      soccer_gear: {
        Row: {
          activation_date: string
          active: boolean
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activation_date: string
          active?: boolean
          id?: string
          name: string
          user_id: string
        }
        Update: {
          activation_date?: string
          active?: boolean
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      sports_lucky_numbers: {
        Row: {
          entity_kind: string
          entity_name: string
          lucky_number: number
          source_note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entity_kind: string
          entity_name: string
          lucky_number: number
          source_note?: string
          user_id: string
        }
        Update: {
          entity_kind?: string
          entity_name?: string
          lucky_number?: number
          source_note?: string
          user_id?: string
        }
        Relationships: []
      }
      sports_people_edits: {
        Row: {
          game_key: string
          people: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          game_key: string
          people: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          game_key?: string
          people?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sports_research_approvals: {
        Row: {
          approved: NonNullable<Json>
          research_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: NonNullable<Json>
          research_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved?: NonNullable<Json>
          research_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sports_research_cache: {
        Row: {
          checked_at: string
          facts: NonNullable<Json>
          research_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          facts?: NonNullable<Json>
          research_key: string
          user_id: string
        }
        Update: {
          checked_at?: string
          facts?: NonNullable<Json>
          research_key?: string
          user_id?: string
        }
        Relationships: []
      }
      sports_venue_settings: {
        Row: {
          longitude: number
          regulation_minutes: number
          source_note: string
          user_id: string
          venue_name: string
        }
        ComputedFields: never
        Insert: {
          longitude: number
          regulation_minutes: number
          source_note?: string
          user_id: string
          venue_name: string
        }
        Update: {
          longitude?: number
          regulation_minutes?: number
          source_note?: string
          user_id?: string
          venue_name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
