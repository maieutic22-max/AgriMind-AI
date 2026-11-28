import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Calendar,
  Video,
  Sparkles,
  Star,
  CheckCircle2,
  Building,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { expertApi } from './assistantApi';
import type { AgriculturalExpert, ExpertAvailability, ExpertConsultation } from './types';


const SPECIALIZATIONS = [
  { id: 'ALL', label: 'All Specialists' },
  { id: 'Pathology', label: 'Plant Pathology & Diseases' },
  { id: 'Soil', label: 'Soil Science & Fertilizers' },
  { id: 'Entomology', label: 'Insect Pests & IPM' },
  { id: 'Irrigation', label: 'Drip & Micro Irrigation' },
  { id: 'Organic', label: 'Organic & Natural Farming' },
];

export const ExpertConsultationPanel: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'specialists' | 'consultations'>('specialists');
  const [experts, setExperts] = useState<AgriculturalExpert[]>([]);
  const [consultations, setConsultations] = useState<ExpertConsultation[]>([]);
  const [selectedSpecialization, setSelectedSpecialization] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Problem Recommender state
  const [problemQuery, setProblemQuery] = useState<string>('');
  const [recommendedExperts, setRecommendedExperts] = useState<AgriculturalExpert[] | null>(null);
  const [recommending, setRecommending] = useState<boolean>(false);

  // Booking Modal / Drawer state
  const [selectedExpert, setSelectedExpert] = useState<AgriculturalExpert | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [availability, setAvailability] = useState<ExpertAvailability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(false);
  const [chosenSlot, setChosenSlot] = useState<string>('');
  const [consultTopic, setConsultTopic] = useState<string>('');
  const [cropName, setCropName] = useState<string>('');
  const [bookingLoading, setBookingLoading] = useState<boolean>(false);
  const [bookingSuccessMsg, setBookingSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, [selectedSpecialization]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [expertsRes, consultRes] = await Promise.allSettled([
        expertApi.searchExperts(selectedSpecialization !== 'ALL' ? { specialization: selectedSpecialization } : undefined),
        expertApi.getFarmerConsultations(),
      ]);
      if (expertsRes.status === 'fulfilled') {
        setExperts(expertsRes.value || []);
      }
      if (consultRes.status === 'fulfilled') {
        setConsultations(consultRes.value || []);
      }
    } catch (err) {
      console.error('Failed loading experts data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRecommendSpecialist = async () => {
    if (!problemQuery.trim()) return;
    setRecommending(true);
    try {
      const recs = await expertApi.recommendExperts({ problemDescription: problemQuery });
      setRecommendedExperts(recs || []);
    } catch (err) {
      console.error('Failed to recommend expert:', err);
    } finally {
      setRecommending(false);
    }
  };

  const handleOpenBooking = async (expert: AgriculturalExpert) => {
    setSelectedExpert(expert);
    setBookingSuccessMsg(null);
    setChosenSlot('');
    loadAvailability(expert.expert_id, selectedDate);
  };

  const loadAvailability = async (expertId: string, dateStr: string) => {
    setAvailabilityLoading(true);
    try {
      const avail = await expertApi.getExpertAvailability(expertId, dateStr);
      setAvailability(avail);
      if (avail?.available_slots?.length > 0) {
        setChosenSlot(avail.available_slots[0]);
      } else {
        setChosenSlot('');
      }
    } catch (err) {
      console.error('Failed checking availability:', err);
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    if (selectedExpert) {
      loadAvailability(selectedExpert.expert_id, newDate);
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedExpert || !chosenSlot) return;
    setBookingLoading(true);
    try {
      await expertApi.bookConsultation({
        expert_id: selectedExpert.expert_id,
        scheduled_date: selectedDate,
        time_slot: chosenSlot,
        topic: consultTopic || `${selectedExpert.specialization} Advisory`,
        crop_name: cropName || selectedExpert.crops_handled[0],
        consultation_type: 'VIDEO_CALL',
      });
      setBookingSuccessMsg(`Consultation confirmed with ${selectedExpert.name} for ${selectedDate} at ${chosenSlot}!`);
      // Reload consultations
      const consultData = await expertApi.getFarmerConsultations();
      setConsultations(consultData || []);
    } catch (err) {
      console.error('Failed booking consultation:', err);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleCancelConsultation = async (consultId: string) => {
    if (!window.confirm('Are you sure you want to cancel this scheduled consultation?')) return;
    try {
      await expertApi.cancelConsultation(consultId, 'Farmer requested cancellation');
      const consultData = await expertApi.getFarmerConsultations();
      setConsultations(consultData || []);
    } catch (err) {
      console.error('Failed cancelling consultation:', err);
    }
  };

  const displayList = recommendedExperts !== null ? recommendedExperts : experts;
  const filteredExperts = displayList.filter((e) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      e.name.toLowerCase().includes(term) ||
      e.specialization.toLowerCase().includes(term) ||
      e.institution.toLowerCase().includes(term) ||
      e.crops_handled.some((c) => c.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* ── Sub Navigation Header ── */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Agricultural Expert Advisory &amp; Video Consultation
            </h3>
            <p className="text-xs text-slate-500">
              Direct peer-to-peer appointments with verified scientists from ICAR-IIHR, UAS GKVK, and district KVKs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('specialists')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubTab === 'specialists' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Specialist Directory ({experts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('consultations')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubTab === 'consultations' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Consultations ({consultations.filter((c) => c.status === 'CONFIRMED').length})
          </button>
        </div>
      </div>

      {/* ── VIEW: SPECIALISTS DIRECTORY ── */}
      {activeSubTab === 'specialists' && (
        <div className="space-y-4">
          {/* AI Symptom Recommender Bar */}
          <div className="bg-gradient-to-r from-emerald-50/60 to-blue-50/60 p-4 rounded-2xl border border-emerald-200/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                <span>Describe Crop Problem &amp; Auto-Match Specialist</span>
              </span>
              {recommendedExperts !== null && (
                <button
                  type="button"
                  onClick={() => setRecommendedExperts(null)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline"
                >
                  Clear filter &amp; view all
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. Tomato leaf curl virus with yellow mosaic; or low soil nitrogen and DAP schedule..."
                value={problemQuery}
                onChange={(e) => setProblemQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleRecommendSpecialist()}
                className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={handleRecommendSpecialist}
                disabled={recommending || !problemQuery.trim()}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
              >
                <span>{recommending ? 'Matching...' : 'Match Specialist'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search scientists by name, crop, or keywords..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {SPECIALIZATIONS.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => {
                    setSelectedSpecialization(spec.id);
                    setRecommendedExperts(null);
                  }}
                  className={`px-3 py-2 text-xs font-medium rounded-xl whitespace-nowrap transition-colors border ${
                    selectedSpecialization === spec.id
                      ? 'bg-blue-800 text-white border-blue-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {spec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Expert Cards Grid */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading verified agricultural scientists...</div>
          ) : filteredExperts.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 p-6">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500 font-medium">No agricultural experts matched your criteria.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredExperts.map((exp) => (
                <div
                  key={exp.expert_id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3.5 hover:shadow transition-shadow flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-slate-900">{exp.name}</span>
                          <span className="flex items-center text-amber-500 text-xs font-bold gap-0.5">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>{exp.rating}</span>
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-emerald-800 mt-0.5">{exp.title}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Building className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{exp.institution}</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-[10px]">
                          {exp.fee_inr === 0 ? 'FREE EXTENSION' : `₹${exp.fee_inr}`}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1">{exp.experience_years} yrs exp</div>
                      </div>
                    </div>

                    {exp.match_rationale && (
                      <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/60 text-xs text-emerald-950">
                        <span className="font-bold">Match Rationale:</span> {exp.match_rationale}
                      </div>
                    )}

                    <p className="text-xs text-slate-600 leading-relaxed">{exp.bio}</p>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-700">Crops:</span>
                        {exp.crops_handled.map((c) => (
                          <span key={c} className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700">
                            {c}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 text-slate-500 text-[11px]">
                        <span>Languages:</span>
                        <span className="font-medium text-slate-700">{exp.languages_spoken.join(', ')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{exp.available_days.join(', ')}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenBooking(exp)}
                      className="px-3.5 py-1.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Book Consultation</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── VIEW: MY CONSULTATIONS ── */}
      {activeSubTab === 'consultations' && (
        <div className="space-y-4">
          {consultations.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800">No Consultations Scheduled</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                You can book free advisory sessions with university plant doctors and agronomists to diagnose pest or
                disease issues on your farm.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {consultations.map((c) => (
                <div
                  key={c.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800">
                        {c.consultation_type}
                      </span>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs font-semibold text-slate-700">
                        {c.scheduled_date} at {c.time_slot}
                      </span>
                    </div>
                    <h5 className="text-sm font-bold text-slate-900">
                      {c.expert_name} — {c.specialization}
                    </h5>
                    <p className="text-xs text-slate-500">
                      Topic: <strong className="text-slate-700">{c.topic}</strong> (Crop: {c.crop_name || 'Farm'})
                    </p>
                    {c.meeting_link_or_venue && c.status === 'CONFIRMED' && (
                      <div className="pt-1 text-xs text-emerald-800 flex items-center gap-1 font-mono">
                        <Video className="w-3.5 h-3.5" />
                        <a
                          href={c.meeting_link_or_venue}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-emerald-950 inline-flex items-center gap-1"
                        >
                          <span>Join Video Meeting Room</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    )}
                    {c.cancellation_reason && (
                      <p className="text-xs text-rose-600 italic">Cancelled: {c.cancellation_reason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        c.status === 'CONFIRMED'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {c.status}
                    </span>

                    {c.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() => handleCancelConsultation(c.id)}
                        className="px-3 py-1 text-xs font-semibold text-rose-700 hover:text-rose-900 border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors"
                      >
                        Cancel Session
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── BOOKING MODAL DIALOG ── */}
      {selectedExpert && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-scaleUp">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-base font-extrabold text-slate-900">Book Agricultural Advisory</h4>
                <p className="text-xs text-slate-500">
                  with {selectedExpert.name} ({selectedExpert.title})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpert(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            {bookingSuccessMsg ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h5 className="text-sm font-bold text-slate-900">Session Confirmed!</h5>
                <p className="text-xs text-slate-600">{bookingSuccessMsg}</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExpert(null);
                      setActiveSubTab('consultations');
                    }}
                    className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl"
                  >
                    View My Consultations
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {/* Date Picker */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Select Consultation Date:</label>
                  <input
                    type="date"
                    value={selectedDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Slots */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Available Time Slots:</label>
                  {availabilityLoading ? (
                    <div className="py-3 text-slate-500">Checking real-time slots...</div>
                  ) : !availability?.is_available_on_day ? (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded-xl flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{selectedExpert.name} is not available on this day. Please pick another date.</span>
                    </div>
                  ) : availability.available_slots.length === 0 ? (
                    <div className="p-3 bg-amber-50 text-amber-800 rounded-xl">
                      All slots for this date have been booked. Please select an alternate day.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {availability.available_slots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setChosenSlot(slot)}
                          className={`p-2 rounded-xl border text-center font-semibold transition-all ${
                            chosenSlot === slot
                              ? 'bg-blue-800 text-white border-blue-800 shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Topic & Crop */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Target Crop:</label>
                    <input
                      type="text"
                      placeholder="e.g. Tomato, Maize"
                      value={cropName}
                      onChange={(e) => setCropName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Topic / Symptoms:</label>
                    <input
                      type="text"
                      placeholder="e.g. Leaf curl & wilt"
                      value={consultTopic}
                      onChange={(e) => setConsultTopic(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200/60 text-slate-600 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Free advisory consultation provided under Public Agricultural Extension Network.</span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelectedExpert(null)}
                    className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmBooking}
                    disabled={bookingLoading || !chosenSlot}
                    className="px-5 py-2 bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-xl transition-colors disabled:opacity-50"
                  >
                    {bookingLoading ? 'Confirming...' : 'Confirm Booking'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
