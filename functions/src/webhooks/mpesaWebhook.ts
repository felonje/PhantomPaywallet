/**
 * M-Pesa Paybill Webhook Handler
 * Firebase Cloud Function to handle incoming M-Pesa C2B payments
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

interface MpesaCallback {
  TransactionType: string;
  TransID: string;
  TransTime: string;
  TransAmount: string;
  BusinessShortCode: string;
  BillRefNumber: string; // This is the VAN
  InvoiceNumber?: string;
  OrgAccountBalance?: string;
  ThirdPartyTransID?: string;
  MSISDN: string; // Phone number
  FirstName: string;
  MiddleName?: string;
  LastName?: string;
}

/**
 * M-Pesa C2B Validation Webhook
 * Validates incoming payment before it's processed
 */
export const mpesaValidation = functions.https.onRequest(async (req, res) => {
  try {
    console.log('📥 M-Pesa validation request:', req.body);

    const callback: MpesaCallback = req.body;

    // Validate VAN format (PP followed by digits)
    const van = callback.BillRefNumber;
    if (!van || !van.match(/^PP[12]\d{7}$/)) {
      console.error('❌ Invalid VAN format:', van);
      return res.status(200).json({
        ResultCode: 'C2B00011',
        ResultDesc: 'Invalid account number'
      });
    }

    // Check if user exists
    const userQuery = await db.collection('users')
      .where('virtualAccountNumber', '==', van)
      .limit(1)
      .get();

    if (userQuery.empty) {
      console.error('❌ User not found for VAN:', van);
      return res.status(200).json({
        ResultCode: 'C2B00012',
        ResultDesc: 'Account not found'
      });
    }

    // Validation passed
    console.log('✅ Validation passed for VAN:', van);
    return res.status(200).json({
      ResultCode: '0',
      ResultDesc: 'Accepted'
    });

  } catch (error) {
    console.error('❌ Validation error:', error);
    return res.status(200).json({
      ResultCode: 'C2B00013',
      ResultDesc: 'System error'
    });
  }
});

/**
 * M-Pesa C2B Confirmation Webhook
 * Processes confirmed payment and credits user account
 */
export const mpesaConfirmation = functions.https.onRequest(async (req, res) => {
  try {
    console.log('📥 M-Pesa confirmation request:', req.body);

    const callback: MpesaCallback = req.body;

    const {
      TransID,
      TransAmount,
      BillRefNumber: van,
      MSISDN: phoneNumber,
      TransTime,
      FirstName,
      LastName
    } = callback;

    const amount = parseFloat(TransAmount);

    // Find user by VAN
    const userQuery = await db.collection('users')
      .where('virtualAccountNumber', '==', van)
      .limit(1)
      .get();

    if (userQuery.empty) {
      console.error('❌ User not found for VAN:', van);
      return res.status(200).json({
        ResultCode: 'C2B00012',
        ResultDesc: 'Account not found'
      });
    }

    const userDoc = userQuery.docs[0];
    const userData = userDoc.data();
    const userId = userDoc.id;

    // Check for duplicate transaction
    const duplicateCheck = await db.collection('transactions')
      .where('metadata.mpesaTransactionId', '==', TransID)
      .limit(1)
      .get();

    if (!duplicateCheck.empty) {
      console.warn('⚠️ Duplicate transaction detected:', TransID);
      return res.status(200).json({
        ResultCode: '0',
        ResultDesc: 'Already processed'
      });
    }

    // Create transaction record
    const transactionRef = await db.collection('transactions').add({
      uid: userId,
      type: 'deposit',
      amount: amount,
      description: `M-Pesa deposit from ${phoneNumber}`,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      status: 'completed',
      direction: '+',
      method: 'mpesa',
      metadata: {
        mpesaTransactionId: TransID,
        phoneNumber: phoneNumber,
        van: van,
        customerName: `${FirstName} ${LastName}`,
        transactionTime: TransTime
      }
    });

    // Update user balance
    const currentBalance = userData.walletBalance || 0;
    const newBalance = currentBalance + amount;

    await db.collection('users').doc(userId).update({
      walletBalance: newBalance,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // Send notification (email/SMS)
    await sendDepositNotification(
      userData.email,
      userData.displayName,
      amount,
      TransID
    );

    console.log(`✅ Deposit processed: KES ${amount} to ${userData.displayName}`);

    return res.status(200).json({
      ResultCode: '0',
      ResultDesc: 'Success'
    });

  } catch (error) {
    console.error('❌ Confirmation error:', error);
    return res.status(200).json({
      ResultCode: 'C2B00013',
      ResultDesc: 'System error'
    });
  }
});

/**
 * Send deposit notification
 */
async function sendDepositNotification(
  email: string,
  name: string,
  amount: number,
  transactionId: string
): Promise<void> => {
  try {
    // In production, integrate with SendGrid, Twilio, or Firebase Cloud Messaging
    console.log(`📧 Notification: ${email} - Deposit of KES ${amount} (${transactionId})`);

    // Store notification in Firestore
    await db.collection('notifications').add({
      type: 'deposit',
      email: email,
      subject: 'Deposit Received',
      message: `Your PhantomPay account has been credited with KES ${amount.toLocaleString()}`,
      transactionId: transactionId,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error('Failed to send notification:', error);
  }
}

/**
 * M-Pesa STK Push Callback
 * Handles responses from STK push (Lipa Na M-Pesa)
 */
export const mpesaSTKCallback = functions.https.onRequest(async (req, res) => {
  try {
    console.log('📥 M-Pesa STK callback:', req.body);

    const { Body } = req.body;
    const { stkCallback } = Body;

    const {
      MerchantRequestID,
      CheckoutRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata
    } = stkCallback;

    if (ResultCode === 0) {
      // STK Push successful
      const metadata = CallbackMetadata.Item;
      const amount = metadata.find((item: any) => item.Name === 'Amount')?.Value;
      const mpesaReceiptNumber = metadata.find((item: any) => item.Name === 'MpesaReceiptNumber')?.Value;
      const phoneNumber = metadata.find((item: any) => item.Name === 'PhoneNumber')?.Value;

      console.log(`✅ STK Push successful: KES ${amount} from ${phoneNumber}`);

      // Process the payment (similar to confirmation webhook)
      // Find pending transaction and complete it

    } else {
      // STK Push failed
      console.error(`❌ STK Push failed: ${ResultDesc}`);
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Success' });

  } catch (error) {
    console.error('❌ STK callback error:', error);
    return res.status(200).json({ ResultCode: 1, ResultDesc: 'Error' });
  }
});

/**
 * Get M-Pesa balance (for reconciliation)
 */
export const getMpesaBalance = functions.https.onRequest(async (req, res) => {
  try {
    // This would call M-Pesa API to get paybill balance
    // For reconciliation purposes
    console.log('📊 Fetching M-Pesa balance...');

    // Implement M-Pesa balance query API call here

    return res.status(200).json({
      success: true,
      message: 'Balance query initiated'
    });

  } catch (error) {
    console.error('❌ Balance query error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to query balance'
    });
  }
});
