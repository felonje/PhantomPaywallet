/**
 * Device fingerprinting and identification utilities
 */

import { UAParser } from 'ua-parser-js';

let cachedDeviceId: string | null = null;

export interface DeviceInfo {
  deviceId: string;
  userAgent: string;
  platform: string;
  browser: string;
  screenResolution: string;
  timezone: string;
  language: string;
  webGLFingerprint: string;
  canvasFingerprint: string;
}

/**
 * Generate or retrieve device ID
 */
export function getDeviceId(): string {
  if (cachedDeviceId) {
    return cachedDeviceId;
  }
  
  // Try to get from localStorage first
  const storedId = localStorage.getItem('phantomDeviceId');
  if (storedId) {
    cachedDeviceId = storedId;
    return storedId;
  }
  
  // Generate new device ID
  const newId = crypto.randomUUID();
  localStorage.setItem('phantomDeviceId', newId);
  cachedDeviceId = newId;
  
  return newId;
}

/**
 * Get comprehensive device fingerprint
 */
export async function getDeviceFingerprint(): Promise<DeviceInfo> {
  const parser = new UAParser();
  const result = parser.getResult();
  
  return {
    deviceId: getDeviceId(),
    userAgent: navigator.userAgent,
    platform: result.os.name || navigator.platform,
    browser: result.browser.name || 'unknown',
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    language: navigator.language,
    webGLFingerprint: await getWebGLFingerprint(),
    canvasFingerprint: await getCanvasFingerprint()
  };
}

/**
 * Generate WebGL fingerprint
 */
async function getWebGLFingerprint(): Promise<string> {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    
    if (!gl) {
      return 'webgl-not-supported';
    }
    
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) {
      return 'debug-info-not-available';
    }
    
    const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    
    return btoa(`${vendor}-${renderer}`);
  } catch (error) {
    console.error('Error generating WebGL fingerprint:', error);
    return 'webgl-error';
  }
}

/**
 * Generate canvas fingerprint
 */
async function getCanvasFingerprint(): Promise<string> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return 'canvas-not-supported';
    }
    
    // Draw various shapes and text
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f60';
    ctx.fillRect(125,1,62,20);
    ctx.fillStyle = '#069';
    ctx.fillText('PhantomPay', 2, 15);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('2025', 4, 17);
    
    return canvas.toDataURL();
  } catch (error) {
    console.error('Error generating canvas fingerprint:', error);
    return 'canvas-error';
  }
}