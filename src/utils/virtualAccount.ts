/**
 * Virtual Account Number (VAN) Generator
 * Generates unique 10-digit account numbers for PhantomPay users and businesses
 * Format: PP + 8 digits with checksum
 */

/**
 * Generate a unique Virtual Account Number for a user/business
 * @param userId - Firebase UID
 * @param accountType - 'personal' or 'business'
 * @returns 10-digit VAN string (e.g., PP12345678)
 */
export const generateVirtualAccountNumber = (userId: string, accountType: 'personal' | 'business'): string => {
  // Use first 6 chars of userId hash for uniqueness
  const userHash = hashUserId(userId);
  
  // Account type prefix: 1 for personal, 2 for business
  const typePrefix = accountType === 'personal' ? '1' : '2';
  
  // Generate 7 digits from hash
  const baseDigits = userHash.substring(0, 7);
  
  // Calculate checksum digit (Luhn algorithm)
  const checksum = calculateChecksum(typePrefix + baseDigits);
  
  // Format: PP + type + 7 digits + checksum = 10 chars total
  return `PP${typePrefix}${baseDigits}${checksum}`;
};

/**
 * Validate a Virtual Account Number
 * @param van - Virtual Account Number to validate
 * @returns boolean indicating if VAN is valid
 */
export const validateVAN = (van: string): boolean => {
  if (!van || van.length !== 10) return false;
  if (!van.startsWith('PP')) return false;
  
  const digits = van.substring(2);
  const providedChecksum = digits.charAt(7);
  const calculatedChecksum = calculateChecksum(digits.substring(0, 7));
  
  return providedChecksum === calculatedChecksum;
};

/**
 * Hash userId to generate consistent numeric string
 */
const hashUserId = (userId: string): string => {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    const char = userId.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  
  // Convert to positive number and pad to ensure we have enough digits
  const positiveHash = Math.abs(hash).toString();
  const timestamp = Date.now().toString().slice(-4); // Last 4 digits of timestamp for extra uniqueness
  
  return (positiveHash + timestamp).padStart(8, '0').substring(0, 8);
};

/**
 * Calculate checksum using modified Luhn algorithm
 */
const calculateChecksum = (digits: string): string => {
  let sum = 0;
  let parity = digits.length % 2;
  
  for (let i = 0; i < digits.length; i++) {
    let digit = parseInt(digits.charAt(i));
    
    if (i % 2 === parity) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    
    sum += digit;
  }
  
  const checksum = (10 - (sum % 10)) % 10;
  return checksum.toString();
};

/**
 * Extract account type from VAN
 */
export const getAccountTypeFromVAN = (van: string): 'personal' | 'business' | null => {
  if (!validateVAN(van)) return null;
  
  const typeDigit = van.charAt(2);
  return typeDigit === '1' ? 'personal' : typeDigit === '2' ? 'business' : null;
};

/**
 * Format VAN for display (adds spacing for readability)
 * @param van - Virtual Account Number
 * @returns Formatted VAN (e.g., PP 1234 5678)
 */
export const formatVAN = (van: string): string => {
  if (!van || van.length !== 10) return van;
  return `${van.substring(0, 2)} ${van.substring(2, 6)} ${van.substring(6)}`;
};

/**
 * Generate Phantom ID (PID) for user identification
 * Format: PID-XXXXX (5 alphanumeric characters)
 */
export const generatePhantomID = (userId: string): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excluding similar-looking chars
  let hash = 0;
  
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash) + userId.charCodeAt(i);
    hash = hash & hash;
  }
  
  let pid = 'PID-';
  const positiveHash = Math.abs(hash);
  
  for (let i = 0; i < 5; i++) {
    const index = (positiveHash >> (i * 5)) % chars.length;
    pid += chars.charAt(index);
  }
  
  return pid;
};
