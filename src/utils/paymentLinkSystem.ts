/**
 * Payment Link System
 * Create and manage payment links for businesses
 */

import { addDoc, collection, doc, updateDoc, getDoc, query, where, getDocs, increment } from 'firebase/firestore';
import { db } from '../config/firebase';
import { PaymentLink } from '../types/business';

/**
 * Generate short unique link ID
 */
export const generateLinkId = (): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let linkId = '';
  for (let i = 0; i < 8; i++) {
    linkId += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return linkId;
};

/**
 * Create payment link
 */
export const createPaymentLink = async (
  businessId: string,
  linkData: Omit<PaymentLink, 'id' | 'linkId' | 'totalCollected' | 'paymentCount' | 'createdAt' | 'updatedAt'>
): Promise<PaymentLink> => {
  try {
    const linkId = await generateUniqueLinkId();

    const paymentLink: Omit<PaymentLink, 'id'> = {
      ...linkData,
      businessId,
      linkId,
      totalCollected: 0,
      paymentCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const docRef = await addDoc(collection(db, 'payment_links'), paymentLink);

    console.log(`✅ Payment link created: ${linkId}`);

    return {
      id: docRef.id,
      ...paymentLink
    };
  } catch (error) {
    console.error('Failed to create payment link:', error);
    throw error;
  }
};

/**
 * Generate unique link ID (check for collisions)
 */
const generateUniqueLinkId = async (): Promise<string> => {
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    const linkId = generateLinkId();
    const isAvailable = await checkLinkIdAvailability(linkId);
    
    if (isAvailable) {
      return linkId;
    }
    
    attempts++;
  }

  throw new Error('Failed to generate unique link ID');
};

/**
 * Check if link ID is available
 */
