/**
 * Mchat Steganographic Protocol - Email Target & Domain Validation Utility
 * Enforces strict environment constraints: only verified @gmail.com accounts are permitted
 * to register, authenticate, or be targeted across the security partition.
 */

export const GMAIL_ERROR_MESSAGE = 
  "Authentication failure: Only valid Gmail accounts are permitted within this security partition.";

export const GMAIL_DOMAIN = "@gmail.com";

/**
 * Validates that an email address strictly ends with '@gmail.com' and contains a valid local prefix.
 */
export function isValidGmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  
  if (!clean.endsWith(GMAIL_DOMAIN)) {
    return false;
  }

  const localPart = clean.slice(0, clean.length - GMAIL_DOMAIN.length);
  // Must have at least 1 character local prefix and cannot contain further @ characters
  if (!localPart || localPart.length === 0 || localPart.includes('@')) {
    return false;
  }

  // Must match standard email local part characters
  const validLocalRegex = /^[a-z0-9._%+-]+$/;
  return validLocalRegex.test(localPart);
}

/**
 * Asserts that the provided target identifier is a valid Gmail address.
 * Throws or returns error message if invalid.
 */
export function assertValidGmail(email?: string | null): void {
  if (!isValidGmail(email)) {
    throw new Error(GMAIL_ERROR_MESSAGE);
  }
}
