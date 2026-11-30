const SUPABASE_URL =
    "https://vouoyrabhxvixyucsjeg.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_03x9sSJbvo9c91NwGRIm4Q_e_jLgU52";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

console.log("SYSTEM MONITORAMENTO conectado ao Supabase");
