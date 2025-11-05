import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Filter,
  Download,
  Send,
  Eye,
  MoreVertical,
  FileText,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import { useBusinessContext } from '../../contexts/BusinessContext';
import { BusinessInvoice } from '../../types/business';
import {
  getInvoiceStatusColor,
  getInvoiceStatusText,
  formatDueDateText,
  formatInvoiceCurrency,
  getInvoiceStats,
  filterInvoicesByStatus,
  sortInvoices,
  searchInvoices,
  isInvoiceOverdue,
} from '../../utils/invoiceUtils';

const InvoiceList: React.FC = () => {
  const navigate = useNavigate();
  const { invoices, getInvoices, updateInvoice, businessProfile, loading } = useBusinessContext();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'sent' | 'overdue' | 'paid' | 'cancelled'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'customer' | 'status' | 'dueDate'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    getInvoices();
  }, []);

  // Filter, search, and sort invoices
  const filteredInvoices = sortInvoices(
    searchInvoices(
      filterInvoicesByStatus(invoices, statusFilter),
      searchTerm
    ),
    sortBy,
    sortOrder
  );

  const stats = getInvoiceStats(invoices);

  const handleViewInvoice = (invoiceId: string) => {
    navigate(`/business/invoices/${invoiceId}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Invoices</h1>
          <p className="text-slate-600">Manage and track all your invoices</p>
        </div>
        
        <button
          onClick={() => navigate('/business/invoices/create')}
          className="mt-4 md:mt-0 flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
        >
          <Plus className="w-5 h-5" />
          <span>Create Invoice</span>
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Total Invoices</span>
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.total}</div>
          <div className="text-xs text-slate-500 mt-1">
            {stats.draft} draft, {stats.sent} sent
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Outstanding</span>
            <Clock className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatInvoiceCurrency(stats.outstandingValue)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {stats.sent + stats.overdue} unpaid invoices
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Paid</span>
            <CheckCircle className="w-5 h-5 text-green-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatInvoiceCurrency(stats.paidValue)}
          </div>
          <div className="text-xs text-green-600 mt-1">
            {stats.paymentRate.toFixed(1)}% payment rate
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Overdue</span>
            <AlertCircle className="w-5 h-5 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatInvoiceCurrency(stats.overdueValue)}
          </div>
          <div className="text-xs text-red-600 mt-1">
            {stats.overdue} overdue invoices
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Search invoices..."
            />
          </div>

          {/* Filters */}
          <div className="flex items-center space-x-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="overdue">Overdue</option>
              <option value="paid">Paid</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="date">Sort by Date</option>
              <option value="amount">Sort by Amount</option>
              <option value="customer">Sort by Customer</option>
              <option value="dueDate">Sort by Due Date</option>
            </select>

            <button
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50"
              title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            >
              {sortOrder === 'asc' ? (
                <TrendingUp className="w-5 h-5 text-slate-600" />
              ) : (
                <TrendingDown className="w-5 h-5 text-slate-600" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Invoice Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {filteredInvoices.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No invoices found</h3>
            <p className="text-slate-600 mb-6">
              {invoices.length === 0
                ? "Create your first invoice to get started"
                : "Try adjusting your search or filters"}
            </p>
            {invoices.length === 0 && (
              <button
                onClick={() => navigate('/business/invoices/create')}
                className="inline-flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
              >
                <Plus className="w-5 h-5" />
                <span>Create Invoice</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Invoice
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Customer
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Due Date
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredInvoices.map((invoice) => {
                  const statusColors = getInvoiceStatusColor(invoice.status);
                  const statusText = getInvoiceStatusText(invoice);
                  const dueDateText = formatDueDateText(invoice);
                  const isOverdue = isInvoiceOverdue(invoice);

                  return (
                    <tr
                      key={invoice.id}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                      onClick={() => handleViewInvoice(invoice.id)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10 bg-blue-100 rounded-lg flex items-center justify-center">
                            <FileText className="w-5 h-5 text-blue-600" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-semibold text-slate-900">
                              {invoice.invoiceNumber}
                            </div>
                            <div className="text-xs text-slate-500">
                              {new Date(invoice.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-900">
                          {invoice.customerName}
                        </div>
                        {invoice.customerEmail && (
                          <div className="text-xs text-slate-500">
                            {invoice.customerEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-semibold text-slate-900">
                          {formatInvoiceCurrency(invoice.total)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {invoice.items.length} item{invoice.items.length !== 1 ? 's' : ''}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${statusColors.bg} ${statusColors.text} border ${statusColors.border}`}>
                          {statusText}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className={`text-sm ${isOverdue ? 'text-red-600 font-semibold' : 'text-slate-900'}`}>
                          {dueDateText}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewInvoice(invoice.id);
                            }}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="View Invoice"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          
                          {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  const { sendInvoiceReminder, createInvoiceEmailLink } = await import('../../services/invoiceEmailService');
                                  await sendInvoiceReminder({
                                    invoice,
                                    businessName: businessProfile?.businessName || '',
                                    businessEmail: businessProfile?.businessEmail || '',
                                  });
                                  toast.success('Reminder sent successfully');
                                } catch (error) {
                                  // Fallback: Open email client
                                  const { createInvoiceEmailLink } = await import('../../services/invoiceEmailService');
                                  const emailLink = createInvoiceEmailLink(invoice, businessProfile?.businessName || '');
                                  window.open(emailLink);
                                  toast.success('Opening email client...');
                                }
                              }}
                              className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg"
                              title="Send Reminder"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          )}
                          
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                const { downloadInvoiceHTML } = await import('../../services/invoicePDFService');
                                downloadInvoiceHTML({
                                  invoice,
                                  businessName: businessProfile?.businessName || '',
                                  businessEmail: businessProfile?.businessEmail || '',
                                  businessPhone: businessProfile?.businessPhone || '',
                                  businessAddress: businessProfile?.businessAddress ? 
                                    `${businessProfile.businessAddress.street}, ${businessProfile.businessAddress.city}` : undefined,
                                });
                                toast.success('Invoice downloaded');
                              } catch (error) {
                                toast.error('Failed to download invoice');
                              }
                            }}
                            className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (confirm('Mark this invoice as paid?')) {
                                try {
                                  await updateInvoice(invoice.id, {
                                    status: 'paid',
                                    paidDate: new Date(),
                                  });
                                  toast.success('Invoice marked as paid');
                                  getInvoices();
                                } catch (error) {
                                  toast.error('Failed to update invoice');
                                }
                              }
                            }}
                            className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg"
                            title="Mark as Paid"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination placeholder */}
      {filteredInvoices.length > 0 && (
        <div className="mt-6 flex items-center justify-between">
          <div className="text-sm text-slate-600">
            Showing {filteredInvoices.length} of {invoices.length} invoices
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoiceList;
