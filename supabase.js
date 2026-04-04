const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  "https://wncfoybbezszisxdebme.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InduY2ZveWJiZXpzemlzeGRlYm1lIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDUxMzg3NywiZXhwIjoyMDgwMDg5ODc3fQ.oU9oW-6aNnCWs56JeORO93hIWw5JbC7ygH-qZGvhUmE" // IMPORTANT
);

module.exports = supabase;