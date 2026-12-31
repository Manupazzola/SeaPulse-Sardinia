// Generato da Supabase CLI, non modificare a mano.
// Per rigenerare dopo una nuova migration:
//   npx supabase gen types typescript --project-id ynpietibzxfbfugmjenl --schema public > src/lib/supabase/database.types.ts
//
// Colonne testo con CHECK constraint (visibility, macro_zone, crowd_level, sea_condition)
// arrivano qui come `string`: il CLI stringe solo i veri enum Postgres. Le versioni a
// literal union per l'app sono in ./enums.ts.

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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      calibration_admins: {
        Row: {
          user_id: string
          created_at: string
        }
        Insert: {
          user_id: string
          created_at?: string
        }
        Update: {
          user_id?: string
          created_at?: string
        }
        Relationships: []
      }
      calibration_log: {
        Row: {
          id: number
          user_id: string
          spot_id: number
          observed_at: string
          created_at: string
          wave_m: number | null
          wave_over_max: boolean
          period_band: string | null
          period_s: number | null
          wind_band: string | null
          wind_relative: string | null
          sea_quality: string | null
          my_color_beginner: Database["public"]["Enums"]["risk_color"]
          my_color_surfer: Database["public"]["Enums"]["risk_color"]
          note: string | null
          model_forecast_time: string | null
          model_color_beginner: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer: Database["public"]["Enums"]["risk_color"] | null
          model_veto_beginner: string | null
          model_veto_surfer: string | null
          model_risk_missing: boolean | null
          model_wave_m: number | null
          model_period_s: number | null
          model_wave_cmems_m: number | null
          model_wave_wam_m: number | null
          model_swell_dir_deg: number | null
          model_sea_condition: string | null
          model_wind_ecmwf_kt: number | null
          model_wind_icon2i_kt: number | null
          model_wind_iconeu_kt: number | null
          model_wind_kt: number | null
          model_wind_dir_deg: number | null
          model_fetched_at: string | null
        }
        Insert: {
          id?: never
          user_id?: string
          spot_id: number
          observed_at: string
          my_color_beginner: Database["public"]["Enums"]["risk_color"]
          my_color_surfer: Database["public"]["Enums"]["risk_color"]
          created_at?: string
          wave_m?: number | null
          wave_over_max?: boolean
          period_band?: string | null
          period_s?: number | null
          wind_band?: string | null
          wind_relative?: string | null
          sea_quality?: string | null
          note?: string | null
          model_forecast_time?: string | null
          model_color_beginner?: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer?: Database["public"]["Enums"]["risk_color"] | null
          model_veto_beginner?: string | null
          model_veto_surfer?: string | null
          model_risk_missing?: boolean | null
          model_wave_m?: number | null
          model_period_s?: number | null
          model_wave_cmems_m?: number | null
          model_wave_wam_m?: number | null
          model_swell_dir_deg?: number | null
          model_sea_condition?: string | null
          model_wind_ecmwf_kt?: number | null
          model_wind_icon2i_kt?: number | null
          model_wind_iconeu_kt?: number | null
          model_wind_kt?: number | null
          model_wind_dir_deg?: number | null
          model_fetched_at?: string | null
        }
        Update: {
          id?: never
          user_id?: string
          spot_id?: number
          observed_at?: string
          created_at?: string
          wave_m?: number | null
          wave_over_max?: boolean
          period_band?: string | null
          period_s?: number | null
          wind_band?: string | null
          wind_relative?: string | null
          sea_quality?: string | null
          my_color_beginner?: Database["public"]["Enums"]["risk_color"]
          my_color_surfer?: Database["public"]["Enums"]["risk_color"]
          note?: string | null
          model_forecast_time?: string | null
          model_color_beginner?: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer?: Database["public"]["Enums"]["risk_color"] | null
          model_veto_beginner?: string | null
          model_veto_surfer?: string | null
          model_risk_missing?: boolean | null
          model_wave_m?: number | null
          model_period_s?: number | null
          model_wave_cmems_m?: number | null
          model_wave_wam_m?: number | null
          model_swell_dir_deg?: number | null
          model_sea_condition?: string | null
          model_wind_ecmwf_kt?: number | null
          model_wind_icon2i_kt?: number | null
          model_wind_iconeu_kt?: number | null
          model_wind_kt?: number | null
          model_wind_dir_deg?: number | null
          model_fetched_at?: string | null
        }
        Relationships: []
      }
      forecast_cache_marine: {
        Row: {
          fetched_at: string
          forecast_time: string
          grid_cell_id: number
          id: number
          is_missing: boolean
          ocean_current_direction_deg: number | null
          ocean_current_velocity_kmh: number | null
          sea_water_temperature_c: number | null
          swell_wave_direction_deg: number | null
          swell_wave_height_m: number | null
          swell_wave_period_s: number | null
          wave_height_cmems_m: number | null
          wave_height_wam_m: number | null
          wind_wave_direction_deg: number | null
          wind_wave_height_m: number | null
        }
        Insert: {
          fetched_at?: string
          forecast_time: string
          grid_cell_id: number
          id?: never
          is_missing?: boolean
          ocean_current_direction_deg?: number | null
          ocean_current_velocity_kmh?: number | null
          sea_water_temperature_c?: number | null
          swell_wave_direction_deg?: number | null
          swell_wave_height_m?: number | null
          swell_wave_period_s?: number | null
          wave_height_cmems_m?: number | null
          wave_height_wam_m?: number | null
          wind_wave_direction_deg?: number | null
          wind_wave_height_m?: number | null
        }
        Update: {
          fetched_at?: string
          forecast_time?: string
          grid_cell_id?: number
          id?: never
          is_missing?: boolean
          ocean_current_direction_deg?: number | null
          ocean_current_velocity_kmh?: number | null
          sea_water_temperature_c?: number | null
          swell_wave_direction_deg?: number | null
          swell_wave_height_m?: number | null
          swell_wave_period_s?: number | null
          wave_height_cmems_m?: number | null
          wave_height_wam_m?: number | null
          wind_wave_direction_deg?: number | null
          wind_wave_height_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "forecast_cache_marine_grid_cell_id_fkey"
            columns: ["grid_cell_id"]
            isOneToOne: false
            referencedRelation: "grid_cells"
            referencedColumns: ["id"]
          },
        ]
      }
      forecast_cache_wind: {
        Row: {
          air_temperature_2m_c: number | null
          cloud_cover_pct: number | null
          fetched_at: string
          forecast_time: string
          grid_cell_id: number
          id: number
          is_missing: boolean
          precipitation_mm: number | null
          precipitation_probability_pct: number | null
          wind_dir_ecmwf_deg: number | null
          wind_dir_icon2i_deg: number | null
          wind_dir_iconeu_deg: number | null
          wind_direction_10m_deg: number | null
          wind_kt_ecmwf: number | null
          wind_kt_icon2i: number | null
          wind_kt_iconeu: number | null
          wind_speed_10m_kt: number | null
          weather_code: number | null
        }
        Insert: {
          air_temperature_2m_c?: number | null
          cloud_cover_pct?: number | null
          fetched_at?: string
          forecast_time: string
          grid_cell_id: number
          id?: never
          is_missing?: boolean
          precipitation_mm?: number | null
          precipitation_probability_pct?: number | null
          wind_dir_ecmwf_deg?: number | null
          wind_dir_icon2i_deg?: number | null
          wind_dir_iconeu_deg?: number | null
          wind_direction_10m_deg?: number | null
          wind_kt_ecmwf?: number | null
          wind_kt_icon2i?: number | null
          wind_kt_iconeu?: number | null
          wind_speed_10m_kt?: number | null
          weather_code?: number | null
        }
        Update: {
          air_temperature_2m_c?: number | null
          cloud_cover_pct?: number | null
          fetched_at?: string
          forecast_time?: string
          grid_cell_id?: number
          id?: never
          is_missing?: boolean
          precipitation_mm?: number | null
          precipitation_probability_pct?: number | null
          wind_dir_ecmwf_deg?: number | null
          wind_dir_icon2i_deg?: number | null
          wind_dir_iconeu_deg?: number | null
          wind_direction_10m_deg?: number | null
          wind_kt_ecmwf?: number | null
          wind_kt_icon2i?: number | null
          wind_kt_iconeu?: number | null
          wind_speed_10m_kt?: number | null
          weather_code?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "forecast_cache_wind_grid_cell_id_fkey"
            columns: ["grid_cell_id"]
            isOneToOne: false
            referencedRelation: "grid_cells"
            referencedColumns: ["id"]
          },
        ]
      }
      favorite_spots: {
        Row: {
          created_at: string
          spot_id: number
          user_id: string
        }
        Insert: {
          created_at?: string
          spot_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          spot_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_spots_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      forecast_errors: {
        Row: {
          created_at: string
          err_dir_deg: number | null
          err_dir_ecmwf_deg: number | null
          err_dir_icon2i_deg: number | null
          err_dir_iconeu_deg: number | null
          err_wave_cmems_m: number | null
          err_wave_wam_m: number | null
          err_wind_ecmwf_kt: number | null
          err_wind_icon2i_kt: number | null
          err_wind_iconeu_kt: number | null
          err_wind_kt: number | null
          id: number
          issued_at: string
          lead_h: number
          obs_wave_m: number | null
          obs_wind_dir_deg: number | null
          obs_wind_kt: number | null
          station_code: string
          valid_time: string
        }
        Insert: {
          created_at?: string
          err_dir_deg?: number | null
          err_dir_ecmwf_deg?: number | null
          err_dir_icon2i_deg?: number | null
          err_dir_iconeu_deg?: number | null
          err_wave_cmems_m?: number | null
          err_wave_wam_m?: number | null
          err_wind_ecmwf_kt?: number | null
          err_wind_icon2i_kt?: number | null
          err_wind_iconeu_kt?: number | null
          err_wind_kt?: number | null
          id?: never
          issued_at: string
          lead_h: number
          obs_wave_m?: number | null
          obs_wind_dir_deg?: number | null
          obs_wind_kt?: number | null
          station_code: string
          valid_time: string
        }
        Update: {
          created_at?: string
          err_dir_deg?: number | null
          err_dir_ecmwf_deg?: number | null
          err_dir_icon2i_deg?: number | null
          err_dir_iconeu_deg?: number | null
          err_wave_cmems_m?: number | null
          err_wave_wam_m?: number | null
          err_wind_ecmwf_kt?: number | null
          err_wind_icon2i_kt?: number | null
          err_wind_iconeu_kt?: number | null
          err_wind_kt?: number | null
          id?: never
          issued_at?: string
          lead_h?: number
          obs_wave_m?: number | null
          obs_wind_dir_deg?: number | null
          obs_wind_kt?: number | null
          station_code?: string
          valid_time?: string
        }
        Relationships: []
      }
      forecast_risk: {
        Row: {
          color: Database["public"]["Enums"]["risk_color"]
          fetched_at: string
          forecast_time: string
          id: number
          is_missing: boolean
          kayak_zone_id: number | null
          level_code: string
          location_id: number | null
          score: number
          sport_id: string
          spot_id: number | null
          veto_reason: string | null
          veto_triggered: boolean
        }
        Insert: {
          color: Database["public"]["Enums"]["risk_color"]
          fetched_at?: string
          forecast_time: string
          id?: never
          is_missing?: boolean
          kayak_zone_id?: number | null
          level_code: string
          location_id?: number | null
          score: number
          sport_id: string
          spot_id?: number | null
          veto_reason?: string | null
          veto_triggered?: boolean
        }
        Update: {
          color?: Database["public"]["Enums"]["risk_color"]
          fetched_at?: string
          forecast_time?: string
          id?: never
          is_missing?: boolean
          kayak_zone_id?: number | null
          level_code?: string
          location_id?: number | null
          score?: number
          sport_id?: string
          spot_id?: number | null
          veto_reason?: string | null
          veto_triggered?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "forecast_risk_kayak_zone_id_fkey"
            columns: ["kayak_zone_id"]
            isOneToOne: false
            referencedRelation: "kayak_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_risk_level_fk"
            columns: ["sport_id", "level_code"]
            isOneToOne: false
            referencedRelation: "sport_levels"
            referencedColumns: ["sport_id", "code"]
          },
          {
            foreignKeyName: "forecast_risk_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_risk_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      grid_cells: {
        Row: {
          id: number
          lat: number
          lng: number
        }
        Insert: {
          id?: never
          lat: number
          lng: number
        }
        Update: {
          id?: never
          lat?: number
          lng?: number
        }
        Relationships: []
      }
      kayak_zones: {
        Row: {
          bearing_deg: number
          center_lat: number | null
          center_lng: number | null
          favorable_label: string | null
          grid_cell_id: number | null
          has_asinara_shielding: boolean
          id: number
          name: string
          offshore_label: string | null
          parent_zone_id: number | null
          slug: string
          unfavorable_onshore_label: string | null
        }
        Insert: {
          bearing_deg: number
          center_lat?: number | null
          center_lng?: number | null
          favorable_label?: string | null
          grid_cell_id?: number | null
          has_asinara_shielding?: boolean
          id?: never
          name: string
          offshore_label?: string | null
          parent_zone_id?: number | null
          slug: string
          unfavorable_onshore_label?: string | null
        }
        Update: {
          bearing_deg?: number
          center_lat?: number | null
          center_lng?: number | null
          favorable_label?: string | null
          grid_cell_id?: number | null
          has_asinara_shielding?: boolean
          id?: never
          name?: string
          offshore_label?: string | null
          parent_zone_id?: number | null
          slug?: string
          unfavorable_onshore_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kayak_zones_grid_cell_id_fkey"
            columns: ["grid_cell_id"]
            isOneToOne: false
            referencedRelation: "grid_cells"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kayak_zones_parent_zone_id_fkey"
            columns: ["parent_zone_id"]
            isOneToOne: false
            referencedRelation: "kayak_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      risk_weights: {
        Row: {
          id: number
          sport_id: string
          variable_code: string
          weight: number
        }
        Insert: {
          id?: never
          sport_id: string
          variable_code: string
          weight: number
        }
        Update: {
          id?: never
          sport_id?: string
          variable_code?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "risk_weights_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      push_alerts_sent: {
        Row: {
          closed_at: string | null
          color: Database["public"]["Enums"]["risk_color"]
          end_at: string
          id: number
          notified_at: string
          spot_id: number
          start_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          closed_at?: string | null
          color: Database["public"]["Enums"]["risk_color"]
          end_at: string
          id?: never
          notified_at?: string
          spot_id: number
          start_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          color?: Database["public"]["Enums"]["risk_color"]
          end_at?: string
          id?: never
          notified_at?: string
          spot_id?: number
          start_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_alerts_sent_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          failures: number
          id: number
          last_sent_at: string | null
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          failures?: number
          id?: never
          last_sent_at?: string | null
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          failures?: number
          id?: never
          last_sent_at?: string | null
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          anonymous_reviews: boolean
          avatar_url: string | null
          display_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          anonymous_reviews?: boolean
          avatar_url?: string | null
          display_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          anonymous_reviews?: boolean
          avatar_url?: string | null
          display_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      review_reports: {
        Row: {
          created_at: string
          id: number
          reason: string
          reporter_id: string
          session_id: number
        }
        Insert: {
          created_at?: string
          id?: never
          reason: string
          reporter_id?: string
          session_id: number
        }
        Update: {
          created_at?: string
          id?: never
          reason?: string
          reporter_id?: string
          session_id?: number
        }
        Relationships: []
      }
      sessions: {
        Row: {
          created_at: string
          crowd_level: string | null
          ended_at: string | null
          id: number
          kayak_zone_id: number | null
          perceived_conditions: string | null
          review_submitted: boolean
          sport_id: string
          spot_id: number | null
          started_at: string
          verified: boolean
          start_lat: number | null
          start_lng: number | null
          review_wave_band: string | null
          review_wind_band: string | null
          review_sea_quality: string | null
          review_feeling: string | null
          model_forecast_time: string | null
          model_color_beginner: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer: Database["public"]["Enums"]["risk_color"] | null
          model_risk_missing: boolean | null
          model_wave_m: number | null
          model_wave_cmems_m: number | null
          model_wave_wam_m: number | null
          model_sea_condition: string | null
          model_wind_kt: number | null
          model_wind_icon2i_kt: number | null
          model_wind_iconeu_kt: number | null
          model_wind_ecmwf_kt: number | null
          model_fetched_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          crowd_level?: string | null
          ended_at?: string | null
          id?: never
          kayak_zone_id?: number | null
          perceived_conditions?: string | null
          review_submitted?: boolean
          sport_id: string
          spot_id?: number | null
          started_at: string
          verified?: boolean
          start_lat?: number | null
          start_lng?: number | null
          review_wave_band?: string | null
          review_wind_band?: string | null
          review_sea_quality?: string | null
          review_feeling?: string | null
          model_forecast_time?: string | null
          model_color_beginner?: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer?: Database["public"]["Enums"]["risk_color"] | null
          model_risk_missing?: boolean | null
          model_wave_m?: number | null
          model_wave_cmems_m?: number | null
          model_wave_wam_m?: number | null
          model_sea_condition?: string | null
          model_wind_kt?: number | null
          model_wind_icon2i_kt?: number | null
          model_wind_iconeu_kt?: number | null
          model_wind_ecmwf_kt?: number | null
          model_fetched_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          crowd_level?: string | null
          ended_at?: string | null
          id?: never
          kayak_zone_id?: number | null
          perceived_conditions?: string | null
          review_submitted?: boolean
          sport_id?: string
          spot_id?: number | null
          started_at?: string
          verified?: boolean
          start_lat?: number | null
          start_lng?: number | null
          review_wave_band?: string | null
          review_wind_band?: string | null
          review_sea_quality?: string | null
          review_feeling?: string | null
          model_forecast_time?: string | null
          model_color_beginner?: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer?: Database["public"]["Enums"]["risk_color"] | null
          model_risk_missing?: boolean | null
          model_wave_m?: number | null
          model_wave_cmems_m?: number | null
          model_wave_wam_m?: number | null
          model_sea_condition?: string | null
          model_wind_kt?: number | null
          model_wind_icon2i_kt?: number | null
          model_wind_iconeu_kt?: number | null
          model_wind_ecmwf_kt?: number | null
          model_fetched_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_kayak_zone_id_fkey"
            columns: ["kayak_zone_id"]
            isOneToOne: false
            referencedRelation: "kayak_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      sport_levels: {
        Row: {
          code: string
          label: string
          level_order: number
          sport_id: string
        }
        Insert: {
          code: string
          label: string
          level_order: number
          sport_id: string
        }
        Update: {
          code?: string
          label?: string
          level_order?: number
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_levels_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          id: string
          name: string
        }
        Insert: {
          id: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
        Relationships: []
      }
      spot_hourly_history: {
        Row: {
          beginner_color: string | null
          beginner_veto: string | null
          created_at: string
          forecast_time: string
          spot_id: number
          surfer_color: string | null
          surfer_veto: string | null
          swell_wave_direction_deg: number | null
          swell_wave_height_m: number | null
          swell_wave_period_s: number | null
          wave_at_spot_m: number | null
          wave_height_cmems_m: number | null
          wave_height_wam_m: number | null
          wind_direction_deg: number | null
          wind_speed_kt: number | null
          wind_wave_direction_deg: number | null
          wind_wave_height_m: number | null
        }
        Insert: {
          beginner_color?: string | null
          beginner_veto?: string | null
          created_at?: string
          forecast_time: string
          spot_id: number
          surfer_color?: string | null
          surfer_veto?: string | null
          swell_wave_direction_deg?: number | null
          swell_wave_height_m?: number | null
          swell_wave_period_s?: number | null
          wave_at_spot_m?: number | null
          wave_height_cmems_m?: number | null
          wave_height_wam_m?: number | null
          wind_direction_deg?: number | null
          wind_speed_kt?: number | null
          wind_wave_direction_deg?: number | null
          wind_wave_height_m?: number | null
        }
        Update: {
          beginner_color?: string | null
          beginner_veto?: string | null
          created_at?: string
          forecast_time?: string
          spot_id?: number
          surfer_color?: string | null
          surfer_veto?: string | null
          swell_wave_direction_deg?: number | null
          swell_wave_height_m?: number | null
          swell_wave_period_s?: number | null
          wave_at_spot_m?: number | null
          wave_height_cmems_m?: number | null
          wave_height_wam_m?: number | null
          wind_direction_deg?: number | null
          wind_speed_kt?: number | null
          wind_wave_direction_deg?: number | null
          wind_wave_height_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "spot_hourly_history_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_forecast_derived: {
        Row: {
          energy_kj: number | null
          fetched_at: string
          forecast_time: string
          id: number
          is_missing: boolean
          sea_condition: string | null
          spot_id: number
          swell_effective_height_m: number | null
        }
        Insert: {
          energy_kj?: number | null
          fetched_at?: string
          forecast_time: string
          id?: never
          is_missing?: boolean
          sea_condition?: string | null
          spot_id: number
          swell_effective_height_m?: number | null
        }
        Update: {
          energy_kj?: number | null
          fetched_at?: string
          forecast_time?: string
          id?: never
          is_missing?: boolean
          sea_condition?: string | null
          spot_id?: number
          swell_effective_height_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "spot_forecast_derived_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
        ]
      }
      spot_webcams: {
        Row: {
          copertura: string
          distanza_km: number
          nota_mare: string
          spot_id: number
          webcam_id: number
        }
        Insert: {
          copertura: string
          distanza_km: number
          nota_mare: string
          spot_id: number
          webcam_id: number
        }
        Update: {
          copertura?: string
          distanza_km?: number
          nota_mare?: string
          spot_id?: number
          webcam_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "spot_webcams_spot_id_fkey"
            columns: ["spot_id"]
            isOneToOne: false
            referencedRelation: "spots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spot_webcams_webcam_id_fkey"
            columns: ["webcam_id"]
            isOneToOne: false
            referencedRelation: "webcams"
            referencedColumns: ["id"]
          },
        ]
      }
      spots: {
        Row: {
          archived_at: string | null
          bearing_deg: number
          bottom_type: string
          grid_cell_id: number | null
          has_asinara_shielding: boolean
          id: number
          lat: number
          lng: number
          macro_zone: string
          name: string
          notes: string | null
          slug: string
          swell_coverage: Json | null
          swell_window_label: string
          swell_window_max_deg: number
          swell_window_min_deg: number
          swell_window_wraps: boolean
          visibility: string
          webcam_fonte: string | null
          wave_grid_cell_id: number | null
          webcam_url: string | null
        }
        Insert: {
          archived_at?: string | null
          bearing_deg: number
          bottom_type: string
          grid_cell_id?: number | null
          has_asinara_shielding?: boolean
          id?: never
          lat: number
          lng: number
          macro_zone: string
          name: string
          notes?: string | null
          slug: string
          swell_coverage?: Json | null
          swell_window_label: string
          swell_window_max_deg: number
          swell_window_min_deg: number
          swell_window_wraps?: boolean
          visibility: string
          webcam_fonte?: string | null
          wave_grid_cell_id?: number | null
          webcam_url?: string | null
        }
        Update: {
          archived_at?: string | null
          bearing_deg?: number
          bottom_type?: string
          grid_cell_id?: number | null
          has_asinara_shielding?: boolean
          id?: never
          lat?: number
          lng?: number
          macro_zone?: string
          name?: string
          notes?: string | null
          slug?: string
          swell_coverage?: Json | null
          swell_window_label?: string
          swell_window_max_deg?: number
          swell_window_min_deg?: number
          swell_window_wraps?: boolean
          visibility?: string
          webcam_fonte?: string | null
          wave_grid_cell_id?: number | null
          webcam_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spots_grid_cell_id_fkey"
            columns: ["grid_cell_id"]
            isOneToOne: false
            referencedRelation: "grid_cells"
            referencedColumns: ["id"]
          },
        ]
      }
      temperature_points: {
        Row: {
          grid_cell_id: number
          id: number
          lat: number
          lng: number
          measure: string
          name: string
          slug: string
        }
        Insert: {
          grid_cell_id: number
          id?: never
          lat: number
          lng: number
          measure: string
          name: string
          slug: string
        }
        Update: {
          grid_cell_id?: number
          id?: never
          lat?: number
          lng?: number
          measure?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "temperature_points_grid_cell_id_fkey"
            columns: ["grid_cell_id"]
            isOneToOne: false
            referencedRelation: "grid_cells"
            referencedColumns: ["id"]
          },
        ]
      }
      thresholds: {
        Row: {
          assumption_note: string | null
          color: Database["public"]["Enums"]["risk_color"]
          id: number
          is_veto: boolean
          level_code: string | null
          max_inclusive: boolean
          max_value: number | null
          min_inclusive: boolean
          min_value: number | null
          sport_id: string
          variable_code: string
        }
        Insert: {
          assumption_note?: string | null
          color: Database["public"]["Enums"]["risk_color"]
          id?: never
          is_veto?: boolean
          level_code?: string | null
          max_inclusive?: boolean
          max_value?: number | null
          min_inclusive?: boolean
          min_value?: number | null
          sport_id: string
          variable_code: string
        }
        Update: {
          assumption_note?: string | null
          color?: Database["public"]["Enums"]["risk_color"]
          id?: never
          is_veto?: boolean
          level_code?: string | null
          max_inclusive?: boolean
          max_value?: number | null
          min_inclusive?: boolean
          min_value?: number | null
          sport_id?: string
          variable_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "thresholds_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "thresholds_sport_level_fk"
            columns: ["sport_id", "level_code"]
            isOneToOne: false
            referencedRelation: "sport_levels"
            referencedColumns: ["sport_id", "code"]
          },
        ]
      }
      user_sport_levels: {
        Row: {
          id: number
          level_code: string
          sport_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          id?: never
          level_code: string
          sport_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: never
          level_code?: string
          sport_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sport_levels_level_fk"
            columns: ["sport_id", "level_code"]
            isOneToOne: false
            referencedRelation: "sport_levels"
            referencedColumns: ["sport_id", "code"]
          },
          {
            foreignKeyName: "user_sport_levels_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      webcams: {
        Row: {
          codice: string
          frequenza: string
          id: number
          lat: number | null
          lng: number | null
          nome: string
          note_legali: string
          proprietario: string
          termini_url: string
          tipo: string
          updated_at: string
          url: string
          verificato_il: string
        }
        Insert: {
          codice: string
          frequenza: string
          id?: never
          lat?: number | null
          lng?: number | null
          nome: string
          note_legali: string
          proprietario: string
          termini_url: string
          tipo: string
          updated_at?: string
          url: string
          verificato_il: string
        }
        Update: {
          codice?: string
          frequenza?: string
          id?: never
          lat?: number | null
          lng?: number | null
          nome?: string
          note_legali?: string
          proprietario?: string
          termini_url?: string
          tipo?: string
          updated_at?: string
          url?: string
          verificato_il?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      spot_reviews: {
        Args: { p_spot_id: number; p_limit?: number; p_offset?: number }
        Returns: {
          id: number
          started_at: string
          crowd_level: string | null
          perceived_conditions: string | null
          review_wave_band: string | null
          review_wind_band: string | null
          review_sea_quality: string | null
          review_feeling: string | null
          author_name: string
          author_avatar_url: string | null
          author_sessions: number
          author_reviews: number
          author_flagged: boolean
          verified: boolean
          is_mine: boolean
          already_reported: boolean
          total_count: number
        }[]
      }
      register_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string }
        Returns: undefined
      }
      unregister_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      my_hidden_review_ids: {
        Args: Record<string, never>
        Returns: number[]
      }
      is_calibration_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      forecast_error_summary: {
        Args: { p_days?: number | null; p_min_dir_kt?: number }
        Returns: {
          station_code: string
          lead_bin: number
          quantity: string
          model: string
          n: number
          bias: number
          mae: number
        }[]
      }
      calibration_reviews: {
        Args: Record<string, never>
        Returns: {
          id: number
          spot_id: number
          started_at: string
          review_wave_band: string | null
          review_wind_band: string | null
          review_sea_quality: string | null
          review_feeling: string | null
          model_forecast_time: string | null
          model_color_beginner: Database["public"]["Enums"]["risk_color"] | null
          model_color_surfer: Database["public"]["Enums"]["risk_color"] | null
          model_risk_missing: boolean | null
          model_wave_m: number | null
          model_wave_cmems_m: number | null
          model_wave_wam_m: number | null
          model_sea_condition: string | null
          model_wind_kt: number | null
          model_wind_icon2i_kt: number | null
          model_wind_iconeu_kt: number | null
          model_wind_ecmwf_kt: number | null
        }[]
      }
    }
    Enums: {
      risk_color: "verde" | "giallo" | "rosso"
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
      risk_color: ["verde", "giallo", "rosso"],
    },
  },
} as const
