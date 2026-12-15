import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// Clés publiques (la clé anon est faite pour être visible côté navigateur : la sécurité vient des règles RLS).
export const SUPABASE_URL = "https://pxtspsnijgqukfaundiv.supabase.co";
export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4dHNwc25pamdxdWtmYXVuZGl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3MTQwNzcsImV4cCI6MjExMTI5MDA3N30.z3XjZMutelhKj6dePVC6YneGCTs1kKAKOwR5ityquv4";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
