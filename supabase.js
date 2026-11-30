const SUPABASE_URL =
    "https://oipkimbvajmibgkwavrq.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_MPdfj7mOPn5oo-SQA8TMtQ_ZC5vHxxH";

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

console.log("SYSTEM MONITORAMENTO - Supabase iniciado");
