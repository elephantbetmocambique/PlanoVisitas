import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

// Só a chave anon (pública por desenho). A segurança vem do RLS. NUNCA coloques aqui a service_role.
const SUPABASE_URL = 'https://zaoiosstwxmyqyzfecik.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inphb2lvc3N0d3hteXF5emZlY2lrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTMyNDgsImV4cCI6MjExMjg4OTI0OH0._5MrkNx-xJ7tm2LGv1QAj8rHw-sdbBoSqwn59OfFHm8';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});
