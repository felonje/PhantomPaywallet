/**
 * Cryptographic utilities for transaction signing and verification
 */

const ALGORITHM = 'HMAC-SHA256';
const ENCODING = 'base64';

/**
 * Sign a message using HMAC
 */
export async function signMessage(message: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const keyMaterial = await getSigningKey();
    
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(keyMaterial),
      { name: ALGORITHM },
      false,
      ['sign']
    );
    
    const signature = await crypto.subtle.sign(
      ALGORITHM,
      key,
      encoder.encode(message)
    );
    
    return btoa(String.fromCharCode(...new Uint8Array(signature)));
  } catch (error) {
    console.error('Error signing message:', error);
    throw new Error('Failed to sign message');
  }
}

/**
 * Verify a message signature
 */
export async function verifySignature(
  message: string,
  signature: string
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const keyMaterial = await getSigningKey();
    
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(keyMaterial),
      { name: ALGORITHM },
      false,
      ['verify']
    );
    
    const signatureBuffer = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
    
    return await crypto.subtle.verify(
      ALGORITHM,
      key,
      signatureBuffer,
      encoder.encode(message)
    );
  } catch (error) {
    console.error('Error verifying signature:', error);
    return false;
  }
}

/**
 * Get signing key from secure storage
 */
async function getSigningKey(): Promise<string> {
  // In production, this should be fetched from secure storage
  // For now, using a constant key (MUST be changed in production!)
  return process.env.VITE_SIGNING_KEY || 'your-secure-signing-key';
}