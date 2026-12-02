
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "availability_overrides": {
                  Row: {
                    "created_at": string,"date": string,"end_min": number,"id": string,"note": string | null,"start_min": number,"status": Database["public"]['Enums']["availability_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"end_min": number,"id"?: string,"note"?: string | null,"start_min": number,"status": Database["public"]['Enums']["availability_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"end_min"?: number,"id"?: string,"note"?: string | null,"start_min"?: number,"status"?: Database["public"]['Enums']["availability_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"availability_rules": {
                  Row: {
                    "created_at": string,"end_min": number,"id": string,"start_min": number,"status": Database["public"]['Enums']["availability_status"],"updated_at": string,"user_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_min": number,"id"?: string,"start_min": number,"status": Database["public"]['Enums']["availability_status"],"updated_at"?: string,"user_id"?: string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"end_min"?: number,"id"?: string,"start_min"?: number,"status"?: Database["public"]['Enums']["availability_status"],"updated_at"?: string,"user_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"call_requests": {
                  Row: {
                    "call_id": string | null,"couple_id": string,"created_at": string,"duration_min": number,"id": string,"note": string | null,"recurrence": Database["public"]['Enums']["call_recurrence"],"requested_by": string,"requested_to": string,"responded_at": string | null,"starts_at": string,"status": Database["public"]['Enums']["call_request_status"],"time_zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "call_id"?: string | null,"couple_id": string,"created_at"?: string,"duration_min": number,"id"?: string,"note"?: string | null,"recurrence"?: Database["public"]['Enums']["call_recurrence"],"requested_by": string,"requested_to": string,"responded_at"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["call_request_status"],"time_zone": string
                  }
                  Update: {
                    "call_id"?: string | null,"couple_id"?: string,"created_at"?: string,"duration_min"?: number,"id"?: string,"note"?: string | null,"recurrence"?: Database["public"]['Enums']["call_recurrence"],"requested_by"?: string,"requested_to"?: string,"responded_at"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["call_request_status"],"time_zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "call_requests_call_id_fkey"
      columns: ["call_id"]
isOneToOne: false
      referencedRelation: "calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_requests_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    }
                  ]
                },"calls": {
                  Row: {
                    "couple_id": string,"created_at": string,"created_by": string,"duration_min": number,"id": string,"recurrence": Database["public"]['Enums']["call_recurrence"],"starts_at": string,"status": Database["public"]['Enums']["call_status"],"time_zone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couple_id": string,"created_at"?: string,"created_by"?: string,"duration_min": number,"id"?: string,"recurrence"?: Database["public"]['Enums']["call_recurrence"],"starts_at": string,"status"?: Database["public"]['Enums']["call_status"],"time_zone": string,"updated_at"?: string
                  }
                  Update: {
                    "couple_id"?: string,"created_at"?: string,"created_by"?: string,"duration_min"?: number,"id"?: string,"recurrence"?: Database["public"]['Enums']["call_recurrence"],"starts_at"?: string,"status"?: Database["public"]['Enums']["call_status"],"time_zone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calls_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    }
                  ]
                },"change_log": {
                  Row: {
                    "action": string,"created_at": string,"id": number,"input": NonNullable<Json>,"source": Database["public"]['Enums']["change_source"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: never,"input"?: NonNullable<Json>,"source": Database["public"]['Enums']["change_source"],"user_id"?: string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: never,"input"?: NonNullable<Json>,"source"?: Database["public"]['Enums']["change_source"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"couples": {
                  Row: {
                    "created_at": string,"id": string,"name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"invites": {
                  Row: {
                    "code_hash": string,"couple_id": string,"created_at": string,"created_by": string,"expires_at": string,"id": string,"used_at": string | null,"used_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"couple_id": string,"created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Update: {
                    "code_hash"?: string,"couple_id"?: string,"created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"used_at"?: string | null,"used_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "couple_id": string | null,"created_at": string,"display_name": string,"id": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "couple_id"?: string | null,"created_at"?: string,"display_name": string,"id": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "couple_id"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_couple_id_fkey"
      columns: ["couple_id"]
isOneToOne: false
      referencedRelation: "couples"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "calendar_feed":
{ Args: { "feed_token": string }; Returns: {
              "created_at": string,"duration_min": number,"id": string,"owner_name": string,"partner_name": string,"recurrence": Database["public"]['Enums']["call_recurrence"],"starts_at": string,"status": Database["public"]['Enums']["call_status"],"time_zone": string,"updated_at": string
            }[]
                           },
"cancel_call_request":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"request_id": string }; Returns: undefined
                           },
"clear_availability":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"from_date": string,"scope": string,"to_date": string }; Returns: number
                           },
"create_couple":
{ Args: { "couple_name"?: string }; Returns: string
                           },
"create_invite":
{ Args: Record<PropertyKey, never>; Returns: {
              "code": string,"expires_at": string
            }[]
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"keepalive":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"redeem_invite":
{ Args: { "invite_code": string }; Returns: string
                           },
"regenerate_calendar_token":
{ Args: { "change_source": Database["public"]['Enums']["change_source"] }; Returns: string
                           },
"replace_day_overrides":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"day": string,"overrides": Json }; Returns: number
                           },
"replace_weekly_rules":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"rules": Json }; Returns: number
                           },
"request_call":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"duration_min": number,"note": string,"recurrence": Database["public"]['Enums']["call_recurrence"],"starts_at": string,"time_zone": string }; Returns: {
              "recipient_email": string,"recipient_name": string,"request_id": string,"requester_name": string
            }[]
                           },
"respond_call_request":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"request_id": string,"response": string }; Returns: {
              "call_id": string,"recipient_email": string,"recipient_name": string,"responder_name": string,"status": Database["public"]['Enums']["call_request_status"]
            }[]
                           },
"schedule_call":
{ Args: { "change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"duration_min": number,"recurrence": Database["public"]['Enums']["call_recurrence"],"starts_at": string,"time_zone": string }; Returns: {
              "couple_id": string,
"created_at": string,
"created_by": string,
"duration_min": number,
"id": string,
"recurrence": Database["public"]['Enums']["call_recurrence"],
"starts_at": string,
"status": Database["public"]['Enums']["call_status"],
"time_zone": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "calls"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_call":
{ Args: { "action": string,"call_id": string,"change_input": Json,"change_source": Database["public"]['Enums']["change_source"],"new_duration_min"?: number,"new_recurrence"?: Database["public"]['Enums']["call_recurrence"],"new_starts_at"?: string,"new_status"?: Database["public"]['Enums']["call_status"],"new_time_zone"?: string }; Returns: {
              "couple_id": string,
"created_at": string,
"created_by": string,
"duration_min": number,
"id": string,
"recurrence": Database["public"]['Enums']["call_recurrence"],
"starts_at": string,
"status": Database["public"]['Enums']["call_status"],
"time_zone": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "calls"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "availability_status": "busy"|"sleep"|"free","call_recurrence": "none"|"weekly","call_request_status": "pending"|"accepted"|"declined"|"cancelled","call_status": "scheduled"|"cancelled","change_source": "ui"|"assistant"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "availability_status": ["busy", "sleep", "free"],"call_recurrence": ["none", "weekly"],"call_request_status": ["pending", "accepted", "declined", "cancelled"],"call_status": ["scheduled", "cancelled"],"change_source": ["ui", "assistant"]
          }
        }
} as const
