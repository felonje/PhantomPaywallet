# PhantomPay L2 Setup Guide

Step-by-step instructions to set up and test L2 Business Expansion features.

---

## 📋 Prerequisites

- L1 implementation completed (VAN, Supabase, sync service)
- Node.js 18+ and npm
- Firebase project configured
- Supabase project set up

---

## 🚀 Quick Start

### 1. Install New Dependencies

```bash
npm install qrcode
npm install --save-dev @types/qrcode
```

**New Dependencies**:
- `qrcode` - QR code generation library for business payments

---

### 2. Update Firestore Security Rules

Add these rules to allow business operations:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Business profiles (embedded in users collection)
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == userId;
      
      // Allow searching businesses by businessId
      allow read: if resource.data.accountType == 'business' 
                  && resource.data.businessProfile.verified == true;
    }
    
    // Invoices
    match /invoices/{invoiceId} {
      allow read: if request.auth != null 
                  && (request.auth.uid == resource.data.businessId 
                      || request.auth.uid == resource.data.customerId);
      allow create: if request.auth != null 
                    && request.auth.uid == request.resource.data.businessId;
      allow update: if request.auth != null 
                    && request.auth.uid == resource.data.businessId;
    }
    
    // Admin wallet (revenue tracking)
    match /admin_wallet/{walletId} {
      allow read: if request.auth != null;
      allow write: if false; // Only backend can write
    }
    
    // QR codes
    match /qr_codes/{qrId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null 
                   && request.auth.uid == request.resource.data.businessId;
    }
  }
}
```

---

### 3. Update Supabase Schema

Add business-specific tables:

```sql
-- Add business tier columns to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS business_tier TEXT DEFAULT 'basic';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS tier_expiry TIMESTAMP;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN DEFAULT FALSE;

