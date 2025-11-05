import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  Timestamp,
  query,
  where,
  getDocs,
  orderBy,
  limit
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { getDeviceFingerprint } from '../utils/deviceUtils';
import { ComplianceService } from './complianceService';

export enum DisputeStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  ESCALATED = 'ESCALATED',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED'
}

export enum DisputeType {
  UNAUTHORIZED_TRANSACTION = 'UNAUTHORIZED_TRANSACTION',
  WRONG_AMOUNT = 'WRONG_AMOUNT',
  SERVICE_NOT_RECEIVED = 'SERVICE_NOT_RECEIVED',
  TECHNICAL_ERROR = 'TECHNICAL_ERROR',
  FRAUD = 'FRAUD',
  OTHER = 'OTHER'
}

export enum DisputePriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

interface DisputeEvidence {
  id: string;
  type: string;
  fileUrl?: string;
  description: string;
  uploadedAt: Timestamp;
  uploadedBy: string;
}

interface DisputeTimeline {
  timestamp: Timestamp;
  action: string;
  actor: string;
  notes?: string;
  metadata?: Record<string, any>;
}

export interface Dispute {
  id: string;
  transactionId: string;
  customerId: string;
  type: DisputeType;
  status: DisputeStatus;
  priority: DisputePriority;
  amount: number;
  description: string;
  evidence: DisputeEvidence[];
  timeline: DisputeTimeline[];
  assignedTo?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  resolvedAt?: Timestamp;
  slaDeadline: Timestamp;
  resolution?: {
    outcome: 'APPROVED' | 'REJECTED' | 'PARTIAL';
    amount?: number;
    reason: string;
    resolvedBy: string;
  };
}

export class DisputeService {
  private static readonly COLLECTION_DISPUTES = 'disputes';
  private static readonly COLLECTION_EVIDENCE = 'dispute_evidence';
  
  // SLA deadlines in hours based on priority
  private static readonly SLA_DEADLINES = {
    [DisputePriority.CRITICAL]: 4,
    [DisputePriority.HIGH]: 24,
    [DisputePriority.MEDIUM]: 48,
    [DisputePriority.LOW]: 72
  };
  
  /**
   * Create a new dispute
   */
  static async createDispute(
    data: {
      transactionId: string;
      customerId: string;
      type: DisputeType;
      amount: number;
      description: string;
      evidence?: { type: string; fileUrl?: string; description: string; }[];
    }
  ): Promise<string> {
    const deviceInfo = await getDeviceFingerprint();
    const now = Timestamp.now();
    
    // Calculate priority based on amount and type
    const priority = this.calculatePriority(data.amount, data.type);
    
    // Calculate SLA deadline
    const slaHours = this.SLA_DEADLINES[priority];
    const slaDeadline = new Date(now.toDate().getTime() + slaHours * 60 * 60 * 1000);
    
    // Create dispute record
    const disputeRef = await addDoc(collection(db, this.COLLECTION_DISPUTES), {
      ...data,
      status: DisputeStatus.OPEN,
      priority,
      evidence: [],
      timeline: [{
        timestamp: now,
        action: 'DISPUTE_CREATED',
        actor: data.customerId,
        metadata: { deviceInfo }
      }],
      createdAt: now,
      updatedAt: now,
      slaDeadline: Timestamp.fromDate(slaDeadline)
    });
    
    // Add initial evidence if provided
    if (data.evidence && data.evidence.length > 0) {
      await this.addEvidence(disputeRef.id, data.evidence);
    }
    
    // Create compliance check
    await ComplianceService.createComplianceCheck({
      type: 'DISPUTE',
      status: 'PENDING',
      data: {
        disputeId: disputeRef.id,
        transactionId: data.transactionId,
        type: data.type,
        amount: data.amount
      }
    });
    
    return disputeRef.id;
  }
  
  /**
   * Add evidence to a dispute
   */
  static async addEvidence(
    disputeId: string,
    evidence: { type: string; fileUrl?: string; description: string; }[]
  ): Promise<void> {
    const now = Timestamp.now();
    const disputeRef = doc(db, this.COLLECTION_DISPUTES, disputeId);
    
    // Create evidence records
    const evidenceRecords: DisputeEvidence[] = evidence.map((e, index) => ({
      id: `${disputeId}_${index}`,
      ...e,
      uploadedAt: now,
      uploadedBy: 'SYSTEM' // Replace with actual user ID in production
    }));
    
    // Update dispute with new evidence
    await updateDoc(disputeRef, {
      evidence: evidenceRecords,
      updatedAt: now,
      timeline: [{
        timestamp: now,
        action: 'EVIDENCE_ADDED',
        actor: 'SYSTEM',
        notes: `Added ${evidence.length} evidence items`
      }]
    });
  }
  
  /**
   * Update dispute status
   */
  static async updateStatus(
    disputeId: string,
    newStatus: DisputeStatus,
    notes?: string
  ): Promise<void> {
    const now = Timestamp.now();
    const disputeRef = doc(db, this.COLLECTION_DISPUTES, disputeId);
    
    const updates: any = {
      status: newStatus,
      updatedAt: now,
      timeline: [{
        timestamp: now,
        action: 'STATUS_UPDATED',
        actor: 'SYSTEM',
        notes
      }]
    };
    
    if (newStatus === DisputeStatus.RESOLVED) {
      updates.resolvedAt = now;
    }
    
    await updateDoc(disputeRef, updates);
  }
  
