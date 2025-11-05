# PhantomPay L3 Unified Paybill - Setup Guide

## 🚀 Complete Setup Instructions

This guide walks you through setting up the L3 Unified Paybill System from scratch.

---

## 📋 Prerequisites

- Firebase project (already configured)
- Flutterwave merchant account
- Safaricom M-Pesa Paybill (or use sandbox)
- Node.js 18+

---

## 1️⃣ Install Dependencies

```bash
# Main app dependencies
npm install axios

# Firebase Functions dependencies
cd functions
npm install firebase-admin firebase-functions
cd ..
```

---

## 2️⃣ Configure Environment Variables

### **Frontend** (`.env`)

```env
# Existing Firebase config
VITE_FIREBASE_API_KEY=AIzaSyDkn2JpgO-0guZ3iovOXIOLGkmjCmqUUGQ
VITE_FIREBASE_AUTH_DOMAIN=phantompay-wallet-e3b73.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=phantompay-wallet-e3b73
# ... other Firebase vars

# Flutterwave (NEW)
VITE_FLUTTERWAVE_PUBLIC_KEY=FLWPUBK-xxxxxxxxxxxxxxxxxx-X
VITE_FLUTTERWAVE_SECRET_KEY=FLWSECK-xxxxxxxxxxxxxxxxxx-X
VITE_FLUTTERWAVE_ENCRYPTION_KEY=FLWSECK_TESTxxxxxxxxxxxxxxxxxx

# Supabase (from L1)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### **Firebase Functions** (Cloud)

```bash
# Set Flutterwave secret
firebase functions:config:set flutterwave.secret_hash="your_flutterwave_webhook_hash"

# Set M-Pesa credentials (if using API directly)
firebase functions:config:set mpesa.consumer_key="your_consumer_key"
firebase functions:config:set mpesa.consumer_secret="your_consumer_secret"
firebase functions:config:set mpesa.passkey="your_passkey"
firebase functions:config:set mpesa.shortcode="174379" # Your paybill number

# View config
firebase functions:config:get
```

---

## 3️⃣ Get Flutterwave Credentials

### **Sign Up**
1. Go to [flutterwave.com](https://flutterwave.com)
2. Create merchant account
3. Complete business verification

### **Get API Keys**
1. Login to Dashboard
2. Settings → API Keys
3. Copy:
   - **Public Key**: `FLWPUBK-xxxxx`
   - **Secret Key**: `FLWSECK-xxxxx`
   - **Encryption Key**: `FLWSECK_TESTxxxxx`

### **Get Webhook Hash**
1. Settings → Webhooks
2. Copy **Secret Hash**
3. Add to Firebase Functions config

### **Set Webhook URL**
1. Settings → Webhooks
2. Set Webhook URL: `https://[region]-[project].cloudfunctions.net/flutterwaveWebhook`
3. Select events: `charge.completed`, `transfer.completed`

---

## 4️⃣ Configure M-Pesa Paybill

### **Option A: Production (Real Paybill)**

**Apply for Paybill**:
1. Contact Safaricom Business
2. Apply for Till/Paybill number
3. Complete business verification
4. Get paybill number (e.g., 174379)