-- Invoices table
CREATE TABLE IF NOT EXISTS invoices (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_number TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT,
  items JSONB NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL,
  tax_rate NUMERIC(5, 2) DEFAULT 0,
  tax_amount NUMERIC(10, 2) DEFAULT 0,
  total NUMERIC(10, 2) NOT NULL,
  currency TEXT DEFAULT 'KES',
  status TEXT NOT NULL CHECK (status IN ('draft', 'sent', 'paid', 'overdue', 'cancelled')),
  due_date TIMESTAMP NOT NULL,
  paid_date TIMESTAMP,
  payment_method TEXT,
  payment_terms TEXT,
  notes TEXT,
  terms TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- QR codes table
CREATE TABLE IF NOT EXISTS qr_codes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id TEXT NOT NULL,
  qr_type TEXT NOT NULL CHECK (qr_type IN ('static', 'dynamic')),
  amount NUMERIC(10, 2),
  description TEXT,
  qr_data TEXT NOT NULL,
  qr_code_url TEXT,
  custom_branding BOOLEAN DEFAULT FALSE,
  brand_color TEXT,
  logo_url TEXT,
  scan_count INTEGER DEFAULT 0,
  total_collected NUMERIC(10, 2) DEFAULT 0,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Revenue tracking table
CREATE TABLE IF NOT EXISTS admin_revenue (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  amount NUMERIC(10, 2) NOT NULL,
  revenue_type TEXT NOT NULL,
  source_user_id TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('personal', 'business')),
  description TEXT,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_invoices_business_id ON invoices(business_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_qr_codes_business_id ON qr_codes(business_id);
CREATE INDEX idx_admin_revenue_type ON admin_revenue(revenue_type);
CREATE INDEX idx_admin_revenue_date ON admin_revenue(created_at DESC);
```

---

### 4. Initialize Admin Wallet

Run this once to set up the revenue collection system:

```typescript
import { initializeAdminWallet } from './utils/revenueSystem';

// In your app initialization
await initializeAdminWallet();
```

Or manually create in Firestore:

```
Collection: admin_wallet
Document ID: main
Fields:
  totalRevenue: 0
  todayRevenue: 0
  weekRevenue: 0
  monthRevenue: 0
  revenueByType: {
    transaction_fee: 0,
    subscription_fee: 0,
    merchant_fee: 0,
    loan_interest: 0,
    withdrawal_penalty: 0,
    other: 0
  }
  topRevenueBusinesses: []
  createdAt: (server timestamp)
  lastUpdated: (server timestamp)
```

---

### 5. Update Fee Calculator

Add P2B and B2P fee types to `src/utils/feeCalculator.ts`:

```typescript
// Add these fee types
export type FeeType = 'p2p' | 'withdrawal' | 'p2b' | 'b2p' | 'other';

// P2B fee structure (0.5-0.3%)
const P2B_FEE_RATE = 0.005; // 0.5%

// B2P fee structure (0.3-0%)
const B2P_FEE_RATE = 0.003; // 0.3%

// Add to getFeeBreakdown function
export const getFeeBreakdown = (
  amount: number,
  type: FeeType,
  premiumTier: string = 'basic'
): FeeBreakdown => {
  // ... existing code ...
  
  // Add P2B case
  if (type === 'p2b') {
    baseFee = amount * P2B_FEE_RATE;
    // Apply premium discounts
    if (premiumTier === 'plus') discount = 0.30;
    if (premiumTier === 'vip') discount = 0.50;
  }
  
  // Add B2P case (business pays)
  if (type === 'b2p') {
    baseFee = amount * B2P_FEE_RATE;
    // Apply business tier discounts
    if (premiumTier === 'plus') discount = 0.30;
    if (premiumTier === 'vip') discount = 0.50;
  }
  
  // ... rest of function
};
```

---

### 6. Add Routes (React Router)

Update your routes to include business features:

```typescript
import P2BPayment from './components/P2BPayment';
import BusinessDashboard from './pages/BusinessDashboard'; // Already exists

// In your router
<Route path="/pay-business" element={<P2BPayment />} />
<Route path="/business-dashboard" element={<BusinessDashboard />} />
```

---

## 🧪 Testing the Implementation

### Test 1: Create Business Account

1. Sign up new user
2. Select "Business" account type
3. Complete signup
4. Check Firestore → users → verify:
   - `accountType: 'business'`
   - `businessId` starts with 'PH'
   - `virtualAccountNumber` generated

### Test 2: Create Business Profile

```typescript
import { createBusinessProfile } from './utils/businessHelpers';

await createBusinessProfile(uid, {
  businessName: "Test Store",
  businessEmail: "store@test.com",
  businessPhone: "0712345678",
  businessCategory: "retail"
});
```

Check Firestore → user document has `businessProfile` object.

### Test 3: P2B Transfer

1. Login as personal user
2. Navigate to `/pay-business`
3. Enter Business ID (e.g., PH123456)
4. Enter amount (e.g., 1000)
5. Confirm payment
6. Verify:
   - Personal user balance decreased
   - Business user balance increased
   - Transaction records created for both
   - Fee collected to admin wallet

### Test 4: Generate QR Code

```typescript
import { generateQRCodeImage } from './utils/qrCodeGenerator';

const qrCode = await generateQRCodeImage({
  businessId: "PH123456",
  businessName: "Test Store",
  amount: 500
});

// Display in <img src={qrCode} />
```

Verify QR code displays correctly.

### Test 5: Business Tier Upgrade

```typescript
import { upgradeBusinessTier } from './utils/businessTierManager';

const result = await upgradeBusinessTier({
  businessUid: uid,
  currentTier: 'basic',
  newTier: 'plus',
  period: 'monthly',
  autoRenew: true
});

console.log(result); // Should show success and new expiry date
```

Check:
- Balance deducted (800 KES for Plus)
- `businessTier` updated to 'plus'
- `tierExpiry` set to 1 month from now
- Revenue recorded in admin_revenue table

### Test 6: Create Invoice

```typescript
import { createInvoice } from './utils/invoiceGenerator';

const invoice = await createInvoice("PH123456", {
  customer: {
    name: "John Doe",
    email: "john@example.com"
  },
  items: [
    {
      id: "1",
      description: "Product A",
      quantity: 2,
      unitPrice: 500,
      total: 1000
    }
  ],
  taxRate: 16,
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  paymentTerms: "Net 30",
  currency: "KES",
  status: "sent"
});

console.log(invoice.invoiceNumber); // INV-PH123456-XXXXXXXXX
```

Verify invoice created in Firestore `invoices` collection.

### Test 7: B2P Transfer

```typescript
import { processB2PTransfer } from './utils/businessTransfers';

const result = await processB2PTransfer({
  businessUid: businessUid,
  recipientVAN: "PP1234567X",
  amount: 5000,
  description: "Monthly salary",
  transferType: "payroll"
}, businessBalance, 'basic');

console.log(result); // Check success
```

Verify:
- Business balance decreased
- Recipient balance increased
- Payroll fee collected (1%)

---

## 📊 Monitoring & Analytics

### Check Revenue Statistics

```typescript
import { getRevenueStats } from './utils/revenueSystem';

const stats = await getRevenueStats();
console.log('Total Revenue:', stats.totalRevenue);
console.log('Today:', stats.todayRevenue);
console.log('This Week:', stats.weekRevenue);
console.log('This Month:', stats.monthRevenue);
console.log('By Type:', stats.revenueByType);
```

### Check Business Analytics

Query Supabase for business insights:

```sql
-- Top businesses by revenue
SELECT business_id, SUM(amount) as total_revenue
FROM admin_revenue
WHERE source_type = 'business'
GROUP BY business_id
ORDER BY total_revenue DESC
LIMIT 10;

-- Revenue by type (last 30 days)
SELECT revenue_type, SUM(amount) as total
FROM admin_revenue
WHERE created_at > NOW() - INTERVAL '30 days'
GROUP BY revenue_type;

-- Invoice statistics
SELECT 
  status,
  COUNT(*) as count,
  SUM(total) as total_amount
FROM invoices
GROUP BY status;
```

---

## 🔧 Troubleshooting

### Issue: "Business not found"

**Solution**:
1. Check businessId format (should be PH followed by 6 digits)
2. Verify business exists in Firestore users collection
3. Check `accountType` is 'business'

### Issue: "Insufficient balance"

**Solution**:
1. Check user balance in Firestore
2. Remember fee is added to amount
3. For upgrades, ensure balance >= tier monthly fee

### Issue: QR code not generating

**Solution**:
1. Verify `qrcode` package is installed: `npm list qrcode`
2. Check browser console for errors
3. Ensure businessId and businessName are provided

### Issue: Invoice PDF not displaying correctly

**Solution**:
1. Check `generateInvoiceHTML` returns valid HTML
2. Verify all invoice data fields are present
3. Use browser print preview to test

---

## 📱 Mobile Integration (Future)

For mobile app integration:

1. **QR Scanning**: Integrate device camera using:
   - React Native: `react-native-camera` or `expo-camera`
   - Parse QR data with `parseQRCodeData()`

2. **Push Notifications**: Set up Firebase Cloud Messaging for:
   - Payment received notifications
   - Invoice paid notifications
   - Tier expiry reminders

3. **Biometric Auth**: For approving B2P transfers

---

## 🎯 Production Checklist

Before deploying to production:

- [ ] All dependencies installed
- [ ] Firestore rules updated and tested
- [ ] Supabase tables created with indexes
- [ ] Admin wallet initialized
- [ ] Fee calculator updated with P2B/B2P types
- [ ] Routes configured
- [ ] Environment variables set
- [ ] Test all transfer flows (P2B, B2P, bulk)
- [ ] Test QR generation and parsing
- [ ] Test invoice creation and PDF export
- [ ] Test tier upgrades and renewals
- [ ] Revenue collection verified
- [ ] Error handling tested
- [ ] Load testing for bulk transfers

---

## 📞 Support

If you encounter issues:

1. Check console logs for detailed error messages
2. Verify Firestore and Supabase connections
3. Review this guide's troubleshooting section
4. Check that all L1 features are working (VAN, sync, etc.)

---

## 🎉 Next Steps

After L2 is fully set up and tested:

1. **Test with real users** (sandbox environment)
2. **Monitor revenue collection** accuracy
3. **Gather feedback** on business features
4. **Prepare for L3** (AI & Analytics)

---

**Setup Guide Version**: L2 Complete  
**Last Updated**: October 31, 2025  
**Compatibility**: PhantomPay V2.0+
