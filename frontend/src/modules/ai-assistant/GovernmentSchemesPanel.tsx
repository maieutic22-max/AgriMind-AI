import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Search,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  Building2,
  HelpCircle,
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Check,
  Phone,
} from 'lucide-react';
import { schemesApi } from './assistantApi';
import type { GovernmentScheme, SchemeEligibilityResult, SchemeApplication, AgriculturalService } from './types';


const CATEGORIES = [
  { id: 'ALL', label: 'All Schemes' },
  { id: 'DIRECT_BENEFIT', label: 'Direct Benefit (DBT)' },
  { id: 'IRRIGATION', label: 'Micro Irrigation' },
  { id: 'SUBSIDY', label: 'Subsidies' },
  { id: 'EQUIPMENT', label: 'Farm Machinery' },
  { id: 'ORGANIC', label: 'Organic Farming' },
  { id: 'CREDIT', label: 'Kisan Credit' },
  { id: 'INSURANCE', label: 'Crop Insurance' },
];

export const GovernmentSchemesPanel: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'schemes' | 'services' | 'applications'>('schemes');
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [services, setServices] = useState<AgriculturalService[]>([]);
  const [applications, setApplications] = useState<SchemeApplication[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [expandedSchemeId, setExpandedSchemeId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Eligibility evaluation state
  const [eligibilityCheckingId, setEligibilityCheckingId] = useState<string | null>(null);
  const [eligibilityResults, setEligibilityResults] = useState<Record<string, SchemeEligibilityResult>>({});

  useEffect(() => {
    loadData();
  }, [selectedCategory]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [schemesRes, servicesRes, appsRes] = await Promise.allSettled([
        schemesApi.searchSchemes(selectedCategory !== 'ALL' ? { category: selectedCategory } : undefined),
        schemesApi.searchServices(),
        schemesApi.getFarmerApplications(),
      ]);

      if (schemesRes.status === 'fulfilled') {
        setSchemes(schemesRes.value || []);
      }
      if (servicesRes.status === 'fulfilled') {
        setServices(servicesRes.value || []);
      }
      if (appsRes.status === 'fulfilled') {
        setApplications(appsRes.value || []);
      }
    } catch (err) {
      console.error('Failed to load government schemes data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckEligibility = async (schemeId: string) => {
    setEligibilityCheckingId(schemeId);
    try {
      const result = await schemesApi.checkSchemeEligibility(schemeId);
      setEligibilityResults((prev) => ({ ...prev, [schemeId]: result }));
    } catch (err) {
      console.error('Failed to check scheme eligibility:', err);
    } finally {
      setEligibilityCheckingId(null);
    }
  };

  const filteredSchemes = schemes.filter((s) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      s.name.toLowerCase().includes(term) ||
      s.short_name.toLowerCase().includes(term) ||
      s.description.toLowerCase().includes(term) ||
      s.eligible_crops.some((c) => c.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      {/* ── Sub Navigation Header ── */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Government Schemes &amp; Public Agricultural Services
            </h3>
            <p className="text-xs text-slate-500">
              Verified Central and Karnataka state agricultural subsidies, DBT assistance, and local extension centers
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('schemes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubTab === 'schemes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Schemes ({schemes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('services')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubTab === 'services' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Public Services ({services.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('applications')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeSubTab === 'applications'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Applications ({applications.length})
          </button>
        </div>
      </div>

      {/* ── VIEW: SCHEMES LISTING ── */}
      {activeSubTab === 'schemes' && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search schemes by name, benefit, or target crop (e.g. Drip, Millet, PM-KISAN)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {CATEGORIES.slice(0, 5).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-xl whitespace-nowrap transition-colors border ${
                    selectedCategory === cat.id
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Schemes Cards */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading verified government schemes...</div>
          ) : filteredSchemes.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 p-6">
              <HelpCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500 font-medium">No government schemes matched your filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredSchemes.map((scheme) => {
                const isExpanded = expandedSchemeId === scheme.scheme_id;
                const eligibility = eligibilityResults[scheme.scheme_id];

                return (
                  <div
                    key={scheme.scheme_id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow transition-shadow overflow-hidden"
                  >
                    <div className="p-5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-[10px] tracking-wide uppercase">
                              {scheme.category.replace('_', ' ')}
                            </span>
                            <span className="text-slate-400 text-xs">•</span>
                            <span className="text-slate-500 text-xs font-medium">{scheme.short_name}</span>
                          </div>
                          <h4 className="text-base font-extrabold text-slate-900 leading-snug">{scheme.name}</h4>
                          <p className="text-xs text-slate-500 flex items-center gap-1.5 pt-0.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{scheme.nodal_ministry}</span>
                          </p>
                        </div>

                        {/* Benefit Callout */}
                        <div className="bg-amber-50/80 border border-amber-200/60 rounded-xl p-3 shrink-0 sm:max-w-xs text-left">
                          <div className="text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                            Financial Benefit
                          </div>
                          <div className="text-xs font-semibold text-amber-950 mt-0.5 leading-relaxed">
                            {scheme.financial_benefit}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 mt-3 leading-relaxed">{scheme.description}</p>

                      {/* Criteria Highlights */}
                      <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">Eligible Crops:</span>
                          {scheme.eligible_crops.slice(0, 4).map((crop) => (
                            <span
                              key={crop}
                              className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-700"
                            >
                              {crop}
                            </span>
                          ))}
                          {scheme.eligible_crops.length > 4 && (
                            <span className="text-[11px] text-slate-400">
                              +{scheme.eligible_crops.length - 4} more
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCheckEligibility(scheme.scheme_id)}
                            disabled={eligibilityCheckingId === scheme.scheme_id}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                            <span>
                              {eligibilityCheckingId === scheme.scheme_id
                                ? 'Checking Memory...'
                                : 'Check My Eligibility'}
                            </span>
                          </button>

                          <a
                            href={scheme.official_portal_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <span>Official Portal</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>

                          <button
                            type="button"
                            onClick={() => setExpandedSchemeId(isExpanded ? null : scheme.scheme_id)}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* ── Eligibility Evaluation Result (Dynamic with Farmer Memory) ── */}
                      {eligibility && (
                        <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2 animate-fadeIn">
                          <div className="flex items-center gap-2">
                            {eligibility.is_eligible ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            )}
                            <span className="font-bold text-slate-900">
                              {eligibility.is_eligible ? 'Eligible on Record' : 'Action / Data Review Required'}
                            </span>
                          </div>
                          <p className="text-slate-600">{eligibility.eligibility_summary}</p>

                          {eligibility.satisfied_criteria.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <span className="font-semibold text-slate-700">Satisfied Conditions:</span>
                              {eligibility.satisfied_criteria.map((c, i) => (
                                <div key={i} className="flex items-start gap-1.5 text-slate-600 pl-1">
                                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{c}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="pt-2 text-[11px] text-slate-500 italic border-t border-slate-200/60 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-slate-400" />
                            <span>{eligibility.disclaimer}</span>
                          </div>
                        </div>
                      )}

                      {/* ── Expanded Guidance & Required Documents ── */}
                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs animate-fadeIn">
                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-emerald-700" />
                              <span>Required Documents</span>
                            </div>
                            <ul className="space-y-1 text-slate-600 pl-2">
                              {scheme.required_documents.map((doc, i) => (
                                <li key={i} className="list-disc list-inside">
                                  {doc}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <ArrowRight className="w-4 h-4 text-emerald-700" />
                              <span>Application Steps</span>
                            </div>
                            <div className="space-y-1.5 text-slate-600">
                              {scheme.application_steps.map((step, i) => (
                                <div key={i} className="leading-relaxed">
                                  {step}
                                </div>
                              ))}
                            </div>
                            {scheme.helpline_number && (
                              <div className="pt-2 text-[11px] text-slate-500 flex items-center gap-1 border-t border-slate-200">
                                <Phone className="w-3 h-3 text-emerald-700" />
                                <span>Helpline: {scheme.helpline_number}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── VIEW: PUBLIC SERVICES DIRECTORY ── */}
      {activeSubTab === 'services' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((srv) => (
            <div
              key={srv.service_id}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 font-bold text-[10px] uppercase">
                  {srv.category.replace('_', ' ')}
                </span>
                <span className="text-xs font-semibold text-emerald-700">{srv.cost}</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900">{srv.title}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{srv.description}</p>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
                <div className="font-medium text-slate-700">How to access:</div>
                <div className="text-slate-600">{srv.how_to_access}</div>
                <div className="pt-1 text-[11px] font-mono text-emerald-800 flex items-center gap-1">
                  <span>Portal:</span>
                  <a
                    href={srv.contact_or_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-emerald-950 inline-flex items-center gap-0.5"
                  >
                    <span>{srv.contact_or_link}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── VIEW: APPLICATION TRACKING ── */}
      {activeSubTab === 'applications' && (
        <div className="space-y-4">
          {applications.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
              <Clock className="w-8 h-8 text-slate-300 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800">No Submitted Scheme Applications</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When you submit scheme applications through AgriMind AI or record official registration receipts, your
                progress and verification milestones will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                        {app.application_number}
                      </span>
                      <span className="text-xs text-slate-400">•</span>
                      <span className="text-xs text-slate-500">Applied: {app.applied_date}</span>
                    </div>
                    <h5 className="text-sm font-bold text-slate-900">{app.scheme_name}</h5>
                    {app.nodal_department && (
                      <p className="text-xs text-slate-500">{app.nodal_department}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Status</div>
                      <span className="inline-block mt-0.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {app.status.replace('_', ' ')}
                      </span>
                    </div>
                    {app.requested_subsidy_inr > 0 && (
                      <div className="text-right border-l border-slate-200 pl-3">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Subsidy Claim</div>
                        <div className="text-xs font-bold text-slate-900">
                          ₹{app.requested_subsidy_inr.toLocaleString()}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
