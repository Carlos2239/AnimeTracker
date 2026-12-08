const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseKey = (process.env.SUPABASE_KEY || '').trim();

if (!supabaseUrl || !supabaseKey) {
  console.error(
    'Error: Las variables de entorno SUPABASE_URL y SUPABASE_KEY están vacías o no definidas en .env'
  );
  process.exit(1);
}

if (!supabaseUrl.startsWith('https://')) {
  console.error(
    `Error: SUPABASE_URL debe comenzar con "https://" (valor actual: "${supabaseUrl}")`
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = supabase;
