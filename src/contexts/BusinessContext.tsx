import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  BusinessProfile,
  BusinessTransaction,
  BusinessInvoice,
  PaymentLink,
  TeamMember,
  PayrollBatch,
  BusinessDashboardData,
  BusinessTier,
  BusinessAnalytics,
  ChartDataPoint,
  BusinessQRCode,
  B2BTransfer,
} from '../types/business';
import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  query, 
  where, 
  orderBy, 
  limit,
  getDocs,
  addDoc,
  Timestamp,
  onSnapshot
} from 'firebase/firestore';
import toast from 'react-hot-toast';
import { 
  generateBusinessId, 
  generateVirtualAccountNumber,
  getTierConfig,
  calculateGrowth,
  calculateAverageTransactionValue,
} from '../utils/businessUtils';

interface BusinessContextType {
  // Business Profile
  businessProfile: BusinessProfile | null;
  businessTier: BusinessTier;
  loading: boolean;
  
  // Business Operations
  createBusinessProfile: (profile: Partial<BusinessProfile>) => Promise<void>;
  updateBusinessProfile: (updates: Partial<BusinessProfile>) => Promise<void>;
  upgradeTier: (newTier: BusinessTier) => Promise<void>;
  
  // Transactions
  businessTransactions: BusinessTransaction[];
  getBusinessTransactions: (limit?: number) => Promise<BusinessTransaction[]>;
  
  // Dashboard Data
  dashboardData: BusinessDashboardData | null;
  refreshDashboard: () => Promise<void>;
  
  // Invoices
  invoices: BusinessInvoice[];
  createInvoice: (invoice: Partial<BusinessInvoice>) => Promise<string>;
  updateInvoice: (invoiceId: string, updates: Partial<BusinessInvoice>) => Promise<void>;
  getInvoices: () => Promise<BusinessInvoice[]>;
  
  // Payment Links
  paymentLinks: PaymentLink[];
  createPaymentLink: (link: Partial<PaymentLink>) => Promise<string>;
  getPaymentLinks: () => Promise<PaymentLink[]>;
  
  // QR Codes
  qrCodes: BusinessQRCode[];
  createQRCode: (qr: Partial<BusinessQRCode>) => Promise<string>;
  getQRCodes: () => Promise<BusinessQRCode[]>;
  
  // Team Management
  teamMembers: TeamMember[];
  getTeamMembers: () => Promise<TeamMember[]>;
  inviteTeamMember: (email: string, role: TeamMember['role']) => Promise<void>;
  updateTeamMember: (memberId: string, updates: Partial<TeamMember>) => Promise<void>;
  removeTeamMember: (memberId: string) => Promise<void>;
  
  // B2B Transfers
  sendB2BTransfer: (transfer: Partial<B2BTransfer>) => Promise<string>;
  
  // Analytics
  analytics: BusinessAnalytics | null;
  getAnalytics: (period: 'daily' | 'weekly' | 'monthly' | 'yearly') => Promise<BusinessAnalytics>;
}

const BusinessContext = createContext<BusinessContextType | undefined>(undefined);

export const useBusinessContext = () => {
  const context = useContext(BusinessContext);
  if (!context) {
    throw new Error('useBusinessContext must be used within BusinessProvider');
  }
  return context;
};

