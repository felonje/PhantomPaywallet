import { getDeviceFingerprint, DeviceInfo } from './deviceUtils';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';

export interface RiskScore {
  score: number;                // 0-1 risk score (higher = riskier)
  reasons: string[];           // Human-readable risk factors
  deviceRiskLevel: RiskLevel;  // Device risk assessment
  velocityFlags: string[];     // Transaction velocity warnings
  simSwapRisk: boolean;        // SIM swap detection
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}

interface TransactionVelocity {
  count: number;
  total: number;
  uniqueRecipients: Set<string>;
}

export class FraudDetection {
  private static readonly VELOCITY_WINDOW_HOURS = 24;
  private static readonly HIGH_RISK_THRESHOLD = 0.7;
  private static readonly MEDIUM_RISK_THRESHOLD = 0.4;
  
  /**
   * Calculate comprehensive risk score for a transaction
   */
  static async calculateRiskScore(
    transaction: {
      amount: number;
      sender: string;
      recipient: string;
      type: string;
    },
    deviceInfo?: DeviceInfo
  ): Promise<RiskScore> {
    // Get device info if not provided
    const device = deviceInfo || await getDeviceFingerprint();
    
    // Get transaction history for velocity checks
    const velocity = await this.checkTransactionVelocity(
      transaction.sender,
      this.VELOCITY_WINDOW_HOURS
    );
    
    // Check for potential SIM swap
    const simSwapRisk = await this.detectSimSwap(transaction.sender);
    
    // Calculate device risk
    const deviceRisk = await this.assessDeviceRisk(device);
    
    // Gather all risk factors
    const riskFactors = [
      this.evaluateAmountRisk(transaction.amount, velocity),
      this.evaluateVelocityRisk(velocity),
      this.evaluateDeviceRisk(deviceRisk),
      this.evaluateRecipientRisk(transaction.recipient),
      simSwapRisk ? 0.8 : 0 // High risk if potential SIM swap
    ];
    
    // Calculate weighted average risk score
    const score = riskFactors.reduce((sum, risk) => sum + risk, 0) / riskFactors.length;
    
    return {
      score,
      reasons: this.generateRiskReasons(
        score,
        velocity,
        deviceRisk,
        simSwapRisk
      ),
      deviceRiskLevel: deviceRisk,
      velocityFlags: this.generateVelocityFlags(velocity),
      simSwapRisk
    };
  }
  
  /**
   * Check transaction velocity (frequency and amounts)
   */
  private static async checkTransactionVelocity(
    userId: string,
    hours: number
  ): Promise<TransactionVelocity> {
    const since = Timestamp.fromDate(
      new Date(Date.now() - hours * 60 * 60 * 1000)
    );
    
    const txQuery = query(
      collection(db, 'transactions'),
      where('sender', '==', userId),
      where('timestamp', '>=', since)
    );
    
    const snapshot = await getDocs(txQuery);
    
    return snapshot.docs.reduce((velocity, doc) => {
      const tx = doc.data();
      return {
        count: velocity.count + 1,
        total: velocity.total + tx.amount,
        uniqueRecipients: velocity.uniqueRecipients.add(tx.recipient)
      };
    }, {
      count: 0,
      total: 0,
      uniqueRecipients: new Set<string>()
    });
  }
  
  /**
   * Detect potential SIM swap fraud
   */
  private static async detectSimSwap(userId: string): Promise<boolean> {
    // Check for recent phone number changes
    const userDoc = await getDocs(
      query(
        collection(db, 'users'),
        where('id', '==', userId)
      )
    );
    
    if (!userDoc.empty) {
      const userData = userDoc.docs[0].data();
      const phoneChangedAt = userData.phoneChangedAt;
      
      if (phoneChangedAt) {
        // Flag if phone number changed in last 24 hours
        const hoursSinceChange = (Date.now() - phoneChangedAt.toMillis()) / (60 * 60 * 1000);
        return hoursSinceChange < 24;
      }
    }
    
    return false;
  }
  
