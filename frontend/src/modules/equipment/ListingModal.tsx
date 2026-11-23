import React, { useState, useEffect } from 'react';
import { X, Tractor, AlertCircle } from 'lucide-react';
import { EquipmentItem, EquipmentCreateInput, EquipmentUpdateInput } from '../../types/equipment';
import { equipmentApi } from '../../services/equipmentApi';

interface ListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (equipment: EquipmentItem) => void;
  initialEquipment?: EquipmentItem | null;
}

const CATEGORIES = [
  'Tractor',
  'Harvester',
  'Rotavator',
  'Seed Drill',
  'Cultivator',
  'Sprayer',
  'Thresher',
  'Irrigation Equipment',
  'Transplanter',
  'Agricultural Drone',
  'Other Equipment',
];

export const ListingModal: React.FC<ListingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialEquipment,
}) => {
  const isEdit = Boolean(initialEquipment);

  const [name, setName] = useState(initialEquipment?.name || '');
  const [category, setCategory] = useState(initialEquipment?.category || 'Tractor');
  const [brand, setBrand] = useState(initialEquipment?.brand || '');
  const [modelName, setModelName] = useState(initialEquipment?.model_name || '');
  const [year, setYear] = useState<number | ''>(initialEquipment?.manufacturing_year || 2023);
  const [imageUrl, setImageUrl] = useState(initialEquipment?.image_url || '');
  const [rentalPrice, setRentalPrice] = useState<number | ''>(initialEquipment?.rental_price || 600);
  const [pricingUnit, setPricingUnit] = useState<'hour' | 'day' | 'acre' | string>(
    initialEquipment?.pricing_unit || 'hour'
  );
  const [securityDeposit, setSecurityDeposit] = useState<number | ''>(
    initialEquipment?.security_deposit || 1000
  );
  const [condition, setCondition] = useState(initialEquipment?.condition || 'Good');
  const [locationName, setLocationName] = useState(initialEquipment?.location_name || 'Nashik, Maharashtra');
  const [latitude, setLatitude] = useState<number | ''>(initialEquipment?.latitude || 20.0);
  const [longitude, setLongitude] = useState<number | ''>(initialEquipment?.longitude || 73.8);
  const [deliveryAvailable, setDeliveryAvailable] = useState<boolean>(
    initialEquipment?.delivery_available || false
  );
  const [deliveryCharge, setDeliveryCharge] = useState<number | ''>(
    initialEquipment?.delivery_charge || 0
  );
  const [operatorProvided, setOperatorProvided] = useState<boolean>(
    initialEquipment?.operator_provided || false
  );
  const [operatorCharge, setOperatorCharge] = useState<number | ''>(
    initialEquipment?.operator_charge || 0
  );
  const [minRentalDuration, setMinRentalDuration] = useState<number | ''>(
    initialEquipment?.min_rental_duration || 1
  );
  const [description, setDescription] = useState(initialEquipment?.description || '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state whenever initialEquipment or isOpen changes
  useEffect(() => {
    if (initialEquipment) {
      setName(initialEquipment.name);
      setCategory(initialEquipment.category);
      setBrand(initialEquipment.brand || '');
      setModelName(initialEquipment.model_name || '');
      setYear(initialEquipment.manufacturing_year || 2023);
      setImageUrl(initialEquipment.image_url || '');
      setRentalPrice(initialEquipment.rental_price);
      setPricingUnit(initialEquipment.pricing_unit);
      setSecurityDeposit(initialEquipment.security_deposit);
      setCondition(initialEquipment.condition);
      setLocationName(initialEquipment.location_name);
      setLatitude(initialEquipment.latitude || 20.0);
      setLongitude(initialEquipment.longitude || 73.8);
      setDeliveryAvailable(initialEquipment.delivery_available);
      setDeliveryCharge(initialEquipment.delivery_charge);
      setOperatorProvided(initialEquipment.operator_provided);
      setOperatorCharge(initialEquipment.operator_charge);
      setMinRentalDuration(initialEquipment.min_rental_duration);
      setDescription(initialEquipment.description || '');
    } else {
      setName('');
      setCategory('Tractor');
      setBrand('');
      setModelName('');
      setYear(2023);
      setImageUrl('');
      setRentalPrice(600);
      setPricingUnit('hour');
      setSecurityDeposit(1000);
      setCondition('Good');
      setLocationName('Nashik, Maharashtra');
      setLatitude(20.0);
      setLongitude(73.8);
      setDeliveryAvailable(false);
      setDeliveryCharge(0);
      setOperatorProvided(false);
      setOperatorCharge(0);
      setMinRentalDuration(1);
      setDescription('');
    }
  }, [initialEquipment, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg('Equipment name is required.');
      return;
    }
    if (!rentalPrice || Number(rentalPrice) <= 0) {
      setErrorMsg('Rental price must be greater than zero.');
      return;
    }
    if (!locationName.trim()) {
      setErrorMsg('Location name is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEdit && initialEquipment) {
        const payload: EquipmentUpdateInput = {
          name,
          category,
          brand: brand || undefined,
          model_name: modelName || undefined,
          manufacturing_year: year ? Number(year) : undefined,
          image_url: imageUrl || undefined,
          rental_price: Number(rentalPrice),
          pricing_unit: pricingUnit,
          security_deposit: Number(securityDeposit) || 0,
          condition,
          location_name: locationName,
          latitude: latitude !== '' ? Number(latitude) : undefined,
          longitude: longitude !== '' ? Number(longitude) : undefined,
          delivery_available: deliveryAvailable,
          delivery_charge: deliveryAvailable ? Number(deliveryCharge) || 0 : 0,
          operator_provided: operatorProvided,
          operator_charge: operatorProvided ? Number(operatorCharge) || 0 : 0,
          min_rental_duration: Number(minRentalDuration) || 1,
          description: description || undefined,
        };
        const updated = await equipmentApi.updateEquipment(initialEquipment.id, payload);
        onSuccess(updated);
      } else {
        const payload: EquipmentCreateInput = {
          name,
          category,
          brand: brand || undefined,
          model_name: modelName || undefined,
          manufacturing_year: year ? Number(year) : undefined,
          image_url:
            imageUrl ||
            'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80',
          rental_price: Number(rentalPrice),
          pricing_unit: pricingUnit,
          security_deposit: Number(securityDeposit) || 0,
          condition,
          location_name: locationName,
          latitude: latitude !== '' ? Number(latitude) : undefined,
          longitude: longitude !== '' ? Number(longitude) : undefined,
          delivery_available: deliveryAvailable,
          delivery_charge: deliveryAvailable ? Number(deliveryCharge) || 0 : 0,
          operator_provided: operatorProvided,
          operator_charge: operatorProvided ? Number(operatorCharge) || 0 : 0,
          min_rental_duration: Number(minRentalDuration) || 1,
          description: description || undefined,
        };
        const created = await equipmentApi.createEquipment(payload);
        onSuccess(created);
      }
      onClose();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setErrorMsg(errorObj.response?.data?.detail || errorObj.message || 'Failed to save equipment listing.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-forest-900 text-white flex items-center justify-between border-b border-forest-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-forest-800 rounded-xl text-emerald-400">
              <Tractor className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base tracking-tight text-white">
                {isEdit ? 'Edit Equipment Listing' : 'List Equipment for Rent'}
              </h3>
              <p className="text-xs text-forest-200">
                Peer-to-peer machinery sharing for community farmers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-forest-200 hover:text-white hover:bg-forest-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Equipment Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mahindra 575 DI (45 HP)"
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 focus:border-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 focus:border-forest-600 outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Brand, Model, Year */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Brand</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. John Deere, Shaktiman"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Model Name / No.</label>
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="e.g. 5050D / SRT-6"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Year</label>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value ? parseInt(e.target.value) : '')}
                placeholder="2022"
                min="1990"
                max="2030"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
          </div>

          {/* Pricing & Units */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Rental Price (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                value={rentalPrice}
                onChange={(e) => setRentalPrice(e.target.value ? parseFloat(e.target.value) : '')}
                required
                min="1"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pricing Unit <span className="text-rose-500">*</span>
              </label>
              <select
                value={pricingUnit}
                onChange={(e) => setPricingUnit(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              >
                <option value="hour">Per Hour (₹/hr)</option>
                <option value="day">Per Day (₹/day)</option>
                <option value="acre">Per Acre (₹/acre)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              >
                <option value="Excellent">Excellent</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
              </select>
            </div>
          </div>

          {/* Security Deposit & Min Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Refundable Deposit (₹)
              </label>
              <input
                type="number"
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value ? parseFloat(e.target.value) : '')}
                min="0"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Min. Rental Duration ({pricingUnit}s)
              </label>
              <input
                type="number"
                value={minRentalDuration}
                onChange={(e) =>
                  setMinRentalDuration(e.target.value ? parseFloat(e.target.value) : '')
                }
                min="0.5"
                step="0.5"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
          </div>

          {/* Location & GPS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Location Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="e.g. Dindori, Nashik"
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Latitude (Optional)</label>
              <input
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value ? parseFloat(e.target.value) : '')}
                placeholder="20.0"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Longitude (Optional)</label>
              <input
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value ? parseFloat(e.target.value) : '')}
                placeholder="73.8"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
              />
            </div>
          </div>

          {/* Delivery & Operator Controls */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <span className="text-xs font-bold text-slate-800">Delivery & Operator Terms</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryAvailable}
                    onChange={(e) => setDeliveryAvailable(e.target.checked)}
                    className="rounded text-forest-700"
                  />
                  Delivery to Farm Available
                </label>
                {deliveryAvailable && (
                  <input
                    type="number"
                    value={deliveryCharge}
                    onChange={(e) =>
                      setDeliveryCharge(e.target.value ? parseFloat(e.target.value) : '')
                    }
                    placeholder="Delivery fee (₹ flat)"
                    min="0"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={operatorProvided}
                    onChange={(e) => setOperatorProvided(e.target.checked)}
                    className="rounded text-forest-700"
                  />
                  Driver / Operator Provided
                </label>
                {operatorProvided && (
                  <input
                    type="number"
                    value={operatorCharge}
                    onChange={(e) =>
                      setOperatorCharge(e.target.value ? parseFloat(e.target.value) : '')
                    }
                    placeholder={`Operator charge (₹/${pricingUnit})`}
                    min="0"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Image & Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Image URL (Web Photo)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://images.unsplash.com/photo-..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Description / Implement Specs
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail horse power, blade counts, fuel efficiency, haulage capacity..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-forest-600 outline-none"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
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
              className="px-6 py-2 bg-forest-800 hover:bg-forest-900 disabled:bg-slate-400 text-white text-xs font-extrabold rounded-xl shadow-sm transition-all"
            >
              {isSubmitting
                ? 'Saving...'
                : isEdit
                ? 'Update Equipment'
                : 'Publish Equipment Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
