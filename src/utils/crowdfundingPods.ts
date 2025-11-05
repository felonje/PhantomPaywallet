/**
 * Crowdfunding Pods System
 * Group savings and fundraising with friends/community
 */

import { addDoc, collection, doc, updateDoc, getDoc, query, where, getDocs, increment } from 'firebase/firestore';
import { db } from '../config/firebase';

export type PodType = 'savings' | 'goal' | 'fundraiser' | 'investment' | 'chama';

export type PodVisibility = 'public' | 'private' | 'invite-only';

export interface Pod {
  id: string;
  name: string;
  description: string;
  type: PodType;
  visibility: PodVisibility;
  creatorId: string;
  creatorName: string;
  goalAmount: number;
  currentAmount: number;
  currency: string;
  deadline?: Date;
  memberCount: number;
  maxMembers?: number;
  minContribution?: number;
  contributionFrequency?: 'once' | 'daily' | 'weekly' | 'monthly';
  category?: string;
  image?: string;
  status: 'active' | 'completed' | 'cancelled';
  createdAt: Date;
  completedAt?: Date;
}

export interface PodMember {
  id: string;
  podId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: 'creator' | 'admin' | 'member';
  totalContributed: number;
  contributionCount: number;
  joinedAt: Date;
  lastContribution?: Date;
  isActive: boolean;
}

export interface PodContribution {
  id: string;
  podId: string;
  userId: string;
  userName: string;
  amount: number;
  message?: string;
  timestamp: Date;
  transactionId: string;
}

export interface CreatePodRequest {
  userId: string;
  userName: string;
  name: string;
  description: string;
  type: PodType;
  visibility: PodVisibility;
  goalAmount: number;
  deadline?: Date;
  maxMembers?: number;
  minContribution?: number;
  contributionFrequency?: 'once' | 'daily' | 'weekly' | 'monthly';
  category?: string;
  image?: string;
}

/**
 * Create crowdfunding pod
 */
export const createPod = async (request: CreatePodRequest): Promise<{
  success: boolean;
  podId?: string;
  error?: string;
}> => {
  try {
    const pod: Omit<Pod, 'id'> = {
      name: request.name,
      description: request.description,
      type: request.type,
      visibility: request.visibility,
      creatorId: request.userId,
      creatorName: request.userName,
      goalAmount: request.goalAmount,
      currentAmount: 0,
      currency: 'KES',
      deadline: request.deadline,
      memberCount: 1,
      maxMembers: request.maxMembers,
      minContribution: request.minContribution,
      contributionFrequency: request.contributionFrequency,
      category: request.category,
      image: request.image,
      status: 'active',
      createdAt: new Date()
    };

    const docRef = await addDoc(collection(db, 'pods'), pod);

    // Add creator as first member
    await addDoc(collection(db, 'pod_members'), {
      podId: docRef.id,
      userId: request.userId,
      userName: request.userName,
      userEmail: '', // Would get from user profile
      role: 'creator',
      totalContributed: 0,
      contributionCount: 0,
      joinedAt: new Date(),
      isActive: true
    });

    console.log(`✅ Pod created: ${pod.name}`);

    return {
      success: true,
      podId: docRef.id
    };

  } catch (error: any) {
    console.error('Pod creation error:', error);
    return {
      success: false,
      error: error.message || 'Pod creation failed'
    };
  }
};

/**
 * Get pod by ID
 */
export const getPod = async (podId: string): Promise<Pod | null> => {
  try {
    const podDoc = await getDoc(doc(db, 'pods', podId));
    
    if (!podDoc.exists()) {
      return null;
    }

    return {
      id: podDoc.id,
      ...podDoc.data()
    } as Pod;
  } catch (error) {
    console.error('Error getting pod:', error);
    return null;
  }
};

/**
 * Get public pods (discover)
 */
export const getPublicPods = async (limit: number = 20): Promise<Pod[]> => {
  try {
    const q = query(
      collection(db, 'pods'),
      where('visibility', '==', 'public'),
      where('status', '==', 'active')
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs
      .slice(0, limit)
      .map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Pod[];
  } catch (error) {
    console.error('Error getting public pods:', error);
    return [];
  }
};

/**
 * Get user's pods
 */
export const getUserPods = async (userId: string): Promise<Pod[]> => {
  try {
    // Get pods where user is a member
    const membersQuery = query(
      collection(db, 'pod_members'),
      where('userId', '==', userId),
      where('isActive', '==', true)
    );

    const membersSnapshot = await getDocs(membersQuery);
    const podIds = membersSnapshot.docs.map(doc => doc.data().podId);

    if (podIds.length === 0) return [];

    // Get pod details
    const pods: Pod[] = [];
    for (const podId of podIds) {
      const pod = await getPod(podId);
      if (pod) pods.push(pod);
    }

    return pods;
  } catch (error) {
    console.error('Error getting user pods:', error);
    return [];
  }
};

/**
 * Join pod
 */
export const joinPod = async (
  podId: string,
  userId: string,
  userName: string,
  userEmail: string
): Promise<{
  success: boolean;
  error?: string;
}> => {
  try {
    const pod = await getPod(podId);
    
    if (!pod) {
      return { success: false, error: 'Pod not found' };
    }

    if (pod.status !== 'active') {
      return { success: false, error: 'Pod is not active' };
    }

    // Check if pod is full
    if (pod.maxMembers && pod.memberCount >= pod.maxMembers) {
      return { success: false, error: 'Pod is full' };
    }

    // Check if already a member
    const existingMember = await getPodMember(podId, userId);
    if (existingMember) {
      return { success: false, error: 'Already a member' };
    }

    // Check visibility
    if (pod.visibility === 'private' || pod.visibility === 'invite-only') {
      // Would check for invitation
      return { success: false, error: 'Pod is invite-only' };
    }

    // Add member
    await addDoc(collection(db, 'pod_members'), {
      podId,
      userId,
      userName,
      userEmail,
      role: 'member',
      totalContributed: 0,
      contributionCount: 0,
      joinedAt: new Date(),
      isActive: true
    });

    // Update pod member count
    await updateDoc(doc(db, 'pods', podId), {
      memberCount: increment(1)
    });

    return { success: true };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to join pod'
    };
  }
};

