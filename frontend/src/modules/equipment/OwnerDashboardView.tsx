import React, { useState, useEffect } from 'react';
import {
  Tractor,
  Plus,
  CheckCircle,
  XCircle,
  AlertCircle,
  Edit2,
  Trash2,
  RefreshCw,
  Power,
  Truck,
  UserCheck,
  MapPin,
  QrCode,
  CreditCard,
  Upload,
  Check,
  Eye,
  X,
} from 'lucide-react';
import {
  EquipmentItem,
  BookingRecord,
  OwnerDashboardSummary,
  OwnerPaymentProfile,
} from '../../types/equipment';
import { equipmentApi } from '../../services/equipmentApi';
import { ListingModal } from './ListingModal';

export const OwnerDashboardView: React.FC = () => {
  const [listings, setListings] = useState<EquipmentItem[]>([]);
  const [requests, setRequests] = useState<BookingRecord[]>([]);
  const [summary, setSummary] = useState<OwnerDashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'requests' | 'listings' | 'payment_settings' | 'history'>('requests');

  const [isListingModalOpen, setIsListingModalOpen] = useState<boolean>(false);
  const [editingEquipment, setEditingEquipment] = useState<EquipmentItem | null>(null);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Payment Profile State
  const [paymentProfile, setPaymentProfile] = useState<OwnerPaymentProfile | null>(null);
  const [upiIdInput, setUpiIdInput] = useState<string>('');
  const [accountNameInput, setAccountNameInput] = useState<string>('');
  const [instructionsInput, setInstructionsInput] = useState<string>('');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  // Receipt Inspection Modal
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const [listingsData, requestsData, summaryData] = await Promise.all([
        equipmentApi.getMyListings(),
        equipmentApi.getOwnerRequests(),
        equipmentApi.getOwnerDashboard(),
      ]);
      setListings(listingsData);
      setRequests(requestsData);
      setSummary(summaryData);

      // Load payment profile
      try {
        const prof = await equipmentApi.getOwnerPaymentProfile();
        setPaymentProfile(prof);
        setUpiIdInput(prof.upi_id || '');
        setAccountNameInput(prof.account_name || '');
        setInstructionsInput(prof.payment_instructions || '');
        if (prof.qr_code_url) {
          setQrPreview(prof.qr_code_url);
        }
      } catch {
        // Profile not configured yet
      }
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setActionError(errorObj.message || 'Failed to load owner data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApprove = async (bookingId: string) => {
    setProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await equipmentApi.approveBooking(bookingId);
      setActionSuccess('Booking request approved! The renter has been notified.');
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to approve booking');
    } finally {
      setProcessingId(null);
    }
  };

  const handleVerifyPayment = async (bookingId: string) => {
    setProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await equipmentApi.verifyPayment(bookingId);
      setActionSuccess('Payment verified successfully! The booking is now confirmed and approved.');
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to verify payment');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectPayment = async (bookingId: string) => {
    const reason = window.prompt(
      'Enter the reason for rejecting this payment proof (required):',
      'Transaction reference not found in bank statement'
    );
    if (!reason || !reason.trim()) {
      if (reason !== null) {
        setActionError('A rejection reason is mandatory when rejecting payment proof.');
      }
      return;
    }

    setProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await equipmentApi.rejectPayment(bookingId, reason.trim());
      setActionSuccess('Payment rejected. The renter has been notified to submit valid proof.');
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to reject payment');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (bookingId: string) => {
    const reason = window.prompt('Reason for rejecting this booking request (optional):', 'Machinery undergoing routine maintenance');
    if (reason === null) return;

    setProcessingId(bookingId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await equipmentApi.rejectBooking(bookingId, reason || 'Equipment unavailable');
      setActionSuccess('Booking request rejected.');
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to reject booking');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSavePaymentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUpi = upiIdInput.trim();
    if (!cleanUpi || !cleanUpi.includes('@')) {
      setActionError('Please enter a valid UPI ID in format: name@handle (e.g. farmer@okaxis)');
      return;
    }

    setIsSavingProfile(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      // 1. Save profile text fields
      const updated = await equipmentApi.saveOwnerPaymentProfile({
        upi_id: cleanUpi,
        account_name: accountNameInput.trim() || undefined,
        payment_instructions: instructionsInput.trim() || undefined,
      });

      // 2. Upload QR code if file selected
      if (qrFile) {
        const withQr = await equipmentApi.uploadOwnerQrCode(qrFile);
        setPaymentProfile(withQr);
        if (withQr.qr_code_url) setQrPreview(withQr.qr_code_url);
      } else {
        setPaymentProfile(updated);
      }

      setActionSuccess('UPI Payment Profile updated successfully! Renters will now see these payment details.');
      setQrFile(null);
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to save payment profile');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleQrFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
        setActionError('Invalid image format. Please select PNG, JPG, or WEBP.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setActionError('QR code image must be under 5 MB.');
        return;
      }
      setQrFile(file);
      setQrPreview(URL.createObjectURL(file));
      setActionError(null);
    }
  };

  const handleToggleAvailability = async (item: EquipmentItem) => {
    try {
      await equipmentApi.updateEquipment(item.id, { is_available: !item.is_available });
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to update availability');
    }
  };

  const handleDeleteListing = async (item: EquipmentItem) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${item.name}"?`)) return;
    try {
      await equipmentApi.deleteEquipment(item.id);
      setActionSuccess(`Listing "${item.name}" removed successfully.`);
      await loadData();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setActionError(errorObj.response?.data?.detail || errorObj.message || 'Failed to delete equipment listing');
    }
  };

  const pendingRequests = requests.filter((r) =>
    ['PENDING', 'PENDING_PAYMENT', 'PAYMENT_SUBMITTED'].includes(r.status)
  );
  const activeBookings = requests.filter((r) => ['APPROVED', 'ACTIVE'].includes(r.status));
  const historyBookings = requests.filter((r) => ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(r.status));

  return (
    <div className="space-y-6">
      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Total Machinery
          </div>
          <div className="text-2xl font-black text-slate-900">
            {summary ? summary.total_listings : listings.length}
          </div>
          <div className="text-[11px] text-slate-500">
            {listings.filter((e) => e.is_available).length} active for rent
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-amber-600 tracking-wider">
            Pending Requests
          </div>
          <div className="text-2xl font-black text-amber-600">
            {summary ? summary.incoming_requests_pending : pendingRequests.length}
          </div>
          <div className="text-[11px] text-slate-500">Requires your approval</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider">
            Active Rentals
          </div>
          <div className="text-2xl font-black text-emerald-700">
            {summary ? summary.active_rentals : activeBookings.length}
          </div>
          <div className="text-[11px] text-slate-500">Confirmed & deployed</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Total Revenue Realized
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{(summary ? summary.total_earnings : 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500">From completed rentals</div>
        </div>
      </div>

      {/* Action alerts */}
      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-700 font-bold">
            ✕
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-rose-700 font-bold">
            ✕
          </button>
        </div>
      )}

      {/* Navigation and Listing Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'requests'
                ? 'bg-forest-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            <span>Incoming Requests</span>
            {pendingRequests.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                {pendingRequests.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('listings')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'listings'
                ? 'bg-forest-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            <span>My Equipment Listings</span>
            <span className="text-[10px] text-slate-400">({listings.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('payment_settings')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'payment_settings'
                ? 'bg-forest-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>UPI Payment Settings</span>
            {paymentProfile?.is_active && (
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'history'
                ? 'bg-forest-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            <span>Rental History</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="p-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => {
              setEditingEquipment(null);
              setIsListingModalOpen(true);
            }}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> List New Equipment
          </button>
        </div>
      </div>

      {/* TAB 1: Incoming Booking Requests */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              Farmer Booking Requests awaiting decision ({pendingRequests.length})
            </h3>
          </div>

          {isLoading ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <RefreshCw className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
              <p className="text-xs text-slate-500 font-semibold">Loading requests...</p>
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
              <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-bold text-slate-800">All caught up!</div>
              <p className="text-xs text-slate-500">
                You have no pending rental booking requests right now.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs hover:border-amber-300 transition-all space-y-4"
                >
                  {/* Status & Farmer Details Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-amber-50 text-amber-800 rounded-xl">
                        <Tractor className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-sm text-slate-900">
                            {req.equipment_name}
                          </h4>
                          {req.status === 'PAYMENT_SUBMITTED' || req.payment_status === 'SUBMITTED' ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
                              <CreditCard className="w-3 h-3" /> PAYMENT SUBMITTED
                            </span>
                          ) : req.payment_status === 'VERIFIED' ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                              <Check className="w-3 h-3" /> PAYMENT VERIFIED
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                              AWAITING PAYMENT
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Farmer: <strong>{req.renter_name}</strong>{' '}
                          {req.renter_phone && <span>· Phone: <strong>{req.renter_phone}</strong></span>}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-black text-slate-900">
                        ₹{req.total_price.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        {req.duration} {req.pricing_unit}s
                      </div>
                    </div>
                  </div>

                  {/* Payment Verification Inspection Card (if payment submitted) */}
                  {(req.status === 'PAYMENT_SUBMITTED' || req.payment_status === 'SUBMITTED' || req.latest_payment) && (
                    <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-blue-950 uppercase tracking-wider flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-blue-700" />
                          Submitted UPI Payment Proof
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-200/80 text-blue-900">
                          Status: {req.latest_payment?.payment_status || req.payment_status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white p-3 rounded-lg border border-blue-100">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            UTR / Transaction ID
                          </span>
                          <span className="font-mono font-bold text-slate-900 select-all">
                            {req.latest_payment?.transaction_reference || 'Ref ID Provided'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Paid Amount
                          </span>
                          <span className="font-extrabold text-emerald-700 text-sm">
                            ₹{(req.latest_payment?.amount || req.total_price).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Payment Receipt
                          </span>
                          {req.latest_payment?.payment_proof_url ? (
                            <button
                              type="button"
                              onClick={() => setViewingReceiptUrl(req.latest_payment?.payment_proof_url || null)}
                              className="text-blue-700 hover:text-blue-800 font-bold flex items-center gap-1 text-xs mt-0.5"
                            >
                              <Eye className="w-3.5 h-3.5" /> View Screenshot
                            </button>
                          ) : (
                            <span className="text-slate-400 text-xs">Receipt attached</span>
                          )}
                        </div>
                      </div>

                      {req.latest_payment?.notes && (
                        <div className="text-[11px] text-slate-600 bg-white/70 p-2 rounded border border-blue-100">
                          <strong>Farmer Remark:</strong> {req.latest_payment.notes}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Notice if awaiting payment */}
                  {req.status === 'PENDING_PAYMENT' && !req.latest_payment && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Awaiting Renter Payment:</strong> The farmer has initiated this booking request but has not yet uploaded payment proof. Booking approval is strictly locked until you verify payment.
                      </div>
                    </div>
                  )}

                  {/* Schedule & Requirements */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Rental Window
                      </span>
                      <span className="font-bold text-slate-800">
                        {new Date(req.start_date).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        {new Date(req.start_date).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        to{' '}
                        {new Date(req.end_date).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Requested Services
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`flex items-center gap-1 ${
                            req.delivery_requested ? 'text-emerald-700 font-bold' : 'text-slate-400'
                          }`}
                        >
                          <Truck className="w-3.5 h-3.5" /> Delivery
                        </span>
                        <span>·</span>
                        <span
                          className={`flex items-center gap-1 ${
                            req.operator_requested ? 'text-emerald-700 font-bold' : 'text-slate-400'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Operator
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Location / Plot
                      </span>
                      <span className="font-semibold text-slate-700">
                        {req.farm_location || 'Field destination'}
                      </span>
                    </div>
                  </div>

                  {req.purpose && (
                    <div className="text-xs text-slate-600 bg-amber-50/50 p-2.5 rounded-xl border border-amber-100">
                      <strong>Activity / Purpose:</strong> {req.purpose}
                      {req.notes && <span className="block mt-0.5 text-slate-500">Notes: {req.notes}</span>}
                    </div>
                  )}

                  {/* Verification & Approval Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
                    {req.status === 'PAYMENT_SUBMITTED' || req.payment_status === 'SUBMITTED' ? (
                      <>
                        <button
                          onClick={() => handleRejectPayment(req.id)}
                          disabled={processingId === req.id}
                          className="px-4 py-2 border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                        >
                          <XCircle className="w-4 h-4" /> Reject Payment Proof
                        </button>
                        <button
                          onClick={() => handleVerifyPayment(req.id)}
                          disabled={processingId === req.id}
                          className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle className="w-4 h-4" />
                          {processingId === req.id ? 'Verifying & Approving...' : 'Verify Payment & Approve Booking'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleReject(req.id)}
                          disabled={processingId === req.id}
                          className="px-4 py-2 border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                        >
                          <XCircle className="w-4 h-4" /> Reject Request
                        </button>
                        <button
                          onClick={() => handleApprove(req.id)}
                          disabled={processingId === req.id || req.payment_status !== 'VERIFIED'}
                          title={
                            req.payment_status !== 'VERIFIED'
                              ? 'Booking approval is locked until payment is verified.'
                              : 'Approve booking'
                          }
                          className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle className="w-4 h-4" />
                          {processingId === req.id ? 'Approving...' : 'Approve & Confirm'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: My Equipment Listings */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              My Machinery Listings ({listings.length})
            </h3>
          </div>

          {isLoading ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <RefreshCw className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
            </div>
          ) : listings.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
              <Tractor className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No machinery listed yet</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Share your tractors, harvesters, seed drills, or rotavators with neighbor farmers to earn extra revenue.
              </p>
              <button
                onClick={() => {
                  setEditingEquipment(null);
                  setIsListingModalOpen(true);
                }}
                className="px-4 py-2 bg-forest-800 hover:bg-forest-900 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
              >
                ＋ List My First Equipment
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {listings.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-20 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 shrink-0">
                        <Tractor className="w-8 h-8" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800">
                          {item.category}
                        </span>
                        <button
                          onClick={() => handleToggleAvailability(item)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors ${
                            item.is_available
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          {item.is_available ? 'Available' : 'Paused'}
                        </button>
                      </div>

                      <h4 className="font-extrabold text-sm text-slate-900 mt-1 truncate">
                        {item.name}
                      </h4>
                      <p className="text-xs text-slate-500 truncate flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        {item.location_name}
                      </p>

                      <div className="text-sm font-extrabold text-forest-900 mt-1">
                        ₹{item.rental_price} <span className="text-xs font-medium text-slate-500">/ {item.pricing_unit}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <div>
                      {item.total_bookings_count} completed jobs · Rating: {item.rating}★
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingEquipment(item);
                          setIsListingModalOpen(true);
                        }}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                        title="Edit equipment"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteListing(item)}
                        className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-600 transition-colors"
                        title="Delete listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Rental History */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            Past Rentals & Fulfilled Bookings ({historyBookings.length})
          </h3>

          {historyBookings.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
              No historical rentals recorded yet.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-3 px-4">Equipment</th>
                      <th className="py-3 px-4">Renter</th>
                      <th className="py-3 px-4">Timing</th>
                      <th className="py-3 px-4">Revenue</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {b.equipment_name}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{b.renter_name}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {new Date(b.start_date).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 font-extrabold text-emerald-800">
                          ₹{b.total_price.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.status === 'COMPLETED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: UPI Payment Settings */}
      {activeTab === 'payment_settings' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-700" />
                Owner UPI Payment Configuration
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Configure your UPI ID, receiving account name, instructions, and QR code image. Renters will scan your QR code and pay directly to this account before booking confirmation.
              </p>
            </div>

            <form onSubmit={handleSavePaymentProfile} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* UPI ID */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    UPI ID / VPA <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={upiIdInput}
                    onChange={(e) => setUpiIdInput(e.target.value)}
                    placeholder="e.g. yourname@okaxis, farmer@upi"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Must be a valid UPI virtual payment address (e.g., username@bankname).
                  </span>
                </div>

                {/* Account Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Receiving Account Display Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={accountNameInput}
                    onChange={(e) => setAccountNameInput(e.target.value)}
                    placeholder="e.g. Ramesh Agro Services"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Beneficiary name displayed on the payment modal.
                  </span>
                </div>
              </div>

              {/* Payment Instructions */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment Instructions for Renters (Optional)
                </label>
                <textarea
                  rows={2}
                  value={instructionsInput}
                  onChange={(e) => setInstructionsInput(e.target.value)}
                  placeholder="e.g. Please include your machinery booking date in the transfer remarks."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>

              {/* QR Code Upload & Preview */}
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  UPI QR Code Image
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <label className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 cursor-pointer transition-colors flex items-center gap-2">
                    <Upload className="w-4 h-4 text-emerald-700" />
                    <span>{qrFile ? 'Change QR Image' : 'Upload QR Image (PNG, JPG, WEBP)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={handleQrFileChange}
                      className="hidden"
                    />
                  </label>

                  {qrFile && (
                    <span className="text-xs text-slate-600 font-semibold">
                      {qrFile.name} ({(qrFile.size / 1024).toFixed(1)} KB)
                    </span>
                  )}
                </div>

                {qrPreview && (
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl inline-flex flex-col items-center">
                    <img
                      src={qrPreview}
                      alt="Owner QR Preview"
                      className="w-36 h-36 object-contain rounded-lg border border-slate-200 bg-white"
                    />
                    <span className="text-[10px] font-bold text-slate-500 mt-1.5">
                      Live Renter QR Preview
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  {isSavingProfile ? 'Saving Payment Settings...' : 'Save UPI Configuration'}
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

      {/* Listing Modal */}
      <ListingModal
        isOpen={isListingModalOpen}
        onClose={() => {
          setIsListingModalOpen(false);
          setEditingEquipment(null);
        }}
        onSuccess={() => {
          setActionSuccess(
            editingEquipment ? 'Equipment listing updated!' : 'New equipment listing published!'
          );
          loadData();
        }}
        initialEquipment={editingEquipment}
      />
    </div>
  );
};
