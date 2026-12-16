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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          admin_whatsapp: string | null
          app_title: string
          id: number
          logo_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_whatsapp?: string | null
          app_title?: string
          id?: number
          logo_url?: string | null
          updated_at?: string
        }
        Update: {
          admin_whatsapp?: string | null
          app_title?: string
          id?: number
          logo_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      athletes: {
        Row: {
          birth_date: string
          birth_place: string | null
          club_admin_id: string | null
          club_id: string | null
          club_name: string | null
          created_at: string
          created_by: string | null
          domicile_address: string | null
          domicile_doc_url: string | null
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          id: string
          ktp_address: string | null
          ktp_photo_url: string | null
          nickname: string | null
          nik: string | null
          other_doc_label: string | null
          other_doc_url: string | null
          pbsi_id: string | null
          photo_url: string | null
          sk_doc_url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          birth_place?: string | null
          club_admin_id?: string | null
          club_id?: string | null
          club_name?: string | null
          created_at?: string
          created_by?: string | null
          domicile_address?: string | null
          domicile_doc_url?: string | null
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          id?: string
          ktp_address?: string | null
          ktp_photo_url?: string | null
          nickname?: string | null
          nik?: string | null
          other_doc_label?: string | null
          other_doc_url?: string | null
          pbsi_id?: string | null
          photo_url?: string | null
          sk_doc_url?: string | null
          user_id?: string | null
        }
        Update: {
          birth_date?: string
          birth_place?: string | null
          club_admin_id?: string | null
          club_id?: string | null
          club_name?: string | null
          created_at?: string
          created_by?: string | null
          domicile_address?: string | null
          domicile_doc_url?: string | null
          full_name?: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          ktp_address?: string | null
          ktp_photo_url?: string | null
          nickname?: string | null
          nik?: string | null
          other_doc_label?: string | null
          other_doc_url?: string | null
          pbsi_id?: string | null
          photo_url?: string | null
          sk_doc_url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "athletes_club_admin_id_fkey"
            columns: ["club_admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athletes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athletes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athletes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          advance_per_group: number
          created_at: string
          draw_settings: Json | null
          format: Database["public"]["Enums"]["tournament_format"]
          group_size: number
          id: string
          max_participants: number | null
          name: string
          registration_fee: number | null
          team_match_count: number | null
          team_structure: Json | null
          tournament_id: string
          type: Database["public"]["Enums"]["category_type"]
        }
        ComputedFields: never
        Insert: {
          advance_per_group?: number
          created_at?: string
          draw_settings?: Json | null
          format?: Database["public"]["Enums"]["tournament_format"]
          group_size?: number
          id?: string
          max_participants?: number | null
          name: string
          registration_fee?: number | null
          team_match_count?: number | null
          team_structure?: Json | null
          tournament_id: string
          type?: Database["public"]["Enums"]["category_type"]
        }
        Update: {
          advance_per_group?: number
          created_at?: string
          draw_settings?: Json | null
          format?: Database["public"]["Enums"]["tournament_format"]
          group_size?: number
          id?: string
          max_participants?: number | null
          name?: string
          registration_fee?: number | null
          team_match_count?: number | null
          team_structure?: Json | null
          tournament_id?: string
          type?: Database["public"]["Enums"]["category_type"]
        }
        Relationships: [
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          address: string | null
          admin_user_id: string | null
          chairperson_name: string | null
          created_at: string
          created_by: string | null
          district: string | null
          email: string | null
          head_coach_name: string | null
          id: string
          logo_url: string | null
          name: string
          official_name: string | null
          pbsi_id: string | null
          phone: string | null
          secretary_name: string | null
          sk_number: string | null
          status: string
          treasurer_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          admin_user_id?: string | null
          chairperson_name?: string | null
          created_at?: string
          created_by?: string | null
          district?: string | null
          email?: string | null
          head_coach_name?: string | null
          id?: string
          logo_url?: string | null
          name: string
          official_name?: string | null
          pbsi_id?: string | null
          phone?: string | null
          secretary_name?: string | null
          sk_number?: string | null
          status?: string
          treasurer_name?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_user_id?: string | null
          chairperson_name?: string | null
          created_at?: string
          created_by?: string | null
          district?: string | null
          email?: string | null
          head_coach_name?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          official_name?: string | null
          pbsi_id?: string | null
          phone?: string | null
          secretary_name?: string | null
          sk_number?: string | null
          status?: string
          treasurer_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          registration_id: string
          seed: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          registration_id: string
          seed?: number | null
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          registration_id?: string
          seed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          category_id: string
          created_at: string
          group_order: number
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          group_order?: number
          id?: string
          name: string
        }
        Update: {
          category_id?: string
          created_at?: string
          group_order?: number
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
        ]
      }
      matches: {
        Row: {
          category_id: string
          court_name: string | null
          created_at: string
          group_id: string | null
          id: string
          is_bye: boolean
          match_number: number
          next_match_id: string | null
          next_slot: number | null
          player_1_reg_id: string | null
          player_2_reg_id: string | null
          referee_id: string | null
          round: string
          round_number: number
          scheduled_time: string | null
          score: string | null
          score_detail: Json | null
          stage: Database["public"]["Enums"]["match_stage"]
          status: Database["public"]["Enums"]["match_status"] | null
          winner_reg_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          court_name?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          is_bye?: boolean
          match_number?: number
          next_match_id?: string | null
          next_slot?: number | null
          player_1_reg_id?: string | null
          player_2_reg_id?: string | null
          referee_id?: string | null
          round: string
          round_number?: number
          scheduled_time?: string | null
          score?: string | null
          score_detail?: Json | null
          stage?: Database["public"]["Enums"]["match_stage"]
          status?: Database["public"]["Enums"]["match_status"] | null
          winner_reg_id?: string | null
        }
        Update: {
          category_id?: string
          court_name?: string | null
          created_at?: string
          group_id?: string | null
          id?: string
          is_bye?: boolean
          match_number?: number
          next_match_id?: string | null
          next_slot?: number | null
          player_1_reg_id?: string | null
          player_2_reg_id?: string | null
          referee_id?: string | null
          round?: string
          round_number?: number
          scheduled_time?: string | null
          score?: string | null
          score_detail?: Json | null
          stage?: Database["public"]["Enums"]["match_stage"]
          status?: Database["public"]["Enums"]["match_status"] | null
          winner_reg_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_1_reg_id_fkey"
            columns: ["player_1_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_1_reg_id_fkey"
            columns: ["player_1_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_2_reg_id_fkey"
            columns: ["player_2_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_2_reg_id_fkey"
            columns: ["player_2_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_reg_id_fkey"
            columns: ["winner_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_reg_id_fkey"
            columns: ["winner_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          category_id: string
          created_at: string
          id: string
          player_1_club: string | null
          player_1_name: string
          player_2_club: string | null
          player_2_name: string | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          player_1_club?: string | null
          player_1_name: string
          player_2_club?: string | null
          player_2_name?: string | null
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          player_1_club?: string | null
          player_1_name?: string
          player_2_club?: string | null
          player_2_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "participants_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          account_verification_note: string | null
          avatar_url: string | null
          club_id: string | null
          club_logo_url: string | null
          club_name: string | null
          club_pbsi_id: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          account_verification_note?: string | null
          avatar_url?: string | null
          club_id?: string | null
          club_logo_url?: string | null
          club_name?: string | null
          club_pbsi_id?: string | null
          created_at?: string
          full_name: string
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          account_status?: string
          account_verification_note?: string | null
          avatar_url?: string | null
          club_id?: string | null
          club_logo_url?: string | null
          club_name?: string | null
          club_pbsi_id?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      registrations: {
        Row: {
          athlete_1_id: string | null
          athlete_2_id: string | null
          category_id: string
          club_name: string | null
          created_at: string
          id: string
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          rejection_reason: string | null
          seed: number | null
          source: Database["public"]["Enums"]["registration_source"]
          status: Database["public"]["Enums"]["registration_status"] | null
          submitted_by: string | null
          team_name: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          athlete_1_id?: string | null
          athlete_2_id?: string | null
          category_id: string
          club_name?: string | null
          created_at?: string
          id?: string
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          rejection_reason?: string | null
          seed?: number | null
          source?: Database["public"]["Enums"]["registration_source"]
          status?: Database["public"]["Enums"]["registration_status"] | null
          submitted_by?: string | null
          team_name?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          athlete_1_id?: string | null
          athlete_2_id?: string | null
          category_id?: string
          club_name?: string | null
          created_at?: string
          id?: string
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          rejection_reason?: string | null
          seed?: number | null
          source?: Database["public"]["Enums"]["registration_source"]
          status?: Database["public"]["Enums"]["registration_status"] | null
          submitted_by?: string | null
          team_name?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registrations_athlete_1_id_fkey"
            columns: ["athlete_1_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_athlete_2_id_fkey"
            columns: ["athlete_2_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "registrations_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          athlete_id: string
          created_at: string
          id: string
          registration_id: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          id?: string
          registration_id: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          id?: string
          registration_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      tie_submatches: {
        Row: {
          created_at: string
          id: string
          label: string | null
          match_id: string
          match_type: string
          score: string | null
          score_detail: Json | null
          status: Database["public"]["Enums"]["match_status"]
          sub_order: number
          team_1_athlete_1_id: string | null
          team_1_athlete_2_id: string | null
          team_2_athlete_1_id: string | null
          team_2_athlete_2_id: string | null
          winner_side: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          match_id: string
          match_type: string
          score?: string | null
          score_detail?: Json | null
          status?: Database["public"]["Enums"]["match_status"]
          sub_order: number
          team_1_athlete_1_id?: string | null
          team_1_athlete_2_id?: string | null
          team_2_athlete_1_id?: string | null
          team_2_athlete_2_id?: string | null
          winner_side?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          match_id?: string
          match_type?: string
          score?: string | null
          score_detail?: Json | null
          status?: Database["public"]["Enums"]["match_status"]
          sub_order?: number
          team_1_athlete_1_id?: string | null
          team_1_athlete_2_id?: string | null
          team_2_athlete_1_id?: string | null
          team_2_athlete_2_id?: string | null
          winner_side?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tie_submatches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_1_athlete_1_id_fkey"
            columns: ["team_1_athlete_1_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_1_athlete_2_id_fkey"
            columns: ["team_1_athlete_2_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_2_athlete_1_id_fkey"
            columns: ["team_2_athlete_1_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_2_athlete_2_id_fkey"
            columns: ["team_2_athlete_2_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_admins: {
        Row: {
          created_at: string
          id: string
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tournament_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_admins_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "tournament_admins_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string
          id: string
          is_draw_published: boolean
          is_schedule_published: boolean
          location: string | null
          public_info: Json | null
          start_date: string
          status: Database["public"]["Enums"]["tournament_status"] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date: string
          id?: string
          is_draw_published?: boolean
          is_schedule_published?: boolean
          location?: string | null
          public_info?: Json | null
          start_date: string
          status?: Database["public"]["Enums"]["tournament_status"] | null
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string
          id?: string
          is_draw_published?: boolean
          is_schedule_published?: boolean
          location?: string | null
          public_info?: Json | null
          start_date?: string
          status?: Database["public"]["Enums"]["tournament_status"] | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_court_displays: {
        Row: {
          access_code: string
          court_name: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          tournament_id: string
          updated_at: string
          venue_name: string
        }
        ComputedFields: never
        Insert: {
          access_code: string
          court_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          tournament_id: string
          updated_at?: string
          venue_name: string
        }
        Update: {
          access_code?: string
          court_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          tournament_id?: string
          updated_at?: string
          venue_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_court_displays_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tv_court_displays_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "tv_court_displays_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_live_matches: {
        Row: {
          category_id: string | null
          category_name: string | null
          category_type: Database["public"]["Enums"]["category_type"] | null
          court_name: string | null
          id: string | null
          is_bye: boolean | null
          match_number: number | null
          player_1_name: string | null
          player_2_name: string | null
          round: string | null
          round_number: number | null
          scheduled_time: string | null
          score: string | null
          score_detail: Json | null
          stage: Database["public"]["Enums"]["match_stage"] | null
          status: Database["public"]["Enums"]["match_status"] | null
          tournament_id: string | null
          tournament_status:
            | Database["public"]["Enums"]["tournament_status"]
            | null
          tournament_title: string | null
          winner_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_tournament_group_members: {
        Row: {
          created_at: string | null
          group_id: string | null
          id: string | null
          registration_id: string | null
          seed: number | null
          tournament_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_tournament_groups: {
        Row: {
          category_id: string | null
          created_at: string | null
          group_order: number | null
          id: string | null
          name: string | null
          tournament_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
        ]
      }
      public_tournament_matches: {
        Row: {
          category_id: string | null
          court_name: string | null
          created_at: string | null
          group_id: string | null
          id: string | null
          is_bye: boolean | null
          match_number: number | null
          next_match_id: string | null
          next_slot: number | null
          player_1_reg_id: string | null
          player_2_reg_id: string | null
          round: string | null
          round_number: number | null
          scheduled_time: string | null
          score: string | null
          score_detail: Json | null
          stage: Database["public"]["Enums"]["match_stage"] | null
          status: Database["public"]["Enums"]["match_status"] | null
          tournament_id: string | null
          winner_reg_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "public_tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_1_reg_id_fkey"
            columns: ["player_1_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_1_reg_id_fkey"
            columns: ["player_1_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_2_reg_id_fkey"
            columns: ["player_2_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_player_2_reg_id_fkey"
            columns: ["player_2_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_reg_id_fkey"
            columns: ["winner_reg_id"]
            isOneToOne: false
            referencedRelation: "public_verified_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_reg_id_fkey"
            columns: ["winner_reg_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_verified_participants: {
        Row: {
          category_id: string | null
          category_name: string | null
          category_type: Database["public"]["Enums"]["category_type"] | null
          club_name: string | null
          created_at: string | null
          id: string | null
          player_1_club: string | null
          player_1_name: string | null
          player_1_nickname: string | null
          player_1_photo: string | null
          player_2_club: string | null
          player_2_name: string | null
          player_2_nickname: string | null
          player_2_photo: string | null
          seed: number | null
          team_name: string | null
          tournament_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["tournament_id"]
          },
          {
            foreignKeyName: "categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "public_live_matches"
            referencedColumns: ["category_id"]
          },
        ]
      }
    }
    Functions: {
      admin_delete_user: { Args: { p_user_id: string }; Returns: undefined }
      admin_list_pb_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          account_verification_note: string
          avatar_url: string
          club_logo_url: string
          club_name: string
          club_pbsi_id: string
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
        }[]
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          account_verification_note: string
          avatar_url: string
          club_logo_url: string
          club_name: string
          club_pbsi_id: string
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      admin_merge_clubs: {
        Args: { p_source_club_id: string; p_target_club_id: string }
        Returns: number
      }
      admin_set_user_password: {
        Args: { p_new_password: string; p_user_id: string }
        Returns: undefined
      }
      can_self_register_category: {
        Args: { p_category_id: string }
        Returns: boolean
      }
      current_role: { Args: Record<PropertyKey, never>; Returns: string }
      is_account_approved: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      manages_category: { Args: { p_category_id: string }; Returns: boolean }
      manages_group: { Args: { p_group_id: string }; Returns: boolean }
      manages_match: { Args: { p_match_id: string }; Returns: boolean }
      manages_registration: {
        Args: { p_registration_id: string }
        Returns: boolean
      }
      manages_tournament: {
        Args: { p_tournament_id: string }
        Returns: boolean
      }
      owns_athlete: { Args: { p_athlete_id: string }; Returns: boolean }
      owns_pending_self_registration: {
        Args: { p_registration_id: string }
        Returns: boolean
      }
      verify_tv_court_code: {
        Args: { p_code: string }
        Returns: {
          access_code: string
          court_name: string
          display_id: string
          tournament_id: string
          tournament_title: string
          venue_name: string
        }[]
      }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "tournament_admin"
        | "club_admin"
        | "athlete"
        | "referee"
      category_type: "single" | "double" | "team"
      gender: "M" | "F"
      match_stage: "group" | "knockout"
      match_status: "scheduled" | "ongoing" | "finished"
      payment_status: "unpaid" | "paid"
      registration_source: "admin" | "self"
      registration_status: "pending" | "verified" | "rejected" | "returned"
      tournament_format: "knockout" | "group_knockout" | "round_robin"
      tournament_status: "draft" | "registration" | "ongoing" | "completed"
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
    Enums: {
      app_role: [
        "super_admin",
        "tournament_admin",
        "club_admin",
        "athlete",
        "referee",
      ],
      category_type: ["single", "double", "team"],
      gender: ["M", "F"],
      match_stage: ["group", "knockout"],
      match_status: ["scheduled", "ongoing", "finished"],
      payment_status: ["unpaid", "paid"],
      registration_source: ["admin", "self"],
      registration_status: ["pending", "verified", "rejected", "returned"],
      tournament_format: ["knockout", "group_knockout", "round_robin"],
      tournament_status: ["draft", "registration", "ongoing", "completed"],
    },
  },
} as const

export type AppRole = Enums<'app_role'>
export type CategoryType = Enums<'category_type'>
export type TournamentFormat = Enums<'tournament_format'>
export type TournamentStatus = Enums<'tournament_status'>
export type Gender = Enums<'gender'>
export type RegistrationSource = Enums<'registration_source'>
export type RegistrationStatus = Enums<'registration_status'>
export type PaymentStatus = Enums<'payment_status'>
export type MatchStage = Enums<'match_stage'>
export type MatchStatus = Enums<'match_status'>