export const BusinessProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [businessTier, setBusinessTier] = useState<BusinessTier>('basic');
  const [loading, setLoading] = useState(true);
  const [businessTransactions, setBusinessTransactions] = useState<BusinessTransaction[]>([]);
  const [dashboardData, setDashboardData] = useState<BusinessDashboardData | null>(null);
  const [invoices, setInvoices] = useState<BusinessInvoice[]>([]);
  const [paymentLinks, setPaymentLinks] = useState<PaymentLink[]>([]);
  const [qrCodes, setQRCodes] = useState<BusinessQRCode[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [analytics, setAnalytics] = useState<BusinessAnalytics | null>(null);

  // Load business profile when user changes
  useEffect(() => {
    if (user?.uid && user.accountType === 'business') {
      loadBusinessProfile();
    } else {
      setBusinessProfile(null);
      setLoading(false);
    }
  }, [user]);

  // Real-time listener for business transactions
  useEffect(() => {
    if (businessProfile?.businessId) {
      const transactionsRef = collection(db, 'businessTransactions');
      const q = query(
        transactionsRef,
        where('businessId', '==', businessProfile.businessId),
        orderBy('timestamp', 'desc'),
        limit(50)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const transactions = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          timestamp: doc.data().timestamp?.toDate() || new Date(),
        })) as BusinessTransaction[];
        
        setBusinessTransactions(transactions);
      });

      return () => unsubscribe();
    }
  }, [businessProfile?.businessId]);

  const loadBusinessProfile = async () => {
    if (!user?.uid) return;
    
    setLoading(true);
    try {
      const profileDoc = await getDoc(doc(db, 'businessProfiles', user.uid));
      
      if (profileDoc.exists()) {
        const data = profileDoc.data();
        setBusinessProfile({
          ...data,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
        } as BusinessProfile);
        
        // Load tier from user document
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setBusinessTier(userDoc.data().businessTier || 'basic');
        }
      }
    } catch (error) {
      console.error('Error loading business profile:', error);
      toast.error('Failed to load business profile');
    } finally {
      setLoading(false);
    }
  };

  const createBusinessProfile = async (profile: Partial<BusinessProfile>) => {
    if (!user?.uid) throw new Error('User not authenticated');

    try {
      const businessId = generateBusinessId();
      const virtualAccountNumber = generateVirtualAccountNumber();
      
      const newProfile: BusinessProfile = {
        businessId,
        businessName: profile.businessName || '',
        businessEmail: profile.businessEmail || user.email || '',
        businessPhone: profile.businessPhone || '',
        businessCategory: profile.businessCategory || 'other',
        registrationNumber: profile.registrationNumber,
        taxIdNumber: profile.taxIdNumber,
        businessAddress: profile.businessAddress,
        businessLogo: profile.businessLogo,
        description: profile.description,
        website: profile.website,
        verified: false,
        kycStatus: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Save business profile
      await setDoc(doc(db, 'businessProfiles', user.uid), {
        ...newProfile,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      // Update user document with business info
      await updateDoc(doc(db, 'users', user.uid), {
        accountType: 'business',
        businessId,
        virtualAccountNumber,
        businessTier: 'basic',
      });

      setBusinessProfile(newProfile);
      setBusinessTier('basic');
      
      toast.success('Business profile created successfully!');
    } catch (error) {
      console.error('Error creating business profile:', error);
      toast.error('Failed to create business profile');
      throw error;
    }
  };

  const updateBusinessProfile = async (updates: Partial<BusinessProfile>) => {
    if (!user?.uid || !businessProfile) throw new Error('No business profile');

    try {
      await updateDoc(doc(db, 'businessProfiles', user.uid), {
        ...updates,
        updatedAt: Timestamp.now(),
      });

      setBusinessProfile({
        ...businessProfile,
        ...updates,
        updatedAt: new Date(),
      });

      toast.success('Business profile updated');
    } catch (error) {
      console.error('Error updating business profile:', error);
      toast.error('Failed to update profile');
      throw error;
    }
  };

  const upgradeTier = async (newTier: BusinessTier) => {
    if (!user?.uid) throw new Error('User not authenticated');

    try {
      const tierConfig = getTierConfig(newTier);
      const expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + 1);

      // In production, process payment here
      
      await updateDoc(doc(db, 'users', user.uid), {
        businessTier: newTier,
        tierExpiry: Timestamp.fromDate(expiryDate),
        autoRenew: true,
      });

      // Record transaction
      await addDoc(collection(db, 'businessTransactions'), {
        businessId: businessProfile?.businessId,
        type: 'tier_subscription',
        amount: tierConfig.monthlyFee,
        fee: 0,
        netAmount: tierConfig.monthlyFee,
        description: `Upgraded to ${newTier.toUpperCase()} tier`,
        timestamp: Timestamp.now(),
        status: 'completed',
        metadata: { tier: newTier },
      });

      setBusinessTier(newTier);
      toast.success(`Upgraded to ${newTier.toUpperCase()} tier!`);
    } catch (error) {
      console.error('Error upgrading tier:', error);
      toast.error('Failed to upgrade tier');
      throw error;
    }
  };

  const getBusinessTransactions = async (transactionLimit = 50): Promise<BusinessTransaction[]> => {
    if (!businessProfile?.businessId) return [];

    try {
      const q = query(
        collection(db, 'businessTransactions'),
        where('businessId', '==', businessProfile.businessId),
        orderBy('timestamp', 'desc'),
        limit(transactionLimit)
      );

      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().timestamp?.toDate() || new Date(),
      })) as BusinessTransaction[];
    } catch (error) {
      console.error('Error getting transactions:', error);
      return [];
    }
  };

  const refreshDashboard = async () => {
    if (!businessProfile?.businessId || !user?.uid) return;

    try {
      // Get recent transactions
      const recentTransactions = await getBusinessTransactions(10);
      
      // Calculate metrics
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const todayRevenue = recentTransactions
        .filter(t => new Date(t.timestamp) >= todayStart && t.type.includes('received'))
        .reduce((sum, t) => sum + t.amount, 0);

      const weekRevenue = recentTransactions
        .filter(t => new Date(t.timestamp) >= weekStart && t.type.includes('received'))
        .reduce((sum, t) => sum + t.amount, 0);

      const monthRevenue = recentTransactions
        .filter(t => new Date(t.timestamp) >= monthStart && t.type.includes('received'))
        .reduce((sum, t) => sum + t.amount, 0);

      // Get pending invoices
      const pendingInvoicesQuery = query(
        collection(db, 'businessInvoices'),
        where('businessId', '==', businessProfile.businessId),
        where('status', 'in', ['sent', 'overdue'])
      );
      const pendingSnapshot = await getDocs(pendingInvoicesQuery);
      const pendingInvoicesValue = pendingSnapshot.docs.reduce((sum, doc) => sum + (doc.data().total || 0), 0);

      // Generate real chart data from transactions
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date(now.getTime() - (6 - i) * 24 * 60 * 60 * 1000);
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        
        const dayRevenue = recentTransactions
          .filter(t => {
            const txDate = new Date(t.timestamp);
            return txDate >= dayStart && txDate < dayEnd && t.type.includes('received');
          })
          .reduce((sum, t) => sum + t.amount, 0);
          
        const dayExpenses = recentTransactions
          .filter(t => {
            const txDate = new Date(t.timestamp);
            return txDate >= dayStart && txDate < dayEnd && t.type.includes('sent');
          })
          .reduce((sum, t) => sum + t.amount, 0);
        
        return {
          date: dayStart,
          label: dayStart.toLocaleDateString('en-US', { weekday: 'short' }),
          revenue: dayRevenue,
          expenses: dayExpenses,
        };
      });
      
      const revenueChart: ChartDataPoint[] = last7Days.map(d => ({
        label: d.label,
        value: d.revenue,
      }));

      const expensesChart: ChartDataPoint[] = last7Days.map(d => ({
        label: d.label,
        value: d.expenses,
      }));

      const dashboard: BusinessDashboardData = {
        balance: user.walletBalance || 0,
        todayRevenue,
        weekRevenue,
        monthRevenue,
        pendingInvoices: pendingSnapshot.size,
        pendingInvoicesValue,
        recentTransactions: recentTransactions.slice(0, 5),
        topCustomers: [], // Will be populated from analytics
        revenueChart,
        expensesChart,
      };

      setDashboardData(dashboard);
    } catch (error) {
      console.error('Error refreshing dashboard:', error);
    }
  };

  const createInvoice = async (invoice: Partial<BusinessInvoice>): Promise<string> => {
    if (!businessProfile?.businessId) throw new Error('No business profile');

    try {
      const newInvoice = {
        ...invoice,
        businessId: businessProfile.businessId,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      const docRef = await addDoc(collection(db, 'businessInvoices'), newInvoice);
      toast.success('Invoice created successfully');
      return docRef.id;
    } catch (error) {
      console.error('Error creating invoice:', error);
      toast.error('Failed to create invoice');
      throw error;
    }
  };

  const updateInvoice = async (invoiceId: string, updates: Partial<BusinessInvoice>) => {
    try {
      await updateDoc(doc(db, 'businessInvoices', invoiceId), {
        ...updates,
        updatedAt: Timestamp.now(),
      });
      toast.success('Invoice updated');
    } catch (error) {
      console.error('Error updating invoice:', error);
      toast.error('Failed to update invoice');
      throw error;
    }
  };

  const getInvoices = async (): Promise<BusinessInvoice[]> => {
    if (!businessProfile?.businessId) return [];

    try {
      const q = query(
        collection(db, 'businessInvoices'),
        where('businessId', '==', businessProfile.businessId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const invoiceList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        dueDate: doc.data().dueDate?.toDate() || new Date(),
        paidDate: doc.data().paidDate?.toDate(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate() || new Date(),
      })) as BusinessInvoice[];

      setInvoices(invoiceList);
      return invoiceList;
    } catch (error) {
      console.error('Error getting invoices:', error);
      return [];
    }
  };

  const createPaymentLink = async (link: Partial<PaymentLink>): Promise<string> => {
    if (!businessProfile?.businessId) throw new Error('No business profile');

    try {
      const newLink = {
        ...link,
        businessId: businessProfile.businessId,
        totalCollected: 0,
        paymentCount: 0,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      const docRef = await addDoc(collection(db, 'paymentLinks'), newLink);
      toast.success('Payment link created');
      return docRef.id;
    } catch (error) {
      console.error('Error creating payment link:', error);
      toast.error('Failed to create payment link');
      throw error;
    }
  };

  const getPaymentLinks = async (): Promise<PaymentLink[]> => {
    if (!businessProfile?.businessId) return [];

    try {
      const q = query(
        collection(db, 'paymentLinks'),
        where('businessId', '==', businessProfile.businessId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const links = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        expiresAt: doc.data().expiresAt?.toDate(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate() || new Date(),
      })) as PaymentLink[];

      setPaymentLinks(links);
      return links;
    } catch (error) {
      console.error('Error getting payment links:', error);
      return [];
    }
  };

  const inviteTeamMember = async (email: string, role: TeamMember['role']) => {
    if (!businessProfile?.businessId) throw new Error('No business profile');

    try {
      // Create team member invitation
      const newMember: Partial<TeamMember> = {
        businessId: businessProfile.businessId,
        email,
        role,
        status: 'invited',
        permissions: {
          canViewDashboard: true,
          canManageInvoices: role !== 'viewer',
          canManagePayments: role === 'admin' || role === 'owner' || role === 'accountant',
          canManageTeam: role === 'admin' || role === 'owner',
          canManageSettings: role === 'owner',
          canViewReports: role !== 'cashier',
          canExportData: role === 'admin' || role === 'owner' || role === 'accountant',
        },
      };

      await addDoc(collection(db, 'teamMembers'), {
        ...newMember,
        invitedAt: Timestamp.now(),
      });

      // TODO: In production, send email invitation via Cloud Function
      toast.success(`Team invitation sent to ${email}`);
    } catch (error) {
      console.error('Error inviting team member:', error);
      toast.error('Failed to send invitation');
      throw error;
    }
  };

  const updateTeamMember = async (memberId: string, updates: Partial<TeamMember>) => {
    try {
      await updateDoc(doc(db, 'teamMembers', memberId), updates);
      toast.success('Team member updated');
    } catch (error) {
      console.error('Error updating team member:', error);
      toast.error('Failed to update team member');
      throw error;
    }
  };

  const removeTeamMember = async (memberId: string) => {
    try {
      await updateDoc(doc(db, 'teamMembers', memberId), {
        status: 'suspended',
      });
      toast.success('Team member removed');
    } catch (error) {
      console.error('Error removing team member:', error);
      toast.error('Failed to remove team member');
      throw error;
    }
  };

  const getTeamMembers = async (): Promise<TeamMember[]> => {
    if (!businessProfile?.businessId) return [];

    try {
      const q = query(
        collection(db, 'teamMembers'),
        where('businessId', '==', businessProfile.businessId),
        orderBy('invitedAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const members = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || doc.data().invitedAt?.toDate() || new Date(),
        invitedAt: doc.data().invitedAt?.toDate() || new Date(),
        joinedAt: doc.data().joinedAt?.toDate(),
        lastActive: doc.data().lastActive?.toDate(),
      })) as TeamMember[];

      setTeamMembers(members);
      return members;
    } catch (error) {
      console.error('Error getting team members:', error);
      return [];
    }
  };

  const getQRCodes = async (): Promise<BusinessQRCode[]> => {
    if (!businessProfile?.businessId) return [];

    try {
      const q = query(
        collection(db, 'businessQRCodes'),
        where('businessId', '==', businessProfile.businessId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const codes = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate() || new Date(),
      })) as BusinessQRCode[];

      setQRCodes(codes);
      return codes;
    } catch (error) {
      console.error('Error getting QR codes:', error);
      return [];
    }
  };

  const createQRCode = async (qr: Partial<BusinessQRCode>): Promise<string> => {
    if (!businessProfile?.businessId) throw new Error('No business profile');

    try {
      const newQR = {
        ...qr,
        businessId: businessProfile.businessId,
        scanCount: 0,
        totalCollected: 0,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      const docRef = await addDoc(collection(db, 'businessQRCodes'), newQR);
      toast.success('QR code created successfully');
      return docRef.id;
    } catch (error) {
      console.error('Error creating QR code:', error);
      toast.error('Failed to create QR code');
      throw error;
    }
  };

  const sendB2BTransfer = async (transfer: Partial<B2BTransfer>): Promise<string> => {
    if (!businessProfile?.businessId) throw new Error('No business profile');
    if (!user?.uid) throw new Error('User not authenticated');

    try {
      // Create B2B transfer transaction
      const newTransfer = {
        ...transfer,
        senderBusinessId: businessProfile.businessId,
        timestamp: Timestamp.now(),
        status: 'completed',
      };

      const docRef = await addDoc(collection(db, 'b2bTransfers'), newTransfer);

      // Record as business transaction
      await addDoc(collection(db, 'businessTransactions'), {
        businessId: businessProfile.businessId,
        type: 'b2b_transfer_sent',
        amount: transfer.amount || 0,
        fee: transfer.fee || 0,
        netAmount: (transfer.amount || 0) + (transfer.fee || 0),
        description: transfer.description || 'B2B Transfer',
        timestamp: Timestamp.now(),
        status: 'completed',
        metadata: {
          recipientBusinessId: transfer.recipientBusinessId,
          reference: transfer.reference,
        },
      });

      toast.success('Transfer sent successfully');
      return docRef.id;
    } catch (error) {
      console.error('Error sending B2B transfer:', error);
      toast.error('Failed to send transfer');
      throw error;
    }
  };

  const getAnalytics = async (period: 'daily' | 'weekly' | 'monthly' | 'yearly'): Promise<BusinessAnalytics> => {
    if (!businessProfile?.businessId) {
      throw new Error('No business profile');
    }

    try {
      // Calculate date range based on period
      const now = new Date();
      let startDate: Date;
      
      switch (period) {
        case 'daily':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          break;
        case 'weekly':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'monthly':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          break;
        case 'yearly':
          startDate = new Date(now.getFullYear(), 0, 1);
          break;
      }

      // Fetch transactions for the period
      const q = query(
        collection(db, 'businessTransactions'),
        where('businessId', '==', businessProfile.businessId),
        where('timestamp', '>=', Timestamp.fromDate(startDate)),
        orderBy('timestamp', 'desc')
      );

      const snapshot = await getDocs(q);
      const transactions = snapshot.docs.map(doc => doc.data());

      // Calculate real analytics
      const totalRevenue = transactions
        .filter(t => t.type.includes('received'))
        .reduce((sum, t) => sum + t.amount, 0);

      const totalExpenses = transactions
        .filter(t => t.type.includes('sent') || t.type.includes('expense'))
        .reduce((sum, t) => sum + t.amount, 0);

      const netProfit = totalRevenue - totalExpenses;
      const transactionVolume = transactions.length;
      const averageOrderValue = transactionVolume > 0 ? totalRevenue / transactionVolume : 0;

      // Get unique customers
      const uniqueCustomers = new Set(
        transactions
          .filter(t => t.customerId)
          .map(t => t.customerId)
      ).size;

      const realAnalytics: BusinessAnalytics = {
        businessId: businessProfile.businessId,
        period,
        totalRevenue,
        totalExpenses,
        netProfit,
        transactionVolume,
        averageOrderValue,
        customerGrowth: 0, // Would need historical data to calculate
        returningCustomers: uniqueCustomers,
        updatedAt: new Date(),
      };

      setAnalytics(realAnalytics);
      return realAnalytics;
    } catch (error) {
      console.error('Error calculating analytics:', error);
      throw error;
    }
  };

  const value: BusinessContextType = {
    businessProfile,
    businessTier,
    loading,
    createBusinessProfile,
    updateBusinessProfile,
    upgradeTier,
    businessTransactions,
    getBusinessTransactions,
    dashboardData,
    refreshDashboard,
    invoices,
    createInvoice,
    updateInvoice,
    getInvoices,
    paymentLinks,
    createPaymentLink,
    getPaymentLinks,
    qrCodes,
    createQRCode,
    getQRCodes,
    teamMembers,
    getTeamMembers,
    inviteTeamMember,
    updateTeamMember,
    removeTeamMember,
    sendB2BTransfer,
    analytics,
    getAnalytics,
  };

  return (
    <BusinessContext.Provider value={value}>
      {children}
    </BusinessContext.Provider>
  );
};
