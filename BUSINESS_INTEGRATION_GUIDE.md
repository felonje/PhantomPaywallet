# PhantomPay Business Features - Integration Guide

## 🚀 Quick Integration

This guide shows how to integrate all L2 Business features into your PhantomPay application.

---

## 1️⃣ Update App Routes

**File**: `src/App.tsx`

```typescript
import { businessRoutes } from './routes/businessRoutes';

function App() {
  return (
    <Router>
      <Routes>
        {/* Existing routes */}
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        
        {/* Add business routes */}
        {businessRoutes}
        
        {/* P2B payment accessible to all users */}
        <Route path="/pay-business" element={<P2BPayment />} />
      </Routes>
    </Router>
  );
}
```

---

## 2️⃣ Update Navigation Menu

**File**: `src/components/Navigation.tsx`

```typescript
import { Building, QrCode, Receipt, Users } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';

const Navigation = () => {
  const { user } = useWallet();
  const isBusiness = user?.accountType === 'business';

  return (
    <nav>
      {/* Personal account navigation */}
      {!isBusiness && (
        <>
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/send">Send Money</NavLink>
          <NavLink to="/pay-business">Pay Business</NavLink>
          <NavLink to="/savings">Savings</NavLink>
        </>
      )}

      {/* Business account navigation */}
      {isBusiness && (
        <>
          <NavLink to="/business/dashboard">
            <Building /> Dashboard
          </NavLink>
          <NavLink to="/business/invoices">
            <Receipt /> Invoices
          </NavLink>
          <NavLink to="/business/qr-codes">
            <QrCode /> QR Codes
          </NavLink>
          <NavLink to="/business/payroll">
            <Users /> Payroll
          </NavLink>
          <NavLink to="/business/analytics">
            Analytics
          </NavLink>
        </>
      )}
    </nav>
  );
};
```

---

## 3️⃣ Update Signup Flow

**File**: `src/components/SignUpFlow.tsx`

Already updated in L1 with account type selector. After user creation, add:

```typescript
import { createBusinessProfile } from './utils/businessHelpers';

// After successful signup for business accounts
if (accountType === 'business') {
  try {
    await createBusinessProfile(newUser.uid, {
      businessName: fullName,
      businessEmail: email,
      businessPhone: '', // Collect in onboarding
      businessCategory: 'other', // Collect in onboarding
    });
    
    toast.success('Business account created successfully!');
    navigate('/business/onboarding');
  } catch (error) {
    console.error('Failed to create business profile:', error);
  }
}
```

---

## 4️⃣ Add Business ID to Profile

**File**: `src/pages/Profile.tsx`

```typescript
import { Copy, CheckCircle } from 'lucide-react';

const Profile = () => {
  const { user } = useWallet();
  const [copied, setCopied] = useState(false);

  const copyBusinessId = () => {
    navigator.clipboard.writeText(user.businessId);
    setCopied(true);
    toast.success('Business ID copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      {/* Existing profile fields */}
      
      {/* Business ID section */}
      {user.accountType === 'business' && (
        <div className="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Your Business ID</p>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-mono font-bold text-gray-900">
                  {user.businessId}
                </span>
                <button
                  onClick={copyBusinessId}
                  className="p-2 hover:bg-white rounded-lg transition"
                >
                  {copied ? (
                    <CheckCircle className="h-5 w-5 text-green-500" />
                  ) : (
                    <Copy className="h-5 w-5 text-gray-500" />
                  )}
                </button>
              </div>
              <p className="text-sm text-gray-500 mt-2">
                Share this ID with customers to receive payments
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
```

---

## 5️⃣ Add QR Code to Business Dashboard

**File**: `src/pages/BusinessDashboard.tsx`

```typescript
import { generateQRCodeImage } from '../utils/qrCodeGenerator';
import { useState, useEffect } from 'react';

const BusinessDashboard = () => {
  const { user } = useWallet();
  const [qrCode, setQrCode] = useState('');

  useEffect(() => {
    if (user?.businessId) {
      generateQRCodeImage({
        businessId: user.businessId,
        businessName: user.businessProfile?.businessName || 'My Business',
        customBranding: true,
        brandColor: '#4CAF50'
      }).then(setQrCode);
    }
  }, [user]);

  return (
    <div>
      {/* QR Code Widget */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">Your Payment QR Code</h3>
        {qrCode && (
          <div className="text-center">
            <img src={qrCode} alt="Business QR Code" className="w-64 h-64 mx-auto mb-4" />
            <button
              onClick={() => downloadQRCode({
                businessId: user.businessId,
                businessName: user.businessProfile?.businessName || 'My Business'
              })}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Download QR Code
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
```