/**
 * Get pod member
 */
const getPodMember = async (podId: string, userId: string): Promise<PodMember | null> => {
  try {
    const q = query(
      collection(db, 'pod_members'),
      where('podId', '==', podId),
      where('userId', '==', userId)
    );

    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      return null;
    }

    const doc = querySnapshot.docs[0];
    return {
      id: doc.id,
      ...doc.data()
    } as PodMember;
  } catch (error) {
    console.error('Error getting pod member:', error);
    return null;
  }
};

/**
 * Contribute to pod
 */
export const contributeToPod = async (
  podId: string,
  userId: string,
  userName: string,
  amount: number,
  message?: string,
  userBalance?: number
): Promise<{
  success: boolean;
  transactionId?: string;
  error?: string;
}> => {
  try {
    const pod = await getPod(podId);
    
    if (!pod) {
      return { success: false, error: 'Pod not found' };
    }

    if (pod.status !== 'active') {
      return { success: false, error: 'Pod is not active' };
    }

    // Check minimum contribution
    if (pod.minContribution && amount < pod.minContribution) {
      return {
        success: false,
        error: `Minimum contribution is ${pod.minContribution}`
      };
    }

    // Check user balance
    if (userBalance !== undefined && userBalance < amount) {
      return { success: false, error: 'Insufficient balance' };
    }

    // Check if user is a member
    const member = await getPodMember(podId, userId);
    if (!member) {
      return { success: false, error: 'Not a pod member' };
    }

    // Create contribution record
    const contribution: Omit<PodContribution, 'id'> = {
      podId,
      userId,
      userName,
      amount,
      message,
      timestamp: new Date(),
      transactionId: `POD${Date.now()}`
    };

    const docRef = await addDoc(collection(db, 'pod_contributions'), contribution);

    // Update pod amount
    await updateDoc(doc(db, 'pods', podId), {
      currentAmount: increment(amount)
    });

    // Update member stats
    await updateDoc(doc(db, 'pod_members', member.id), {
      totalContributed: increment(amount),
      contributionCount: increment(1),
      lastContribution: new Date()
    });

    // Check if goal reached
    const updatedPod = await getPod(podId);
    if (updatedPod && updatedPod.currentAmount >= updatedPod.goalAmount) {
      await updateDoc(doc(db, 'pods', podId), {
        status: 'completed',
        completedAt: new Date()
      });

      // Trigger payout or distribution logic
      await processPodCompletion(podId);
    }

    console.log(`✅ Contribution to pod ${pod.name}: ${amount}`);

    return {
      success: true,
      transactionId: contribution.transactionId
    };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Contribution failed'
    };
  }
};

/**
 * Process pod completion (distribute funds)
 */
const processPodCompletion = async (podId: string): Promise<void> => {
  try {
    const pod = await getPod(podId);
    if (!pod) return;

    console.log(`🎉 Pod ${pod.name} completed! Goal: ${pod.goalAmount}, Raised: ${pod.currentAmount}`);

    // Distribution logic depends on pod type
    switch (pod.type) {
      case 'fundraiser':
        // Transfer to creator or beneficiary
        break;
      case 'savings':
        // Distribute proportionally to members
        break;
      case 'chama':
        // Rotate payout to next member
        break;
      case 'investment':
        // Hold funds for investment
        break;
    }

  } catch (error) {
    console.error('Pod completion processing error:', error);
  }
};

/**
 * Get pod members
 */
export const getPodMembers = async (podId: string): Promise<PodMember[]> => {
  try {
    const q = query(
      collection(db, 'pod_members'),
      where('podId', '==', podId),
      where('isActive', '==', true)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as PodMember[];
  } catch (error) {
    console.error('Error getting pod members:', error);
    return [];
  }
};

/**
 * Get pod contributions
 */
export const getPodContributions = async (podId: string): Promise<PodContribution[]> => {
  try {
    const q = query(
      collection(db, 'pod_contributions'),
      where('podId', '==', podId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as PodContribution[];
  } catch (error) {
    console.error('Error getting contributions:', error);
    return [];
  }
};

/**
 * Leave pod
 */
export const leavePod = async (podId: string, userId: string): Promise<{
  success: boolean;
  error?: string;
}> => {
  try {
    const member = await getPodMember(podId, userId);
    
    if (!member) {
      return { success: false, error: 'Not a member' };
    }

    if (member.role === 'creator') {
      return { success: false, error: 'Creator cannot leave. Transfer ownership or delete pod.' };
    }

    // Mark member as inactive
    await updateDoc(doc(db, 'pod_members', member.id), {
      isActive: false
    });

    // Update pod member count
    await updateDoc(doc(db, 'pods', podId), {
      memberCount: increment(-1)
    });

    return { success: true };

  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Failed to leave pod'
    };
  }
};

/**
 * Get trending pods
 */
export const getTrendingPods = async (limit: number = 10): Promise<Pod[]> => {
  // Would sort by recent activity, contributions, etc.
  return getPublicPods(limit);
};

/**
 * Search pods
 */
export const searchPods = async (searchTerm: string): Promise<Pod[]> => {
  // Implementation would use Firestore search or Algolia
  return [];
};
