export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      app_settings: {
        Row: {
          coin_discount: number;
          id: boolean;
          vip_discount: number;
        };
        ComputedFields: never;
        Insert: {
          coin_discount?: number;
          id?: boolean;
          vip_discount?: number;
        };
        Update: {
          coin_discount?: number;
          id?: boolean;
          vip_discount?: number;
        };
        Relationships: [];
      };
      avisos_eb: {
        Row: {
          autor_nick: string;
          categoria: string;
          criado_em: string;
          dados: NonNullable<Json>;
          id: string;
          mensagem: string;
          tipo: string;
          titulo: string;
        };
        ComputedFields: never;
        Insert: {
          autor_nick: string;
          categoria: string;
          criado_em?: string;
          dados?: NonNullable<Json>;
          id?: string;
          mensagem: string;
          tipo?: string;
          titulo: string;
        };
        Update: {
          autor_nick?: string;
          categoria?: string;
          criado_em?: string;
          dados?: NonNullable<Json>;
          id?: string;
          mensagem?: string;
          tipo?: string;
          titulo?: string;
        };
        Relationships: [];
      };
      bank_ledger: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          note: string;
          order_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          created_by: string;
          id?: string;
          kind: string;
          note?: string;
          order_id?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          note?: string;
          order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bank_ledger_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "pix_orders";
            referencedColumns: ["id"];
          },
        ];
      };
      pix_orders: {
        Row: {
          amount_cents: number;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          discount_pct: number;
          division: string | null;
          id: string;
          product_id: string;
          product_name: string;
          proof_path: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          discount_pct?: number;
          division?: string | null;
          id?: string;
          product_id: string;
          product_name: string;
          proof_path: string;
          status?: string;
          user_id: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          discount_pct?: number;
          division?: string | null;
          id?: string;
          product_id?: string;
          product_name?: string;
          proof_path?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pix_orders_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "vip_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pix_orders_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          banned: boolean;
          cdp_cleared: boolean;
          coins: number;
          created_at: string;
          discord_code: string | null;
          discord_username: string | null;
          display_name: string | null;
          division: string | null;
          equipped_frame: string | null;
          equipped_tag: string | null;
          extra_data: NonNullable<Json>;
          group_role: string | null;
          id: string;
          last_daily_claim: string | null;
          nick: string;
          rank: string;
          rank_since: string;
          roblox_id: number | null;
          spins: number;
          war_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          banned?: boolean;
          cdp_cleared?: boolean;
          coins?: number;
          created_at?: string;
          discord_code?: string | null;
          discord_username?: string | null;
          display_name?: string | null;
          division?: string | null;
          equipped_frame?: string | null;
          equipped_tag?: string | null;
          extra_data?: NonNullable<Json>;
          group_role?: string | null;
          id: string;
          last_daily_claim?: string | null;
          nick: string;
          rank?: string;
          rank_since?: string;
          roblox_id?: number | null;
          spins?: number;
          war_name?: string | null;
        };
        Update: {
          banned?: boolean;
          cdp_cleared?: boolean;
          coins?: number;
          created_at?: string;
          discord_code?: string | null;
          discord_username?: string | null;
          display_name?: string | null;
          division?: string | null;
          equipped_frame?: string | null;
          equipped_tag?: string | null;
          extra_data?: NonNullable<Json>;
          group_role?: string | null;
          id?: string;
          last_daily_claim?: string | null;
          nick?: string;
          rank?: string;
          rank_since?: string;
          roblox_id?: number | null;
          spins?: number;
          war_name?: string | null;
        };
        Relationships: [];
      };
      promo_codes: {
        Row: {
          code: string;
          coins: number;
          created_at: string;
          created_by: string;
          id: string;
          max_uses: number;
          reward_kind: string;
          uses: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          coins?: number;
          created_at?: string;
          created_by: string;
          id?: string;
          max_uses: number;
          reward_kind: string;
          uses?: number;
        };
        Update: {
          code?: string;
          coins?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          max_uses?: number;
          reward_kind?: string;
          uses?: number;
        };
        Relationships: [];
      };
      promo_redemptions: {
        Row: {
          code_id: string;
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_id: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          code_id?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_code_id_fkey";
            columns: ["code_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_redemptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      promotions: {
        Row: {
          created_at: string;
          id: string;
          instructor_id: string;
          kind: string;
          new_division: string | null;
          new_rank: string;
          old_division: string | null;
          old_rank: string | null;
          player_id: string | null;
          player_nick: string;
          proof_path: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          instructor_id: string;
          kind?: string;
          new_division?: string | null;
          new_rank: string;
          old_division?: string | null;
          old_rank?: string | null;
          player_id?: string | null;
          player_nick: string;
          proof_path: string;
          reason: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          instructor_id?: string;
          kind?: string;
          new_division?: string | null;
          new_rank?: string;
          old_division?: string | null;
          old_rank?: string | null;
          player_id?: string | null;
          player_nick?: string;
          proof_path?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promotions_instructor_id_fkey";
            columns: ["instructor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promotions_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      roulette_prizes: {
        Row: {
          rank: string;
          tier: string;
          weight: number;
        };
        ComputedFields: never;
        Insert: {
          rank: string;
          tier: string;
          weight: number;
        };
        Update: {
          rank?: string;
          tier?: string;
          weight?: number;
        };
        Relationships: [];
      };
      roulette_spins: {
        Row: {
          applied: boolean;
          created_at: string;
          id: string;
          rank: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          applied: boolean;
          created_at?: string;
          id?: string;
          rank: string;
          user_id: string;
        };
        Update: {
          applied?: boolean;
          created_at?: string;
          id?: string;
          rank?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "roulette_spins_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      shop_items: {
        Row: {
          id: string;
          kind: string;
          name: string;
          price: number;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          kind: string;
          name: string;
          price: number;
          sort?: number;
        };
        Update: {
          id?: string;
          kind?: string;
          name?: string;
          price?: number;
          sort?: number;
        };
        Relationships: [];
      };
      training_attendance: {
        Row: {
          created_at: string;
          id: string;
          training_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          training_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          training_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "training_attendance_training_id_fkey";
            columns: ["training_id"];
            isOneToOne: false;
            referencedRelation: "trainings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "training_attendance_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      trainings: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          location: string;
          starts_at: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          location?: string;
          starts_at: string;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          location?: string;
          starts_at?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trainings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_items: {
        Row: {
          created_at: string;
          item_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          item_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          item_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_items_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "shop_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_items_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      vip_products: {
        Row: {
          description: string;
          id: string;
          kind: string;
          name: string;
          price_cents: number;
          sort: number;
          spins: number;
        };
        ComputedFields: never;
        Insert: {
          description?: string;
          id: string;
          kind: string;
          name: string;
          price_cents: number;
          sort?: number;
          spins?: number;
        };
        Update: {
          description?: string;
          id?: string;
          kind?: string;
          name?: string;
          price_cents?: number;
          sort?: number;
          spins?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_clear_cdp: { Args: { _user: string }; Returns: undefined };
      admin_set_ban: {
        Args: { _banned: boolean; _user: string };
        Returns: undefined;
      };
      approve_pix_order: { Args: { _order: string }; Returns: undefined };
      buy_item: { Args: { _item: string }; Returns: number };
      can_post_avisos: { Args: { _user_id: string }; Returns: boolean };
      can_register_actions: { Args: { _user_id: string }; Returns: boolean };
      claim_daily: { Args: Record<PropertyKey, never>; Returns: number };
      create_pix_order: {
        Args: { _division?: string; _product: string; _proof_path: string };
        Returns: string;
      };
      current_member: {
        Args: Record<PropertyKey, never>;
        Returns: {
          banned: boolean;
          cdp_cleared: boolean;
          coins: number;
          created_at: string;
          discord_code: string | null;
          discord_username: string | null;
          display_name: string | null;
          division: string | null;
          equipped_frame: string | null;
          equipped_tag: string | null;
          extra_data: NonNullable<Json>;
          group_role: string | null;
          id: string;
          last_daily_claim: string | null;
          nick: string;
          rank: string;
          rank_since: string;
          roblox_id: number | null;
          spins: number;
          war_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      discounted: { Args: { _pct: number; _price: number }; Returns: number };
      division_list: { Args: Record<PropertyKey, never>; Returns: string[] };
      equip_item: {
        Args: { _item?: string; _kind: string };
        Returns: undefined;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: { _user_id: string }; Returns: boolean };
      is_creator: { Args: { _user_id: string }; Returns: boolean };
      is_owner: { Args: { _user_id: string }; Returns: boolean };
      link_discord: {
        Args: { _code: string; _username: string };
        Returns: string;
      };
      rank_list: { Args: Record<PropertyKey, never>; Returns: string[] };
      rank_position: { Args: { _rank: string }; Returns: number };
      redeem_code: { Args: { _code: string }; Returns: Json };
      register_withdrawal: {
        Args: { _amount_cents: number; _note?: string };
        Returns: undefined;
      };
      reject_pix_order: { Args: { _order: string }; Returns: undefined };
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined };
      set_discounts: {
        Args: { _coin: number; _vip: number };
        Returns: undefined;
      };
      set_war_name: { Args: { _name?: string }; Returns: undefined };
      spin_roulette: { Args: Record<PropertyKey, never>; Returns: Json };
      touch_presence: { Args: Record<PropertyKey, never>; Returns: undefined };
      unlink_discord: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Enums: {
      app_role: "instructor" | "admin" | "owner";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["instructor", "admin", "owner"],
    },
  },
} as const;