  /**
   * Assess device risk level
   */
  private static async assessDeviceRisk(device: DeviceInfo): Promise<RiskLevel> {
    // Check if device was used in fraudulent transactions
    const fraudQuery = query(
      collection(db, 'fraudulentDevices'),
      where('deviceId', '==', device.deviceId)
    );
    
    const fraudDocs = await getDocs(fraudQuery);
    if (!fraudDocs.empty) {
      return RiskLevel.HIGH;
    }
    
    // Check for device anomalies
    const anomalies = this.checkDeviceAnomalies(device);
    if (anomalies.length > 2) {
      return RiskLevel.HIGH;
    } else if (anomalies.length > 0) {
      return RiskLevel.MEDIUM;
    }
    
    return RiskLevel.LOW;
  }
  
  /**
   * Check for device anomalies
   */
  private static checkDeviceAnomalies(device: DeviceInfo): string[] {
    const anomalies: string[] = [];
    
    // Check for common fraud indicators
    if (device.webGLFingerprint === 'webgl-not-supported') {
      anomalies.push('WebGL disabled - possible privacy mode');
    }
    
    if (device.canvasFingerprint === 'canvas-not-supported') {
      anomalies.push('Canvas blocked - possible privacy mode');
    }
    
    // Check for timezone mismatch with IP location
    // (Requires IP geolocation service - placeholder for now)
    
    return anomalies;
  }
  
  /**
   * Evaluate transaction amount risk
   */
  private static evaluateAmountRisk(
    amount: number,
    velocity: TransactionVelocity
  ): number {
    // Risk increases with amount relative to velocity
    const averageAmount = velocity.total / velocity.count || amount;
    const amountRatio = amount / averageAmount;
    
    if (amountRatio > 10) return 0.9;  // Very high risk
    if (amountRatio > 5) return 0.7;   // High risk
    if (amountRatio > 2) return 0.4;   // Medium risk
    return 0.1;                        // Low risk
  }
  
  /**
   * Evaluate transaction velocity risk
   */
  private static evaluateVelocityRisk(velocity: TransactionVelocity): number {
    // Risk increases with transaction frequency
    if (velocity.count > 20) return 0.9;  // Very high risk
    if (velocity.count > 10) return 0.7;  // High risk
    if (velocity.count > 5) return 0.4;   // Medium risk
    return 0.1;                          // Low risk
  }
  
  /**
   * Evaluate device risk
   */
  private static evaluateDeviceRisk(risk: RiskLevel): number {
    switch (risk) {
      case RiskLevel.HIGH:
        return 0.9;
      case RiskLevel.MEDIUM:
        return 0.5;
      default:
        return 0.1;
    }
  }
  
  /**
   * Evaluate recipient risk
   */
  private static async evaluateRecipientRisk(recipientId: string): Promise<number> {
    // Check if recipient is on any blacklists
    const blacklistQuery = query(
      collection(db, 'blacklistedUsers'),
      where('userId', '==', recipientId)
    );
    
    const blacklistDocs = await getDocs(blacklistQuery);
    if (!blacklistDocs.empty) {
      return 1.0; // Maximum risk for blacklisted recipients
    }
    
    return 0.1; // Default low risk
  }
  
  /**
   * Generate human-readable risk reasons
   */
  private static generateRiskReasons(
    score: number,
    velocity: TransactionVelocity,
    deviceRisk: RiskLevel,
    simSwapRisk: boolean
  ): string[] {
    const reasons: string[] = [];
    
    if (score >= this.HIGH_RISK_THRESHOLD) {
      reasons.push('Transaction shows high-risk patterns');
    }
    
    if (velocity.count > 10) {
      reasons.push(`Unusual activity: ${velocity.count} transactions in 24 hours`);
    }
    
    if (deviceRisk === RiskLevel.HIGH) {
      reasons.push('Device has suspicious characteristics');
    }
    
    if (simSwapRisk) {
      reasons.push('Recent phone number change detected');
    }
    
    return reasons;
  }
  
  /**
   * Generate velocity warning flags
   */
  private static generateVelocityFlags(velocity: TransactionVelocity): string[] {
    const flags: string[] = [];
    
    if (velocity.count > 20) {
      flags.push('EXCESSIVE_TRANSACTIONS');
    }
    
    if (velocity.uniqueRecipients.size > 10) {
      flags.push('MANY_RECIPIENTS');
    }
    
    return flags;
  }
}