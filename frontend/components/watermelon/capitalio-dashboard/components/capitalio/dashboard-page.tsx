"use client";

import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { ChangeBadge } from "@/components/admin/charts";
import { DashboardCard } from "./shared";
import "../../dashboard.css";

export function DashboardPage({ children }: { children: ReactNode }) {
  return <div className="capitalio-dashboard admin-dashboard">{children}</div>;
}

type Metric = {
  title: string;
  value: string;
  label: string;
  change: number | null;
  values: number[];
  icon: LucideIcon;
};

export function SummaryCard({ title, value, label, change, values, icon: Icon }: Metric) {
  const gradient = useId();
  return <DashboardCard className="capitalio-metric">
    <div className="capitalio-metric-header">
      <span className="dashboard-icon-badge"><Icon size={17} aria-hidden /></span>
      <h2>{title}</h2>
    </div>
    <strong>{value}</strong>
    <div className="capitalio-comparison"><ChangeBadge value={change} /><small>{label}</small></div>
    <div className="capitalio-trend" aria-hidden>
      {values.length > 1 && <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={values.map(amount => ({ amount }))} margin={{ top: 3, bottom: 0, left: 0, right: 0 }}>
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.32} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
          </linearGradient></defs>
          <Area type="monotone" dataKey="amount" stroke="currentColor" strokeWidth={2} fill={"url(#" + gradient + ")"} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>}
    </div>
  </DashboardCard>;
}
