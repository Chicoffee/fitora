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
      addresses: {
        Row: {
          barangay: string
          city: string
          created_at: string
          phone_number: string
          province: string
          region: string
          street_address: string
          updated_at: string
          user_id: string
        }
        Insert: {
          barangay: string
          city: string
          created_at?: string
          phone_number: string
          province: string
          region: string
          street_address: string
          updated_at?: string
          user_id: string
        }
        Update: {
          barangay?: string
          city?: string
          created_at?: string
          phone_number?: string
          province?: string
          region?: string
          street_address?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          category_id: string
          category_name: string
          created_at: string
          description: string
          updated_at: string
        }
        Insert: {
          category_id?: string
          category_name: string
          created_at?: string
          description?: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          category_name?: string
          created_at?: string
          description?: string
          updated_at?: string
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          customer_id: string
          item_id: string
        }
        Insert: {
          created_at?: string
          customer_id?: string
          item_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
        ]
      }
      item_images: {
        Row: {
          created_at: string
          display_order: number
          image_id: string
          is_primary: boolean
          item_id: string
          storage_path: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_order?: number
          image_id?: string
          is_primary?: boolean
          item_id: string
          storage_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          image_id?: string
          is_primary?: boolean
          item_id?: string
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_images_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
        ]
      }
      item_variants: {
        Row: {
          color: string
          created_at: string
          item_id: string
          quantity: number
          size: string
          status: Database["public"]["Enums"]["variant_status"]
          updated_at: string
          variant_id: string
        }
        Insert: {
          color: string
          created_at?: string
          item_id: string
          quantity?: number
          size: string
          status?: Database["public"]["Enums"]["variant_status"]
          updated_at?: string
          variant_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          item_id?: string
          quantity?: number
          size?: string
          status?: Database["public"]["Enums"]["variant_status"]
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_variants_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
        ]
      }
      items: {
        Row: {
          category_id: string
          condition: Database["public"]["Enums"]["item_condition"]
          created_at: string
          description: string
          item_id: string
          item_name: string
          rental_price: number
          security_deposit: number
          shop_id: string
          size_guide: Json | null
          status: Database["public"]["Enums"]["item_status"]
          updated_at: string
        }
        Insert: {
          category_id: string
          condition?: Database["public"]["Enums"]["item_condition"]
          created_at?: string
          description?: string
          item_id?: string
          item_name: string
          rental_price: number
          security_deposit?: number
          shop_id: string
          size_guide?: Json | null
          status?: Database["public"]["Enums"]["item_status"]
          updated_at?: string
        }
        Update: {
          category_id?: string
          condition?: Database["public"]["Enums"]["item_condition"]
          created_at?: string
          description?: string
          item_id?: string
          item_name?: string
          rental_price?: number
          security_deposit?: number
          shop_id?: string
          size_guide?: Json | null
          status?: Database["public"]["Enums"]["item_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "items_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["shop_id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_key: string
          kind: string
          notification_id: string
          read_at: string | null
          recipient_id: string
          rental_id: string
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          event_key: string
          kind: string
          notification_id?: string
          read_at?: string | null
          recipient_id: string
          rental_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          event_key?: string
          kind?: string
          notification_id?: string
          read_at?: string | null
          recipient_id?: string
          rental_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          is_simulated: boolean
          paid_at: string | null
          payment_id: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          reference_number: string
          rental_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          is_simulated?: boolean
          paid_at?: string | null
          payment_id?: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          reference_number: string
          rental_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          is_simulated?: boolean
          paid_at?: string | null
          payment_id?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reference_number?: string
          rental_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          first_name: string
          id: string
          last_name: string
          phone_number: string | null
          profile_image_path: string | null
          role: Database["public"]["Enums"]["profile_role"]
          updated_at: string
          username: string
        }
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          first_name: string
          id: string
          last_name: string
          phone_number?: string | null
          profile_image_path?: string | null
          role?: Database["public"]["Enums"]["profile_role"]
          updated_at?: string
          username: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          first_name?: string
          id?: string
          last_name?: string
          phone_number?: string | null
          profile_image_path?: string | null
          role?: Database["public"]["Enums"]["profile_role"]
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          issued_at: string
          receipt_id: string
          receipt_reference: string
          rental_id: string
        }
        Insert: {
          issued_at?: string
          receipt_id?: string
          receipt_reference: string
          rental_id: string
        }
        Update: {
          issued_at?: string
          receipt_id?: string
          receipt_reference?: string
          rental_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      rental_items: {
        Row: {
          agreed_rental_price: number
          created_at: string
          item_id: string
          quantity: number
          rental_days: number
          rental_id: string
          rental_item_id: string
          subtotal: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          agreed_rental_price: number
          created_at?: string
          item_id: string
          quantity: number
          rental_days: number
          rental_id: string
          rental_item_id?: string
          subtotal?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          agreed_rental_price?: number
          created_at?: string
          item_id?: string
          quantity?: number
          rental_days?: number
          rental_id?: string
          rental_item_id?: string
          subtotal?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "rental_items_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_items_variant_item_fk"
            columns: ["variant_id", "item_id"]
            isOneToOne: false
            referencedRelation: "item_variants"
            referencedColumns: ["variant_id", "item_id"]
          },
        ]
      }
      rental_qr_codes: {
        Row: {
          created_at: string
          expires_at: string
          purpose: string
          qr_id: string
          rental_id: string
          status: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          expires_at: string
          purpose: string
          qr_id?: string
          rental_id: string
          status?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          purpose?: string
          qr_id?: string
          rental_id?: string
          status?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_qr_codes_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      rentals: {
        Row: {
          booking_request_id: string | null
          completed_at: string | null
          created_at: string
          customer_id: string
          delivery_address: string | null
          delivery_fee: number
          deposit_amount: number
          fulfillment_method: Database["public"]["Enums"]["fulfillment_method"]
          payment_closed_at: string | null
          payment_closed_by: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          penalty_amount: number
          picked_up_at: string | null
          pickup_condition: string | null
          rental_id: string
          rental_start_date: string
          rental_status: Database["public"]["Enums"]["rental_status"]
          reservation_reference: string
          return_date: string
          service_fee: number
          shop_id: string
          subtotal: number
          total_amount: number
          updated_at: string
        }
        Insert: {
          booking_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_id: string
          delivery_address?: string | null
          delivery_fee?: number
          deposit_amount?: number
          fulfillment_method?: Database["public"]["Enums"]["fulfillment_method"]
          payment_closed_at?: string | null
          payment_closed_by?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          penalty_amount?: number
          picked_up_at?: string | null
          pickup_condition?: string | null
          rental_id?: string
          rental_start_date: string
          rental_status?: Database["public"]["Enums"]["rental_status"]
          reservation_reference?: string
          return_date: string
          service_fee?: number
          shop_id: string
          subtotal?: number
          total_amount?: number
          updated_at?: string
        }
        Update: {
          booking_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          customer_id?: string
          delivery_address?: string | null
          delivery_fee?: number
          deposit_amount?: number
          fulfillment_method?: Database["public"]["Enums"]["fulfillment_method"]
          payment_closed_at?: string | null
          payment_closed_by?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          penalty_amount?: number
          picked_up_at?: string | null
          pickup_condition?: string | null
          rental_id?: string
          rental_start_date?: string
          rental_status?: Database["public"]["Enums"]["rental_status"]
          reservation_reference?: string
          return_date?: string
          service_fee?: number
          shop_id?: string
          subtotal?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_payment_closed_by_fkey"
            columns: ["payment_closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["shop_id"]
          },
        ]
      }
      returns: {
        Row: {
          condition_after: string
          condition_before: string
          created_at: string
          damage_fee: number
          late_daily_rate: number
          late_days: number
          late_fee: number
          notes: string
          processed_by: string
          rental_id: string
          return_id: string
          returned_at: string
        }
        Insert: {
          condition_after: string
          condition_before: string
          created_at?: string
          damage_fee: number
          late_daily_rate: number
          late_days: number
          late_fee: number
          notes?: string
          processed_by: string
          rental_id: string
          return_id?: string
          returned_at?: string
        }
        Update: {
          condition_after?: string
          condition_before?: string
          created_at?: string
          damage_fee?: number
          late_daily_rate?: number
          late_days?: number
          late_fee?: number
          notes?: string
          processed_by?: string
          rental_id?: string
          return_id?: string
          returned_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "returns_processed_by_fkey"
            columns: ["processed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string
          created_at: string
          customer_id: string
          item_id: string
          rating: number
          rental_id: string
          review_id: string
        }
        Insert: {
          comment?: string
          created_at?: string
          customer_id?: string
          item_id: string
          rating: number
          rental_id: string
          review_id?: string
        }
        Update: {
          comment?: string
          created_at?: string
          customer_id?: string
          item_id?: string
          rating?: number
          rental_id?: string
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "reviews_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      shop_applications: {
        Row: {
          address: string
          applicant_id: string
          application_id: string
          closing_time: string
          created_at: string
          decision_note: string | null
          description: string
          email: string
          opening_time: string
          phone_number: string
          reviewed_at: string | null
          shop_id: string | null
          shop_name: string
          status: string
        }
        Insert: {
          address: string
          applicant_id?: string
          application_id?: string
          closing_time: string
          created_at?: string
          decision_note?: string | null
          description?: string
          email: string
          opening_time: string
          phone_number: string
          reviewed_at?: string | null
          shop_id?: string | null
          shop_name: string
          status?: string
        }
        Update: {
          address?: string
          applicant_id?: string
          application_id?: string
          closing_time?: string
          created_at?: string
          decision_note?: string | null
          description?: string
          email?: string
          opening_time?: string
          phone_number?: string
          reviewed_at?: string | null
          shop_id?: string | null
          shop_name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_applications_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["shop_id"]
          },
        ]
      }
      shops: {
        Row: {
          address: string
          closing_time: string
          cover_image_path: string | null
          created_at: string
          description: string
          email: string | null
          latitude: number | null
          logo_path: string | null
          longitude: number | null
          opening_time: string
          owner_id: string
          phone_number: string | null
          shop_id: string
          shop_name: string
          shop_status: Database["public"]["Enums"]["shop_status"]
          updated_at: string
        }
        Insert: {
          address: string
          closing_time?: string
          cover_image_path?: string | null
          created_at?: string
          description?: string
          email?: string | null
          latitude?: number | null
          logo_path?: string | null
          longitude?: number | null
          opening_time?: string
          owner_id: string
          phone_number?: string | null
          shop_id?: string
          shop_name: string
          shop_status?: Database["public"]["Enums"]["shop_status"]
          updated_at?: string
        }
        Update: {
          address?: string
          closing_time?: string
          cover_image_path?: string | null
          created_at?: string
          description?: string
          email?: string | null
          latitude?: number | null
          logo_path?: string | null
          longitude?: number | null
          opening_time?: string
          owner_id?: string
          phone_number?: string | null
          shop_id?: string
          shop_name?: string
          shop_status?: Database["public"]["Enums"]["shop_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shops_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirm_pickup_qr: {
        Args: { p_rental_id: string; p_shop_id: string; p_token: string }
        Returns: undefined
      }
      create_pickup_rental: {
        Args: {
          p_quantity?: number
          p_return_date: string
          p_start_date: string
          p_variant_id: string
        }
        Returns: string
      }
      customer_cancel_rental: {
        Args: { p_rental_id: string }
        Returns: undefined
      }
      customer_pickup_qr: {
        Args: { p_rental_id: string }
        Returns: {
          expires_at: string
          token: string
        }[]
      }
      item_rating_stats: {
        Args: { p_item_ids: string[] }
        Returns: {
          item_id: string
          rating: number
          review_count: number
        }[]
      }
      item_review_feed: {
        Args: { p_item_id: string; p_offset?: number }
        Returns: {
          comment: string
          created_at: string
          rating: number
          review_id: string
        }[]
      }
      owner_analytics: {
        Args: { p_shop_id: string }
        Returns: {
          active_rentals: number
          completed_rentals: number
          overdue_rentals: number
          pending_rentals: number
          popular_items: Json
          revenue: number
          total_rentals: number
        }[]
      }
      owner_booking_customers: {
        Args: { p_rental_ids?: string[]; p_shop_id: string }
        Returns: {
          saved_address: string
          first_name: string
          last_name: string
          phone_number: string
          rental_id: string
        }[]
      }
      owner_booking_decision: {
        Args: { p_decision: string; p_rental_id: string }
        Returns: undefined
      }
      owner_dashboard: {
        Args: { p_shop_id: string }
        Returns: {
          active_rentals: number
          paid_amount: number
          to_pick_up: number
          to_return: number
          total_bookings: number
        }[]
      }
      owner_record_return: {
        Args: {
          p_condition_after: string
          p_damage_fee: number
          p_late_daily_rate: number
          p_notes: string
          p_rental_id: string
        }
        Returns: string
      }
      owner_remove_item: {
        Args: { p_item_id: string; p_shop_id: string }
        Returns: string
      }
      owner_rental_transition: {
        Args: { p_next: string; p_rental_id: string }
        Returns: undefined
      }
      owner_resolve_payment: {
        Args: { p_action: string; p_rental_id: string }
        Returns: undefined
      }
      owner_save_item: {
        Args: {
          p_images: Json
          p_item: Json
          p_item_id: string
          p_shop_id: string
          p_variants: Json
        }
        Returns: string
      }
      rental_calendar: {
        Args: { p_from: string; p_to: string; p_variant_id: string }
        Returns: {
          available_quantity: number
          calendar_date: string
        }[]
      }
      rental_quote: {
        Args: {
          p_fulfillment: Database["public"]["Enums"]["fulfillment_method"]
          p_quantity: number
          p_return_date: string
          p_start_date: string
          p_variant_id: string
        }
        Returns: {
          available_quantity: number
          daily_price: number
          delivery_fee: number
          deposit_amount: number
          rental_days: number
          request_id: string
          service_fee: number
          subtotal: number
          total_amount: number
        }[]
      }
      reserve_rental: {
        Args: {
          p_delivery_address: string
          p_expected_total: number
          p_fulfillment: Database["public"]["Enums"]["fulfillment_method"]
          p_payment_method: Database["public"]["Enums"]["payment_method"]
          p_quantity: number
          p_request_id: string
          p_return_date: string
          p_start_date: string
          p_variant_id: string
        }
        Returns: string
      }
      verify_pickup_qr: {
        Args: { p_rental_id: string; p_shop_id: string; p_token: string }
        Returns: string
      }
    }
    Enums: {
      account_status: "active" | "suspended" | "deactivated"
      fulfillment_method: "pickup" | "delivery"
      item_condition: "new" | "excellent" | "good" | "fair"
      item_status: "draft" | "available" | "unavailable" | "archived"
      payment_method: "cash" | "gcash" | "maya" | "qr_ph"
      payment_status:
        | "unpaid"
        | "pending"
        | "paid"
        | "partially_refunded"
        | "refunded"
        | "failed"
        | "voided"
      profile_role: "customer" | "shop_owner" | "admin"
      rental_status:
        | "pending"
        | "confirmed"
        | "picked_up"
        | "returned"
        | "completed"
        | "cancelled"
        | "rejected"
        | "expired"
        | "ready_for_pickup"
        | "rented"
      shop_status: "draft" | "active" | "suspended" | "closed"
      variant_status: "available" | "unavailable" | "archived"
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
      account_status: ["active", "suspended", "deactivated"],
      fulfillment_method: ["pickup", "delivery"],
      item_condition: ["new", "excellent", "good", "fair"],
      item_status: ["draft", "available", "unavailable", "archived"],
      payment_method: ["cash", "gcash", "maya", "qr_ph"],
      payment_status: [
        "unpaid",
        "pending",
        "paid",
        "partially_refunded",
        "refunded",
        "failed",
        "voided",
      ],
      profile_role: ["customer", "shop_owner", "admin"],
      rental_status: [
        "pending",
        "confirmed",
        "picked_up",
        "returned",
        "completed",
        "cancelled",
        "rejected",
        "expired",
        "ready_for_pickup",
        "rented",
      ],
      shop_status: ["draft", "active", "suspended", "closed"],
      variant_status: ["available", "unavailable", "archived"],
    },
  },
} as const
