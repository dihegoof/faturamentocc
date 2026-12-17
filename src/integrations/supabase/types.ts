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
      account_invitations: {
        Row: {
          created_at: string
          display_name: string
          email: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          email: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      agenda_imports: {
        Row: {
          created_at: string
          created_count: number
          file_name: string | null
          id: string
          load_date: string | null
          loads_total: number
          matched_count: number
          outside_count: number
          products_total: number
          uploaded_at: string
          uploaded_by: string | null
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_count?: number
          file_name?: string | null
          id?: string
          load_date?: string | null
          loads_total?: number
          matched_count?: number
          outside_count?: number
          products_total?: number
          uploaded_at?: string
          uploaded_by?: string | null
          warnings?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_count?: number
          file_name?: string | null
          id?: string
          load_date?: string | null
          loads_total?: number
          matched_count?: number
          outside_count?: number
          products_total?: number
          uploaded_at?: string
          uploaded_by?: string | null
          warnings?: NonNullable<Json>
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      app_users: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          id: string
          password: string
          profile: string
          username: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          display_name?: string
          id?: string
          password: string
          profile?: string
          username: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          id?: string
          password?: string
          profile?: string
          username?: string
        }
        Relationships: []
      }
      archive_exports: {
        Row: {
          checksum: string | null
          created_at: string
          exported_at: string | null
          history_count: number
          id: string
          loads_count: number
          payload: Json | null
          period_end: string
          period_start: string
          products_count: number
          purge_allowed_at: string | null
          purged_at: string | null
          status: string
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          checksum?: string | null
          created_at?: string
          exported_at?: string | null
          history_count?: number
          id?: string
          loads_count?: number
          payload?: Json | null
          period_end: string
          period_start: string
          products_count?: number
          purge_allowed_at?: string | null
          purged_at?: string | null
          status?: string
          storage_path?: string | null
        }
        Update: {
          checksum?: string | null
          created_at?: string
          exported_at?: string | null
          history_count?: number
          id?: string
          loads_count?: number
          payload?: Json | null
          period_end?: string
          period_start?: string
          products_count?: number
          purge_allowed_at?: string | null
          purged_at?: string | null
          status?: string
          storage_path?: string | null
        }
        Relationships: []
      }
      cargo_history: {
        Row: {
          actor: string | null
          created_at: string
          details: string | null
          event: string
          from_status: string | null
          id: string
          load_id: string
          profile: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          details?: string | null
          event: string
          from_status?: string | null
          id?: string
          load_id: string
          profile?: string | null
          to_status?: string | null
        }
        Update: {
          actor?: string | null
          created_at?: string
          details?: string | null
          event?: string
          from_status?: string | null
          id?: string
          load_id?: string
          profile?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "cargo_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_aguardando_remessa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_alerta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_liquidadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_deleted_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_erro_virada"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_fora_da_agenda"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_mb_sem_dt"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_history_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_pendentes_liquidacao"
            referencedColumns: ["id"]
          },
        ]
      }
      cargo_loads: {
        Row: {
          agenda_import_id: string | null
          carrier: string | null
          corte_reason: string | null
          created_at: string
          cte_received_at: string | null
          cte_requested_at: string | null
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          destination: string | null
          destination_code: string | null
          dt: string | null
          dt_filled_at: string | null
          dt_filled_by: string | null
          dt_original: string | null
          erro_virada_at: string | null
          erro_virada_motivo: string | null
          finalized_at: string | null
          has_divergence: boolean
          has_exit: boolean | null
          id: string
          invoice_numbers: string | null
          linked_at: string | null
          liquidated_at: string | null
          liquidated_by: string | null
          liquidation_export_id: string | null
          liquidation_owner: string | null
          load_date: string
          load_number: string
          observation: string | null
          origin: string | null
          outside_agenda: boolean
          pallet_alert: boolean
          pallet_alert_text: string | null
          pallet_order: string | null
          pallets: number | null
          plate: string | null
          plate_original: string | null
          product_order: string | null
          remessa_confirmed_at: string | null
          resolved_by: string | null
          source: string | null
          status: string
          status_changed_at: string
          wait_started_at: string
        }
        ComputedFields: never
        Insert: {
          agenda_import_id?: string | null
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_filled_at?: string | null
          dt_filled_by?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_divergence?: boolean
          has_exit?: boolean | null
          id?: string
          invoice_numbers?: string | null
          linked_at?: string | null
          liquidated_at?: string | null
          liquidated_by?: string | null
          liquidation_export_id?: string | null
          liquidation_owner?: string | null
          load_date?: string
          load_number: string
          observation?: string | null
          origin?: string | null
          outside_agenda?: boolean
          pallet_alert?: boolean
          pallet_alert_text?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          remessa_confirmed_at?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string
          status_changed_at?: string
          wait_started_at?: string
        }
        Update: {
          agenda_import_id?: string | null
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_filled_at?: string | null
          dt_filled_by?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_divergence?: boolean
          has_exit?: boolean | null
          id?: string
          invoice_numbers?: string | null
          linked_at?: string | null
          liquidated_at?: string | null
          liquidated_by?: string | null
          liquidation_export_id?: string | null
          liquidation_owner?: string | null
          load_date?: string
          load_number?: string
          observation?: string | null
          origin?: string | null
          outside_agenda?: boolean
          pallet_alert?: boolean
          pallet_alert_text?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          remessa_confirmed_at?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string
          status_changed_at?: string
          wait_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cargo_loads_agenda_import_id_fkey"
            columns: ["agenda_import_id"]
            isOneToOne: false
            referencedRelation: "agenda_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_loads_liquidation_export_id_fkey"
            columns: ["liquidation_export_id"]
            isOneToOne: false
            referencedRelation: "liquidation_exports"
            referencedColumns: ["id"]
          },
        ]
      }
      cargo_products: {
        Row: {
          boxes: number | null
          code: string | null
          created_at: string
          description: string | null
          id: string
          load_id: string
        }
        ComputedFields: never
        Insert: {
          boxes?: number | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          load_id: string
        }
        Update: {
          boxes?: number | null
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          load_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "cargo_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_aguardando_remessa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_alerta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_liquidadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_deleted_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_erro_virada"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_fora_da_agenda"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_mb_sem_dt"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cargo_products_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_pendentes_liquidacao"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          center_code: string | null
          cnpj: string | null
          created_at: string
          customer_code: string | null
          id: string
          itinerary: string | null
          name: string
          notes: string | null
          pallet_type: string | null
        }
        ComputedFields: never
        Insert: {
          center_code?: string | null
          cnpj?: string | null
          created_at?: string
          customer_code?: string | null
          id?: string
          itinerary?: string | null
          name: string
          notes?: string | null
          pallet_type?: string | null
        }
        Update: {
          center_code?: string | null
          cnpj?: string | null
          created_at?: string
          customer_code?: string | null
          id?: string
          itinerary?: string | null
          name?: string
          notes?: string | null
          pallet_type?: string | null
        }
        Relationships: []
      }
      cte_contacts: {
        Row: {
          always_cc: boolean
          carrier: string | null
          created_at: string
          email: string
          gets_import: boolean
          id: string
          kind: string
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          always_cc?: boolean
          carrier?: string | null
          created_at?: string
          email: string
          gets_import?: boolean
          id?: string
          kind?: string
          name: string
          phone?: string | null
        }
        Update: {
          always_cc?: boolean
          carrier?: string | null
          created_at?: string
          email?: string
          gets_import?: boolean
          id?: string
          kind?: string
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      devolucao_itens: {
        Row: {
          created_at: string
          descricao_nfd: string | null
          devolucao_id: string
          id: string
          produto_id: string | null
          qtd_conferida: number | null
          qtd_devolvida: number
          sku: string | null
          sku_nfd: string | null
          status_correspondencia: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao_nfd?: string | null
          devolucao_id: string
          id?: string
          produto_id?: string | null
          qtd_conferida?: number | null
          qtd_devolvida: number
          sku?: string | null
          sku_nfd?: string | null
          status_correspondencia?: string
        }
        Update: {
          created_at?: string
          descricao_nfd?: string | null
          devolucao_id?: string
          id?: string
          produto_id?: string | null
          qtd_conferida?: number | null
          qtd_devolvida?: number
          sku?: string | null
          sku_nfd?: string | null
          status_correspondencia?: string
        }
        Relationships: [
          {
            foreignKeyName: "devolucao_itens_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "devolucoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devolucao_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucoes: {
        Row: {
          client_id: string | null
          cnpj_emitente: string | null
          created_at: string
          data_chegou: string
          data_entrada: string | null
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          destino: string | null
          entrada_confirmada_em: string | null
          entrada_registrada_por: string | null
          id: string
          motivo_devolucao: string | null
          numero_nf_referenciada: string
          numero_nfd: string
          obs: string | null
          qtd_devolvida: number | null
          remessa_confirmada_em: string | null
          remessa_confirmada_por: string | null
          remessa_validada_em: string | null
          serie_nfd: string
          sku: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          cnpj_emitente?: string | null
          created_at?: string
          data_chegou?: string
          data_entrada?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destino?: string | null
          entrada_confirmada_em?: string | null
          entrada_registrada_por?: string | null
          id?: string
          motivo_devolucao?: string | null
          numero_nf_referenciada: string
          numero_nfd: string
          obs?: string | null
          qtd_devolvida?: number | null
          remessa_confirmada_em?: string | null
          remessa_confirmada_por?: string | null
          remessa_validada_em?: string | null
          serie_nfd?: string
          sku?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          cnpj_emitente?: string | null
          created_at?: string
          data_chegou?: string
          data_entrada?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destino?: string | null
          entrada_confirmada_em?: string | null
          entrada_registrada_por?: string | null
          id?: string
          motivo_devolucao?: string | null
          numero_nf_referenciada?: string
          numero_nfd?: string
          obs?: string | null
          qtd_devolvida?: number | null
          remessa_confirmada_em?: string | null
          remessa_confirmada_por?: string | null
          remessa_validada_em?: string | null
          serie_nfd?: string
          sku?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devolucoes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      email_group_members: {
        Row: {
          created_at: string | null
          email: string
          group_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          group_id: string
          id?: string
        }
        Update: {
          created_at?: string | null
          email?: string
          group_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "email_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      email_groups: {
        Row: {
          created_at: string | null
          id: string
          kind: string
          name: string
          receives_import: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          kind: string
          name: string
          receives_import?: boolean
        }
        Update: {
          created_at?: string | null
          id?: string
          kind?: string
          name?: string
          receives_import?: boolean
        }
        Relationships: []
      }
      failure_reports: {
        Row: {
          created_at: string
          description: string
          id: string
          reporter: string
          resolved_at: string | null
          route: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          reporter?: string
          resolved_at?: string | null
          route?: string | null
          status?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          reporter?: string
          resolved_at?: string | null
          route?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      liquidation_exports: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          criteria: NonNullable<Json>
          criteria_label: string | null
          exported_at: string
          exported_by: string
          file_name: string | null
          id: string
          loads_count: number
          mode: string
          product_codes: string[]
          status: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          criteria?: NonNullable<Json>
          criteria_label?: string | null
          exported_at?: string
          exported_by: string
          file_name?: string | null
          id?: string
          loads_count?: number
          mode?: string
          product_codes?: string[]
          status?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          criteria?: NonNullable<Json>
          criteria_label?: string | null
          exported_at?: string
          exported_by?: string
          file_name?: string | null
          id?: string
          loads_count?: number
          mode?: string
          product_codes?: string[]
          status?: string
        }
        Relationships: []
      }
      liquidation_items: {
        Row: {
          export_id: string
          load_id: string
        }
        ComputedFields: never
        Insert: {
          export_id: string
          load_id: string
        }
        Update: {
          export_id?: string
          load_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "liquidation_items_export_id_fkey"
            columns: ["export_id"]
            isOneToOne: false
            referencedRelation: "liquidation_exports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "cargo_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_aguardando_remessa"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_alerta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_cargas_liquidadas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_deleted_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_erro_virada"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_fora_da_agenda"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_mb_sem_dt"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "liquidation_items_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "v_pendentes_liquidacao"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          boxes_per_pallet: number
          code: string
          created_at: string
          description: string
          id: string
          sap_code: string | null
          short_name: string | null
        }
        ComputedFields: never
        Insert: {
          boxes_per_pallet?: number
          code: string
          created_at?: string
          description: string
          id?: string
          sap_code?: string | null
          short_name?: string | null
        }
        Update: {
          boxes_per_pallet?: number
          code?: string
          created_at?: string
          description?: string
          id?: string
          sap_code?: string | null
          short_name?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          display_name: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          display_name?: string
          email: string
          id: string
        }
        Update: {
          active?: boolean
          display_name?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_aguardando_remessa: {
        Row: {
          agenda_import_id: string | null
          created_at: string | null
          destination: string | null
          destination_code: string | null
          dt: string | null
          id: string | null
          load_date: string | null
          load_number: string | null
          origin: string | null
          pallets: number | null
        }
        ComputedFields: never
        Insert: {
          agenda_import_id?: string | null
          created_at?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallets?: number | null
        }
        Update: {
          agenda_import_id?: string | null
          created_at?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallets?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cargo_loads_agenda_import_id_fkey"
            columns: ["agenda_import_id"]
            isOneToOne: false
            referencedRelation: "agenda_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      v_cargas_alerta: {
        Row: {
          carrier: string | null
          dt: string | null
          has_divergence: boolean | null
          id: string | null
          load_date: string | null
          load_number: string | null
          outside_agenda: boolean | null
          pallet_alert: boolean | null
          pallet_alert_text: string | null
          pallets: number | null
          plate: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          dt?: string | null
          has_divergence?: boolean | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          outside_agenda?: boolean | null
          pallet_alert?: boolean | null
          pallet_alert_text?: string | null
          pallets?: number | null
          plate?: string | null
        }
        Update: {
          carrier?: string | null
          dt?: string | null
          has_divergence?: boolean | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          outside_agenda?: boolean | null
          pallet_alert?: boolean | null
          pallet_alert_text?: string | null
          pallets?: number | null
          plate?: string | null
        }
        Relationships: []
      }
      v_cargas_liquidadas: {
        Row: {
          carrier: string | null
          criteria_label: string | null
          dt: string | null
          exported_by: string | null
          id: string | null
          liquidated_at: string | null
          liquidated_by: string | null
          load_date: string | null
          load_number: string | null
          pallets: number | null
          plate: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_deleted_loads: {
        Row: {
          carrier: string | null
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          destination: string | null
          dt: string | null
          id: string | null
          load_date: string | null
          load_number: string | null
          origin: string | null
          pallets: number | null
          plate: string | null
          products_count: number | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          dt?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallets?: number | null
          plate?: string | null
          products_count?: never
          status?: string | null
        }
        Update: {
          carrier?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          dt?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallets?: number | null
          plate?: string | null
          products_count?: never
          status?: string | null
        }
        Relationships: []
      }
      v_erro_virada: {
        Row: {
          carrier: string | null
          corte_reason: string | null
          created_at: string | null
          cte_received_at: string | null
          cte_requested_at: string | null
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          destination: string | null
          destination_code: string | null
          dt: string | null
          dt_original: string | null
          erro_virada_at: string | null
          erro_virada_motivo: string | null
          finalized_at: string | null
          has_exit: boolean | null
          id: string | null
          invoice_numbers: string | null
          load_date: string | null
          load_number: string | null
          origin: string | null
          pallet_order: string | null
          pallets: number | null
          plate: string | null
          plate_original: string | null
          product_order: string | null
          resolved_by: string | null
          source: string | null
          status: string | null
          status_changed_at: string | null
          wait_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string | null
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_exit?: boolean | null
          id?: string | null
          invoice_numbers?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string | null
          status_changed_at?: string | null
          wait_started_at?: string | null
        }
        Update: {
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string | null
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_exit?: boolean | null
          id?: string | null
          invoice_numbers?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string | null
          status_changed_at?: string | null
          wait_started_at?: string | null
        }
        Relationships: []
      }
      v_fora_da_agenda: {
        Row: {
          agenda_import_id: string | null
          carrier: string | null
          corte_reason: string | null
          created_at: string | null
          cte_received_at: string | null
          cte_requested_at: string | null
          delete_reason: string | null
          deleted_at: string | null
          deleted_by: string | null
          destination: string | null
          destination_code: string | null
          dt: string | null
          dt_original: string | null
          erro_virada_at: string | null
          erro_virada_motivo: string | null
          finalized_at: string | null
          has_divergence: boolean | null
          has_exit: boolean | null
          id: string | null
          invoice_numbers: string | null
          load_date: string | null
          load_number: string | null
          origin: string | null
          outside_agenda: boolean | null
          pallet_alert: boolean | null
          pallet_alert_text: string | null
          pallet_order: string | null
          pallets: number | null
          plate: string | null
          plate_original: string | null
          product_order: string | null
          remessa_confirmed_at: string | null
          resolved_by: string | null
          source: string | null
          status: string | null
          status_changed_at: string | null
          wait_started_at: string | null
        }
        ComputedFields: never
        Insert: {
          agenda_import_id?: string | null
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string | null
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_divergence?: boolean | null
          has_exit?: boolean | null
          id?: string | null
          invoice_numbers?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          outside_agenda?: boolean | null
          pallet_alert?: boolean | null
          pallet_alert_text?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          remessa_confirmed_at?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string | null
          status_changed_at?: string | null
          wait_started_at?: string | null
        }
        Update: {
          agenda_import_id?: string | null
          carrier?: string | null
          corte_reason?: string | null
          created_at?: string | null
          cte_received_at?: string | null
          cte_requested_at?: string | null
          delete_reason?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          destination?: string | null
          destination_code?: string | null
          dt?: string | null
          dt_original?: string | null
          erro_virada_at?: string | null
          erro_virada_motivo?: string | null
          finalized_at?: string | null
          has_divergence?: boolean | null
          has_exit?: boolean | null
          id?: string | null
          invoice_numbers?: string | null
          load_date?: string | null
          load_number?: string | null
          origin?: string | null
          outside_agenda?: boolean | null
          pallet_alert?: boolean | null
          pallet_alert_text?: string | null
          pallet_order?: string | null
          pallets?: number | null
          plate?: string | null
          plate_original?: string | null
          product_order?: string | null
          remessa_confirmed_at?: string | null
          resolved_by?: string | null
          source?: string | null
          status?: string | null
          status_changed_at?: string | null
          wait_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cargo_loads_agenda_import_id_fkey"
            columns: ["agenda_import_id"]
            isOneToOne: false
            referencedRelation: "agenda_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      v_mb_sem_dt: {
        Row: {
          carrier: string | null
          id: string | null
          load_date: string | null
          load_number: string | null
          pallets: number | null
          plate: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          pallets?: number | null
          plate?: string | null
        }
        Update: {
          carrier?: string | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          pallets?: number | null
          plate?: string | null
        }
        Relationships: []
      }
      v_pendentes_liquidacao: {
        Row: {
          carrier: string | null
          dt: string | null
          finalized_at: string | null
          has_exit: boolean | null
          id: string | null
          load_date: string | null
          load_number: string | null
          pallets: number | null
          plate: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          dt?: string | null
          finalized_at?: string | null
          has_exit?: boolean | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          pallets?: number | null
          plate?: string | null
          status?: string | null
        }
        Update: {
          carrier?: string | null
          dt?: string | null
          finalized_at?: string | null
          has_exit?: boolean | null
          id?: string | null
          load_date?: string | null
          load_number?: string | null
          pallets?: number | null
          plate?: string | null
          status?: string | null
        }
        Relationships: []
      }
      v_pending_archive: {
        Row: {
          cutoff: string | null
          dias_pendentes: number | null
          first_date: string | null
          last_date: string | null
          loads_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      agenda_sync_on: { Args: Record<PropertyKey, never>; Returns: boolean }
      allowed_next_statuses: { Args: { p_current: string }; Returns: string[] }
      archive_period: {
        Args: { p_end: string; p_start: string }
        Returns: string
      }
      confirm_liquidation: {
        Args: { p_confirmed_by: string; p_export_id: string }
        Returns: number
      }
      confirm_load_from_remessa: {
        Args: {
          p_carrier: string
          p_details?: string
          p_dt: string
          p_plate: string
          p_profile?: string
        }
        Returns: string
      }
      diff_load_products: {
        Args: { p_boxes: number[]; p_codes: string[]; p_load_id: string }
        Returns: string[]
      }
      faturamento_emails: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      hard_delete_load: { Args: { p_load_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_agenda_batch: {
        Args: { p_import_id: string; p_loads: Json }
        Returns: Json
      }
      import_emails: { Args: Record<PropertyKey, never>; Returns: string[] }
      match_agenda_by_dt: {
        Args: { p_dts: string[] }
        Returns: {
          carrier_db: string
          confirmed: boolean
          dt: string
          load_id: string
          load_number: string
          plate_db: string
          status: string
        }[]
      }
      my_liquidation_pendings: {
        Args: { p_user: string }
        Returns: {
          criteria_label: string
          exported_at: string
          exported_by: string
          file_name: string
          id: string
          loads_count: number
          mine: boolean
        }[]
      }
      norm_plate: { Args: { p: string }; Returns: string }
      plate_pallet_alert: { Args: { p_plate: string }; Returns: string }
      plate_pallet_history: {
        Args: { p_limit?: number; p_plate: string }
        Returns: {
          boxes_total: number
          carrier: string
          load_date: string
          load_number: string
          pallets: number
          products_count: number
          vehicle_capacity: number
        }[]
      }
      platform_has_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      purge_archived: { Args: { p_archive_id: string }; Returns: number }
      purge_in_progress: { Args: Record<PropertyKey, never>; Returns: boolean }
      register_liquidation_export: {
        Args: {
          p_criteria?: Json
          p_criteria_label?: string
          p_exported_by: string
          p_file_name?: string
          p_load_ids: string[]
          p_mode?: string
        }
        Returns: string
      }
      restore_load: { Args: { p_load_id: string }; Returns: undefined }
      retention_cutoff: { Args: Record<PropertyKey, never>; Returns: string }
      set_mb_dt: {
        Args: { p_by: string; p_dt: string; p_load_id: string }
        Returns: undefined
      }
      set_setting: {
        Args: { p_by?: string; p_key: string; p_value: string }
        Returns: undefined
      }
      setting: { Args: { p_default?: string; p_key: string }; Returns: string }
      soft_delete_load: {
        Args: { p_deleted_by?: string; p_load_id: string; p_reason?: string }
        Returns: undefined
      }
      virada_do_dia: { Args: { p_date?: string }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "faturamento" | "remessa"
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
      app_role: ["admin", "faturamento", "remessa"],
    },
  },
} as const
