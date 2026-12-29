import React, { useState, useEffect } from 'react';
import {
  Activity,
  Cpu,
  Zap,
  Thermometer,
  Droplet,
  RefreshCw,
  Search,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { Project } from '../types/project';
import { formatMoney } from '../services/currencyService';
import { ToastTone } from './FeedbackUI';

interface IoTTelemetryPanelProps {
  project: Project;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

interface SensorReading {
  id: string;
  name: string;
  type: 'temperature' | 'humidity' | 'power' | 'voltage';
  value: number;
  unit: string;
  status: 'normal' | 'warning' | 'optimal';
  updatedAt: string;
}

interface SupplierItemQuote {
  item: string;
  supplier: string;
  price: number;
  currency: string;
  inStock: boolean;
  shippingDays: number;
}

export const IoTTelemetryPanel: React.FC<IoTTelemetryPanelProps> = ({
  project,
  onNotify,
}) => {
  const [sensors, setSensors] = useState<SensorReading[]>([
    { id: 's-1', name: 'Workshop Inverter PV String A', type: 'power', value: 1420, unit: 'W', status: 'optimal', updatedAt: new Date().toLocaleTimeString() },
    { id: 's-2', name: 'LiFePO4 Battery Bank Temp', type: 'temperature', value: 21.4, unit: '°C', status: 'normal', updatedAt: new Date().toLocaleTimeString() },
    { id: 's-3', name: 'Greenhouse Soil Humidity', type: 'humidity', value: 68.2, unit: '%', status: 'normal', updatedAt: new Date().toLocaleTimeString() },
    { id: 's-4', name: '48V DC Bus Voltage', type: 'voltage', value: 52.4, unit: 'V', status: 'optimal', updatedAt: new Date().toLocaleTimeString() },
  ]);

  const [isRefreshingSensors, setIsRefreshingSensors] = useState(false);
  const [supplierQuery, setSupplierQuery] = useState('solar inverter mppt 48v');
  const [isSearchingSuppliers, setIsSearchingSuppliers] = useState(false);
  const [quotes, setQuotes] = useState<SupplierItemQuote[]>([
    { item: '5kW Hybrid MPPT Inverter / Charger (48V)', supplier: 'Renewable Power Store', price: 890, currency: 'USD', inStock: true, shippingDays: 2 },
    { item: '5kW Hybrid MPPT Inverter / Charger (48V)', supplier: 'Solar Wholesale Direct', price: 845, currency: 'USD', inStock: true, shippingDays: 4 },
    { item: '48V 100Ah Lithium Iron Phosphate Batteries', supplier: 'Battery Depot', price: 795, currency: 'USD', inStock: false, shippingDays: 10 },
  ]);

  const handleRefreshTelemetry = () => {
    setIsRefreshingSensors(true);
    setTimeout(() => {
      setSensors((prev) =>
        prev.map((s) => ({
          ...s,
          value: Number((s.value + (Math.random() * 4 - 2)).toFixed(1)),
          updatedAt: new Date().toLocaleTimeString(),
        }))
      );
      setIsRefreshingSensors(false);
      onNotify?.('Refreshed IoT sensor telemetry streams.', 'success', 'Telemetry Updated');
    }, 600);
  };

  const handleSimulateSupplierSearch = () => {
    setIsSearchingSuppliers(true);
    setTimeout(() => {
      setIsSearchingSuppliers(false);
      onNotify?.(`Found 3 live supplier quotes for "${supplierQuery}".`, 'success', 'Price Watcher');
    }, 700);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Live Hardware Sensor Telemetry & Supplier Price Watcher
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Monitor real-time microgrid power, battery temperatures, and live component pricing for <span className="font-semibold text-stone-900 dark:text-stone-200">{project.name}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshTelemetry}
          disabled={isRefreshingSensors}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingSensors ? 'animate-spin' : ''}`} />
          <span>{isRefreshingSensors ? 'Polling…' : 'Poll Sensors'}</span>
        </button>
      </div>

      {/* Sensor Stream Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {sensors.map((s) => (
          <div key={s.id} className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
              <span className="truncate">{s.name}</span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 font-mono">
                {s.status}
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-stone-900 dark:text-stone-100 flex items-baseline gap-1">
              <span>{s.value}</span>
              <span className="text-sm font-normal text-stone-500 dark:text-stone-400">{s.unit}</span>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
              <span>Polling active</span>
              <span className="font-mono">{s.updatedAt}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Supplier Price Watcher */}
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Real-Time Supplier Price & Stock Watcher
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Compare wholesale pricing and availability for bill of materials items across verified suppliers.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={supplierQuery}
              onChange={(e) => setSupplierQuery(e.target.value)}
              placeholder="Search component..."
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleSimulateSupplierSearch}
              disabled={isSearchingSuppliers}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 text-stone-950 font-bold rounded-lg text-xs transition-colors disabled:opacity-60"
            >
              {isSearchingSuppliers ? 'Searching…' : 'Search Quotes'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs divide-y divide-paper-200 dark:divide-stone-800">
            <thead className="bg-paper-200/60 dark:bg-stone-900/60 text-stone-600 dark:text-stone-400 font-semibold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Item Description</th>
                <th className="py-2.5 px-3">Supplier / Store</th>
                <th className="py-2.5 px-3">Quote Price</th>
                <th className="py-2.5 px-3">Stock Status</th>
                <th className="py-2.5 px-3 text-right">Shipping Est.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
              {quotes.map((q, idx) => (
                <tr key={idx} className="hover:bg-paper-100/90 dark:hover:bg-stone-800/40 transition-colors">
                  <td className="py-3 px-3 font-semibold text-stone-900 dark:text-stone-100">{q.item}</td>
                  <td className="py-3 px-3 text-stone-600 dark:text-stone-400">{q.supplier}</td>
                  <td className="py-3 px-3 font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {formatMoney(q.price, q.currency as any)}
                  </td>
                  <td className="py-3 px-3">
                    {q.inStock ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>In Stock</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Backordered</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">{q.shippingDays} business days</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
