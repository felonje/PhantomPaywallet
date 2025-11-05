import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Save,
  Send,
  ArrowLeft,
  FileText,
  Calendar,
  User,
  Mail,
  Phone,
  Calculator,
} from 'lucide-react';
import { useBusinessContext } from '../../contexts/BusinessContext';
import { BusinessInvoice, InvoiceItem } from '../../types/business';
import {
  generateInvoiceNumber,
  createEmptyInvoiceItem,
  getInvoiceTotals,
  validateInvoice,
  formatInvoiceCurrency,
  getPaymentTermOptions,
  calculateDueDateFromTerms,
  calculateLineItemTotal,
} from '../../utils/invoiceUtils';
import toast from 'react-hot-toast';

const CreateInvoice: React.FC = () => {
  const navigate = useNavigate();
  const { businessProfile, createInvoice } = useBusinessContext();

  const [loading, setLoading] = useState(false);
  const [invoiceNumber] = useState(generateInvoiceNumber());

  // Customer details
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Invoice details
  const [items, setItems] = useState<InvoiceItem[]>([createEmptyInvoiceItem()]);
  const [taxRate, setTaxRate] = useState(16); // Kenya VAT rate
  const [paymentTerms, setPaymentTerms] = useState(30);
  const [dueDate, setDueDate] = useState(calculateDueDateFromTerms(30));
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('Payment is due within the specified period. Late payments may incur additional charges.');

  // Calculate totals
  const { subtotal, taxAmount, total } = getInvoiceTotals(items, taxRate);

  const paymentTermsOptions = getPaymentTermOptions();

  // Update item
  const updateItem = (index: number, field: keyof InvoiceItem, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    
    // Recalculate total for this item
    if (field === 'quantity' || field === 'unitPrice') {
      newItems[index].total = calculateLineItemTotal(newItems[index]);
    }
    
    setItems(newItems);
  };

  // Add new item
  const addItem = () => {
    setItems([...items, createEmptyInvoiceItem()]);
  };

  // Remove item
  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  // Handle payment terms change
  const handlePaymentTermsChange = (days: number) => {
    setPaymentTerms(days);
    setDueDate(calculateDueDateFromTerms(days));
  };

  // Save as draft
  const handleSaveDraft = async () => {
    const validation = validateInvoice({
      customerName,
      items,
      dueDate,
    });

    if (!validation.valid) {
      validation.errors.forEach(error => toast.error(error));
      return;
    }

    setLoading(true);
    try {
      const invoice: Partial<BusinessInvoice> = {
        invoiceNumber,
        customerName,
        customerEmail: customerEmail || undefined,
        customerPhone: customerPhone || undefined,
        items: items.map(item => ({
          ...item,
          total: calculateLineItemTotal(item),
        })),
        subtotal,
        taxRate,
        taxAmount,
        total,
        currency: 'KES',
        status: 'draft',
        dueDate,
        notes,
        terms,
      };

      await createInvoice(invoice);
      toast.success('Invoice saved as draft');
      navigate('/business/invoices');
    } catch (error) {
      console.error('Error saving invoice:', error);
      toast.error('Failed to save invoice');
    } finally {
      setLoading(false);
    }
  };

  // Send invoice
  const handleSendInvoice = async () => {
    const validation = validateInvoice({
      customerName,
      customerEmail,
      items,
      dueDate,
    });

    if (!validation.valid) {
      validation.errors.forEach(error => toast.error(error));
      return;
    }

    if (!customerEmail) {
      toast.error('Customer email is required to send invoice');
      return;
    }

    setLoading(true);
    try {
      const invoice: Partial<BusinessInvoice> = {
        invoiceNumber,
        customerName,
        customerEmail,
        customerPhone: customerPhone || undefined,
        items: items.map(item => ({
          ...item,
          total: calculateLineItemTotal(item),
        })),
        subtotal,
        taxRate,
        taxAmount,
        total,
        currency: 'KES',
        status: 'sent',
        dueDate,
        notes,
        terms,
      };

      const invoiceId = await createInvoice(invoice);
      
      // Send email notification
      try {
        const { sendInvoiceEmail, createInvoiceEmailLink } = await import('../../services/invoiceEmailService');
        await sendInvoiceEmail({
          invoice: { ...invoice, id: invoiceId } as any,
          businessName: businessProfile?.businessName || '',
          businessEmail: businessProfile?.businessEmail || '',
        });
        toast.success(`Invoice sent to ${customerEmail}`);
      } catch (emailError) {
        // Fallback: Open email client
        const { createInvoiceEmailLink } = await import('../../services/invoiceEmailService');
        const emailLink = createInvoiceEmailLink(
          { ...invoice, id: invoiceId } as any,
          businessProfile?.businessName || ''
        );
        window.open(emailLink);
        toast.success('Opening email client...');
      }
      
      navigate('/business/invoices');
    } catch (error) {
      console.error('Error sending invoice:', error);
      toast.error('Failed to send invoice');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/business/invoices')}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Create Invoice</h1>
            <p className="text-slate-600 mt-1">Invoice #{invoiceNumber}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">
          {/* Business Details */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">From</h2>
            <div className="space-y-2">
              <p className="font-semibold text-slate-900">{businessProfile?.businessName}</p>
              <p className="text-sm text-slate-600">{businessProfile?.businessEmail}</p>
              <p className="text-sm text-slate-600">{businessProfile?.businessPhone}</p>
              {businessProfile?.businessAddress && (
                <p className="text-sm text-slate-600">
                  {businessProfile.businessAddress.street}, {businessProfile.businessAddress.city}
                </p>
              )}
            </div>
          </div>

          {/* Customer Details */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Bill To</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <User className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter customer name"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Mail className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="customer@example.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Phone Number
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Phone className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="+254 712 345 678"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Items</h2>
              <button
                onClick={addItem}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="space-y-4">
              {items.map((item, index) => (
                <div key={item.id} className="border border-slate-200 rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-sm font-medium text-slate-700">Item {index + 1}</span>
                    {items.length > 1 && (
                      <button
                        onClick={() => removeItem(index)}
                        className="p-1 hover:bg-red-50 rounded text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-12 md:col-span-6">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Description
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(index, 'description', e.target.value)}
                        className="block w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                        placeholder="Item description"
                      />
                    </div>

                    <div className="col-span-4 md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                        className="block w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                      />
                    </div>

                    <div className="col-span-4 md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Price
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="block w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                      />
                    </div>

                    <div className="col-span-4 md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Total
                      </label>
                      <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-slate-900">
                        {formatInvoiceCurrency(calculateLineItemTotal(item))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Additional Details */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Additional Details</h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="block w-full px-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Add any notes or special instructions..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Terms & Conditions
                </label>
                <textarea
                  rows={3}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="block w-full px-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Payment terms and conditions..."
                />
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-1 space-y-6">
          {/* Invoice Settings */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sticky top-8">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Invoice Settings</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Payment Terms
                </label>
                <select
                  value={paymentTerms}
                  onChange={(e) => handlePaymentTermsChange(parseInt(e.target.value))}
                  className="block w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  {paymentTermsOptions.map(option => (
                    <option key={option.days} value={option.days}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Due Date
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Calendar className="h-5 w-5 text-slate-400" />
                  </div>
                  <input
                    type="date"
                    value={dueDate.toISOString().split('T')[0]}
                    onChange={(e) => setDueDate(new Date(e.target.value))}
                    className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={taxRate}
                  onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                  className="block w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* Totals Summary */}
            <div className="mt-6 pt-6 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold text-slate-900">
                  {formatInvoiceCurrency(subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Tax ({taxRate}%)</span>
                <span className="font-semibold text-slate-900">
                  {formatInvoiceCurrency(taxAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between text-lg pt-3 border-t border-slate-200">
                <span className="font-bold text-slate-900">Total</span>
                <span className="font-bold text-blue-600">
                  {formatInvoiceCurrency(total)}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 space-y-3">
              <button
                onClick={handleSendInvoice}
                disabled={loading}
                className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
              >
                <Send className="w-4 h-4" />
                <span>{loading ? 'Sending...' : 'Send Invoice'}</span>
              </button>

              <button
                onClick={handleSaveDraft}
                disabled={loading}
                className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
              >
                <Save className="w-4 h-4" />
                <span>{loading ? 'Saving...' : 'Save as Draft'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateInvoice;
