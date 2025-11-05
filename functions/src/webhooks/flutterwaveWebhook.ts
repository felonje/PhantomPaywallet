/**
 * Flutterwave Webhook Handler
 * Firebase Cloud Function to handle Flutterwave payment callbacks
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

const db = admin.firestore();

const FLUTTERWAVE_SECRET_HASH = functions.config().flutterwave?.secret_hash || process.env.FLUTTERWAVE_SECRET_HASH;

interface FlutterwaveWebhookPayload {
  event: string;
  data: {
    id: number;
    tx_ref: string;
    flw_ref: string;
    amount: number;
    currency: string;
    charged_amount: number;
    status: string;
    payment_type: string;
    customer: {
      id: number;
      name: string;
      phone_number: string;
      email: string;
    };
    meta?: {
      userId?: string;
      van?: string;
      [key: string]: any;
    };
  };
}

/**
 * Verify webhook signature
 */
function verifySignature(payload: string, signature: string): boolean {
  const hash = crypto
    .createHmac('sha256', FLUTTERWAVE_SECRET_HASH)
    .update(payload)
    .digest('hex');
  
  return hash === signature;
}

/**
 * Main Flutterwave webhook handler
 */
export const flutterwaveWebhook = functions.https.onRequest(async (req, res) => {
  try {
    // Verify webhook signature
    const signature = req.headers['verif-hash'] as string;
    
    if (!signature || signature !== FLUTTERWAVE_SECRET_HASH) {
      console.error('❌ Invalid webhook signature');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const payload: FlutterwaveWebhookPayload = req.body;
    console.log('📥 Flutterwave webhook received:', payload.event);

    switch (payload.event) {
      case 'charge.completed':
        await handleChargeCompleted(payload.data);
        break;

      case 'transfer.completed':
        await handleTransferCompleted(payload.data);
        break;

      case 'charge.failed':
        await handleChargeFailed(payload.data);
        break;

      default:
        console.log('📨 Unhandled event:', payload.event);
    }

    return res.status(200).json({ status: 'success' });

  } catch (error) {
    console.error('❌ Webhook error:', error);
    return res.status(500).json({ error: 'Processing failed' });
  }
});

/**
 * Handle successful charge (deposit)
 */
async function handleChargeCompleted(data: any): Promise<void> {
  try {
    const {
      id,
      tx_ref,
      amount,
      charged_amount,
      currency,
      payment_type,
      customer,
      meta
    } = data;

    // Extract user ID or VAN from metadata
    const userId = meta?.userId;
    const van = meta?.van;

    if (!userId && !van) {
      console.error('❌ No user identifier in webhook data');
      return;
    }

    // Find user
    let userDoc;
    if (userId) {
      userDoc = await db.collection('users').doc(userId).get();
    } else if (van) {
      const userQuery = await db.collection('users')
        .where('virtualAccountNumber', '==', van)
        .limit(1)
        .get();
      
      if (!userQuery.empty) {
        userDoc = userQuery.docs[0];
      }
    }

    if (!userDoc || !userDoc.exists) {
      console.error('❌ User not found');
      return;
    }

    const userData = userDoc.data();
    const uid = userDoc.id;

    // Check for duplicate
    const duplicateCheck = await db.collection('transactions')
      .where('metadata.flutterwaveTransactionId', '==', id.toString())
      .limit(1)
      .get();

    if (!duplicateCheck.empty) {
      console.warn('⚠️ Duplicate transaction detected:', id);
      return;
    }

    // Calculate fee
    const fee = charged_amount - amount;

    // Create transaction
    await db.collection('transactions').add({
      uid: uid,
      type: 'deposit',
      amount: amount,
      fee: fee,
      description: `${payment_type} deposit via Flutterwave`,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      status: 'completed',
      direction: '+',
      method: payment_type,
      metadata: {
        flutterwaveTransactionId: id.toString(),
        flwRef: data.flw_ref,
        txRef: tx_ref,
        currency: currency,
        customerEmail: customer.email,
        customerPhone: customer.phone_number
      }
    });

    // Update balance
    const currentBalance = userData.walletBalance || 0;
    const newBalance = currentBalance + amount;

    await db.collection('users').doc(uid).update({
      walletBalance: newBalance,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // Send notification
    await sendNotification(userData.email, userData.displayName, amount, payment_type);

    console.log(`✅ Deposit processed: KES ${amount} to ${userData.displayName}`);

  } catch (error) {
    console.error('❌ Charge completed handler error:', error);
  }
}

/**
 * Handle successful transfer (withdrawal)
 */
async function handleTransferCompleted(data: any): Promise<void> => {
  try {
    const {
      id,
      reference,
      amount,
      status
    } = data;

    // Find pending withdrawal transaction
    const txQuery = await db.collection('transactions')
      .where('metadata.withdrawalReference', '==', reference)
      .where('status', '==', 'pending')
      .limit(1)
      .get();

    if (txQuery.empty) {
      console.error('❌ Pending withdrawal not found:', reference);
      return;
    }

    const txDoc = txQuery.docs[0];

    // Update transaction status
    await txDoc.ref.update({
      status: 'completed',
      'metadata.flutterwaveTransferId': id.toString(),
      'metadata.completedAt': admin.firestore.FieldValue.serverTimestamp()
    });

    console.log(`✅ Withdrawal completed: ${reference}`);

  } catch (error) {
    console.error('❌ Transfer completed handler error:', error);
  }
}

/**
 * Handle failed charge
 */
async function handleChargeFailed(data: any): Promise<void> => {
  try {
    const {
      id,
      tx_ref,
      customer,
      status
    } = data;

    console.error(`❌ Charge failed: ${tx_ref} - ${status}`);

    // Log failed transaction
    await db.collection('failed_transactions').add({
      flutterwaveId: id.toString(),
      txRef: tx_ref,
      customerEmail: customer.email,
      status: status,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      data: data
    });

  } catch (error) {
    console.error('❌ Charge failed handler error:', error);
  }
}

/**
 * Send notification
 */
async function sendNotification(
  email: string,
  name: string,
  amount: number,
  method: string
): Promise<void> => {
  try {
    await db.collection('notifications').add({
      type: 'deposit',
      email: email,
      subject: 'Deposit Received',
      message: `Your PhantomPay account has been credited with KES ${amount.toLocaleString()} via ${method}`,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    console.log(`📧 Notification queued for ${email}`);
  } catch (error) {
    console.error('Failed to send notification:', error);
  }
}