**Set C2B URLs** (Safaricom Portal):
1. Login to [daraja.safaricom.co.ke](https://daraja.safaricom.co.ke)
2. Go to C2B APIs
3. Register URLs:
   - **Validation URL**: `https://[region]-[project].cloudfunctions.net/mpesaValidation`
   - **Confirmation URL**: `https://[region]-[project].cloudfunctions.net/mpesaConfirmation`
4. Set **ResponseType**: `Completed`

### **Option B: Sandbox (Testing)**

**Get Sandbox Credentials**:
1. Go to [developer.safaricom.co.ke](https://developer.safaricom.co.ke)
2. Create app
3. Get credentials:
   - Consumer Key
   - Consumer Secret
   - Test Shortcode: `174379`
   - Passkey: `bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919`

**Register C2B URLs** (Sandbox):
```bash
curl -X POST 'https://sandbox.safaricom.co.ke/mpesa/c2b/v1/registerurl' \
  -H 'Authorization: Bearer [ACCESS_TOKEN]' \
  -H 'Content-Type: application/json' \
  -d '{
    "ShortCode": "174379",
    "ResponseType": "Completed",
    "ConfirmationURL": "https://your-project.cloudfunctions.net/mpesaConfirmation",
    "ValidationURL": "https://your-project.cloudfunctions.net/mpesaValidation"
  }'
```

---

## 5️⃣ Deploy Firebase Cloud Functions

### **Initialize Functions** (if not done)
```bash
firebase init functions
# Choose TypeScript
# Install dependencies
```

### **Copy Webhook Files**
Files should already be in:
- `functions/src/webhooks/mpesaWebhook.ts`
- `functions/src/webhooks/flutterwaveWebhook.ts`

### **Update `functions/src/index.ts`**
```typescript
import * as mpesa from './webhooks/mpesaWebhook';
import * as flutterwave from './webhooks/flutterwaveWebhook';

// Export webhook functions
export const mpesaValidation = mpesa.mpesaValidation;
export const mpesaConfirmation = mpesa.mpesaConfirmation;
export const mpesaSTKCallback = mpesa.mpesaSTKCallback;
export const flutterwaveWebhook = flutterwave.flutterwaveWebhook;
```

### **Deploy**
```bash
cd functions
npm install
npm run build
cd ..

firebase deploy --only functions
```

### **Deployed Functions**
After deployment, you'll get URLs like:
```
✔  functions[mpesaValidation]: https://us-central1-phantompay-wallet.cloudfunctions.net/mpesaValidation
✔  functions[mpesaConfirmation]: https://us-central1-phantompay-wallet.cloudfunctions.net/mpesaConfirmation
✔  functions[mpesaSTKCallback]: https://us-central1-phantompay-wallet.cloudfunctions.net/mpesaSTKCallback
✔  functions[flutterwaveWebhook]: https://us-central1-phantompay-wallet.cloudfunctions.net/flutterwaveWebhook
```

---

## 6️⃣ Test Webhook Endpoints

### **Test M-Pesa Validation**
```bash
curl -X POST 'https://your-region-your-project.cloudfunctions.net/mpesaValidation' \
  -H 'Content-Type: application/json' \
  -d '{
    "TransactionType": "Pay Bill",
    "TransID": "TEST123",
    "TransAmount": "1000",
    "BillRefNumber": "PP1234567X",
    "MSISDN": "254712345678",
    "FirstName": "John",
    "LastName": "Doe"
  }'

# Expected Response:
{
  "ResultCode": "0",
  "ResultDesc": "Accepted"
}
```

### **Test Flutterwave Webhook**
```bash
curl -X POST 'https://your-region-your-project.cloudfunctions.net/flutterwaveWebhook' \
  -H 'Content-Type: application/json' \
  -H 'verif-hash: your_secret_hash' \
  -d '{
    "event": "charge.completed",
    "data": {
      "id": 12345,
      "tx_ref": "test_123",
      "amount": 1000,
      "currency": "KES",
      "status": "successful",
      "customer": {
        "email": "test@example.com",
        "phone_number": "0712345678"
      },
      "meta": {
        "userId": "test_user_id"
      }
    }
  }'

# Expected Response:
{
  "status": "success"
}
```

---

## 7️⃣ Test End-to-End Deposit Flow

### **Test 1: M-Pesa Paybill Deposit**

**Customer Side**:
1. Open M-Pesa app
2. Lipa Na M-Pesa → Paybill
3. Business Number: `174379` (or your paybill)
4. Account Number: `PP1234567X` (a valid VAN from your database)
5. Amount: `100`
6. Enter PIN → Confirm

**Backend Monitoring**:
```bash
# Watch Firebase Functions logs
firebase functions:log --only mpesaValidation,mpesaConfirmation

# Check Firestore
# 1. Go to Firebase Console → Firestore
# 2. Check 'transactions' collection
# 3. Verify new deposit transaction created
# 4. Check 'users' collection
# 5. Verify walletBalance updated
```

### **Test 2: Card Deposit via Flutterwave**

**Frontend Code**:
```typescript
import { initializePayment } from './utils/flutterwaveIntegration';

const handleDeposit = async () => {
  const result = await initializePayment({
    amount: 1000,
    currency: 'KES',
    email: user.email,
    phoneNumber: user.phoneNumber,
    name: user.displayName,
    txRef: `deposit_${Date.now()}`,
    redirectUrl: `${window.location.origin}/payment/callback`,
    metadata: {
      userId: user.uid,
      van: user.virtualAccountNumber
    }
  });

  if (result.success) {
    window.location.href = result.paymentLink;
  }
};
```

**Test Flow**:
1. Click "Deposit" in app
2. Enter amount: 1000
3. Redirected to Flutterwave
4. Use test card:
   - **Card**: `4187427415564246`
   - **CVV**: `828`
   - **Expiry**: `09/32`
   - **PIN**: `3310`
   - **OTP**: `12345`
5. Complete payment
6. Webhook triggers
7. Balance updated

---

## 8️⃣ Create Payment Link

### **Backend**:
```typescript
import { createPaymentLink } from './utils/paymentLinkSystem';

const link = await createPaymentLink(businessId, {
  title: 'Service Payment',
  description: 'Consultation fee',
  amount: 2000,
  allowCustomAmount: false,
  currency: 'KES',
  status: 'active',
  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
});

// Share link
const url = `https://phantompay.app/pay/${link.linkId}`;
console.log('Payment Link:', url);
```

### **Frontend Page** (`src/pages/PaymentLinkPage.tsx`):
```typescript
import { useParams } from 'react-router-dom';
import { getPaymentLink, validatePaymentLink } from '../utils/paymentLinkSystem';
import { initializePayment } from '../utils/flutterwaveIntegration';

const PaymentLinkPage = () => {
  const { linkId } = useParams();
  const [link, setLink] = useState(null);

  useEffect(() => {
    getPaymentLink(linkId).then(setLink);
  }, [linkId]);

  const handlePayment = async () => {
    const validation = validatePaymentLink(link);
    if (!validation.valid) {
      alert(validation.reason);
      return;
    }

    const result = await initializePayment({
      amount: link.amount,
      currency: link.currency,
      email: customerEmail,
      phoneNumber: customerPhone,
      name: customerName,
      txRef: `link_${linkId}_${Date.now()}`,
      metadata: { paymentLinkId: link.id, businessId: link.businessId }
    });

    if (result.success) {
      window.location.href = result.paymentLink;
    }
  };

  return (
    <div>
      <h1>{link.title}</h1>
      <p>{link.description}</p>
      <p>Amount: KES {link.amount}</p>
      <button onClick={handlePayment}>Pay Now</button>
    </div>
  );
};
```

---

## 9️⃣ Monitor & Reconcile

### **Daily Reconciliation**
```typescript
import { generateReconciliationReport } from './utils/depositReconciliation';

// Run daily at midnight
const today = new Date();
today.setHours(0, 0, 0, 0);
const tomorrow = new Date(today);
tomorrow.setDate(tomorrow.getDate() + 1);

const report = await generateReconciliationReport(today, tomorrow);

console.log('Daily Report:', {
  totalDeposits: report.totalDeposits,
  totalAmount: report.totalAmount,
  successRate: (report.successfulDeposits / report.totalDeposits * 100).toFixed(2) + '%',
  unmatched: report.unmatchedDeposits.length
});

// Alert if unmatched deposits
if (report.unmatchedDeposits.length > 0) {
  alert(`${report.unmatchedDeposits.length} unmatched deposits require attention`);
}
```

### **Check Suspicious Activity**
```typescript
import { checkSuspiciousDeposits } from './utils/depositReconciliation';

const result = await checkSuspiciousDeposits(userId);

if (result.suspicious) {
  console.log('⚠️ Suspicious activity detected:', result.reasons);
  // Flag account for review
}
```

---

## 🔟 Production Checklist

### **Before Going Live**:

**Credentials**:
- [ ] Production Flutterwave keys configured
- [ ] Production M-Pesa paybill registered
- [ ] Webhook URLs set in payment gateways
- [ ] Firebase Functions deployed to production

**Testing**:
- [ ] M-Pesa paybill deposit works end-to-end
- [ ] Card payment works via Flutterwave
- [ ] Bank transfer generates virtual account
- [ ] Webhooks process correctly
- [ ] Duplicate prevention works
- [ ] Balance updates correctly
- [ ] Notifications sent

**Security**:
- [ ] Webhook signature verification enabled
- [ ] Environment variables secured
- [ ] Firebase security rules reviewed
- [ ] API keys not exposed in frontend
- [ ] HTTPS enforced on all endpoints

**Monitoring**:
- [ ] Firebase Functions logs monitoring set up
- [ ] Error alerting configured
- [ ] Daily reconciliation scheduled
- [ ] Backup strategy in place

**Compliance**:
- [ ] Terms of service updated
- [ ] Privacy policy includes payment processing
- [ ] PCI DSS compliance (if handling cards directly)
- [ ] Data protection measures in place

---

## 🆘 Troubleshooting

### **Issue: Webhook not receiving calls**
**Solution**:
1. Check webhook URL is correct in payment gateway
2. Verify Firebase Functions deployed: `firebase functions:list`
3. Check CORS settings
4. Test with `curl` command
5. Check Firebase Functions logs: `firebase functions:log`

### **Issue: Duplicate transactions**
**Solution**:
1. Check `checkDuplicateDeposit` logic
2. Verify transaction ID is unique
3. Add database constraint on transaction ID

### **Issue: VAN not found**
**Solution**:
1. Verify VAN format is correct (PP[12]\d{7})
2. Check user has `virtualAccountNumber` field
3. Query Firestore manually to confirm user exists
4. Check for typos in VAN

### **Issue: Webhook signature validation fails**
**Solution**:
1. Verify secret hash matches exactly
2. Check payload format
3. Ensure no extra whitespace in secret
4. Test with Flutterwave's webhook tester

### **Issue: Balance not updating**
**Solution**:
1. Check transaction was created successfully
2. Verify `updateUserDocument` executed
3. Check Firestore rules allow write
4. Look for errors in function logs

---

## 📞 Support Resources

- **Flutterwave Docs**: [developer.flutterwave.com](https://developer.flutterwave.com)
- **M-Pesa Daraja**: [developer.safaricom.co.ke](https://developer.safaricom.co.ke)
- **Firebase Functions**: [firebase.google.com/docs/functions](https://firebase.google.com/docs/functions)

---

## 🎉 You're Ready!

Your L3 Unified Paybill System is now set up and ready to process payments.

**Test thoroughly before going live!**

---

**Setup Guide Version**: L3 Complete  
**Last Updated**: October 31, 2025
