/**
 * Business Account Routes
 * All routes for business account features
 */

import React from 'react';
import { Route } from 'react-router-dom';
import BusinessDashboard from '../pages/BusinessDashboard';
import P2BPayment from '../components/P2BPayment';

// Lazy load business components
const BusinessInvoices = React.lazy(() => import('../pages/BusinessInvoices'));
const BusinessTeam = React.lazy(() => import('../pages/BusinessTeam'));
const BusinessSettings = React.lazy(() => import('../pages/BusinessSettings'));
const BusinessQRCodes = React.lazy(() => import('../pages/BusinessQRCodes'));
const BusinessPayroll = React.lazy(() => import('../pages/BusinessPayroll'));
const BusinessAnalytics = React.lazy(() => import('../pages/BusinessAnalytics'));

/**
 * Business routes for business accounts
 */
export const businessRoutes = (
  <>
    <Route path="/business" element={<BusinessDashboard />} />
    <Route path="/business/dashboard" element={<BusinessDashboard />} />
    <Route path="/business/invoices" element={<BusinessInvoices />} />
    <Route path="/business/team" element={<BusinessTeam />} />
    <Route path="/business/qr-codes" element={<BusinessQRCodes />} />
    <Route path="/business/payroll" element={<BusinessPayroll />} />
    <Route path="/business/analytics" element={<BusinessAnalytics />} />
    <Route path="/business/settings" element={<BusinessSettings />} />
    <Route path="/pay-business" element={<P2BPayment />} />
  </>
);

/**
 * Check if route is business-only
 */
export const isBusinessRoute = (pathname: string): boolean => {
  return pathname.startsWith('/business');
};

/**
 * Get default dashboard based on account type
 */
export const getDefaultDashboard = (accountType: 'personal' | 'business'): string => {
  return accountType === 'business' ? '/business/dashboard' : '/dashboard';
};
