import React from 'react';
import {
  X,
  Tractor,
  MapPin,
  Calendar,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { EquipmentItem } from '../../types/equipment';

interface EquipmentDetailModalProps {
  equipment: EquipmentItem | null;
  isOpen: boolean;
  onClose: () => void;
  onRequestBooking: (equipment: EquipmentItem) => void;
}

export const EquipmentDetailModal: React.FC<EquipmentDetailModalProps> = ({
  equipment,
  isOpen,
  onClose,
  onRequestBooking,
}) => {
  if (!isOpen || !equipment) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header with image */}
        <div className="relative h-56 bg-slate-900 overflow-hidden">
          {equipment.image_url ? (
            <img
              src={equipment.image_url}
              alt={equipment.name}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-forest-900 text-forest-200">
              <Tractor className="w-16 h-16" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/40 to-transparent" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 bg-slate-900/70 hover:bg-slate-900 text-white rounded-full transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Badges on image */}
          <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between">
            <div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500 text-forest-950 tracking-wider">
                {equipment.category}
              </span>
              <h2 className="text-xl font-extrabold text-white mt-1.5 drop-shadow-sm">
                {equipment.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-200 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>{equipment.location_name}</span>
                {equipment.distance_km !== null && equipment.distance_km !== undefined && (
                  <span className="font-semibold text-emerald-300">
                    ({equipment.distance_km} km away)
                  </span>
                )}
              </div>
            </div>

            <div className="text-right">
              <div className="text-2xl font-black text-white">₹{equipment.rental_price}</div>
              <div className="text-[11px] text-slate-300">per {equipment.pricing_unit}</div>
            </div>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Key Specifications Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl text-center">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Condition</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">{equipment.condition}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Brand</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                {equipment.brand || 'Standard'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Model / Year</div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                {equipment.model_name || 'N/A'} {equipment.manufacturing_year ? `(${equipment.manufacturing_year})` : ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Completed Jobs</div>
              <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                {equipment.total_bookings_count} rentals
              </div>
            </div>
          </div>

          {/* Description */}
          {equipment.description && (
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                Equipment Description & Capabilities
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed bg-white border border-slate-100 p-3 rounded-xl">
                {equipment.description}
              </p>
            </div>
          )}

          {/* Services Available */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Included Terms & Options
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 border border-slate-200 rounded-xl flex items-center gap-3">
                <Truck
                  className={`w-5 h-5 ${
                    equipment.delivery_available ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">Field Delivery</div>
                  <div className="text-[11px] text-slate-500">
                    {equipment.delivery_available
                      ? `Available for ₹${equipment.delivery_charge} flat fee`
                      : 'Self pickup / Not offered'}
                  </div>
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded-xl flex items-center gap-3">
                <UserCheck
                  className={`w-5 h-5 ${
                    equipment.operator_provided ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">Skilled Operator</div>
                  <div className="text-[11px] text-slate-500">
                    {equipment.operator_provided
                      ? `Provided for ₹${equipment.operator_charge} / ${equipment.pricing_unit}`
                      : 'Self-operated'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Owner Info & Deposit */}
          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-emerald-950">
                Equipment Owner: {equipment.owner_name}
              </div>
              {equipment.owner_phone && (
                <div className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                  Contact: {equipment.owner_phone}
                </div>
              )}
              <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Security deposit: ₹{equipment.security_deposit || 0} (Refundable upon inspection)
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Verified Provider
              </span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Minimum rental</div>
            <div className="text-xs font-bold text-slate-800">
              {equipment.min_rental_duration} {equipment.pricing_unit}(s)
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 transition-colors"
            >
              Close
            </button>
            <button
              onClick={() => {
                onClose();
                onRequestBooking(equipment);
              }}
              disabled={!equipment.is_available}
              className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-extrabold rounded-xl shadow-sm transition-all flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Request Booking
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
