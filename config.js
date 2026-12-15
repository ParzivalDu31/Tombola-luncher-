import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// Clés publiques (la clé anon est faite pour être visible côté navigateur : la sécurité vient des règles RLS).
export const SUPABASE_URL = "https://vbrjjbbtlyyposhvrhjb.supabase.co";
export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZicmpqYmJ0bHl5cG9zaHZyaGpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTA0NjUsImV4cCI6MjExMjg4NjQ2NX0.jV0QWPur1dvEoaNzronpW1wdPO63rsVzxvfJP4lM3-Q";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
