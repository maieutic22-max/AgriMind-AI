import React, { useState, useEffect } from 'react';
import {
  Tractor,
  CalendarCheck,
  Briefcase,
  Plus,
} from 'lucide-react';
import { EquipmentMarketplace } from '../modules/equipment/EquipmentMarketplace';
import { FarmerBookingsView } from '../modules/equipment/FarmerBookingsView';
import { OwnerDashboardView } from '../modules/equipment/OwnerDashboardView';
import { ListingModal } from '../modules/equipment/ListingModal';
import { equipmentApi } from '../services/equipmentApi';

export const MarketplacePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'marketplace' | 'my-bookings' | 'owner-hub'>(
    'marketplace'
  );
  const [isListingModalOpen, setIsListingModalOpen] = useState<boolean>(false);
  const [pendingOwnerCount, setPendingOwnerCount] = useState<number>(0);
  const [activeFarmerCount, setActiveFarmerCount] = useState<number>(0);

  // Poll or refresh summary counts for badges
  const loadBadgeCounts = async () => {
    try {
      const [ownerSummary, renterSummary] = await Promise.all([
        equipmentApi.getOwnerDashboard(),
        equipmentApi.getRenterDashboard(),
      ]);
      setPendingOwnerCount(ownerSummary.incoming_requests_pending);
      setActiveFarmerCount(renterSummary.active_rentals + renterSummary.pending_requests);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBadgeCounts();
  }, [activeTab]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-forest-700 bg-forest-50 px-2 py-0.5 rounded-md border border-forest-100">
              Module 1 & 3 · Peer-to-Peer Mechanization
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
              Live Production
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            Farm Equipment Sharing & Rental Marketplace
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Peer-to-peer machinery rental network. Search nearby tractors, harvesters, seed drills, and drones to reduce farm capital expenditures.
          </p>
        </div>

        <button
          onClick={() => setIsListingModalOpen(true)}
          className="px-4 py-2.5 bg-forest-800 hover:bg-forest-900 text-white font-extrabold rounded-xl text-xs transition-all shadow-sm flex items-center gap-2 w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>List My Equipment</span>
        </button>
      </div>

      {/* Main Mode Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-px">
        <button
          onClick={() => setActiveTab('marketplace')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-extrabold border-b-2 transition-all ${
            activeTab === 'marketplace'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Tractor className="w-4 h-4" />
          <span>Find & Rent Machinery</span>
        </button>

        <button
          onClick={() => setActiveTab('my-bookings')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-extrabold border-b-2 transition-all ${
            activeTab === 'my-bookings'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>My Rental Bookings</span>
          {activeFarmerCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
              {activeFarmerCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('owner-hub')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-extrabold border-b-2 transition-all ${
            activeTab === 'owner-hub'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Equipment Owner Hub</span>
          {pendingOwnerCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-500 text-white">
              {pendingOwnerCount}
            </span>
          )}
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'marketplace' && (
        <EquipmentMarketplace
          onOpenMyBookings={() => setActiveTab('my-bookings')}
          onOpenOwnerHub={() => setActiveTab('owner-hub')}
        />
      )}

      {activeTab === 'my-bookings' && (
        <FarmerBookingsView onBrowseMarketplace={() => setActiveTab('marketplace')} />
      )}

      {activeTab === 'owner-hub' && <OwnerDashboardView />}

      {/* Listing Modal Trigger */}
      <ListingModal
        isOpen={isListingModalOpen}
        onClose={() => setIsListingModalOpen(false)}
        onSuccess={() => {
          loadBadgeCounts();
        }}
      />
    </div>
  );
};
