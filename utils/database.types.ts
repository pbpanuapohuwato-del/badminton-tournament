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
      announcement_events: {
        Row: {
          announcement_id: string
          channel: string | null
          created_at: string
          event_type: string
          id: string
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          channel?: string | null
          created_at?: string
          event_type: string
          id?: string
          visitor_id?: string | null
        }
        Update: {
          announcement_id?: string
          channel?: string | null
          created_at?: string
          event_type?: string
          id?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "announcement_events_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "pengkab_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          admin_whatsapp: string | null
          app_title: string
          id: number
          logo_url: string | null
          portal_app_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_whatsapp?: string | null
          app_title?: string
          id?: number
          logo_url?: string | null
          portal_app_url?: string | null
          updated_at?: string
        }
        Update: {
          admin_whatsapp?: string | null
          app_title?: string
          id?: number
          logo_url?: string | null
          portal_app_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      athlete_membership_requests: {
        Row: {
          birth_date: string
          birth_place: string | null
          club_id: string
          club_note: string | null
          club_reviewed_at: string | null
          club_reviewed_by: string | null
          created_at: string
          created_athlete_id: string | null
          domicile_address: string | null
          domicile_doc_url: string | null
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          id: string
          ktp_address: string | null
          ktp_photo_url: string | null
          nickname: string | null
          nik: string
          notes: string | null
          other_doc_label: string | null
          other_doc_url: string | null
          pbsi_id: string
          pengkab_note: string | null
          pengkab_reviewed_at: string | null
          pengkab_reviewed_by: string | null
          photo_url: string | null
          sk_doc_url: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          birth_place?: string | null
          club_id: string
          club_note?: string | null
          club_reviewed_at?: string | null
          club_reviewed_by?: string | null
          created_at?: string
          created_athlete_id?: string | null
          domicile_address?: string | null
          domicile_doc_url?: string | null
          full_name: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          ktp_address?: string | null
          ktp_photo_url?: string | null
          nickname?: string | null
          nik: string
          notes?: string | null
          other_doc_label?: string | null
          other_doc_url?: string | null
          pbsi_id: string
          pengkab_note?: string | null
          pengkab_reviewed_at?: string | null
          pengkab_reviewed_by?: string | null
          photo_url?: string | null
          sk_doc_url?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          birth_date?: string
          birth_place?: string | null
          club_id?: string
          club_note?: string | null
          club_reviewed_at?: string | null
          club_reviewed_by?: string | null
          created_at?: string
          created_athlete_id?: string | null
          domicile_address?: string | null
          domicile_doc_url?: string | null
          full_name?: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          ktp_address?: string | null
          ktp_photo_url?: string | null
          nickname?: string | null
          nik?: string
          notes?: string | null
          other_doc_label?: string | null
          other_doc_url?: string | null
          pbsi_id?: string
          pengkab_note?: string | null
          pengkab_reviewed_at?: string | null
          pengkab_reviewed_by?: string | null
          photo_url?: string | null
          sk_doc_url?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_membership_requests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_membership_requests_club_reviewed_by_fkey"
            columns: ["club_reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_membership_requests_created_athlete_id_fkey"
            columns: ["created_athlete_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_membership_requests_created_athlete_id_fkey"
            columns: ["created_athlete_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_membership_requests_pengkab_reviewed_by_fkey"
            columns: ["pengkab_reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_membership_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      athlete_transfer_requests: {
        Row: {
          athlete_id: string
          created_at: string
          id: string
          origin_club_id: string
          origin_club_note: string | null
          origin_club_reviewed_at: string | null
          origin_club_reviewed_by: string | null
          pengkab_note: string | null
          pengkab_reviewed_at: string | null
          pengkab_reviewed_by: string | null
          reason: string
          requester_user_id: string
          status: string
          supporting_doc_url: string | null
          target_club_id: string
          target_club_note: string | null
          target_club_reviewed_at: string | null
          target_club_reviewed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          athlete_id: string
          created_at?: string
          id?: string
          origin_club_id: string
          origin_club_note?: string | null
          origin_club_reviewed_at?: string | null
          origin_club_reviewed_by?: string | null
          pengkab_note?: string | null
          pengkab_reviewed_at?: string | null
          pengkab_reviewed_by?: string | null
          reason: string
          requester_user_id: string
          status?: string
          supporting_doc_url?: string | null
          target_club_id: string
          target_club_note?: string | null
          target_club_reviewed_at?: string | null
          target_club_reviewed_by?: string | null
          updated_at?: string
        }
        Update: {
          athlete_id?: string
          created_at?: string
          id?: string
          origin_club_id?: string
          origin_club_note?: string | null
          origin_club_reviewed_at?: string | null
          origin_club_reviewed_by?: string | null
          pengkab_note?: string | null
          pengkab_reviewed_at?: string | null
          pengkab_reviewed_by?: string | null
          reason?: string
          requester_user_id?: string
          status?: string
          supporting_doc_url?: string | null
          target_club_id?: string
          target_club_note?: string | null
          target_club_reviewed_at?: string | null
          target_club_reviewed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "athlete_transfer_requests_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_origin_club_id_fkey"
            columns: ["origin_club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_origin_club_reviewed_by_fkey"
            columns: ["origin_club_reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_pengkab_reviewed_by_fkey"
            columns: ["pengkab_reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_target_club_id_fkey"
            columns: ["target_club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "athlete_transfer_requests_target_club_reviewed_by_fkey"
            columns: ["target_club_reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
          eligibility_scope: string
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
          eligibility_scope?: string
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
          eligibility_scope?: string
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
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          is_deleted: boolean
          room_id: string
          sender_avatar_url: string | null
          sender_club_name: string | null
          sender_id: string
          sender_name: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          is_deleted?: boolean
          room_id: string
          sender_avatar_url?: string | null
          sender_club_name?: string | null
          sender_id?: string
          sender_name: string
          sender_role: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          is_deleted?: boolean
          room_id?: string
          sender_avatar_url?: string | null
          sender_club_name?: string | null
          sender_id?: string
          sender_name?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          club_id: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          room_type: string
          slug: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          room_type?: string
          slug?: string | null
        }
        Update: {
          club_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          room_type?: string
          slug?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_rooms_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_managers: {
        Row: {
          assigned_by: string | null
          club_id: string
          created_at: string
          id: string
          position_label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          club_id: string
          created_at?: string
          id?: string
          position_label?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          club_id?: string
          created_at?: string
          id?: string
          position_label?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_managers_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_managers_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_managers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_officials: {
        Row: {
          club_id: string
          created_at: string
          full_name: string
          id: string
          phone: string | null
          photo_url: string | null
          position_title: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          full_name: string
          id?: string
          phone?: string | null
          photo_url?: string | null
          position_title: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          photo_url?: string | null
          position_title?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_officials_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          address: string | null
          admin_user_id: string | null
          chairperson_name: string | null
          club_scope: string
          created_at: string
          created_by: string | null
          district: string | null
          email: string | null
          head_coach_name: string | null
          id: string
          logo_url: string | null
          name: string
          official_name: string | null
          origin_region: string | null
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
          club_scope?: string
          created_at?: string
          created_by?: string | null
          district?: string | null
          email?: string | null
          head_coach_name?: string | null
          id?: string
          logo_url?: string | null
          name: string
          official_name?: string | null
          origin_region?: string | null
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
          club_scope?: string
          created_at?: string
          created_by?: string | null
          district?: string | null
          email?: string | null
          head_coach_name?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          official_name?: string | null
          origin_region?: string | null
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
      pengkab_announcements: {
        Row: {
          category: string
          content: string
          cover_url: string | null
          created_at: string
          created_by: string | null
          id: string
          is_pinned: boolean
          is_published: boolean
          published_at: string
          reads_count: number
          shares_count: number
          summary: string | null
          title: string
          updated_at: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          content: string
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          is_published?: boolean
          published_at?: string
          reads_count?: number
          shares_count?: number
          summary?: string | null
          title: string
          updated_at?: string
          views_count?: number
        }
        Update: {
          category?: string
          content?: string
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          is_published?: boolean
          published_at?: string
          reads_count?: number
          shares_count?: number
          summary?: string | null
          title?: string
          updated_at?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "pengkab_announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pengkab_officials: {
        Row: {
          bio: string | null
          created_at: string
          division: string
          full_name: string
          id: string
          is_active: boolean
          period: string
          phone: string | null
          photo_url: string | null
          position_title: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          division?: string
          full_name: string
          id?: string
          is_active?: boolean
          period?: string
          phone?: string | null
          photo_url?: string | null
          position_title: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          division?: string
          full_name?: string
          id?: string
          is_active?: boolean
          period?: string
          phone?: string | null
          photo_url?: string | null
          position_title?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      pengkab_settings: {
        Row: {
          about: string
          address: string | null
          email: string | null
          facebook_url: string | null
          id: number
          instagram_url: string | null
          logo_url: string | null
          mission: string
          org_name: string
          period: string
          short_name: string
          tagline: string
          tournament_app_url: string
          updated_at: string
          vision: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          about?: string
          address?: string | null
          email?: string | null
          facebook_url?: string | null
          id?: number
          instagram_url?: string | null
          logo_url?: string | null
          mission?: string
          org_name?: string
          period?: string
          short_name?: string
          tagline?: string
          tournament_app_url?: string
          updated_at?: string
          vision?: string
          whatsapp?: string | null
        }
        Update: {
          about?: string
          address?: string | null
          email?: string | null
          facebook_url?: string | null
          id?: number
          instagram_url?: string | null
          logo_url?: string | null
          mission?: string
          org_name?: string
          period?: string
          short_name?: string
          tagline?: string
          tournament_app_url?: string
          updated_at?: string
          vision?: string
          whatsapp?: string | null
        }
        Relationships: []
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
          club_scope: string
          created_at: string
          full_name: string
          id: string
          origin_region: string | null
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          roles: Database["public"]["Enums"]["app_role"][]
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
          club_scope?: string
          created_at?: string
          full_name: string
          id: string
          origin_region?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          roles?: Database["public"]["Enums"]["app_role"][]
        }
        Update: {
          account_status?: string
          account_verification_note?: string | null
          avatar_url?: string | null
          club_id?: string | null
          club_logo_url?: string | null
          club_name?: string | null
          club_pbsi_id?: string | null
          club_scope?: string
          created_at?: string
          full_name?: string
          id?: string
          origin_region?: string | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          roles?: Database["public"]["Enums"]["app_role"][]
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
            foreignKeyName: "registrations_athlete_1_id_fkey"
            columns: ["athlete_1_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
            foreignKeyName: "registrations_athlete_2_id_fkey"
            columns: ["athlete_2_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
            foreignKeyName: "team_members_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
            foreignKeyName: "tie_submatches_team_1_athlete_1_id_fkey"
            columns: ["team_1_athlete_1_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
            foreignKeyName: "tie_submatches_team_1_athlete_2_id_fkey"
            columns: ["team_1_athlete_2_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
            foreignKeyName: "tie_submatches_team_2_athlete_1_id_fkey"
            columns: ["team_2_athlete_1_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_2_athlete_2_id_fkey"
            columns: ["team_2_athlete_2_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tie_submatches_team_2_athlete_2_id_fkey"
            columns: ["team_2_athlete_2_id"]
            isOneToOne: false
            referencedRelation: "public_club_athletes"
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
      public_club_athletes: {
        Row: {
          birth_date: string | null
          club_id: string | null
          club_name: string | null
          club_scope: string | null
          club_status: string | null
          created_at: string | null
          full_name: string | null
          gender: Database["public"]["Enums"]["gender"] | null
          id: string | null
          nickname: string | null
          origin_region: string | null
          pbsi_id: string | null
          photo_url: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "athletes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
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
      admin_get_news_analytics: {
        Args: { p_announcement_id?: string; p_days?: number }
        Returns: Json
      }
      admin_list_pb_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          account_verification_note: string
          avatar_url: string
          club_logo_url: string
          club_name: string
          club_pbsi_id: string
          club_scope: string
          created_at: string
          email: string
          full_name: string
          id: string
          origin_region: string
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
          roles: Database["public"]["Enums"]["app_role"][]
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
      admin_set_user_roles: {
        Args: {
          p_primary_role?: Database["public"]["Enums"]["app_role"]
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_user_id: string
        }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      append_profile_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      can_access_chat_room: { Args: { p_room_id: string }; Returns: boolean }
      can_self_register_category: {
        Args: { p_category_id: string }
        Returns: boolean
      }
      claim_athlete_profile: {
        Args: { p_nik: string; p_pbsi_id: string }
        Returns: string
      }
      club_admin_assign_manager: {
        Args: {
          p_club_id: string
          p_position_label?: string
          p_user_id: string
        }
        Returns: undefined
      }
      club_admin_remove_manager: {
        Args: { p_club_id: string; p_user_id: string }
        Returns: undefined
      }
      club_list_eligible_managers: {
        Args: { p_club_id: string }
        Returns: {
          assigned_at: string
          athlete_id: string
          avatar_url: string
          email: string
          full_name: string
          is_manager: boolean
          is_primary_admin: boolean
          pbsi_id: string
          position_label: string
          user_id: string
        }[]
      }
      current_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_pohuwato_rankings: {
        Args: Record<PropertyKey, never>
        Returns: {
          athlete_id: string
          club_id: string
          club_name: string
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          matches_played: number
          matches_won: number
          nickname: string
          pbsi_id: string
          photo_url: string
          runner_up_count: number
          semifinal_count: number
          titles_count: number
          total_points: number
          tournaments_played: number
        }[]
      }
      has_any_role: {
        Args: { p_roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
      }
      has_role: {
        Args: { p_role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      is_account_approved: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      lookup_athlete_by_identity: {
        Args: { p_nik: string; p_pbsi_id: string }
        Returns: {
          already_claimed: boolean
          athlete_id: string
          birth_date: string
          claimed_by_self: boolean
          club_id: string
          club_name: string
          found: boolean
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          nickname: string
          nik: string
          pbsi_id: string
          photo_url: string
        }[]
      }
      manages_category: { Args: { p_category_id: string }; Returns: boolean }
      manages_club: { Args: { p_club_id: string }; Returns: boolean }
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
      public_verify_athlete_card: {
        Args: { p_athlete_id: string }
        Returns: {
          athlete_id: string
          birth_place: string
          birth_year: number
          club_district: string
          club_id: string
          club_logo_url: string
          club_name: string
          full_name: string
          gender: Database["public"]["Enums"]["gender"]
          is_account_linked: boolean
          nickname: string
          pbsi_id: string
          photo_url: string
          registered_at: string
        }[]
      }
      review_membership_request: {
        Args: { p_action: string; p_note?: string; p_request_id: string }
        Returns: string
      }
      review_transfer_request: {
        Args: { p_action: string; p_note?: string; p_request_id: string }
        Returns: string
      }
      track_announcement_event: {
        Args: {
          p_announcement_id: string
          p_channel?: string
          p_event_type: string
          p_visitor_id?: string
        }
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
