import { createClient } from '@staticbot/base44-supabase-shim';

export const base44 = createClient({
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  schemaPrefix: 'public',
  entityMap: {"AppState":{"schema":"public","table":"app_states"},"PackingEntry":{"schema":"public","table":"packing_entries"},"Reel":{"schema":"public","table":"reels"},"SheetSync":{"schema":"public","table":"sheet_syncs"}},
  integrations: {
    invokeLlmFunction: 'staticbot-llm-relay',
    extractDataFunction: 'staticbot-llm-relay',
    generateImageFunction: 'staticbot-image-relay',
    defaultBucket: 'public_base44_assets',
    privateBucket: 'public_base44_assets_private',
    signFileFunction: 'staticbot-file-signer',
  },
  authOptions: { resetPasswordRedirect: "/reset-password?token=supabase-recovery" },
});