const checkLinkIdAvailability = async (linkId: string): Promise<boolean> => {
  try {
    const q = query(
      collection(db, 'payment_links'),
      where('linkId', '==', linkId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.empty;
  } catch (error) {
    console.error('Error checking link ID availability:', error);
    return false;
  }
};

/**
 * Get payment link by ID
 */
export const getPaymentLink = async (linkId: string): Promise<PaymentLink | null> => {
  try {
    const q = query(
      collection(db, 'payment_links'),
      where('linkId', '==', linkId)
    );

    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      return null;
    }

    const doc = querySnapshot.docs[0];
    return {
      id: doc.id,
      ...doc.data()
    } as PaymentLink;
  } catch (error) {
    console.error('Error getting payment link:', error);
    return null;
  }
};

/**
 * Get business payment links
 */
export const getBusinessPaymentLinks = async (businessId: string): Promise<PaymentLink[]> => {
  try {
    const q = query(
      collection(db, 'payment_links'),
      where('businessId', '==', businessId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as PaymentLink[];
  } catch (error) {
    console.error('Error getting business payment links:', error);
    return [];
  }
};

/**
 * Update payment link
 */
export const updatePaymentLink = async (
  linkId: string,
  updates: Partial<PaymentLink>
): Promise<void> => {
  try {
    const link = await getPaymentLink(linkId);
    if (!link) {
      throw new Error('Payment link not found');
    }

    await updateDoc(doc(db, 'payment_links', link.id), {
      ...updates,
      updatedAt: new Date()
    });

    console.log(`✅ Payment link ${linkId} updated`);
  } catch (error) {
    console.error('Failed to update payment link:', error);
    throw error;
  }
};

/**
 * Record payment via link
 */
export const recordLinkPayment = async (
  linkId: string,
  amount: number
): Promise<void> => {
  try {
    const link = await getPaymentLink(linkId);
    if (!link) {
      throw new Error('Payment link not found');
    }

    await updateDoc(doc(db, 'payment_links', link.id), {
      totalCollected: increment(amount),
      paymentCount: increment(1),
      updatedAt: new Date()
    });

    console.log(`✅ Payment recorded for link ${linkId}: KES ${amount}`);
  } catch (error) {
    console.error('Failed to record link payment:', error);
    throw error;
  }
};

/**
 * Disable payment link
 */
export const disablePaymentLink = async (linkId: string): Promise<void> => {
  try {
    await updatePaymentLink(linkId, {
      status: 'disabled'
    });
  } catch (error) {
    console.error('Failed to disable payment link:', error);
    throw error;
  }
};

/**
 * Check if payment link is valid
 */
export const validatePaymentLink = (link: PaymentLink): {
  valid: boolean;
  reason?: string;
} => {
  // Check if link is active
  if (link.status !== 'active') {
    return { valid: false, reason: 'Link is not active' };
  }

  // Check if link has expired
  if (link.expiresAt && new Date() > new Date(link.expiresAt)) {
    return { valid: false, reason: 'Link has expired' };
  }

  // Check amount constraints if custom amounts not allowed
  if (!link.allowCustomAmount && !link.amount) {
    return { valid: false, reason: 'Link has no amount set' };
  }

  return { valid: true };
};

/**
 * Generate payment link URL
 */
export const generatePaymentLinkURL = (linkId: string): string => {
  const baseUrl = window.location.origin;
  return `${baseUrl}/pay/${linkId}`;
};

/**
 * Get payment link stats
 */
export const getPaymentLinkStats = async (businessId: string): Promise<{
  totalLinks: number;
  activeLinks: number;
  totalCollected: number;
  totalPayments: number;
}> => {
  try {
    const links = await getBusinessPaymentLinks(businessId);

    const totalLinks = links.length;
    const activeLinks = links.filter(l => l.status === 'active').length;
    const totalCollected = links.reduce((sum, l) => sum + (l.totalCollected || 0), 0);
    const totalPayments = links.reduce((sum, l) => sum + (l.paymentCount || 0), 0);

    return {
      totalLinks,
      activeLinks,
      totalCollected,
      totalPayments
    };
  } catch (error) {
    console.error('Error getting payment link stats:', error);
    return {
      totalLinks: 0,
      activeLinks: 0,
      totalCollected: 0,
      totalPayments: 0
    };
  }
};

/**
 * Generate shareable payment link HTML
 */
export const generatePaymentLinkShareHTML = (link: PaymentLink, businessName: string): string => {
  const linkUrl = generatePaymentLinkURL(link.linkId);

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${link.title} - ${businessName}</title>
      <style>
        body {
          font-family: 'Arial', sans-serif;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
          background: #f5f5f5;
        }
        .container {
          background: white;
          border-radius: 16px;
          padding: 40px;
          text-align: center;
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }
        .logo {
          width: 80px;
          height: 80px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 20px;
          font-size: 40px;
        }
        h1 {
          color: #333;
          margin-bottom: 10px;
        }
        .business-name {
          color: #666;
          margin-bottom: 20px;
        }
        .description {
          color: #777;
          margin-bottom: 30px;
          line-height: 1.6;
        }
        .amount {
          font-size: 48px;
          font-weight: bold;
          color: #4CAF50;
          margin: 30px 0;
        }
        .pay-button {
          display: inline-block;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 16px 48px;
          border-radius: 8px;
          text-decoration: none;
          font-size: 18px;
          font-weight: bold;
          transition: transform 0.2s;
        }
        .pay-button:hover {
          transform: scale(1.05);
        }
        .footer {
          margin-top: 40px;
          color: #999;
          font-size: 12px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="logo">💸</div>
        <h1>${link.title}</h1>
        <div class="business-name">${businessName}</div>
        ${link.description ? `<div class="description">${link.description}</div>` : ''}
        ${link.amount && !link.allowCustomAmount ? `<div class="amount">KES ${link.amount.toLocaleString()}</div>` : ''}
        ${link.allowCustomAmount ? '<div class="description">Enter your amount at checkout</div>' : ''}
        <a href="${linkUrl}" class="pay-button">Pay Now</a>
        <div class="footer">
          <p>Powered by PhantomPay</p>
          <p>Secure payment processing</p>
        </div>
      </div>
    </body>
    </html>
  `;
};
