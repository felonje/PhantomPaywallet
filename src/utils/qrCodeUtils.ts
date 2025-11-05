/**
 * QR Code Utilities for PhantomPay Business Accounts
 */

import { BusinessQRCode } from '../types/business';

/**
 * Generate QR data string for payment
 */
export const generateQRData = (businessId: string, amount?: number, description?: string): string => {
  const data = {
    type: 'phantompay_payment',
    businessId,
    amount: amount || null,
    description: description || null,
    timestamp: Date.now(),
  };
  return JSON.stringify(data);
};

/**
 * Parse QR code data
 */
export const parseQRData = (qrData: string): {
  businessId: string;
  amount?: number;
  description?: string;
} | null => {
  try {
    const data = JSON.parse(qrData);
    if (data.type === 'phantompay_payment' && data.businessId) {
      return {
        businessId: data.businessId,
        amount: data.amount,
        description: data.description,
      };
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Get QR code download URL (for QR code image generation)
 */
export const getQRCodeDownloadUrl = (qrData: string, size: number = 300): string => {
  // Using a QR code API service
  const encodedData = encodeURIComponent(qrData);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodedData}`;
};

/**
 * Get QR code statistics
 */
export const getQRCodeStats = (qrCodes: BusinessQRCode[]) => {
  const active = qrCodes.filter(qr => qr.status === 'active').length;
  const totalScans = qrCodes.reduce((sum, qr) => sum + qr.scanCount, 0);
  const totalCollected = qrCodes.reduce((sum, qr) => sum + qr.totalCollected, 0);
  
  return {
    active,
    inactive: qrCodes.length - active,
    total: qrCodes.length,
    totalScans,
    totalCollected,
    avgPerScan: totalScans > 0 ? totalCollected / totalScans : 0,
  };
};

export default {
  generateQRData,
  parseQRData,
  getQRCodeDownloadUrl,
  getQRCodeStats,
};
