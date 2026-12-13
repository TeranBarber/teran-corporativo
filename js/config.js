// Credenciais do projeto Supabase
const SUPABASE_URL = "https://jgcpwabieajoyngjmjen.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_p2Cn_jabsDoNYkgUTix9HQ_3DUucdaB";

// Inicializa o cliente Supabase
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Configurações do Negócio
const CONFIG_BARBEARIA = {
  whatsapp: "5521971161312", 
  siteIndividual: "https://teranbarberstudio.github.io/Teran-barber/",
  minimoFuncionarios: 5
};