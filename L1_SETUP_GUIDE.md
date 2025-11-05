# PhantomPay L1 Setup Guide

Complete setup instructions for the L1 Core Upgrade implementation.

---

## 📋 Prerequisites

- Node.js 18+ and npm
- Firebase project (already configured)
- Supabase account (new requirement)
- Git for version control

---

## 🚀 Quick Start

### 1. Install New Dependencies

```bash
npm install @supabase/supabase-js idb
```

**Dependencies added**:
- `@supabase/supabase-js` - Supabase PostgreSQL client
- `idb` - IndexedDB wrapper for offline caching

### 2. Set Up Supabase

#### A. Create Supabase Project
1. Go to [supabase.com](https://supabase.com)
2. Create new project
3. Copy your project URL and anon key

#### B. Create Database Tables

Run this SQL in your Supabase SQL Editor:

```sql
-- Profiles table (mirrors Firestore users)
CREATE TABLE profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  uid TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('personal', 'business')),
  display_name TEXT,
  phone_number TEXT,
  wallet_balance NUMERIC(10, 2) DEFAULT 0,
  savings_balance NUMERIC(10, 2) DEFAULT 0,
  reward_points INTEGER DEFAULT 0,
  total_earned_interest NUMERIC(10, 2) DEFAULT 0,
  premium_status BOOLEAN DEFAULT FALSE,
  premium_plan TEXT,
  premium_expiry TIMESTAMP,
  referrals_count INTEGER DEFAULT 0,
  referral_earnings NUMERIC(10, 2) DEFAULT 0,
  referral_code TEXT,
  kyc_verified BOOLEAN DEFAULT FALSE,
  virtual_account_number TEXT UNIQUE NOT NULL,
  phantom_id TEXT UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Transactions table
CREATE TABLE transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES profiles(uid),
  type TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  fee NUMERIC(10, 2),
  net_amount NUMERIC(10, 2),
  description TEXT NOT NULL,
  timestamp TIMESTAMP DEFAULT NOW(),
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
  recipient TEXT,
  sender TEXT,
  method TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('+', '-')),
  correlation_id TEXT,
  metadata JSONB,
  synced_to_firebase BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Business profiles table
CREATE TABLE business_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  uid TEXT UNIQUE NOT NULL REFERENCES profiles(uid),
  business_name TEXT NOT NULL,
  business_type TEXT,
  business_id TEXT UNIQUE NOT NULL,
  virtual_account_number TEXT UNIQUE NOT NULL,
  business_tier TEXT DEFAULT 'basic' CHECK (business_tier IN ('basic', 'premium', 'enterprise')),
  verified BOOLEAN DEFAULT FALSE,
  registration_number TEXT,
  tax_id TEXT,
  website TEXT,
  address TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_transactions_uid ON transactions(uid);
CREATE INDEX idx_transactions_timestamp ON transactions(timestamp DESC);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_profiles_van ON profiles(virtual_account_number);
CREATE INDEX idx_profiles_phantom_id ON profiles(phantom_id);
```

#### C. Enable Row Level Security (RLS)

```sql
-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_profiles ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid()::text = uid);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid()::text = uid);

-- Transactions policies
CREATE POLICY "Users can view own transactions"
  ON transactions FOR SELECT
  USING (auth.uid()::text = uid);

CREATE POLICY "Users can insert own transactions"
  ON transactions FOR INSERT
  WITH CHECK (auth.uid()::text = uid);

-- Business profiles policies
CREATE POLICY "Users can view own business profile"
  ON business_profiles FOR SELECT
  USING (auth.uid()::text = uid);

CREATE POLICY "Users can update own business profile"
  ON business_profiles FOR UPDATE
  USING (auth.uid()::text = uid);
```

### 3. Configure Environment Variables

Create or update `.env` file:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here

# Firebase Configuration (existing)
VITE_FIREBASE_API_KEY=AIzaSyDkn2JpgO-0guZ3iovOXIOLGkmjCmqUUGQ
VITE_FIREBASE_AUTH_DOMAIN=phantompay-wallet-e3b73.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://phantompay-wallet-e3b73-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=phantompay-wallet-e3b73
VITE_FIREBASE_STORAGE_BUCKET=phantompay-wallet-e3b73.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=61549345000
VITE_FIREBASE_APP_ID=1:61549345000:web:3bc8bbefc61029c04f715d
VITE_FIREBASE_MEASUREMENT_ID=G-44TSJTJDX3
```

### 4. Initialize Sync Service

Update `src/App.tsx` or your main entry point:

```typescript
import { useEffect } from 'react';
import { syncService } from './services/syncService';

function App() {
  useEffect(() => {
    // Initialize sync service
    syncService.initialize();
    
    return () => {
      syncService.destroy();
    };
  }, []);
  
  // ... rest of your app
}
```

### 5. Build and Test

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build
```

---

## 🧪 Testing the Implementation

### Test Account Type Selection

1. Open `/signup` page
2. Click between Personal and Business account types
3. Verify the form label changes ("Full Name" vs "Business Name")
4. Complete signup
5. Check Firestore → users collection → verify `accountType` field
6. Check Supabase → profiles table → verify account created

### Test Virtual Account Number (VAN)

1. Sign up a new user
2. Open browser DevTools → Console
3. Look for log: `✅ Creating user with VAN: PP1234567X, PID: PID-XXXXX`
4. Check Firestore user document → verify `virtualAccountNumber` and `phantomId` fields
5. Verify VAN format:
   - Starts with "PP"
   - Third digit is "1" (personal) or "2" (business)
   - Total 10 characters

### Test Offline Sync

1. Open app while online
2. Open DevTools → Application → IndexedDB → phantompay-db
3. Verify stores exist: `users`, `transactions`, `syncQueue`
4. Go offline (DevTools → Network → Offline)
5. Make a transaction (will be queued)
6. Check `syncQueue` store → verify operation queued
7. Go back online
8. Check console → should see: `🔄 Processing X queued operations`
9. Verify transaction synced to Supabase

### Test Transaction Handler

```typescript
// In browser console
import { validateFunds } from './utils/transactionHandler';

// Test validation
validateFunds(1000, 500, 50); // Should return true
validateFunds(1000, 1000, 50); // Should return false
```

---

## 📊 Monitoring & Debugging

### Check Sync Status

Open browser console and look for these logs:

```
✅ IndexedDB initialized
📡 Back online - processing sync queue
🔄 Processing X queued operations
✅ Synced create on transactions
✅ Pulled latest data from Supabase
```

### Check User Identity

```javascript
// In browser console (when logged in)
const user = JSON.parse(localStorage.getItem('user'));
console.log('VAN:', user.virtualAccountNumber);
console.log('PID:', user.phantomId);
console.log('Account Type:', user.accountType);
```

### Check IndexedDB

1. Open DevTools → Application → IndexedDB
2. Expand `phantompay-db`
3. Check stores:
   - `users` → Cached user data
   - `transactions` → Cached transactions
   - `syncQueue` → Pending operations

### Check Supabase Data

```sql
-- Check user count by account type
SELECT account_type, COUNT(*) 
FROM profiles 
GROUP BY account_type;

-- Check recent transactions
SELECT * FROM transactions 
ORDER BY timestamp DESC 
LIMIT 10;

-- Check sync queue (pending operations)
SELECT uid, type, status, timestamp 
FROM transactions 
WHERE synced_to_firebase = FALSE;
```

---

## 🔧 Troubleshooting

### Issue: "Supabase connection failed"

**Solution**:
1. Check `.env` file has correct `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
2. Restart dev server after changing `.env`
3. Verify Supabase project is active

### Issue: "VAN not generated"

**Solution**:
1. Check `firestoreHelpers.ts` imports `generateVirtualAccountNumber`
2. Verify `accountType` is passed during user creation
3. Check Firestore rules allow write to `virtualAccountNumber` field

### Issue: "Sync not working"

**Solution**:
1. Check browser console for sync errors
2. Verify IndexedDB is enabled (not in private browsing)
3. Check Supabase RLS policies allow user to insert/update
4. Clear IndexedDB cache: `syncService.clearCache()`

### Issue: TypeScript errors

**Known minor issues** (non-breaking):
- Some "Property 'uid' does not exist" warnings → Will be fixed in polish pass
- Won't affect runtime functionality

---

## 📚 API Reference

### Virtual Account Utilities

```typescript
import { 
  generateVirtualAccountNumber,
  validateVAN,
  formatVAN,
  generatePhantomID 
} from './utils/virtualAccount';

// Generate VAN
const van = generateVirtualAccountNumber('user123', 'personal');
// Output: PP1234567X

// Validate VAN
const isValid = validateVAN('PP1234567X');
// Output: true/false

// Format for display
const formatted = formatVAN('PP1234567X');
// Output: "PP 1234 567X"

// Generate Phantom ID
const pid = generatePhantomID('user123');
// Output: PID-A3K9M
```

### Transaction Handler

```typescript
import {
  createTransactionWithValidation,
  validateFunds
} from './utils/transactionHandler';

// Validate before transaction
const canProceed = validateFunds(
  userBalance: 1000,
  amount: 500,
  fee: 50
);

// Create transaction
const result = await createTransactionWithValidation(
  {
    uid: 'user123',
    type: 'send',
    amount: 500,
    description: 'Payment to John',
    recipient: 'john@example.com'
  },
  userBalance: 1000,
  premiumTier: 'basic'
);

if (result.success) {
  console.log('Transaction ID:', result.transactionId);
  console.log('Fee:', result.fee);
}
```

### Sync Service

```typescript
import { syncService } from './services/syncService';

// Initialize (call once on app start)
await syncService.initialize();

// Cache data
await syncService.cacheUser(userData);
await syncService.cacheTransaction(transaction);

// Retrieve cached data
const cachedUser = await syncService.getCachedUser('user123');
const cachedTxs = await syncService.getCachedTransactions('user123');

// Queue offline operations
await syncService.queueOperation('create', 'transactions', transactionData);

// Manually trigger sync
await syncService.processSyncQueue();

// Pull latest from cloud
await syncService.pullFromSupabase('user123');

// Clear all cache
await syncService.clearCache();
```

---

## 🎯 Next Steps

After L1 setup is complete:

1. **Test all signup flows** (Personal and Business)
2. **Verify VANs are generated** correctly
3. **Test offline mode** with transactions
4. **Check Supabase sync** is working
5. **Review console logs** for any errors
6. **Proceed to L2** (Business expansion features)

---

## 📞 Support

If you encounter issues:

1. Check console logs for detailed error messages
2. Review this guide's troubleshooting section
3. Verify all environment variables are set
4. Ensure database tables are created in Supabase
5. Check that dependencies are installed

---

**Setup Guide Version**: L1 Complete
**Last Updated**: 2025
**Compatibility**: PhantomPay V2.0+
