import React from 'react';
import {
  Plot,
  CropGrowthPrediction,
  IrrigationRecord,
  ActiveEquipmentItem,
} from '../../types';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Droplets,
  Sprout,
  Tractor,
  Sparkles,
  Wheat,
} from 'lucide-react';

interface EventTimelineProps {
  plot: Plot;
  cropPrediction?: CropGrowthPrediction | null;
  irrigationHistory?: IrrigationRecord[];
  activeEquipment?: ActiveEquipmentItem[];
}

interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  category: 'SOWING' | 'IRRIGATION' | 'GROWTH' | 'EQUIPMENT' | 'HARVEST';
  description: string;
  badge?: string;
  badgeColor?: string;
  isCompleted: boolean;
  isCurrent?: boolean;
}

export const EventTimeline: React.FC<EventTimelineProps> = ({
  plot,
  cropPrediction,
  irrigationHistory = [],
  activeEquipment = [],
}) => {
  // Aggregate timeline events
  const timelineEvents: TimelineEvent[] = React.useMemo(() => {
    const events: TimelineEvent[] = [];

    // 1. Sowing / Planting Event
    if (plot.planting_date) {
      const pDateStr = plot.planting_date.split('T')[0];
      events.push({
        id: 'evt-sowing',
        date: pDateStr,
        title: 'Crop Sowing & Emergence',
        category: 'SOWING',
        description: `Sowed ${plot.crop_type || 'Crop'} (Variety: ${plot.crop_variety || 'Standard'}) across ${plot.area_acres} acres.`,
        badge: 'SOWING',
        badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        isCompleted: true,
      });
    }

    // 2. Growth Milestones from FAO-56/GDD
    if (cropPrediction?.timeline_milestones) {
      cropPrediction.timeline_milestones.forEach((m) => {
        events.push({
          id: `evt-stage-${m.stage_index}`,
          date: m.calendar_date,
          title: m.stage_name,
          category: 'GROWTH',
          description: `GDD threshold: ${m.gdd_required} °C-days. Phenological visual stage: ${m.visual_stage}.`,
          badge: m.is_current ? 'ACTIVE STAGE' : m.is_completed ? 'COMPLETED' : 'PROJECTED',
          badgeColor: m.is_current
            ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse'
            : m.is_completed
            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
            : 'bg-slate-100 text-slate-700 border-slate-300',
          isCompleted: m.is_completed,
          isCurrent: m.is_current,
        });
      });
    }

    // 3. Logged Irrigation Events
    irrigationHistory.forEach((rec) => {
      const iDateStr = rec.applied_at.split('T')[0];
      events.push({
        id: `evt-irrig-${rec.id}`,
        date: iDateStr,
        title: `Irrigation (${rec.irrigation_method || 'Drip'})`,
        category: 'IRRIGATION',
        description: `Applied ${rec.water_applied_litres ? Math.round(rec.water_applied_litres).toLocaleString() : 'N/A'} L (${rec.water_applied_mm || 0} mm) over ${rec.duration_minutes || 0} mins. ${rec.notes ? `Note: ${rec.notes}` : ''}`,
        badge: 'IRRIGATED',
        badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
        isCompleted: true,
      });
    });

    // 4. Equipment Rental Operations
    activeEquipment.forEach((eq) => {
      events.push({
        id: `evt-eq-${eq.booking_id}`,
        date: eq.start_date.split('T')[0],
        title: `Equipment Deployment: ${eq.name}`,
        category: 'EQUIPMENT',
        description: `${eq.category} (${eq.brand || ''} ${eq.model_name || ''}) active on farm through ${eq.end_date.split('T')[0]}.`,
        badge: 'EQUIPMENT',
        badgeColor: 'bg-orange-100 text-orange-800 border-orange-300',
        isCompleted: false,
        isCurrent: true,
      });
    });

    // 5. Projected Harvest Window
    if (cropPrediction?.harvest_window) {
      events.push({
        id: 'evt-harvest',
        date: cropPrediction.harvest_window.start_date,
        title: 'Projected Harvest Window',
        category: 'HARVEST',
        description: `Expected harvest window begins (${cropPrediction.harvest_window.days_until_harvest || 0} days remaining). Total crop cycle: ${cropPrediction.harvest_window.total_crop_duration_days} days.`,
        badge: 'HARVEST',
        badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
        isCompleted: false,
      });
    }

    // Sort chronologically by date
    return events.sort((a, b) => a.date.localeCompare(b.date));
  }, [plot, cropPrediction, irrigationHistory, activeEquipment]);

  const getEventIcon = (category: TimelineEvent['category']) => {
    switch (category) {
      case 'SOWING':
        return <Sprout className="w-4 h-4 text-emerald-600" />;
      case 'IRRIGATION':
        return <Droplets className="w-4 h-4 text-blue-600" />;
      case 'EQUIPMENT':
        return <Tractor className="w-4 h-4 text-orange-600" />;
      case 'HARVEST':
        return <Wheat className="w-4 h-4 text-amber-600" />;
      case 'GROWTH':
      default:
        return <Sparkles className="w-4 h-4 text-emerald-600" />;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">
            Field Activity & Phenology Timeline
          </h3>
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {plot.name} · {plot.crop_type || 'Maize'}
        </span>
      </div>

      {timelineEvents.length === 0 ? (
        <div className="py-8 text-center text-slate-400 text-xs">
          No agricultural events recorded for this field yet.
        </div>
      ) : (
        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {timelineEvents.map((evt) => (
            <div key={evt.id} className="relative group">
              {/* Event Marker Node */}
              <div
                className={`absolute -left-6 top-1 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-transform group-hover:scale-110 ${
                  evt.isCurrent
                    ? 'bg-amber-500 border-amber-200 text-white shadow-md ring-4 ring-amber-100 animate-pulse'
                    : evt.isCompleted
                    ? 'bg-emerald-600 border-white text-white shadow-xs'
                    : 'bg-white border-slate-300 text-slate-400'
                }`}
              >
                {evt.isCompleted ? (
                  <CheckCircle2 className="w-3 h-3 text-white" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                )}
              </div>

              {/* Event Content Card */}
              <div
                className={`p-3.5 rounded-xl border transition-all ${
                  evt.isCurrent
                    ? 'bg-amber-50/60 border-amber-300/80 shadow-xs'
                    : evt.isCompleted
                    ? 'bg-slate-50/70 border-slate-200/80'
                    : 'bg-white border-dashed border-slate-200 text-slate-600'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-2">
                    {getEventIcon(evt.category)}
                    <span className="text-xs font-bold text-slate-900">{evt.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {evt.date}
                    </span>
                    {evt.badge && (
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold border ${evt.badgeColor}`}
                      >
                        {evt.badge}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{evt.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

