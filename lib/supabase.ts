import { createClient } from "@supabase/supabase-js";

// Read-only client for the frontend. Uses the publishable key; RLS allows public
// SELECT on every table, and writes are impossible with this key.
export function readClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase public env vars");
  return createClient(url, key, { auth: { persistSession: false } });
}
