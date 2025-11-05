/**
 * QR Code Generator for Business Payments
 * Generates QR codes for businesses to receive payments
 */

import QRCode from 'qrcode';

export interface QRCodeOptions {
  businessId: string;
  businessName: string;
  amount?: number; // Optional for dynamic QR
  description?: string;
  customBranding?: boolean;
  brandColor?: string;
  logoUrl?: string;
}

export interface QRCodeData {
  type: 'phantompay_business';
  businessId: string;
  businessName: string;
  amount?: number;
  description?: string;
  timestamp: number;
  version: '1.0';
}

/**
 * Generate QR code data string
 */
export const generateQRCodeData = (options: QRCodeOptions): string => {
  const qrData: QRCodeData = {
    type: 'phantompay_business',
    businessId: options.businessId,
    businessName: options.businessName,
    amount: options.amount,
    description: options.description,
    timestamp: Date.now(),
    version: '1.0'
  };

  // Encode as JSON string
  return JSON.stringify(qrData);
};

/**
 * Generate QR code image as Data URL
 */
export const generateQRCodeImage = async (
  options: QRCodeOptions
): Promise<string> => {
  try {
    const qrData = generateQRCodeData(options);

    const qrOptions: QRCode.QRCodeToDataURLOptions = {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.95,
      margin: 2,
      width: 400,
      color: {
        dark: options.brandColor || '#000000',
        light: '#FFFFFF'
      }
    };

    const qrCodeDataUrl = await QRCode.toDataURL(qrData, qrOptions);
    return qrCodeDataUrl;
  } catch (error) {
    console.error('Error generating QR code:', error);
    throw error;
  }
};

/**
 * Generate QR code as SVG string
 */
export const generateQRCodeSVG = async (
  options: QRCodeOptions
): Promise<string> => {
  try {
    const qrData = generateQRCodeData(options);

    const qrOptions: QRCode.QRCodeToStringOptions = {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 400,
      color: {
        dark: options.brandColor || '#000000',
        light: '#FFFFFF'
      }
    };

    const qrCodeSVG = await QRCode.toString(qrData, qrOptions);
    return qrCodeSVG;
  } catch (error) {
    console.error('Error generating QR code SVG:', error);
    throw error;
  }
};

/**
 * Parse QR code data
 */
export const parseQRCodeData = (qrString: string): QRCodeData | null => {
  try {
    const data = JSON.parse(qrString) as QRCodeData;
    
    // Validate structure
    if (
      data.type !== 'phantompay_business' ||
      !data.businessId ||
      !data.businessName
    ) {
      return null;
    }

    return data;
  } catch (error) {
    console.error('Error parsing QR code data:', error);
    return null;
  }
};

/**
 * Validate QR code data
 */
export const validateQRCodeData = (data: QRCodeData): boolean => {
  // Check required fields
  if (!data.businessId || !data.businessName) {
    return false;
  }

  // Check businessId format (PH followed by 6 digits)
  if (!/^PH\d{6}$/.test(data.businessId)) {
    return false;
  }

  // Check amount if present
  if (data.amount !== undefined && data.amount <= 0) {
    return false;
  }

  // Check timestamp (not too old - max 30 days for static QR)
  const maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds
  if (Date.now() - data.timestamp > maxAge) {
    return false;
  }

  return true;
};

/**
 * Generate printable QR code with business info
 */
export const generatePrintableQRCode = async (
  options: QRCodeOptions
): Promise<string> => {
  try {
    const qrCodeImage = await generateQRCodeImage(options);

    // Create HTML template for printing
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>PhantomPay QR Code - ${options.businessName}</title>
        <style>
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            margin: 0;
            background: #f5f5f5;
          }
          .qr-container {
            background: white;
            padding: 40px;
            border-radius: 16px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            text-align: center;
            max-width: 500px;
          }
          .business-name {
            font-size: 28px;
            font-weight: bold;
            color: #333;
            margin-bottom: 10px;
          }
          .business-id {
            font-size: 18px;
            color: #666;
            margin-bottom: 20px;
          }
          .qr-code {
            margin: 20px 0;
          }
          .qr-code img {
            max-width: 100%;
            height: auto;
          }
          .amount {
            font-size: 32px;
            font-weight: bold;
            color: #4CAF50;
            margin: 20px 0;
          }
          .description {
            font-size: 16px;
            color: #777;
            margin-bottom: 20px;
          }
          .instructions {
            font-size: 14px;
            color: #999;
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
          }
          .logo {
            width: 60px;
            height: 60px;
            margin: 0 auto 20px;
          }
          @media print {
            body {
              background: white;
            }
            .qr-container {
              box-shadow: none;
            }
          }
        </style>
      </head>
      <body>
        <div class="qr-container">
          ${options.logoUrl ? `<div class="logo"><img src="${options.logoUrl}" alt="Logo" /></div>` : ''}
          <div class="business-name">${options.businessName}</div>
          <div class="business-id">Business ID: ${options.businessId}</div>
          <div class="qr-code">
            <img src="${qrCodeImage}" alt="QR Code" />
          </div>
          ${options.amount ? `<div class="amount">KES ${options.amount.toLocaleString()}</div>` : ''}
          ${options.description ? `<div class="description">${options.description}</div>` : ''}
          <div class="instructions">
            <p><strong>How to pay:</strong></p>
            <p>1. Open PhantomPay app</p>
            <p>2. Tap "Scan QR Code"</p>
            <p>3. Scan this code to pay</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return html;
  } catch (error) {
    console.error('Error generating printable QR code:', error);
    throw error;
  }
};

/**
 * Download QR code as image file
 */
export const downloadQRCode = async (
  options: QRCodeOptions,
  filename?: string
): Promise<void> => {
  try {
    const qrCodeDataUrl = await generateQRCodeImage(options);
    
    // Create download link
    const link = document.createElement('a');
    link.href = qrCodeDataUrl;
    link.download = filename || `phantompay-qr-${options.businessId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error('Error downloading QR code:', error);
    throw error;
  }
};

/**
 * Generate QR code for business card
 */
export const generateBusinessCardQR = async (
  businessId: string,
  businessName: string,
  contactInfo: {
    phone?: string;
    email?: string;
    website?: string;
  }
): Promise<string> => {
  try {
    const qrData = {
      type: 'phantompay_business_card',
      businessId,
      businessName,
      ...contactInfo,
      timestamp: Date.now()
    };

    return await QRCode.toDataURL(JSON.stringify(qrData), {
      errorCorrectionLevel: 'H',
      width: 300
    });
  } catch (error) {
    console.error('Error generating business card QR:', error);
    throw error;
  }
};
