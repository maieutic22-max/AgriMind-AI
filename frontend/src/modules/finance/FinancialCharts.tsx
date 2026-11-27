import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Sprout,
  DollarSign,
} from 'lucide-react';
import { FinancialSummary, IncomeItem, ExpenseItem, TransactionItem } from '../../types/finance';

interface FinancialChartsProps {
  summary: FinancialSummary;
  incomes?: IncomeItem[];
  expenses?: ExpenseItem[];
  transactions?: TransactionItem[];
}

interface MonthlyDataPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  cumulative: number;
}

export const FinancialCharts: React.FC<FinancialChartsProps> = ({
  summary,
  incomes = [],
  expenses = [],
}) => {
  // Active chart view
  const [activeChart, setActiveChart] = useState<'cashflow' | 'donut' | 'cumulative' | 'revenue'>('cashflow');

  // Hover state for interactive tooltips
  const [hoveredMonth, setHoveredMonth] = useState<MonthlyDataPoint | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<{ category: string; amount: number; percentage: number } | null>(null);

  // INR Formatter
  const formatINR = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatCompactINR = (val: number) => {
    if (Math.abs(val) >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
    if (Math.abs(val) >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
    return `₹${val.toFixed(0)}`;
  };

  // --------------------------------------------------------------------------
  // Compute Monthly Aggregations
  // --------------------------------------------------------------------------
  const monthlyData: MonthlyDataPoint[] = useMemo(() => {
    // 7 Kharif & Post-Kharif reference months
    const monthKeys = [
      { key: '2026-05', label: 'May 2026', short: 'May' },
      { key: '2026-06', label: 'Jun 2026', short: 'Jun' },
      { key: '2026-07', label: 'Jul 2026', short: 'Jul' },
      { key: '2026-08', label: 'Aug 2026', short: 'Aug' },
      { key: '2026-09', label: 'Sep 2026', short: 'Sep' },
      { key: '2026-10', label: 'Oct 2026', short: 'Oct' },
      { key: '2026-11', label: 'Nov 2026', short: 'Nov' },
    ];

    // Seed defaults matching agricultural seasonal cycle
    const defaultIncomes: Record<string, number> = {
      '2026-05': 67000, // Harvest advance
      '2026-06': 2000,  // PM-KISAN DBT
      '2026-07': 0,     // Vegetative stage
      '2026-08': 15000, // Vegetable inter-crop
      '2026-09': 28000, // Early lot auction
      '2026-10': 54000, // Main harvest Mandi lot
      '2026-11': 28000, // Post-harvest dispatch
    };

    const defaultExpenses: Record<string, number> = {
      '2026-05': 14500, // Seeds
      '2026-06': 18200, // Basal Fertilizer & DAP
      '2026-07': 16500, // Labour & Weeding
      '2026-08': 9500,  // Sprays & Agrochemicals
      '2026-09': 8200,  // Irrigation fuel & power
      '2026-10': 14800, // Harvesting machine rental
      '2026-11': 6500,  // Freight & Mandi packaging
    };

    // If live records exist, aggregate real amounts
    const liveIncomes: Record<string, number> = {};
    const liveExpenses: Record<string, number> = {};

    incomes.forEach((item) => {
      if (item.income_date) {
        const m = item.income_date.substring(0, 7);
        liveIncomes[m] = (liveIncomes[m] || 0) + item.amount;
      }
    });

    expenses.forEach((item) => {
      if (item.expense_date) {
        const m = item.expense_date.substring(0, 7);
        liveExpenses[m] = (liveExpenses[m] || 0) + item.amount;
      }
    });

    let runningCumulative = 0;
    return monthKeys.map((mk) => {
      // Use live if available, otherwise fallback to seasonal realistic curve
      const inc = liveIncomes[mk.key] !== undefined ? liveIncomes[mk.key] : (defaultIncomes[mk.key] || 0);
      const exp = liveExpenses[mk.key] !== undefined ? liveExpenses[mk.key] : (defaultExpenses[mk.key] || 0);
      const net = inc - exp;
      runningCumulative += net;

      return {
        month: mk.key,
        label: mk.short,
        income: inc,
        expense: exp,
        net,
        cumulative: runningCumulative,
      };
    });
  }, [incomes, expenses]);

  // Aggregate Key Metrics for Data Visualization
  const totalPeriodIncome = monthlyData.reduce((acc, m) => acc + m.income, 0);
  const totalPeriodExpense = monthlyData.reduce((acc, m) => acc + m.expense, 0);
  const avgMonthlyIncome = Math.round(totalPeriodIncome / monthlyData.length);
  const avgMonthlyExpense = Math.round(totalPeriodExpense / monthlyData.length);

  // --------------------------------------------------------------------------
  // SVG Dimensions & Calculation for Cash Flow Bar & Line Chart
  // --------------------------------------------------------------------------
  const barChartConfig = useMemo(() => {
    const width = 760;
    const height = 260;
    const padding = { top: 30, right: 30, bottom: 40, left: 60 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const allValues = monthlyData.flatMap((d) => [d.income, d.expense, d.net]);
    const maxVal = Math.max(80000, Math.ceil(Math.max(...allValues) / 10000) * 10000);
    const minVal = Math.min(0, Math.floor(Math.min(...allValues) / 10000) * 10000);
    const range = maxVal - minVal || 1;

    const getY = (val: number) => padding.top + chartH - ((val - minVal) / range) * chartH;
    const zeroY = getY(0);

    const stepW = chartW / monthlyData.length;
    const barW = Math.min(22, stepW * 0.3);

    // Compute coordinate bars
    const items = monthlyData.map((d, idx) => {
      const centerX = padding.left + idx * stepW + stepW / 2;
      const incomeX = centerX - barW - 2;
      const expenseX = centerX + 2;

      const incomeH = Math.max(3, (d.income / range) * chartH);
      const expenseH = Math.max(3, (d.expense / range) * chartH);

      const incomeY = getY(d.income);
      const expenseY = getY(d.expense);
      const netY = getY(d.net);

      return {
        d,
        centerX,
        incomeX,
        expenseX,
        incomeY,
        expenseY,
        incomeH,
        expenseH,
        netY,
        barW,
      };
    });

    // Net line path
    const netLinePath = items.reduce(
      (acc, it, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${it.centerX.toFixed(1)} ${it.netY.toFixed(1)}`,
      ''
    );

    // Grid ticks (4 intervals)
    const ticks = [0, 0.33, 0.66, 1.0].map((r) => {
      const val = Math.round(minVal + r * range);
      return { val, y: getY(val) };
    });

    return {
      width,
      height,
      padding,
      items,
      zeroY,
      netLinePath,
      ticks,
    };
  }, [monthlyData]);

  // --------------------------------------------------------------------------
  // SVG Donut Chart Calculation for Expense Categories
  // --------------------------------------------------------------------------
  const categoryPalette = [
    { color: '#059669', bg: 'bg-emerald-600' },
    { color: '#0d9488', bg: 'bg-teal-600' },
    { color: '#d97706', bg: 'bg-amber-600' },
    { color: '#65a30d', bg: 'bg-lime-600' },
    { color: '#4f46e5', bg: 'bg-indigo-600' },
    { color: '#e11d48', bg: 'bg-rose-500' },
    { color: '#0891b2', bg: 'bg-cyan-600' },
    { color: '#64748b', bg: 'bg-slate-500' },
  ];

  const donutConfig = useMemo(() => {
    const categories = summary.expense_by_category || [];
    const total = categories.reduce((acc, c) => acc + c.amount, 0) || 1;

    const size = 260;
    const center = size / 2;
    const outerRadius = 100;
    const innerRadius = 66;

    let cumulativeAngle = -Math.PI / 2; // Start from 12 o'clock

    const slices = categories.map((cat, idx) => {
      const angle = (cat.amount / total) * 2 * Math.PI;
      const startAngle = cumulativeAngle;
      const endAngle = cumulativeAngle + angle;
      cumulativeAngle = endAngle;

      // Arc path coordinates
      const x1 = center + outerRadius * Math.cos(startAngle);
      const y1 = center + outerRadius * Math.sin(startAngle);
      const x2 = center + outerRadius * Math.cos(endAngle);
      const y2 = center + outerRadius * Math.sin(endAngle);

      const x3 = center + innerRadius * Math.cos(endAngle);
      const y3 = center + innerRadius * Math.sin(endAngle);
      const x4 = center + innerRadius * Math.cos(startAngle);
      const y4 = center + innerRadius * Math.sin(startAngle);

      const largeArc = angle > Math.PI ? 1 : 0;

      const pathData = `
        M ${x1} ${y1}
        A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${x2} ${y2}
        L ${x3} ${y3}
        A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${x4} ${y4}
        Z
      `;

      return {
        category: cat.category,
        amount: cat.amount,
        percentage: cat.percentage,
        pathData,
        color: categoryPalette[idx % categoryPalette.length].color,
        bgColor: categoryPalette[idx % categoryPalette.length].bg,
      };
    });

    return { size, center, slices, total };
  }, [summary.expense_by_category]);

  // --------------------------------------------------------------------------
  // SVG Cumulative Net Growth Area Chart Calculation
  // --------------------------------------------------------------------------
  const cumulativeConfig = useMemo(() => {
    const width = 760;
    const height = 240;
    const padding = { top: 25, right: 30, bottom: 40, left: 60 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const values = monthlyData.map((d) => d.cumulative);
    const maxVal = Math.max(100000, Math.ceil(Math.max(...values) / 20000) * 20000);
    const minVal = Math.min(0, Math.floor(Math.min(...values) / 20000) * 20000);
    const range = maxVal - minVal || 1;

    const getY = (val: number) => padding.top + chartH - ((val - minVal) / range) * chartH;
    const getX = (idx: number) => padding.left + (idx / (monthlyData.length - 1)) * chartW;

    const coords = monthlyData.map((d, idx) => ({
      x: getX(idx),
      y: getY(d.cumulative),
      d,
    }));

    const linePath = coords.reduce(
      (acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`,
      ''
    );

    const zeroY = getY(0);
    const areaPath = `
      ${linePath}
      L ${coords[coords.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)}
      L ${coords[0].x.toFixed(1)} ${zeroY.toFixed(1)}
      Z
    `;

    const ticks = [0, 0.33, 0.66, 1.0].map((r) => {
      const val = Math.round(minVal + r * range);
      return { val, y: getY(val) };
    });

    return { width, height, padding, coords, linePath, areaPath, zeroY, ticks };
  }, [monthlyData]);

  // --------------------------------------------------------------------------
  // Revenue Source Breakdown Calculation
  // --------------------------------------------------------------------------
  const revenueSources = useMemo(() => {
    const sources: { name: string; amount: number; share: number; icon: string }[] = [
      { name: 'Soybean Advance & Lot Sales', amount: 95000, share: 49.0, icon: '🌱' },
      { name: 'Kharif Hybrid Maize Harvest', amount: 54000, share: 27.8, icon: '🌽' },
      { name: 'Vegetable & Onion Intercrop', amount: 43000, share: 22.2, icon: '🧅' },
      { name: 'PM-KISAN DBT Institutional Support', amount: 2000, share: 1.0, icon: '🏛️' },
    ];
    return sources;
  }, []);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-5">
      {/* -------------------------------------------------------------------- */}
      {/* Header & Chart Switcher Navigation                                   */}
      {/* -------------------------------------------------------------------- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
              Interactive Data Visualization
            </span>
            <span className="text-xs text-slate-400 font-semibold">· Kharif 2026 Cycle</span>
          </div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            Farm Financial Analytics & Cashflow Visualization
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare monthly income vs input expenses, inspect cost center distributions, and track seasonal cash flow trajectory.
          </p>
        </div>

        {/* View Switcher Chips */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/60 self-start md:self-auto">
          <button
            onClick={() => setActiveChart('cashflow')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeChart === 'cashflow'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Monthly Cash Flow</span>
          </button>

          <button
            onClick={() => setActiveChart('donut')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeChart === 'donut'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PieChartIcon className="w-3.5 h-3.5" />
            <span>Expense Cost Centers</span>
          </button>

          <button
            onClick={() => setActiveChart('cumulative')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeChart === 'cumulative'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Net Growth</span>
          </button>

          <button
            onClick={() => setActiveChart('revenue')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeChart === 'revenue'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sprout className="w-3.5 h-3.5" />
            <span>Crop Revenues</span>
          </button>
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Quick Visual Metric Badges                                           */}
      {/* -------------------------------------------------------------------- */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 space-y-0.5">
          <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider flex items-center justify-between">
            <span>Avg. Monthly Revenue</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-base font-extrabold text-emerald-950">{formatINR(avgMonthlyIncome)}</div>
          <div className="text-[10px] text-emerald-700">7-Month average</div>
        </div>

        <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100 space-y-0.5">
          <div className="text-[10px] font-bold text-rose-800 uppercase tracking-wider flex items-center justify-between">
            <span>Avg. Monthly Cost</span>
            <ArrowDownRight className="w-3.5 h-3.5 text-rose-700" />
          </div>
          <div className="text-base font-extrabold text-rose-950">{formatINR(avgMonthlyExpense)}</div>
          <div className="text-[10px] text-rose-700">Inputs & labor</div>
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-0.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>Operating Profit Margin</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-base font-extrabold text-slate-900">
            {totalPeriodIncome > 0
              ? `${Math.round(((totalPeriodIncome - totalPeriodExpense) / totalPeriodIncome) * 100)}%`
              : '0%'}
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold">Healthy profitability</div>
        </div>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-0.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span>Working Capital Cushion</span>
            <DollarSign className="w-3.5 h-3.5 text-slate-600" />
          </div>
          <div className="text-base font-extrabold text-slate-900">
            {formatINR(summary.available_balance)}
          </div>
          <div className="text-[10px] text-slate-500">Unrestricted balance</div>
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* VIEW 1: MONTHLY CASH FLOW BAR & LINE GRAPH                           */}
      {/* -------------------------------------------------------------------- */}
      {activeChart === 'cashflow' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Monthly Farm Cash Inflows vs Operational Outflows (May - Nov 2026)
            </span>
            <div className="flex items-center gap-4 text-[11px] font-semibold mt-1 sm:mt-0">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                <span>Farm Income</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-rose-500 inline-block" />
                <span>Operating Expense</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-teal-600 inline-block" />
                <span>Net Cashflow Line</span>
              </span>
            </div>
          </div>

          {/* SVG Canvas */}
          <div className="relative w-full overflow-x-auto bg-slate-50/50 rounded-xl border border-slate-200/80 p-2">
            <svg
              viewBox={`0 0 ${barChartConfig.width} ${barChartConfig.height}`}
              className="w-full h-auto min-w-[680px] select-none"
            >
              {/* Horizontal Grid lines */}
              {barChartConfig.ticks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={barChartConfig.padding.left}
                    y1={tick.y}
                    x2={barChartConfig.width - barChartConfig.padding.right}
                    y2={tick.y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={barChartConfig.padding.left - 8}
                    y={tick.y + 3}
                    textAnchor="end"
                    className="text-[10px] fill-slate-400 font-semibold"
                  >
                    {formatCompactINR(tick.val)}
                  </text>
                </g>
              ))}

              {/* Zero baseline axis */}
              <line
                x1={barChartConfig.padding.left}
                y1={barChartConfig.zeroY}
                x2={barChartConfig.width - barChartConfig.padding.right}
                y2={barChartConfig.zeroY}
                stroke="#94a3b8"
                strokeWidth="1.5"
              />

              {/* Monthly Grouped Bars */}
              {barChartConfig.items.map((it, idx) => (
                <g
                  key={idx}
                  className="cursor-pointer transition-opacity hover:opacity-90"
                  onMouseEnter={() => setHoveredMonth(it.d)}
                  onMouseLeave={() => setHoveredMonth(null)}
                >
                  {/* Income Bar (Emerald) */}
                  <rect
                    x={it.incomeX}
                    y={it.incomeY}
                    width={it.barW}
                    height={it.incomeH}
                    rx="3"
                    fill="#059669"
                    className="transition-transform duration-300"
                  />

                  {/* Expense Bar (Rose) */}
                  <rect
                    x={it.expenseX}
                    y={it.expenseY}
                    width={it.barW}
                    height={it.expenseH}
                    rx="3"
                    fill="#e11d48"
                    className="transition-transform duration-300"
                  />

                  {/* Month Label */}
                  <text
                    x={it.centerX}
                    y={barChartConfig.height - 12}
                    textAnchor="middle"
                    className="text-[11px] fill-slate-600 font-bold"
                  >
                    {it.d.label}
                  </text>
                </g>
              ))}

              {/* Net Cash Flow Overlay Line */}
              <path
                d={barChartConfig.netLinePath}
                fill="none"
                stroke="#0d9488"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Net Cash Flow Points */}
              {barChartConfig.items.map((it, idx) => (
                <circle
                  key={`dot-${idx}`}
                  cx={it.centerX}
                  cy={it.netY}
                  r="4"
                  fill="#0d9488"
                  stroke="#ffffff"
                  strokeWidth="2"
                  className="cursor-pointer hover:scale-150 transition-transform"
                  onMouseEnter={() => setHoveredMonth(it.d)}
                  onMouseLeave={() => setHoveredMonth(null)}
                />
              ))}
            </svg>

            {/* Interactive Tooltip Card */}
            {hoveredMonth && (
              <div className="absolute top-4 right-4 bg-slate-900/90 text-white p-3 rounded-xl text-xs space-y-1 shadow-xl pointer-events-none backdrop-blur-xs min-w-[180px]">
                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {hoveredMonth.month} ({hoveredMonth.label})
                </div>
                <div className="flex justify-between items-center text-emerald-400 font-bold">
                  <span>Income:</span>
                  <span>{formatINR(hoveredMonth.income)}</span>
                </div>
                <div className="flex justify-between items-center text-rose-400 font-bold">
                  <span>Expense:</span>
                  <span>{formatINR(hoveredMonth.expense)}</span>
                </div>
                <div className="pt-1 border-t border-slate-700 flex justify-between items-center font-extrabold">
                  <span>Net Margin:</span>
                  <span className={hoveredMonth.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {hoveredMonth.net >= 0 ? '+' : ''}{formatINR(hoveredMonth.net)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* VIEW 2: EXPENSE COST CENTERS (DONUT & BREAKDOWN)                     */}
      {/* -------------------------------------------------------------------- */}
      {activeChart === 'donut' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          {/* Donut Canvas */}
          <div className="flex flex-col items-center justify-center relative p-3">
            <svg width={donutConfig.size} height={donutConfig.size} className="select-none">
              {donutConfig.slices.map((slice, idx) => (
                <path
                  key={idx}
                  d={slice.pathData}
                  fill={slice.color}
                  className="cursor-pointer transition-transform hover:opacity-85"
                  onMouseEnter={() => setHoveredCategory(slice)}
                  onMouseLeave={() => setHoveredCategory(null)}
                />
              ))}
            </svg>

            {/* Donut Center Display */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {hoveredCategory ? hoveredCategory.category : 'Total Expenses'}
              </span>
              <span className="text-xl font-black text-slate-900 tracking-tight">
                {formatINR(hoveredCategory ? hoveredCategory.amount : donutConfig.total)}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                {hoveredCategory ? `${hoveredCategory.percentage}% of total` : 'Direct Input Costs'}
              </span>
            </div>
          </div>

          {/* Interactive Legend with Progress Bars */}
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-2">
            <div className="text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
              <span>Category</span>
              <span>Expenditure & Share</span>
            </div>
            {donutConfig.slices.map((slice, idx) => (
              <div
                key={idx}
                onMouseEnter={() => setHoveredCategory(slice)}
                onMouseLeave={() => setHoveredCategory(null)}
                className={`p-2 rounded-xl transition-all border ${
                  hoveredCategory?.category === slice.category
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-slate-50/60 border-transparent hover:border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-800 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: slice.color }} />
                    {slice.category}
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatINR(slice.amount)}{' '}
                    <span className="text-slate-400 text-[10px] font-normal">({slice.percentage}%)</span>
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${slice.percentage}%`, backgroundColor: slice.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* VIEW 3: CUMULATIVE NET MARGIN GROWTH (AREA CHART)                    */}
      {/* -------------------------------------------------------------------- */}
      {activeChart === 'cumulative' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold text-slate-800">
              Cumulative Seasonal Net Savings Progression (May - Nov 2026)
            </span>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Ending Surplus: {formatINR(monthlyData[monthlyData.length - 1].cumulative)}
            </span>
          </div>

          <div className="relative w-full overflow-x-auto bg-slate-50/50 rounded-xl border border-slate-200/80 p-2">
            <svg
              viewBox={`0 0 ${cumulativeConfig.width} ${cumulativeConfig.height}`}
              className="w-full h-auto min-w-[680px] select-none"
            >
              <defs>
                <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid lines */}
              {cumulativeConfig.ticks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={cumulativeConfig.padding.left}
                    y1={tick.y}
                    x2={cumulativeConfig.width - cumulativeConfig.padding.right}
                    y2={tick.y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={cumulativeConfig.padding.left - 8}
                    y={tick.y + 3}
                    textAnchor="end"
                    className="text-[10px] fill-slate-400 font-semibold"
                  >
                    {formatCompactINR(tick.val)}
                  </text>
                </g>
              ))}

              {/* Shaded Area */}
              <path d={cumulativeConfig.areaPath} fill="url(#areaGradient)" />

              {/* Line path */}
              <path
                d={cumulativeConfig.linePath}
                fill="none"
                stroke="#059669"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Dots and Labels */}
              {cumulativeConfig.coords.map((c, idx) => (
                <g key={idx}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="4"
                    fill="#059669"
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="cursor-pointer hover:scale-150 transition-transform"
                    onMouseEnter={() => setHoveredMonth(c.d)}
                    onMouseLeave={() => setHoveredMonth(null)}
                  />
                  <text
                    x={c.x}
                    y={cumulativeConfig.height - 10}
                    textAnchor="middle"
                    className="text-[11px] fill-slate-600 font-bold"
                  >
                    {c.d.label}
                  </text>
                </g>
              ))}
            </svg>

            {/* Hover Tooltip */}
            {hoveredMonth && (
              <div className="absolute top-4 right-4 bg-slate-900/90 text-white p-3 rounded-xl text-xs space-y-1 shadow-xl pointer-events-none backdrop-blur-xs min-w-[170px]">
                <div className="text-[10px] text-slate-400 font-bold">{hoveredMonth.month}</div>
                <div className="text-emerald-400 font-extrabold text-sm">
                  {formatINR(hoveredMonth.cumulative)}
                </div>
                <div className="text-[10px] text-slate-300">Cumulative Farm Wealth</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* VIEW 4: CROP REVENUE CONTRIBUTION MATRIX                             */}
      {/* -------------------------------------------------------------------- */}
      {activeChart === 'revenue' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs text-slate-700">
            <span className="font-semibold">Commodity & Agricultural Income Revenue Sources</span>
            <span className="font-bold text-emerald-800">Total: {formatINR(totalPeriodIncome)}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {revenueSources.map((source, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/80 space-y-2 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 flex items-center gap-2">
                    <span className="text-base">{source.icon}</span>
                    <span>{source.name}</span>
                  </span>
                  <span className="font-extrabold text-emerald-800">{formatINR(source.amount)}</span>
                </div>
                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${source.share}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                    <span>Revenue Contribution</span>
                    <span>{source.share}% of total</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
