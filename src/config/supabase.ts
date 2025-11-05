/**
 * Supabase Client Configuration
 * Main backend database for PhantomPay with PostgreSQL
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Supabase configuration (to be replaced with actual values)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'your-anon-key';

// Create Supabase client
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  },
  db: {
    schema: 'public'
  },
  global: {
    headers: {
      'x-phantompay-client': 'web'
    }
  }
});

/**
 * Database Tables Schema (PostgreSQL)
 */
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          uid: string;
          email: string;
          account_type: 'personal' | 'business';
          display_name: string | null;
          phone_number: string | null;
          wallet_balance: number;
          savings_balance: number;
          reward_points: number;
          total_earned_interest: number;
          premium_status: boolean;
          premium_plan: string | null;
          premium_expiry: string | null;
          referrals_count: number;
          referral_earnings: number;
          referral_code: string | null;
          kyc_verified: boolean;
          virtual_account_number: string;
          phantom_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      transactions: {
        Row: {
          id: string;
          uid: string;
          type: string;
          amount: number;
          fee: number | null;
          net_amount: number | null;
          description: string;
          timestamp: string;
          status: 'pending' | 'completed' | 'failed';
          recipient: string | null;
          sender: string | null;
          method: string | null;
          direction: '+' | '-';
          correlation_id: string | null;
          metadata: Record<string, any> | null;
          synced_to_firebase: boolean;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['transactions']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['transactions']['Insert']>;
      };
      business_profiles: {
        Row: {
          id: string;
          uid: string;
          business_name: string;
          business_type: string;
          business_id: string;
          virtual_account_number: string;
          business_tier: 'basic' | 'premium' | 'enterprise';
          verified: boolean;
          registration_number: string | null;
          tax_id: string | null;
          website: string | null;
          address: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['business_profiles']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['business_profiles']['Insert']>;
      };
    };
  };
}

/**
 * Check Supabase connection
 */
export const checkSupabaseConnection = async (): Promise<boolean> => {
  try {
    const { error } = await supabase.from('profiles').select('count').limit(1);
    return !error;
  } catch (error) {
    console.error('Supabase connection check failed:', error);
    return false;
  }
};

/**
 * Initialize Supabase auth session with Firebase token
 */
export const syncFirebaseAuthToSupabase = async (firebaseToken: string): Promise<void> => {
  try {
    // This would be implemented with a custom Supabase edge function
    // that verifies the Firebase token and creates/updates Supabase session
    console.log('Syncing Firebase auth to Supabase...', firebaseToken);
  } catch (error) {
    console.error('Failed to sync Firebase auth to Supabase:', error);
  }
};

export default supabase;