  /**
   * Resolve a dispute
   */
  static async resolveDispute(
    disputeId: string,
    resolution: {
      outcome: 'APPROVED' | 'REJECTED' | 'PARTIAL';
      amount?: number;
      reason: string;
      resolvedBy: string;
    }
  ): Promise<void> {
    const now = Timestamp.now();
    const disputeRef = doc(db, this.COLLECTION_DISPUTES, disputeId);
    
    await updateDoc(disputeRef, {
      status: DisputeStatus.RESOLVED,
      resolution,
      resolvedAt: now,
      updatedAt: now,
      timeline: [{
        timestamp: now,
        action: 'DISPUTE_RESOLVED',
        actor: resolution.resolvedBy,
        notes: resolution.reason
      }]
    });
    
    // Update compliance check
    await ComplianceService.reviewComplianceCheck(
      disputeId,
      resolution.resolvedBy,
      resolution.outcome === 'REJECTED' ? 'REJECTED' : 'APPROVED',
      resolution.reason
    );
  }
  
  /**
   * Calculate dispute priority based on amount and type
   */
  private static calculatePriority(
    amount: number,
    type: DisputeType
  ): DisputePriority {
    if (type === DisputeType.FRAUD || type === DisputeType.UNAUTHORIZED_TRANSACTION) {
      return amount > 100000 ? DisputePriority.CRITICAL : DisputePriority.HIGH;
    }
    
    if (amount > 500000) return DisputePriority.CRITICAL;
    if (amount > 100000) return DisputePriority.HIGH;
    if (amount > 10000) return DisputePriority.MEDIUM;
    return DisputePriority.LOW;
  }
  
  /**
   * Get disputes that need attention (overdue or high priority)
   */
  static async getUrgentDisputes(): Promise<Dispute[]> {
    const now = Timestamp.now();
    
    // Get overdue disputes
    const overdueQuery = query(
      collection(db, this.COLLECTION_DISPUTES),
      where('status', 'in', [DisputeStatus.OPEN, DisputeStatus.IN_REVIEW]),
      where('slaDeadline', '<=', now),
      orderBy('slaDeadline', 'asc'),
      limit(100)
    );
    
    // Get high priority disputes
    const highPriorityQuery = query(
      collection(db, this.COLLECTION_DISPUTES),
      where('status', 'in', [DisputeStatus.OPEN, DisputeStatus.IN_REVIEW]),
      where('priority', 'in', [DisputePriority.CRITICAL, DisputePriority.HIGH]),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    
    const [overdueSnapshot, highPrioritySnapshot] = await Promise.all([
      getDocs(overdueQuery),
      getDocs(highPriorityQuery)
    ]);
    
    // Combine and deduplicate results
    const disputes = new Map<string, Dispute>();
    
    overdueSnapshot.docs.forEach(doc => {
      disputes.set(doc.id, { id: doc.id, ...doc.data() } as Dispute);
    });
    
    highPrioritySnapshot.docs.forEach(doc => {
      if (!disputes.has(doc.id)) {
        disputes.set(doc.id, { id: doc.id, ...doc.data() } as Dispute);
      }
    });
    
    return Array.from(disputes.values());
  }
  
  /**
   * Get dispute statistics
   */
  static async getDisputeStats(): Promise<{
    total: number;
    open: number;
    resolved: number;
    escalated: number;
    overdueCount: number;
    averageResolutionTime: number;
  }> {
    const now = Timestamp.now();
    
    // Get all disputes in last 30 days
    const thirtyDaysAgo = new Date(now.toDate().getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const disputesQuery = query(
      collection(db, this.COLLECTION_DISPUTES),
      where('createdAt', '>=', Timestamp.fromDate(thirtyDaysAgo))
    );
    
    const snapshot = await getDocs(disputesQuery);
    const disputes = snapshot.docs.map(doc => ({ 
      id: doc.id, 
      ...doc.data() 
    }) as Dispute);
    
    // Calculate statistics
    const stats = disputes.reduce((acc, dispute) => {
      acc.total++;
      
      switch (dispute.status) {
        case DisputeStatus.OPEN:
        case DisputeStatus.IN_REVIEW:
          acc.open++;
          if (dispute.slaDeadline.toDate() < now.toDate()) {
            acc.overdueCount++;
          }
          break;
        case DisputeStatus.RESOLVED:
          acc.resolved++;
          if (dispute.resolvedAt) {
            const resolutionTime = dispute.resolvedAt.toDate().getTime() - 
              dispute.createdAt.toDate().getTime();
            acc.totalResolutionTime += resolutionTime;
            acc.resolvedCount++;
          }
          break;
        case DisputeStatus.ESCALATED:
          acc.escalated++;
          break;
      }
      
      return acc;
    }, {
      total: 0,
      open: 0,
      resolved: 0,
      escalated: 0,
      overdueCount: 0,
      totalResolutionTime: 0,
      resolvedCount: 0
    });
    
    return {
      ...stats,
      averageResolutionTime: stats.resolvedCount > 0
        ? stats.totalResolutionTime / stats.resolvedCount
        : 0
    };
  }
}