---

## 6️⃣ Add P2B Payment Button

**File**: `src/components/QuickActions.tsx`

```typescript
import { Building, Send, Download, PiggyBank } from 'lucide-react';

const QuickActions = () => {
  const navigate = useNavigate();
  
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <QuickActionButton
        icon={<Send />}
        label="Send Money"
        onClick={() => navigate('/send')}
      />
      
      <QuickActionButton
        icon={<Building />}
        label="Pay Business"
        onClick={() => navigate('/pay-business')}
      />
      
      <QuickActionButton
        icon={<Download />}
        label="Deposit"
        onClick={() => navigate('/deposit')}
      />
      
      <QuickActionButton
        icon={<PiggyBank />}
        label="Savings"
        onClick={() => navigate('/savings')}
      />
    </div>
  );
};
```

---

## 7️⃣ Update Fee Calculator

**File**: `src/utils/feeCalculator.ts`

Add P2B and B2P fee calculations:

```typescript
export const getFeeBreakdown = (
  amount: number,
  type: 'p2p' | 'p2b' | 'b2p' | 'withdrawal',
  tier: string = 'basic'
) => {
  let baseFee = 0;
  let percentageFee = 0;

  if (type === 'p2b') {
    // P2B fees: 0.5% for basic, 0.35% for plus, 0.25% for VIP
    if (tier === 'basic') percentageFee = amount * 0.005;
    else if (tier === 'plus') percentageFee = amount * 0.0035;
    else if (tier === 'vip') percentageFee = amount * 0.0025;
    
    baseFee = 2; // Minimum fee
  } else if (type === 'b2p') {
    // B2P fees: 0.3% for basic, 0.2% for plus, 0% for VIP
    if (tier === 'basic') percentageFee = amount * 0.003;
    else if (tier === 'plus') percentageFee = amount * 0.002;
    else if (tier === 'vip') percentageFee = 0;
    
    baseFee = tier === 'vip' ? 0 : 2;
  } else if (type === 'p2p') {
    // Existing P2P logic
    // ... your existing code
  }

  const totalFee = Math.max(baseFee + percentageFee, baseFee);
  
  return {
    baseFee,
    percentageFee,
    totalFee,
    netAmount: amount
  };
};
```

---

## 8️⃣ Add Business Tier Badge

**File**: `src/components/BusinessTierBadge.tsx`

```typescript
import { Crown, Star } from 'lucide-react';

interface BusinessTierBadgeProps {
  tier: 'basic' | 'plus' | 'vip';
  size?: 'sm' | 'md' | 'lg';
}

const BusinessTierBadge: React.FC<BusinessTierBadgeProps> = ({ tier, size = 'md' }) => {
  const config = {
    basic: { color: 'bg-gray-100 text-gray-700', label: 'Basic' },
    plus: { color: 'bg-blue-100 text-blue-700', label: 'Plus', icon: <Star /> },
    vip: { color: 'bg-purple-100 text-purple-700', label: 'VIP', icon: <Crown /> }
  };

  const { color, label, icon } = config[tier];
  const sizeClass = size === 'sm' ? 'text-xs px-2 py-1' : size === 'lg' ? 'text-base px-4 py-2' : 'text-sm px-3 py-1.5';

  return (
    <span className={`inline-flex items-center gap-1 ${color} ${sizeClass} rounded-full font-medium`}>
      {icon}
      {label}
    </span>
  );
};

export default BusinessTierBadge;
```

---

## 9️⃣ Initialize Revenue System

**File**: `src/App.tsx` or a startup hook

```typescript
import { initializeAdminWallet } from './utils/revenueSystem';
import { useEffect } from 'react';

function App() {
  useEffect(() => {
    // Initialize admin wallet on app start
    initializeAdminWallet().catch(console.error);
  }, []);

  return <Router>...</Router>;
}
```

---

## 🔟 Add Business Verification Status

**File**: `src/components/BusinessVerificationBanner.tsx`

