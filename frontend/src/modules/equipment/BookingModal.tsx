import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  AlertCircle,
  Truck,
  UserCheck,
  ShieldCheck,
  QrCode,
  Copy,
  Check,
  Upload,
  ArrowLeft,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  EquipmentItem,
  BookingRecord,
  BookedSlot,
  OwnerPaymentDetailsPublic,
} from '../../types/equipment';
import { equipmentApi } from '../../services/equipmentApi';

interface BookingModalProps {
  equipment: EquipmentItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (booking: BookingRecord) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  equipment,
  isOpen,
  onClose,
  onSuccess,
}) => {
  // Default to tomorrow 8:00 AM to 2:00 PM
  const getTomorrowDateStr = (daysAhead = 1, hours = 8) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setHours(hours, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  };

  const [step, setStep] = useState<'details' | 'payment'>('details');

  // Step 1: Booking Details
  const [startDate, setStartDate] = useState(getTomorrowDateStr(1, 8));
  const [endDate, setEndDate] = useState(getTomorrowDateStr(1, 14));
  const [duration, setDuration] = useState<number>(6);
  const [deliveryRequested, setDeliveryRequested] = useState<boolean>(false);
  const [operatorRequested, setOperatorRequested] = useState<boolean>(false);
  const [purpose, setPurpose] = useState<string>('Tillage / Field preparation');
  const [farmLocation, setFarmLocation] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 2: Payment Proof Details
  const [ownerPaymentDetails, setOwnerPaymentDetails] = useState<OwnerPaymentDetailsPublic | null>(null);
  const [isLoadingPaymentDetails, setIsLoadingPaymentDetails] = useState<boolean>(false);
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);

  // Reset modal state on open
  useEffect(() => {
    if (isOpen) {
      setStep('details');
      setErrorMsg(null);
      setUtrNumber('');
      setReceiptFile(null);
      setReceiptPreview(null);
      setPaymentNotes('');
      setCopiedUpi(false);
    }
  }, [isOpen]);

  // Load confirmed booked slots for calendar transparency
  useEffect(() => {
    if (equipment?.id && isOpen) {
      equipmentApi
        .getBookedSlots(equipment.id)
        .then((slots) => setBookedSlots(slots))
        .catch(() => setBookedSlots([]));
    }
  }, [equipment?.id, isOpen]);

  // Recalculate duration whenever start or end date changes
  useEffect(() => {
    if (startDate && endDate && equipment) {
      const s = new Date(startDate).getTime();
      const e = new Date(endDate).getTime();
      if (e > s) {
        const diffHours = Math.max(1, Math.round((e - s) / (1000 * 60 * 60)));
        if (equipment.pricing_unit === 'day') {
          const diffDays = Math.max(1, Math.round(diffHours / 24));
          setDuration(diffDays);
        } else if (equipment.pricing_unit === 'acre') {
          // Keep duration as acres
        } else {
          setDuration(diffHours);
        }
      }
    }
  }, [startDate, endDate, equipment]);

  if (!isOpen || !equipment) return null;

  // Pricing calculations
  const baseRate = equipment.rental_price;
  const basePrice = Math.round(baseRate * duration);
  const deliveryCost = deliveryRequested && equipment.delivery_available ? equipment.delivery_charge : 0;
  const operatorCost =
    operatorRequested && equipment.operator_provided
      ? equipment.operator_charge * duration
      : 0;
  const securityDeposit = equipment.security_deposit || 0;
  const totalPayable = basePrice + deliveryCost + operatorCost;

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const sTime = new Date(startDate).getTime();
    const eTime = new Date(endDate).getTime();
    const nowTime = new Date().getTime();

    if (sTime < nowTime - 1000 * 60 * 15) {
      setErrorMsg('Start time cannot be in the past.');
      return;
    }
    if (eTime <= sTime) {
      setErrorMsg('End time must be after the start time.');
      return;
    }
    if (duration <= 0) {
      setErrorMsg('Duration must be greater than zero.');
      return;
    }
    if (equipment.min_rental_duration && duration < equipment.min_rental_duration) {
      setErrorMsg(
        `Minimum rental duration for this machinery is ${equipment.min_rental_duration} ${equipment.pricing_unit}(s).`
      );
      return;
    }

    // Set initial amount to total payable
    setAmountPaid(totalPayable);

    // Fetch owner's payment profile
    setIsLoadingPaymentDetails(true);
    try {
      const details = await equipmentApi.getOwnerPaymentDetails(equipment.owner_id);
      setOwnerPaymentDetails(details);
      setStep('payment');
    } catch {
      setOwnerPaymentDetails({
        owner_id: equipment.owner_id,
        owner_name: equipment.owner_name,
        is_configured: false,
      });
      setStep('payment');
    } finally {
      setIsLoadingPaymentDetails(false);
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
      const validExtensions = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (!validExtensions.includes(file.type)) {
        setErrorMsg('Invalid file format. Please upload PNG, JPG, or WEBP.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('Receipt screenshot must be under 5 MB.');
        return;
      }
      setReceiptFile(file);
      setReceiptPreview(URL.createObjectURL(file));
      setErrorMsg(null);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanUtr = utrNumber.trim();
    if (!cleanUtr || cleanUtr.length < 4) {
      setErrorMsg('Please enter a valid UPI transaction reference / UTR (min 4 characters).');
      return;
    }
    if (!receiptFile) {
      setErrorMsg('Please upload a screenshot of your UPI payment receipt.');
      return;
    }
    if (amountPaid <= 0) {
      setErrorMsg('Please specify the amount paid.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Create booking in backend
      const booking = await equipmentApi.createBooking({
        equipment_id: equipment.id,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        duration,
        pricing_unit: equipment.pricing_unit,
        delivery_requested: deliveryRequested,
        operator_requested: operatorRequested,
        purpose,
        farm_location: farmLocation || equipment.location_name,
        notes,
      });

      // 2. Submit payment proof
      await equipmentApi.submitPaymentProof(
        booking.id,
        {
          transaction_reference: cleanUtr,
          amount: amountPaid,
          notes: paymentNotes || undefined,
        },
        receiptFile
      );

      // 3. Complete and notify parent
      onSuccess(booking);
      onClose();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      const msg = errorObj.response?.data?.detail || errorObj.message || 'Failed to submit payment proof.';
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between border-b border-emerald-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-800/80 rounded-xl text-emerald-300">
              {step === 'details' ? <Calendar className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight text-white flex items-center gap-2">
                <span>Request Equipment Rental</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-200 border border-emerald-700">
                  {step === 'details' ? 'Step 1 of 2: Schedule' : 'Step 2 of 2: UPI Payment'}
                </span>
              </h3>
              <p className="text-xs text-emerald-200">
                {equipment.name} · {equipment.location_name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {step === 'details' ? (
          <form onSubmit={handleProceedToPayment} className="p-6 overflow-y-auto space-y-5 flex-1">
            {errorMsg && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Machine Quick Specs Banner */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Listed Pricing Rate
                </span>
                <div className="text-lg font-extrabold text-slate-900">
                  ₹{equipment.rental_price}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    / {equipment.pricing_unit}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Condition: <span className="font-bold text-slate-800">{equipment.condition}</span> ·
                  Owner: <span className="font-semibold text-slate-800">{equipment.owner_name}</span>
                </p>
              </div>
              {equipment.image_url && (
                <img
                  src={equipment.image_url}
                  alt={equipment.name}
                  className="w-20 h-16 object-cover rounded-lg border border-slate-200 shadow-xs"
                />
              )}
            </div>

            {/* Reserved Schedule Warnings */}
            {bookedSlots.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-800">
                  <Clock className="w-3.5 h-3.5" /> Confirmed Bookings for this Machinery:
                </div>
                <ul className="list-disc list-inside text-[11px] text-amber-700 space-y-0.5 pl-1">
                  {bookedSlots.map((s, idx) => (
                    <li key={idx}>
                      {new Date(s.start_date).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      —{' '}
                      {new Date(s.end_date).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Rental Dates & Timing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rental Start Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rental End Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            {/* Duration in Unit */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Estimated Duration ({equipment.pricing_unit}s){' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={equipment.min_rental_duration || 1}
                step="0.5"
                value={duration}
                onChange={(e) => setDuration(parseFloat(e.target.value) || 1)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
              {equipment.min_rental_duration && (
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Minimum required duration: {equipment.min_rental_duration} {equipment.pricing_unit}(s)
                </span>
              )}
            </div>

            {/* Add-on Services: Delivery & Operator */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-800">Add-on Preferences</span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Delivery Option */}
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    deliveryRequested
                      ? 'border-emerald-600 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  } ${!equipment.delivery_available ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    disabled={!equipment.delivery_available}
                    checked={deliveryRequested}
                    onChange={(e) => setDeliveryRequested(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900 flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5 text-emerald-700" /> Field Delivery
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {equipment.delivery_available
                        ? `+₹${equipment.delivery_charge} flat fee`
                        : 'Not offered by owner'}
                    </div>
                  </div>
                </label>

                {/* Operator Option */}
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    operatorRequested
                      ? 'border-emerald-600 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  } ${!equipment.operator_provided ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    disabled={!equipment.operator_provided}
                    checked={operatorRequested}
                    onChange={(e) => setOperatorRequested(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> Skilled Operator
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {equipment.operator_provided
                        ? `+₹${equipment.operator_charge}/${equipment.pricing_unit}`
                        : 'Self-driven / Not provided'}
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Purpose & Farm Location */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Farming Activity / Purpose
                </label>
                <input
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Sowing maize, spraying insecticide"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Destination Farm / Plot Address
                </label>
                <input
                  type="text"
                  value={farmLocation}
                  onChange={(e) => setFarmLocation(e.target.value)}
                  placeholder="e.g. Dindori Farm Gat No. 45"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Instructions or Notes for Owner (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please bring 6-feet blades, field is accessible from main highway."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
            </div>

            {/* Transparent Price Summary Card */}
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
              <div className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider flex items-center justify-between">
                <span>Rental Cost Breakdown</span>
                <span className="text-[10px] font-bold text-emerald-700 lowercase">
                  ({duration} {equipment.pricing_unit}s)
                </span>
              </div>
              <div className="text-xs space-y-1.5 text-slate-700 pt-1">
                <div className="flex justify-between">
                  <span>
                    Base Machinery Charge (₹{baseRate} × {duration})
                  </span>
                  <span className="font-semibold text-slate-900">₹{basePrice.toLocaleString()}</span>
                </div>
                {deliveryRequested && deliveryCost > 0 && (
                  <div className="flex justify-between">
                    <span>Field Delivery Charge</span>
                    <span className="font-semibold text-slate-900">
                      ₹{deliveryCost.toLocaleString()}
                    </span>
                  </div>
                )}
                {operatorRequested && operatorCost > 0 && (
                  <div className="flex justify-between">
                    <span>Skilled Operator Fee</span>
                    <span className="font-semibold text-slate-900">
                      ₹{operatorCost.toLocaleString()}
                    </span>
                  </div>
                )}
                {securityDeposit > 0 && (
                  <div className="flex justify-between text-slate-500 text-[11px] pt-1 border-t border-emerald-100">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Refundable Security
                      Deposit
                    </span>
                    <span>₹{securityDeposit.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-emerald-950 pt-2 border-t border-emerald-200">
                  <span>Total Payable</span>
                  <span className="text-base text-emerald-800">
                    ₹{totalPayable.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoadingPaymentDetails}
                className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-extrabold rounded-xl shadow-sm transition-all flex items-center gap-2"
              >
                <span>{isLoadingPaymentDetails ? 'Loading Payment...' : 'Proceed to UPI Payment'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        ) : (
          /* STEP 2: MANUAL UPI QR PAYMENT & RECEIPT SUBMISSION */
          <form onSubmit={handleFinalSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
            {errorMsg && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Owner Payment Profile Card */}
            {!ownerPaymentDetails?.is_configured ? (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl text-xs text-amber-900 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600" /> Owner Payment Profile Pending
                </div>
                <p className="text-[11px] text-amber-700">
                  The equipment owner ({equipment.owner_name}) has not configured their UPI payment details yet.
                  You may still enter transaction details if you received their UPI information offline, or contact the owner before proceeding.
                </p>
              </div>
            ) : (
              <div className="p-4 bg-gradient-to-br from-emerald-50 to-teal-50/50 border border-emerald-200 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-emerald-800 tracking-wider">
                      Owner UPI Payment Details
                    </span>
                    <h4 className="font-extrabold text-sm text-slate-900">
                      {ownerPaymentDetails.account_name || ownerPaymentDetails.owner_name}
                    </h4>
                  </div>
                  <div className="px-3 py-1 bg-emerald-100 text-emerald-800 font-extrabold text-xs rounded-full border border-emerald-300">
                    Amount: ₹{totalPayable.toLocaleString()}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  {/* QR Code */}
                  <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-emerald-200 shadow-xs">
                    {ownerPaymentDetails.qr_code_url ? (
                      <img
                        src={ownerPaymentDetails.qr_code_url}
                        alt="Owner UPI QR Code"
                        className="w-36 h-36 object-contain rounded-lg border border-slate-100"
                      />
                    ) : (
                      <div className="w-36 h-36 flex flex-col items-center justify-center bg-slate-100 rounded-lg text-slate-400">
                        <QrCode className="w-12 h-12 stroke-[1.5]" />
                        <span className="text-[10px] mt-1">QR not uploaded</span>
                      </div>
                    )}
                    <span className="text-[10px] text-slate-500 font-medium mt-2">
                      Scan with PhonePe, GPay, Paytm, or BHIM
                    </span>
                  </div>

                  {/* UPI ID & Instructions */}
                  <div className="space-y-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500">
                        Owner UPI ID
                      </span>
                      <div className="flex items-center gap-2 mt-1">
                        <code className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 select-all flex-1 truncate">
                          {ownerPaymentDetails.upi_id}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 shadow-xs shrink-0"
                        >
                          {copiedUpi ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {ownerPaymentDetails.payment_instructions && (
                      <div className="p-2.5 bg-white/80 rounded-xl border border-emerald-200 text-[11px] text-slate-700">
                        <span className="font-bold text-emerald-900 block mb-0.5">
                          Owner Remarks:
                        </span>
                        {ownerPaymentDetails.payment_instructions}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600 flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        Complete the transfer in your UPI app, then enter the reference ID below and attach the receipt screenshot.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Proof Input Fields */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    UPI Reference ID / UTR Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value)}
                    required
                    placeholder="e.g. 432198765432 or UPI Ref ID"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none font-mono"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Found on your payment confirmation screen in Google Pay / PhonePe / Paytm.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Amount Paid (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(parseFloat(e.target.value) || 0)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none font-bold"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Expected total: ₹{totalPayable.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Receipt File Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Upload Payment Screenshot / Receipt <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <label className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 cursor-pointer transition-colors flex items-center gap-2">
                    <Upload className="w-4 h-4 text-emerald-700" />
                    <span>{receiptFile ? 'Change Receipt File' : 'Select Screenshot (PNG, JPG, WEBP)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {receiptFile && (
                    <span className="text-xs text-slate-700 truncate max-w-xs font-semibold">
                      {receiptFile.name} ({(receiptFile.size / 1024).toFixed(1)} KB)
                    </span>
                  )}
                </div>
                {receiptPreview && (
                  <div className="mt-2 p-2 bg-slate-50 border border-slate-200 rounded-xl inline-block">
                    <img
                      src={receiptPreview}
                      alt="Receipt Preview"
                      className="h-28 object-contain rounded-lg border border-slate-200"
                    />
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. Paid via Google Pay from HDFC Bank account"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            {/* Mandatory Explicit Disclaimer */}
            <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-extrabold text-amber-950 uppercase tracking-wide text-[10px]">
                  Important Booking & Payment Policy
                </span>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  <strong>Your booking is not confirmed yet.</strong> Uploading payment proof does not guarantee booking approval. The equipment owner must verify that the payment has been received before the booking is confirmed.
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep('details')}
                disabled={isSubmitting}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Details</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-extrabold rounded-xl shadow-sm transition-all flex items-center gap-2"
                >
                  {isSubmitting ? 'Submitting Payment Proof...' : 'Submit Payment Proof'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
