import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Filter,
  Tractor,
  MapPin,
  Truck,
  UserCheck,
  ArrowUpDown,
  RefreshCw,
  Plus,
  Check,
} from 'lucide-react';
import { EquipmentItem, EquipmentCategoryCount, EquipmentFilterParams } from '../../types/equipment';
import { equipmentApi } from '../../services/equipmentApi';
import { EquipmentDetailModal } from './EquipmentDetailModal';
import { BookingModal } from './BookingModal';
import { ListingModal } from './ListingModal';

interface EquipmentMarketplaceProps {
  onOpenMyBookings: () => void;
  onOpenOwnerHub: () => void;
}

export const EquipmentMarketplace: React.FC<EquipmentMarketplaceProps> = ({
  onOpenMyBookings,
}) => {
  const [equipmentList, setEquipmentList] = useState<EquipmentItem[]>([]);
  const [categories, setCategories] = useState<EquipmentCategoryCount[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pricingUnitFilter, setPricingUnitFilter] = useState<string>('');
  const [conditionFilter, setConditionFilter] = useState<string>('');
  const [deliveryOnly, setDeliveryOnly] = useState<boolean>(false);
  const [operatorOnly, setOperatorOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'distance'>('newest');
  const [minPrice, setMinPrice] = useState<number | ''>('');
  const [maxPrice, setMaxPrice] = useState<number | ''>('');
  const [showFiltersDrawer, setShowFiltersDrawer] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedEquipmentForDetail, setSelectedEquipmentForDetail] = useState<EquipmentItem | null>(null);
  const [selectedEquipmentForBooking, setSelectedEquipmentForBooking] = useState<EquipmentItem | null>(null);
  const [isListingModalOpen, setIsListingModalOpen] = useState<boolean>(false);
  const [bookingToast, setBookingToast] = useState<string | null>(null);

  // Load categories and equipment
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: EquipmentFilterParams = {
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        search: searchQuery.trim() || undefined,
        pricing_unit: pricingUnitFilter || undefined,
        condition: conditionFilter || undefined,
        delivery_available: deliveryOnly ? true : undefined,
        operator_provided: operatorOnly ? true : undefined,
        min_price: minPrice !== '' ? Number(minPrice) : undefined,
        max_price: maxPrice !== '' ? Number(maxPrice) : undefined,
        sort_by: sortBy,
        is_available: true,
      };

      const [cats, items] = await Promise.all([
        equipmentApi.getCategories(),
        equipmentApi.listEquipment(params),
      ]);
      setCategories(cats);
      setEquipmentList(items);
    } catch (err) {
      console.error('Error fetching equipment:', err);
    } finally {
      setIsLoading(false);
    }
  }, [
    selectedCategory,
    searchQuery,
    pricingUnitFilter,
    conditionFilter,
    deliveryOnly,
    operatorOnly,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const totalMachinesCount = categories.reduce((sum, c) => sum + c.count, 0);

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {bookingToast && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center justify-between text-xs text-emerald-900 shadow-sm animate-fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <strong>Rental Request Successfully Submitted!</strong>
              <div className="text-[11px] text-emerald-700 mt-0.5">
                The machinery owner will review and confirm your requested schedule. Track status under{' '}
                <button
                  onClick={onOpenMyBookings}
                  className="font-bold underline text-emerald-800 hover:text-emerald-950"
                >
                  My Bookings
                </button>
                .
              </div>
            </div>
          </div>
          <button
            onClick={() => setBookingToast(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Search, Filters & Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search machinery, tractor model, implement brand, or village..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-forest-600 focus:border-forest-600 outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            )}
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc' | 'distance')}
                className="appearance-none bg-slate-50 border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-700 py-2 pl-3 pr-8 rounded-xl outline-none cursor-pointer"
              >
                <option value="newest">Recently Listed</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="distance">Nearest Distance</option>
              </select>
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Filters Toggle Button */}
            <button
              onClick={() => setShowFiltersDrawer(!showFiltersDrawer)}
              className={`px-3 py-2 border rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                showFiltersDrawer || pricingUnitFilter || conditionFilter || deliveryOnly || operatorOnly
                  ? 'bg-forest-900 border-forest-900 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>

            {/* List Equipment Shortcut */}
            <button
              onClick={() => setIsListingModalOpen(true)}
              className="px-4 py-2 bg-forest-800 hover:bg-forest-900 text-white font-extrabold rounded-xl text-xs transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> List Equipment
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {showFiltersDrawer && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-slate-50/70 p-3 rounded-xl">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Pricing Unit
              </label>
              <select
                value={pricingUnitFilter}
                onChange={(e) => setPricingUnitFilter(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
              >
                <option value="">Any Unit</option>
                <option value="hour">Hourly (₹/hr)</option>
                <option value="day">Daily (₹/day)</option>
                <option value="acre">Per Acre (₹/acre)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Condition
              </label>
              <select
                value={conditionFilter}
                onChange={(e) => setConditionFilter(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs"
              >
                <option value="">Any Condition</option>
                <option value="Excellent">Excellent</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Price Range (₹)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="Min"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value ? parseFloat(e.target.value) : '')}
                  className="w-1/2 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  placeholder="Max"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value ? parseFloat(e.target.value) : '')}
                  className="w-1/2 p-2 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-semibold">
                <input
                  type="checkbox"
                  checked={deliveryOnly}
                  onChange={(e) => setDeliveryOnly(e.target.checked)}
                  className="rounded text-forest-700"
                />
                Field Delivery Available
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-semibold">
                <input
                  type="checkbox"
                  checked={operatorOnly}
                  onChange={(e) => setOperatorOnly(e.target.checked)}
                  className="rounded text-forest-700"
                />
                Operator Provided
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Category Pills Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
            selectedCategory === 'all'
              ? 'bg-forest-900 text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <span>All Machinery</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              selectedCategory === 'all' ? 'bg-forest-800 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {totalMachinesCount}
          </span>
        </button>

        {categories.map((cat) => (
          <button
            key={cat.category}
            onClick={() => setSelectedCategory(cat.category)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              selectedCategory === cat.category
                ? 'bg-forest-900 text-white shadow-xs'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <span>{cat.category}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                selectedCategory === cat.category
                  ? 'bg-forest-800 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cat.count}
            </span>
          </button>
        ))}
      </div>

      {/* Equipment Cards Grid */}
      {isLoading ? (
        <div className="p-16 text-center bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
          <p className="text-xs text-slate-500 font-semibold">Loading available machinery...</p>
        </div>
      ) : equipmentList.length === 0 ? (
        <div className="p-16 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <Tractor className="w-12 h-12 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-800">No machinery matching your filters</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try resetting your search query, adjusting your price limits, or selecting a broader category.
          </p>
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
              setPricingUnitFilter('');
              setConditionFilter('');
              setDeliveryOnly(false);
              setOperatorOnly(false);
              setMinPrice('');
              setMaxPrice('');
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {equipmentList.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between overflow-hidden group"
            >
              {/* Image & Category Banner */}
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Tractor className="w-12 h-12" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />

                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-white/95 text-forest-900 shadow-xs">
                    {item.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                    {item.condition}
                  </span>
                </div>

                <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
                  <div>
                    <div className="text-[11px] font-medium text-slate-200">
                      {item.brand ? `${item.brand} ` : ''}
                      {item.model_name || ''}
                    </div>
                  </div>
                  {item.distance_km !== null && item.distance_km !== undefined && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/90 text-forest-950">
                      {item.distance_km} km away
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <h3 className="font-extrabold text-sm text-slate-900 leading-snug group-hover:text-forest-800 transition-colors">
                    {item.name}
                  </h3>
                  <div className="flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{item.location_name}</span>
                  </div>

                  {item.description && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">
                      {item.description}
                    </p>
                  )}
                </div>

                {/* Badges: Delivery & Operator */}
                <div className="pt-2 border-t border-slate-100 flex items-center gap-3 text-[11px] text-slate-600">
                  <span
                    className={`flex items-center gap-1 ${
                      item.delivery_available ? 'text-emerald-700 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {item.delivery_available ? 'Delivery' : 'No delivery'}
                  </span>
                  <span>·</span>
                  <span
                    className={`flex items-center gap-1 ${
                      item.operator_provided ? 'text-emerald-700 font-bold' : 'text-slate-400'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {item.operator_provided ? 'Operator' : 'Self-run'}
                  </span>
                </div>

                {/* Price and Action Controls */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-lg font-black text-forest-900">
                      ₹{item.rental_price}
                      <span className="text-xs font-semibold text-slate-500">
                        {' '}
                        / {item.pricing_unit}
                      </span>
                    </div>
                    {item.security_deposit > 0 && (
                      <div className="text-[10px] text-slate-400">
                        ₹{item.security_deposit} deposit
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setSelectedEquipmentForDetail(item)}
                      className="px-2.5 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
                      title="Inspect Specifications"
                    >
                      Details
                    </button>
                    <button
                      onClick={() => setSelectedEquipmentForBooking(item)}
                      disabled={!item.is_available}
                      className="px-3.5 py-2 bg-forest-800 hover:bg-forest-900 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-xl transition-all shadow-xs"
                    >
                      Book Now
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <EquipmentDetailModal
        equipment={selectedEquipmentForDetail}
        isOpen={Boolean(selectedEquipmentForDetail)}
        onClose={() => setSelectedEquipmentForDetail(null)}
        onRequestBooking={(eq) => {
          setSelectedEquipmentForDetail(null);
          setSelectedEquipmentForBooking(eq);
        }}
      />

      {/* Booking Modal */}
      <BookingModal
        equipment={selectedEquipmentForBooking}
        isOpen={Boolean(selectedEquipmentForBooking)}
        onClose={() => setSelectedEquipmentForBooking(null)}
        onSuccess={(booking) => {
          setBookingToast(`Booking request submitted for ${booking.equipment_name}`);
        }}
      />

      {/* Listing Modal */}
      <ListingModal
        isOpen={isListingModalOpen}
        onClose={() => setIsListingModalOpen(false)}
        onSuccess={() => {
          fetchData();
        }}
      />
    </div>
  );
};
