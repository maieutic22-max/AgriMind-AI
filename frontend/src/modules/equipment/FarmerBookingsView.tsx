import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  AlertCircle,
  RefreshCw,
  Tractor,
  Truck,
  UserCheck,
  CreditCard,
  QrCode,
  Copy,
  Check,
  Upload,
  Eye,
  X,
} from 'lucide-react';
import {
  BookingRecord,
  RenterDashboardSummary,
  OwnerPaymentDetailsPublic,
} from '../../types/equipment';
import { equipmentApi } from '../../services/equipmentApi';

interface FarmerBookingsViewProps {
  onBrowseMarketplace: () => void;
}

export const FarmerBookingsView: React.FC<FarmerBookingsViewProps> = ({ onBrowseMarketplace }) => {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [summary, setSummary] = useState<RenterDashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Re-submission / Payment Proof Modal State
  const [activePaymentBooking, setActivePaymentBooking] = useState<BookingRecord | null>(null);
  const [ownerPaymentDetails, setOwnerPaymentDetails] = useState<OwnerPaymentDetailsPublic | null>(null);
  const [isLoadingOwnerDetails, setIsLoadingOwnerDetails] = useState<boolean>(false);
  const [utrInput, setUtrInput] = useState<string>('');
  const [amountInput, setAmountInput] = useState<number>(0);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [notesInput, setNotesInput] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [isSubmittingProof, setIsSubmittingProof] = useState<boolean>(false);
  const [proofError, setProofError] = useState<string | null>(null);

  // Receipt Zoom Preview Modal
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const [bookingsData, summaryData] = await Promise.all([
        equipmentApi.getMyBookings(),
        equipmentApi.getRenterDashboard(),
      ]);
      setBookings(bookingsData);
      setSummary(summaryData);
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setActionError(errorObj.message || 'Failed to load booking history');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenPaymentModal = async (b: BookingRecord) => {
    setActivePaymentBooking(b);
    setAmountInput(b.total_price);
    setUtrInput('');
    setReceiptFile(null);
    setReceiptPreview(null);
    setNotesInput('');
    setProofError(null);
    setCopiedUpi(false);

    setIsLoadingOwnerDetails(true);
    try {
      const details = await equipmentApi.getOwnerPaymentDetails(b.owner_id);
      setOwnerPaymentDetails(details);
    } catch {
      setOwnerPaymentDetails({
        owner_id: b.owner_id,
        owner_name: b.owner_name,
        is_configured: false,
      });
    } finally {
      setIsLoadingOwnerDetails(false);
    }
  };

  const handleCopyUpi = () => {
    if (ownerPaymentDetails?.upi_id) {
      navigator.clipboard.writeText(ownerPaymentDetails.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
        setProofError('Invalid file format. Please select PNG, JPG, or WEBP.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setProofError('Receipt screenshot must be under 5 MB.');
        return;
      }
      setReceiptFile(file);
      setReceiptPreview(URL.createObjectURL(file));
      setProofError(null);
    }
  };

  const handleSubmittingProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePaymentBooking) return;
    setProofError(null);

    const cleanUtr = utrInput.trim();
    if (!cleanUtr || cleanUtr.length < 4) {
      setProofError('Please enter a valid UPI reference ID / UTR (min 4 characters).');
      return;
    }
    if (!receiptFile) {
      setProofError('Please upload a screenshot of your UPI payment receipt.');
      return;
    }
    if (amountInput <= 0) {
      setProofError('Please specify the amount paid.');
      return;
    }

    setIsSubmittingProof(true);
    try {
      await equipmentApi.submitPaymentProof(
        activePaymentBooking.id,
        {
          transaction_reference: cleanUtr,
          amount: amountInput,
          notes: notesInput || undefined,
        },
        receiptFile
      );
      setActivePaymentBooking(null);
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setProofError(errorObj.response?.data?.detail || errorObj.message || 'Failed to submit payment proof.');
    } finally {
      setIsSubmittingProof(false);
    }
  };

  const handleCancelBooking = async (id: string) => {
    if (!window.confirm('Are you sure you want to cancel this equipment booking?')) return;
    setCancellingId(id);
    setActionError(null);
    try {
      await equipmentApi.cancelBooking(id, 'Cancelled by farmer');
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to cancel booking');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCompleteBooking = async (id: string) => {
    if (!window.confirm('Mark this rental job as completed?')) return;
    try {
      await equipmentApi.completeBooking(id);
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to mark as completed');
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter === 'ALL') return true;
    return b.status.toUpperCase() === statusFilter.toUpperCase();
  });

  const getStatusBadge = (status: string) => {
    switch (status.toUpperCase()) {
      case 'APPROVED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
            <Check className="w-3 h-3" /> Approved & Confirmed
          </span>
        );
      case 'PAYMENT_SUBMITTED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Proof Submitted · Awaiting Verification
          </span>
        );
      case 'PENDING':
      case 'PENDING_PAYMENT':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
            <CreditCard className="w-3 h-3" /> Payment Required
          </span>
        );
      case 'ACTIVE':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-300">
            Active in Field
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-700 border border-slate-300">
            Completed
          </span>
        );
      case 'PAYMENT_REJECTED':
      case 'REJECTED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Payment Rejected
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-500 border border-slate-300">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Renter Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Total Bookings
          </div>
          <div className="text-2xl font-black text-slate-900">
            {summary ? summary.total_requests : bookings.length}
          </div>
          <div className="text-[11px] text-slate-500">Rental requests made</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-amber-600 tracking-wider">
            Awaiting Approval
          </div>
          <div className="text-2xl font-black text-amber-600">
            {summary ? summary.pending_requests : bookings.filter((b) => b.status === 'PENDING').length}
          </div>
          <div className="text-[11px] text-slate-500">Pending owner review</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider">
            Active / Confirmed
          </div>
          <div className="text-2xl font-black text-emerald-700">
            {summary
              ? summary.active_rentals
              : bookings.filter((b) => ['APPROVED', 'ACTIVE'].includes(b.status)).length}
          </div>
          <div className="text-[11px] text-slate-500">Upcoming or in-progress</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Total Spent
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{(summary ? summary.total_spent : 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500">Direct settled value</div>
        </div>
      </div>

      {/* Filter and Refresh Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'PENDING', 'APPROVED', 'ACTIVE', 'COMPLETED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === st
                  ? 'bg-forest-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {st === 'ALL' ? 'All Bookings' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="p-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors"
            title="Refresh bookings"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={onBrowseMarketplace}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Tractor className="w-3.5 h-3.5" /> Book More Equipment
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Bookings List */}
      {isLoading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
          <p className="text-xs text-slate-500 font-semibold">Loading rental bookings...</p>
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-800">No rental requests found</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {statusFilter !== 'ALL'
                ? `You have no rental requests currently marked as ${statusFilter.toLowerCase()}.`
                : 'You have not booked any agricultural equipment yet. Browse nearby machinery to get started.'}
            </p>
          </div>
          <button
            onClick={onBrowseMarketplace}
            className="px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
          >
            Explore Equipment Marketplace
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all p-5 space-y-4"
            >
              {/* Card Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-xl">
                    <Tractor className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-extrabold text-sm text-slate-900">{b.equipment_name}</h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 uppercase">
                        {b.equipment_category}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                      <span>Owner: <strong className="text-slate-700">{b.owner_name}</strong></span>
                      {b.owner_phone && <span>· Phone: <strong className="text-slate-700">{b.owner_phone}</strong></span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {getStatusBadge(b.status)}
                  <div className="text-right">
                    <div className="text-base font-extrabold text-slate-900">
                      ₹{b.total_price.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      ({b.duration} {b.pricing_unit}s)
                    </div>
                  </div>
                </div>
              </div>

              {/* Timing & Add-ons Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50/80 p-3.5 rounded-xl border border-slate-100">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" /> Start Time
                  </div>
                  <div className="font-bold text-slate-800">
                    {new Date(b.start_date).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> End Time
                  </div>
                  <div className="font-bold text-slate-800">
                    {new Date(b.end_date).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-500">Services Included</div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-700">
                    <span
                      className={`flex items-center gap-1 ${
                        b.delivery_requested ? 'text-emerald-700 font-bold' : 'text-slate-400'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" /> Field Delivery
                    </span>
                    <span>·</span>
                    <span
                      className={`flex items-center gap-1 ${
                        b.operator_requested ? 'text-emerald-700 font-bold' : 'text-slate-400'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Operator
                    </span>
                  </div>
                </div>
              </div>

              {/* Purpose and Rejection/Cancellation Reasons */}
              {(b.purpose || b.rejection_reason || b.cancellation_reason) && (
                <div className="text-xs space-y-1">
                  {b.purpose && (
                    <div className="text-slate-600">
                      <strong className="text-slate-700">Task:</strong> {b.purpose}
                      {b.farm_location && (
                        <span> · Location: <strong className="text-slate-700">{b.farm_location}</strong></span>
                      )}
                    </div>
                  )}
                  {b.rejection_reason && (
                    <div className="text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200 space-y-1">
                      <div className="font-extrabold flex items-center gap-1.5 text-rose-800">
                        <AlertCircle className="w-3.5 h-3.5" /> Owner Rejection Notice:
                      </div>
                      <p className="text-[11px] text-rose-700">{b.rejection_reason}</p>
                    </div>
                  )}
                  {b.cancellation_reason && (
                    <div className="text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
                      <strong>Cancellation note:</strong> {b.cancellation_reason}
                    </div>
                  )}
                </div>
              )}

              {/* Submitted Payment Proof Info Box */}
              {(b.status === 'PAYMENT_SUBMITTED' || b.latest_payment) && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-blue-950 flex items-center gap-1 text-[11px] uppercase tracking-wider">
                      <CreditCard className="w-3.5 h-3.5 text-blue-700" />
                      Submitted Payment Details
                    </span>
                    <span className="text-[10px] font-bold text-blue-800 px-2 py-0.5 rounded bg-blue-100">
                      Status: {b.latest_payment?.payment_status || b.payment_status || 'Submitted'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-blue-100">
                    <div className="flex items-center gap-4">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Transaction ID / UTR
                        </span>
                        <code className="font-mono font-bold text-slate-900 select-all text-xs">
                          {b.latest_payment?.transaction_reference || 'Ref ID Submitted'}
                        </code>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Paid Amount
                        </span>
                        <span className="font-extrabold text-emerald-700 text-xs">
                          ₹{(b.latest_payment?.amount || b.total_price).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {b.latest_payment?.payment_proof_url && (
                      <button
                        type="button"
                        onClick={() => setViewingReceiptUrl(b.latest_payment?.payment_proof_url || null)}
                        className="px-2.5 py-1 bg-blue-100 hover:bg-blue-200 text-blue-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Receipt
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Payment Proof Required Action Notice */}
              {b.status === 'PENDING_PAYMENT' && !b.latest_payment && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Payment proof required to proceed with owner verification.</span>
                  </div>
                  <button
                    onClick={() => handleOpenPaymentModal(b)}
                    className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-xs shadow-xs transition-colors shrink-0"
                  >
                    Pay & Submit Proof
                  </button>
                </div>
              )}

              {/* Payment Rejected - Re-submission Action Notice */}
              {b.status === 'PAYMENT_REJECTED' && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                    <span>Your payment proof was rejected. Please upload valid proof or correct details.</span>
                  </div>
                  <button
                    onClick={() => handleOpenPaymentModal(b)}
                    className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold text-xs shadow-xs transition-colors shrink-0"
                  >
                    Re-submit Payment Proof
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {['PENDING', 'PENDING_PAYMENT', 'PAYMENT_SUBMITTED', 'PAYMENT_REJECTED'].includes(b.status) && (
                  <button
                    onClick={() => handleCancelBooking(b.id)}
                    disabled={cancellingId === b.id}
                    className="px-3.5 py-1.5 border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold rounded-xl transition-colors"
                  >
                    {cancellingId === b.id ? 'Cancelling...' : 'Cancel Request'}
                  </button>
                )}
                {b.status === 'APPROVED' && (
                  <>
                    <button
                      onClick={() => handleCancelBooking(b.id)}
                      disabled={cancellingId === b.id}
                      className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                    >
                      Cancel Booking
                    </button>
                    <button
                      onClick={() => handleCompleteBooking(b.id)}
                      className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
                    >
                      Mark as Completed
                    </button>
                  </>
                )}
                {b.status === 'ACTIVE' && (
                  <button
                    onClick={() => handleCompleteBooking(b.id)}
                    className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
                  >
                    Mark Job Completed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Renter Payment Proof (Re-)submission Modal */}
      {activePaymentBooking && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-3.5 bg-emerald-900 text-white flex items-center justify-between border-b border-emerald-800">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-emerald-800 text-emerald-300 rounded-lg">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-white">
                    Submit UPI Payment Proof
                  </h4>
                  <p className="text-[11px] text-emerald-200">
                    {activePaymentBooking.equipment_name} · Total ₹{activePaymentBooking.total_price.toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActivePaymentBooking(null)}
                className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmittingProof} className="p-5 overflow-y-auto space-y-4 flex-1">
              {proofError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{proofError}</span>
                </div>
              )}

              {/* Owner Payment Details Card */}
              {isLoadingOwnerDetails ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Loading owner UPI details...
                </div>
              ) : !ownerPaymentDetails?.is_configured ? (
                <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-amber-900">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700" /> Owner Payment Profile Pending
                  </div>
                  <p className="text-[11px] text-amber-700">
                    The equipment owner has not uploaded a UPI QR code or configured their payment profile yet.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>Pay To: {ownerPaymentDetails.account_name || ownerPaymentDetails.owner_name}</span>
                    <span className="text-emerald-700 font-extrabold text-sm">
                      ₹{activePaymentBooking.total_price.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {ownerPaymentDetails.qr_code_url ? (
                      <img
                        src={ownerPaymentDetails.qr_code_url}
                        alt="Owner QR Code"
                        className="w-24 h-24 object-contain rounded-lg border border-slate-200 bg-white"
                      />
                    ) : (
                      <div className="w-24 h-24 flex flex-col items-center justify-center bg-slate-100 rounded-lg text-slate-400">
                        <QrCode className="w-8 h-8" />
                        <span className="text-[9px] mt-1">No QR</span>
                      </div>
                    )}

                    <div className="space-y-1.5 flex-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Owner UPI ID
                      </span>
                      <div className="flex items-center gap-1.5">
                        <code className="px-2 py-1 bg-white border border-slate-300 rounded-md text-xs font-mono font-bold select-all flex-1 truncate">
                          {ownerPaymentDetails.upi_id}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-xs font-semibold flex items-center gap-1 shrink-0"
                        >
                          {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>

                      {ownerPaymentDetails.payment_instructions && (
                        <p className="text-[10px] text-slate-600 bg-white/70 p-1.5 rounded border border-emerald-100">
                          {ownerPaymentDetails.payment_instructions}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Proof Form Inputs */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  UPI Transaction Reference ID / UTR <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g. 432198765432"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Amount Paid (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment Receipt Screenshot <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <label className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 cursor-pointer flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{receiptFile ? 'Change File' : 'Select Screenshot (PNG, JPG, WEBP)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {receiptFile && (
                    <span className="text-xs text-slate-600 truncate max-w-[150px]">
                      {receiptFile.name}
                    </span>
                  )}
                </div>
                {receiptPreview && (
                  <div className="mt-2 p-1.5 bg-slate-50 border border-slate-200 rounded-xl inline-block">
                    <img
                      src={receiptPreview}
                      alt="Receipt Preview"
                      className="h-20 object-contain rounded-md"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Remarks / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="e.g. Paid from Google Pay UPI"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* Required Explicit Disclaimer */}
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 space-y-1">
                <span className="font-extrabold uppercase text-[10px] text-amber-950 block">
                  Important Notice
                </span>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  <strong>Your booking is not confirmed yet.</strong> Uploading payment proof does not guarantee booking approval. The equipment owner must verify that the payment has been received before the booking is confirmed.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActivePaymentBooking(null)}
                  disabled={isSubmittingProof}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProof}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-extrabold rounded-xl shadow-xs flex items-center gap-1.5"
                >
                  {isSubmittingProof ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Image Zoom Modal */}
      {viewingReceiptUrl && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-emerald-400" /> Payment Receipt Screenshot
              </span>
              <button
                onClick={() => setViewingReceiptUrl(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-100 max-h-[75vh] overflow-auto">
              <img
                src={viewingReceiptUrl}
                alt="Payment Receipt"
                className="max-h-[70vh] object-contain rounded-lg shadow-sm"
              />
            </div>
            <div className="p-3 bg-white border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setViewingReceiptUrl(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 rounded-xl text-xs font-bold text-slate-800"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
