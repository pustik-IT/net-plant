// File ini dihasilkan oleh: supabase gen types typescript --project-id <id> > src/types/database.types.ts
// Jangan diedit manual.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      price_items: {
        Row: {
          id: string
          organization_id: string
          item_key: string
          label: string
          unit: string
          unit_price: number
          quantity: number | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          item_key: string
          label: string
          unit?: string
          unit_price?: number
          quantity?: number | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          item_key?: string
          label?: string
          unit?: string
          unit_price?: number
          quantity?: number | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_status_events: {
        Row: {
          id: number
          organization_id: string
          device_id: string
          online: boolean
          at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          organization_id?: string
          device_id: string
          online: boolean
          at?: string
        }
        Update: {
          id?: number
          organization_id?: string
          device_id?: string
          online?: boolean
          at?: string
        }
        Relationships: []
      }
      device_monitor: {
        Row: {
          device_id: string
          organization_id: string
          enabled: boolean
          online: boolean | null
          rtt_ms: number | null
          last_check_at: string | null
          last_seen_at: string | null
          agent_id: string | null
        }
        ComputedFields: never
        Insert: {
          device_id: string
          organization_id?: string
          enabled?: boolean
          online?: boolean | null
          rtt_ms?: number | null
          last_check_at?: string | null
          last_seen_at?: string | null
          agent_id?: string | null
        }
        Update: {
          device_id?: string
          organization_id?: string
          enabled?: boolean
          online?: boolean | null
          rtt_ms?: number | null
          last_check_at?: string | null
          last_seen_at?: string | null
          agent_id?: string | null
        }
        Relationships: []
      }
      agent_tokens: {
        Row: {
          id: string
          organization_id: string
          name: string
          token_hash: string
          token_hint: string | null
          created_by: string | null
          created_at: string
          last_used_at: string | null
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          name: string
          token_hash: string
          token_hint?: string | null
          created_by?: string | null
          created_at?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          token_hash?: string
          token_hint?: string | null
          created_by?: string | null
          created_at?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Relationships: []
      }
      maintenance_logs: {
        Row: {
          id: string
          organization_id: string
          device_id: string
          performed_at: string
          kind: string
          description: string
          technician: string | null
          performed_by: string | null
          cost: number | null
          downtime_minutes: number | null
          firmware_version: string | null
          next_due: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          device_id: string
          performed_at?: string
          kind: string
          description: string
          technician?: string | null
          performed_by?: string | null
          cost?: number | null
          downtime_minutes?: number | null
          firmware_version?: string | null
          next_due?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          device_id?: string
          performed_at?: string
          kind?: string
          description?: string
          technician?: string | null
          performed_by?: string | null
          cost?: number | null
          downtime_minutes?: number | null
          firmware_version?: string | null
          next_due?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      vlans: {
        Row: {
          id: string
          organization_id: string
          vlan_id: number
          name: string
          subnet: string | null
          gateway: string | null
          dhcp_start: string | null
          dhcp_end: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          vlan_id: number
          name: string
          subnet?: string | null
          gateway?: string | null
          dhcp_start?: string | null
          dhcp_end?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          vlan_id?: number
          name?: string
          subnet?: string | null
          gateway?: string | null
          dhcp_start?: string | null
          dhcp_end?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      walls: {
        Row: {
          id: string
          organization_id: string
          floor_id: string
          points: Json
          material: string
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          floor_id: string
          points: Json
          material?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          floor_id?: string
          points?: Json
          material?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      wifi_scan_results: {
        Row: {
          id: string
          organization_id: string
          scan_id: string
          ssid: string
          bssid: string
          band: Database['public']['Enums']['wifi_band']
          channel: number
          width: number
          freq_start: number | null
          freq_end: number | null
          rssi: number
          security: string | null
          standard: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          scan_id: string
          ssid?: string
          bssid: string
          band: Database['public']['Enums']['wifi_band']
          channel: number
          width?: number
          freq_start?: number | null
          freq_end?: number | null
          rssi: number
          security?: string | null
          standard?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          scan_id?: string
          ssid?: string
          bssid?: string
          band?: Database['public']['Enums']['wifi_band']
          channel?: number
          width?: number
          freq_start?: number | null
          freq_end?: number | null
          rssi?: number
          security?: string | null
          standard?: string | null
        }
        Relationships: []
      }
      wifi_scans: {
        Row: {
          id: string
          organization_id: string
          floor_id: string | null
          pos_x: number | null
          pos_y: number | null
          location: string | null
          source: string
          scanned_at: string
          created_by: string | null
          notes: string | null
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string
          floor_id?: string | null
          pos_x?: number | null
          pos_y?: number | null
          location?: string | null
          source?: string
          scanned_at?: string
          created_by?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          floor_id?: string | null
          pos_x?: number | null
          pos_y?: number | null
          location?: string | null
          source?: string
          scanned_at?: string
          created_by?: string | null
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      ssids: {
        Row: {
          vlan_id: string | null
          bands: Database['public']['Enums']['wifi_band'][]
          hidden: boolean
          id: string
          organization_id: string
          name: string
          security: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          vlan_id?: string | null
          bands?: Database['public']['Enums']['wifi_band'][]
          hidden?: boolean
          id?: string
          organization_id?: string
          name: string
          security?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          vlan_id?: string | null
          bands?: Database['public']['Enums']['wifi_band'][]
          hidden?: boolean
          id?: string
          organization_id?: string
          name?: string
          security?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_ports: {
        Row: {
          vlan_mode: string | null
          pvid: number | null
          tagged_vlans: string | null
          id: string
          organization_id: string
          device_id: string
          name: string
          position: number
          kind: string
          speed: string | null
          poe: boolean
          description: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          vlan_mode?: string | null
          pvid?: number | null
          tagged_vlans?: string | null
          id?: string
          organization_id?: string
          device_id: string
          name: string
          position?: number
          kind?: string
          speed?: string | null
          poe?: boolean
          description?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          vlan_mode?: string | null
          pvid?: number | null
          tagged_vlans?: string | null
          id?: string
          organization_id?: string
          device_id?: string
          name?: string
          position?: number
          kind?: string
          speed?: string | null
          poe?: boolean
          description?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ap_models: {
        Row: {
          power_max_w: number | null
          brand: string
          coverage_area_m2: number | null
          created_at: string
          datasheet_url: string | null
          gain_24: number | null
          gain_5: number | null
          gain_6: number | null
          id: string
          max_clients: number | null
          max_tx_24: number | null
          max_tx_5: number | null
          max_tx_6: number | null
          model: string
          notes: string | null
          organization_id: string | null
          updated_at: string
          wifi_standard: string | null
        }
        ComputedFields: never
        Insert: {
          power_max_w?: number | null
          brand: string
          coverage_area_m2?: number | null
          created_at?: string
          datasheet_url?: string | null
          gain_24?: number | null
          gain_5?: number | null
          gain_6?: number | null
          id?: string
          max_clients?: number | null
          max_tx_24?: number | null
          max_tx_5?: number | null
          max_tx_6?: number | null
          model: string
          notes?: string | null
          organization_id?: string | null
          updated_at?: string
          wifi_standard?: string | null
        }
        Update: {
          power_max_w?: number | null
          brand?: string
          coverage_area_m2?: number | null
          created_at?: string
          datasheet_url?: string | null
          gain_24?: number | null
          gain_5?: number | null
          gain_6?: number | null
          id?: string
          max_clients?: number | null
          max_tx_24?: number | null
          max_tx_5?: number | null
          max_tx_6?: number | null
          model?: string
          notes?: string | null
          organization_id?: string | null
          updated_at?: string
          wifi_standard?: string | null
        }
        Relationships: []
      }
      network_models: {
        Row: {
          id: string
          organization_id: string | null
          device_type: Database['public']['Enums']['device_type']
          brand: string
          series: string | null
          model: string
          layer: string | null
          ports_rj45: number | null
          rj45_speed: string | null
          ports_sfp: number | null
          ports_sfp_plus: number | null
          ports_hs: number | null
          poe_ports: number | null
          poe_budget_w: number | null
          switching_capacity_gbps: number | null
          form_factor: string | null
          max_users: number | null
          datasheet_url: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          organization_id?: string | null
          device_type: Database['public']['Enums']['device_type']
          brand: string
          series?: string | null
          model: string
          layer?: string | null
          ports_rj45?: number | null
          rj45_speed?: string | null
          ports_sfp?: number | null
          ports_sfp_plus?: number | null
          ports_hs?: number | null
          poe_ports?: number | null
          poe_budget_w?: number | null
          switching_capacity_gbps?: number | null
          form_factor?: string | null
          max_users?: number | null
          datasheet_url?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string | null
          device_type?: Database['public']['Enums']['device_type']
          brand?: string
          series?: string | null
          model?: string
          layer?: string | null
          ports_rj45?: number | null
          rj45_speed?: string | null
          ports_sfp?: number | null
          ports_sfp_plus?: number | null
          ports_hs?: number | null
          poe_ports?: number | null
          poe_budget_w?: number | null
          switching_capacity_gbps?: number | null
          form_factor?: string | null
          max_users?: number | null
          datasheet_url?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ap_radios: {
        Row: {
          antenna_gain_dbi: number | null
          band: Database['public']['Enums']['wifi_band']
          channel: number
          channel_width: number
          created_at: string
          device_id: string
          id: string
          max_clients: number | null
          organization_id: string
          ssid_list: string[]
          tx_power_dbm: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          antenna_gain_dbi?: number | null
          band: Database['public']['Enums']['wifi_band']
          channel: number
          channel_width?: number
          created_at?: string
          device_id: string
          id?: string
          max_clients?: number | null
          organization_id?: string
          ssid_list?: string[]
          tx_power_dbm?: number | null
          updated_at?: string
        }
        Update: {
          antenna_gain_dbi?: number | null
          band?: Database['public']['Enums']['wifi_band']
          channel?: number
          channel_width?: number
          created_at?: string
          device_id?: string
          id?: string
          max_clients?: number | null
          organization_id?: string
          ssid_list?: string[]
          tx_power_dbm?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ap_radios_device_id_fkey'
            columns: ['device_id']
            isOneToOne: false
            referencedRelation: 'devices'
            referencedColumns: ['id']
          },
        ]
      }
      buildings: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          organization_id?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          organization_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      cables: {
        Row: {
          from_port_id: string | null
          to_port_id: string | null
          cable_type: Database['public']['Enums']['cable_type']
          color: string | null
          created_at: string
          floor_id: string
          from_device_id: string | null
          from_port: string | null
          id: string
          label: string | null
          length_m: number | null
          notes: string | null
          organization_id: string
          path: Json
          to_device_id: string | null
          to_port: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          from_port_id?: string | null
          to_port_id?: string | null
          cable_type?: Database['public']['Enums']['cable_type']
          color?: string | null
          created_at?: string
          floor_id: string
          from_device_id?: string | null
          from_port?: string | null
          id?: string
          label?: string | null
          length_m?: number | null
          notes?: string | null
          organization_id?: string
          path?: Json
          to_device_id?: string | null
          to_port?: string | null
          updated_at?: string
        }
        Update: {
          from_port_id?: string | null
          to_port_id?: string | null
          cable_type?: Database['public']['Enums']['cable_type']
          color?: string | null
          created_at?: string
          floor_id?: string
          from_device_id?: string | null
          from_port?: string | null
          id?: string
          label?: string | null
          length_m?: number | null
          notes?: string | null
          organization_id?: string
          path?: Json
          to_device_id?: string | null
          to_port?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'cables_floor_id_fkey'
            columns: ['floor_id']
            isOneToOne: false
            referencedRelation: 'floors'
            referencedColumns: ['id']
          },
        ]
      }
      change_logs: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          organization_id: string | null
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      devices: {
        Row: {
          warranty_until: string | null
          eol_date: string | null
          power_draw_w: number | null
          ap_model_id: string | null
          network_model_id: string | null
          brand: string | null
          coverage_mode: Database['public']['Enums']['coverage_mode']
          coverage_radius_m: number
          created_at: string
          firmware: string | null
          floor_id: string | null
          id: string
          install_date: string | null
          ip_address: string | null
          mac_address: string | null
          model: string | null
          mount: Database['public']['Enums']['mount_type'] | null
          name: string
          notes: string | null
          organization_id: string
          photo_path: string | null
          pos_x: number | null
          pos_y: number | null
          room_id: string | null
          serial_number: string | null
          status: Database['public']['Enums']['device_status']
          type: Database['public']['Enums']['device_type']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          warranty_until?: string | null
          eol_date?: string | null
          power_draw_w?: number | null
          ap_model_id?: string | null
          network_model_id?: string | null
          brand?: string | null
          coverage_mode?: Database['public']['Enums']['coverage_mode']
          coverage_radius_m?: number
          created_at?: string
          firmware?: string | null
          floor_id?: string | null
          id?: string
          install_date?: string | null
          ip_address?: string | null
          mac_address?: string | null
          model?: string | null
          mount?: Database['public']['Enums']['mount_type'] | null
          name: string
          notes?: string | null
          organization_id?: string
          photo_path?: string | null
          pos_x?: number | null
          pos_y?: number | null
          room_id?: string | null
          serial_number?: string | null
          status?: Database['public']['Enums']['device_status']
          type: Database['public']['Enums']['device_type']
          updated_at?: string
        }
        Update: {
          warranty_until?: string | null
          eol_date?: string | null
          power_draw_w?: number | null
          ap_model_id?: string | null
          network_model_id?: string | null
          brand?: string | null
          coverage_mode?: Database['public']['Enums']['coverage_mode']
          coverage_radius_m?: number
          created_at?: string
          firmware?: string | null
          floor_id?: string | null
          id?: string
          install_date?: string | null
          ip_address?: string | null
          mac_address?: string | null
          model?: string | null
          mount?: Database['public']['Enums']['mount_type'] | null
          name?: string
          notes?: string | null
          organization_id?: string
          photo_path?: string | null
          pos_x?: number | null
          pos_y?: number | null
          room_id?: string | null
          serial_number?: string | null
          status?: Database['public']['Enums']['device_status']
          type?: Database['public']['Enums']['device_type']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'devices_floor_id_fkey'
            columns: ['floor_id']
            isOneToOne: false
            referencedRelation: 'floors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'devices_room_id_fkey'
            columns: ['room_id']
            isOneToOne: false
            referencedRelation: 'rooms'
            referencedColumns: ['id']
          },
        ]
      }
      floors: {
        Row: {
          building_id: string
          created_at: string
          environment: Database['public']['Enums']['floor_environment']
          floorplan_path: string | null
          height_m: number
          id: string
          level: number
          name: string
          organization_id: string
          scale_px_per_m: number
          updated_at: string
          width_m: number
        }
        ComputedFields: never
        Insert: {
          building_id: string
          created_at?: string
          environment?: Database['public']['Enums']['floor_environment']
          floorplan_path?: string | null
          height_m?: number
          id?: string
          level?: number
          name: string
          organization_id?: string
          scale_px_per_m?: number
          updated_at?: string
          width_m?: number
        }
        Update: {
          building_id?: string
          created_at?: string
          environment?: Database['public']['Enums']['floor_environment']
          floorplan_path?: string | null
          height_m?: number
          id?: string
          level?: number
          name?: string
          organization_id?: string
          scale_px_per_m?: number
          updated_at?: string
          width_m?: number
        }
        Relationships: [
          {
            foreignKeyName: 'floors_building_id_fkey'
            columns: ['building_id']
            isOneToOne: false
            referencedRelation: 'buildings'
            referencedColumns: ['id']
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          join_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          join_code?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          join_code?: string
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          organization_id: string | null
          role: Database['public']['Enums']['user_role']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          organization_id?: string | null
          role?: Database['public']['Enums']['user_role']
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          organization_id?: string | null
          role?: Database['public']['Enums']['user_role']
          updated_at?: string
        }
        Relationships: []
      }
      rooms: {
        Row: {
          color: string | null
          created_at: string
          floor_id: string
          id: string
          name: string
          organization_id: string
          polygon: Json
          type: Database['public']['Enums']['room_type']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          floor_id: string
          id?: string
          name: string
          organization_id?: string
          polygon?: Json
          type?: Database['public']['Enums']['room_type']
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          floor_id?: string
          id?: string
          name?: string
          organization_id?: string
          polygon?: Json
          type?: Database['public']['Enums']['room_type']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'rooms_floor_id_fkey'
            columns: ['floor_id']
            isOneToOne: false
            referencedRelation: 'floors'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      join_organization: { Args: { p_code: string }; Returns: string }
    }
    Enums: {
      cable_type: 'Cat5e' | 'Cat6' | 'Cat6A' | 'Fiber SM' | 'Fiber MM'
      coverage_mode: 'auto' | 'manual'
      floor_environment: 'open' | 'office' | 'dense' | 'walls'
      device_status: 'active' | 'inactive' | 'maintenance' | 'broken'
      device_type: 'access_point' | 'switch' | 'router' | 'rack' | 'patch_panel' | 'lan_port' | 'other'
      mount_type: 'ceiling' | 'wall' | 'rack' | 'desk'
      room_type: 'kantor' | 'ruang_server' | 'aula' | 'ruang_rapat' | 'koridor' | 'gudang' | 'lainnya'
      user_role: 'admin' | 'teknisi' | 'viewer'
      wifi_band: '2.4GHz' | '5GHz' | '6GHz'
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database['public']
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row']
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update']
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T]

export const Constants = {
  public: {
    Enums: {
      cable_type: ['Cat5e', 'Cat6', 'Cat6A', 'Fiber SM', 'Fiber MM'],
      coverage_mode: ['auto', 'manual'],
      floor_environment: ['open', 'office', 'dense', 'walls'],
      device_status: ['active', 'inactive', 'maintenance', 'broken'],
      device_type: ['access_point', 'switch', 'router', 'rack', 'patch_panel', 'lan_port', 'other'],
      mount_type: ['ceiling', 'wall', 'rack', 'desk'],
      room_type: ['kantor', 'ruang_server', 'aula', 'ruang_rapat', 'koridor', 'gudang', 'lainnya'],
      user_role: ['admin', 'teknisi', 'viewer'],
      wifi_band: ['2.4GHz', '5GHz', '6GHz'],
    },
  },
} as const