```typescript
import { AlertCircle, CheckCircle, Clock } from 'lucide-react';

const BusinessVerificationBanner = () => {
  const { user } = useWallet();
  
  if (user?.accountType !== 'business') return null;

  const kycStatus = user.businessProfile?.kycStatus;

  if (kycStatus === 'verified') {
    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
        <div className="flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-green-600" />
          <div>
            <p className="font-medium text-green-900">Business Verified</p>
            <p className="text-sm text-green-700">Your business account is verified and active</p>
          </div>
        </div>
      </div>
    );
  }

  if (kycStatus === 'pending') {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
        <div className="flex items-center gap-3">
          <Clock className="h-5 w-5 text-yellow-600" />
          <div>
            <p className="font-medium text-yellow-900">Verification Pending</p>
            <p className="text-sm text-yellow-700">Your documents are being reviewed</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600" />
          <div>
            <p className="font-medium text-blue-900">Verify Your Business</p>
            <p className="text-sm text-blue-700">Complete verification to unlock all features</p>
          </div>
        </div>
        <button
          onClick={() => navigate('/business/verification')}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Start Verification
        </button>
      </div>
    </div>
  );
};

export default BusinessVerificationBanner;
```

---

## 📊 Example: Complete Business Dashboard

```typescript
import { useState, useEffect } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { generateQRCodeImage, downloadQRCode } from '../utils/qrCodeGenerator';
import { getBusinessInvoices, getOverdueInvoices } from '../utils/invoiceGenerator';
import { getDaysUntilExpiry } from '../utils/businessTierManager';
import BusinessTierBadge from '../components/BusinessTierBadge';
import BusinessVerificationBanner from '../components/BusinessVerificationBanner';

const BusinessDashboard = () => {
  const { user, balance } = useWallet();
  const [qrCode, setQrCode] = useState('');
  const [invoices, setInvoices] = useState([]);
  const [overdueCount, setOverdueCount] = useState(0);

  useEffect(() => {
    if (user?.businessId) {
      // Generate QR code
      generateQRCodeImage({
        businessId: user.businessId,
        businessName: user.businessProfile?.businessName || 'My Business'
      }).then(setQrCode);

      // Load invoices
      getBusinessInvoices(user.businessId).then(setInvoices);
      getOverdueInvoices(user.businessId).then(inv => setOverdueCount(inv.length));
    }
  }, [user]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 0
    }).format(amount);
  };

  return (
    <div className="max-w-7xl mx-auto p-6">
      <BusinessVerificationBanner />

      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Business Dashboard</h1>
          <p className="text-gray-600">{user?.businessProfile?.businessName}</p>
        </div>
        <BusinessTierBadge tier={user?.businessTier || 'basic'} size="lg" />
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <StatCard
          label="Balance"
          value={formatCurrency(balance)}
          icon="💰"
        />
        <StatCard
          label="Today's Revenue"
          value={formatCurrency(user?.todayRevenue || 0)}
          icon="📈"
        />
        <StatCard
          label="Invoices"
          value={invoices.length}
          subtitle={overdueCount > 0 ? `${overdueCount} overdue` : 'All paid'}
          icon="📄"
        />
        <StatCard
          label="Business ID"
          value={user?.businessId}
          icon="🏢"
        />
      </div>

      {/* QR Code and Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* QR Code Widget */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Your Payment QR Code</h3>
          {qrCode && (
            <div className="text-center">
              <img src={qrCode} alt="QR Code" className="w-64 h-64 mx-auto mb-4" />
              <button
                onClick={() => downloadQRCode({
                  businessId: user.businessId,
                  businessName: user.businessProfile?.businessName || 'My Business'
                })}
                className="w-full py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Download QR Code
              </button>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <ActionButton
              label="Send Payout"
              onClick={() => navigate('/business/payroll')}
            />
            <ActionButton
              label="Create Invoice"
              onClick={() => navigate('/business/invoices/new')}
            />
            <ActionButton
              label="View Analytics"
              onClick={() => navigate('/business/analytics')}
            />
            <ActionButton
              label="Upgrade Tier"
              onClick={() => navigate('/business/upgrade')}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
```

---

## ✅ Integration Checklist

- [ ] Install `qrcode` package
- [ ] Add business routes to App.tsx
- [ ] Update navigation with business menu items
- [ ] Add business profile creation after signup
- [ ] Display Business ID in profile
- [ ] Add P2B payment button to quick actions
- [ ] Generate and display QR codes on business dashboard
- [ ] Add business tier badge to UI
- [ ] Show verification status banner
- [ ] Update fee calculator for P2B/B2P
- [ ] Initialize admin wallet on app start
- [ ] Test P2B payment flow
- [ ] Test B2P payout flow
- [ ] Test invoice creation
- [ ] Test QR code generation

---

## 🎉 You're Done!

All business features are now integrated into your PhantomPay application.

**Next Steps**:
- Test all flows with real users
- Deploy to production
- Monitor revenue collection
- Gather user feedback

---

**Generated**: PhantomPay Development System  
**Version**: L2 Complete
