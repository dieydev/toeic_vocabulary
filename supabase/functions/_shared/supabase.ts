import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.50.0';

export interface AuthContext {
  user: User;
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
}

export async function requireAuthenticatedUser(req: Request): Promise<AuthContext> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceKey) {
    throw new Error('SERVER_ENV_MISSING: Thiếu cấu hình SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.');
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED: Thiếu Bearer token xác thực.');
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });

  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) {
    throw new Error('UNAUTHORIZED: Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  return { user, userClient, adminClient };
}
