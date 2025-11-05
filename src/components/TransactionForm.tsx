import React, { useState, useCallback } from 'react';

import { useWallet } from '../contexts/WalletContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../hooks/useToast';

interface TransactionFormProps {
  type: 'send' | 'withdraw' | 'deposit' | 'savings';
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}

export const TransactionForm: React.FC<TransactionFormProps> = ({
  type,
  onSuccess,
  onError
}) => {
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [description, setDescription] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  
  const { currentUser } = useAuth();
  const { balance, sendMoney, depositMoney, withdrawMoney } = useWallet();
  const toast = useToast();
  
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!currentUser) {
      toast.error('You must be logged in to make transactions');
      return;
    }
    
    if (!amount || isNaN(parseFloat(amount))) {
      toast.error('Please enter a valid amount');
      return;
    }
    
    if (type === 'send' && !recipient) {
      toast.error('Please enter a recipient');
      return;
    }
    
    const numericAmount = parseFloat(amount);
    
    if (numericAmount <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }
    
    if (numericAmount > balance && type !== 'deposit') {
      toast.error('Insufficient funds');
      return;
    }
    
    setIsProcessing(true);
    
    try {
      switch (type) {
        case 'send':
          await sendMoney(numericAmount, recipient, description || '');
          break;
        case 'deposit':
          await depositMoney(numericAmount, description || 'manual deposit');
          break;
        case 'withdraw':
          await withdrawMoney(numericAmount, description || 'manual withdrawal');
          break;
        case 'savings':
          // TODO: Implement savings transaction
          throw new Error('Savings transactions not yet implemented');
      }
      
      // Clear form
      setAmount('');
      setRecipient('');
      setDescription('');
      
      // Show success message
      toast.success(
        type === 'send' ? 'Money sent successfully!' :
        type === 'withdraw' ? 'Withdrawal initiated' :
        type === 'deposit' ? 'Deposit successful' :
        'Transaction completed'
      );
      
      // Call success callback
      onSuccess?.();
      
    } catch (error: any) {
      console.error('Transaction failed:', error);
      toast.error(error.message || 'Transaction failed');
      onError?.(error);
    } finally {
      setIsProcessing(false);
    }
  }, [amount, recipient, description, type, currentUser, balance, sendMoney, depositMoney, withdrawMoney, toast, onSuccess, onError]);
  
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label 
          htmlFor="amount" 
          className="block text-sm font-medium text-gray-700"
        >
          Amount (KES)
        </label>
        <input
          id="amount"
          type="number"
          value={amount}
          onChange={e => setAmount(e.target.value)}
          placeholder="Enter amount"
          className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          required
          disabled={isProcessing}
          min={0}
          step={0.01}
        />
      </div>
      
      {type === 'send' && (
        <div>
          <label 
            htmlFor="recipient" 
            className="block text-sm font-medium text-gray-700"
          >
            Recipient ID
          </label>
          <input
            id="recipient"
            type="text"
            value={recipient}
            onChange={e => setRecipient(e.target.value)}
            placeholder="Enter recipient's ID"
            className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
            required
            disabled={isProcessing}
          />
        </div>
      )}
      
      <div>
        <label 
          htmlFor="description" 
          className="block text-sm font-medium text-gray-700"
        >
          Description (Optional)
        </label>
        <input
          id="description"
          type="text"
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Enter transaction description"
          className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          disabled={isProcessing}
        />
      </div>
      
      <div>
        <button
          type="submit"
          disabled={isProcessing}
          className={`w-full px-4 py-2 text-sm font-medium text-white rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 ${
            isProcessing
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'
          }`}
        >
          {isProcessing
            ? 'Processing...'
            : type === 'send'
            ? 'Send Money'
            : type === 'withdraw'
            ? 'Withdraw'
            : type === 'deposit'
            ? 'Deposit'
            : 'Submit'}
        </button>
      </div>
      
      {type !== 'deposit' && (
        <div className="mt-2 text-sm text-gray-500">
          Available balance: KES {balance.toLocaleString()}
        </div>
      )}
    </form>
  );
};