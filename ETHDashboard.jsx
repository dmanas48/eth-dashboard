import { useState, useEffect, useCallback, useRef } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Area, AreaChart
} from "recharts";
import { TrendingUp, TrendingDown, RefreshCw, DollarSign, Zap,
  Target, Shield, BarChart2, ChevronDown, ChevronUp, Globe,
  AlertTriangle, Activity, Layers } from "lucide-react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const TAKER_FEE = 0.0005; // 0.05%
const INR_RATE = 85;
const API_URL = "https://api.delta.exchange/v2/tickers/ETHUSD";

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const fmt = (v, decimals = 2) =>
  isFinite(v) ? Number(v).toFixed(decimals) : "—";

const fmtCurrency = (v, currency, decimals = 2) => {
  if (!isFinite(v)) return "—";
  const val = currency === "INR" ? v * INR_RATE : v;
  const sym = currency === "INR" ? "₹" : "$";
  return `${sym}${Number(val).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
};

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

// ─── SECTION WRAPPER ──────────────────────────────────────────────────────────
function Section({ title, icon: Icon, children, accent = "#00d4aa" }) {
  return (
    <div style={{
      background: "rgba(13,17,28,0.85)",
      border: "1px solid rgba(255,255,255,0.07)",
      borderRadius: 16,
      padding: "20px 24px",
      backdropFilter: "blur(12px)",
      position: "relative",
      overflow: "hidden"
    }}>
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 2,
        background: `linear-gradient(90deg, ${accent}, transparent)`
      }} />
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
        {Icon && <Icon size={15} style={{ color: accent }} />}
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em",
          textTransform: "uppercase", color: "rgba(255,255,255,0.5)", fontFamily: "'JetBrains Mono', monospace" }}>
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}

// ─── LABELED INPUT ────────────────────────────────────────────────────────────
function LabeledInput({ label, value, onChange, type = "number", suffix, min, max, step = "any", hint }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", letterSpacing: "0.08em",
        textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
        {label}
      </label>
      <div style={{ position: "relative" }}>
        <input
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          min={min} max={max} step={step}
          style={{
            width: "100%", background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8,
            padding: suffix ? "8px 36px 8px 12px" : "8px 12px",
            color: "#fff", fontSize: 13, fontFamily: "'JetBrains Mono', monospace",
            outline: "none", boxSizing: "border-box"
          }}
        />
        {suffix && (
          <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
            fontSize: 11, color: "rgba(255,255,255,0.35)", fontFamily: "'JetBrains Mono', monospace" }}>
            {suffix}
          </span>
        )}
      </div>
      {hint && <span style={{ fontSize: 10, color: "rgba(255,255,255,0.25)" }}>{hint}</span>}
    </div>
  );
}

// ─── STAT TILE ────────────────────────────────────────────────────────────────
function StatTile({ label, value, sub, color = "#fff", size = "md" }) {
  const fs = size === "lg" ? 22 : size === "sm" ? 13 : 17;
  return (
    <div style={{
      background: "rgba(255,255,255,0.03)", borderRadius: 10,
      padding: "12px 14px", border: "1px solid rgba(255,255,255,0.05)"
    }}>
      <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", marginBottom: 4,
        letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
        {label}
      </div>
      <div style={{ fontSize: fs, fontWeight: 700, color, fontFamily: "'JetBrains Mono', monospace",
        letterSpacing: "-0.02em" }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

// ─── MAIN DASHBOARD ───────────────────────────────────────────────────────────
export default function ETHTradingDashboard() {
  // Live price
  const [livePrice, setLivePrice] = useState(null);
  const [priceChange, setPriceChange] = useState(0);
  const [lastFetch, setLastFetch] = useState(null);
  const [fetchError, setFetchError] = useState(false);

  // Inputs
  const [capitalETH, setCapitalETH] = useState(1);
  const [entry1, setEntry1] = useState(3000);
  const [entry2, setEntry2] = useState(2900);
  const [alloc1, setAlloc1] = useState(50);
  const [alloc2, setAlloc2] = useState(50);
  const [leverage, setLeverage] = useState(10);
  const [direction, setDirection] = useState("LONG"); // LONG | SHORT
  const [recoveryPct, setRecoveryPct] = useState(10);
  const [riskPct, setRiskPct] = useState(2); // risk per trade %
  const [stopLoss, setStopLoss] = useState(2800);

  // Targets
  const [numTargets, setNumTargets] = useState(2);
  const [targets, setTargets] = useState([
    { price: 3200, exitPct: 50 },
    { price: 3500, exitPct: 50 },
    { price: 3800, exitPct: 0 },
    { price: 4000, exitPct: 0 },
    { price: 4200, exitPct: 0 },
  ]);

  // Scenario
  const [scenarioPct, setScenarioPct] = useState(0);

  // Currency
  const [currency, setCurrency] = useState("USD");

  // ── Fetch live price ──────────────────────────────────────────────────────
  const fetchPrice = useCallback(async () => {
    try {
      const res = await fetch(API_URL);
      const data = await res.json();
      const mark = parseFloat(data?.result?.mark_price || data?.result?.close);
      const change = parseFloat(data?.result?.change_24h_percent || 0);
      if (isFinite(mark) && mark > 0) {
        setLivePrice(mark);
        setPriceChange(change);
        setFetchError(false);
      }
    } catch {
      setFetchError(true);
    }
    setLastFetch(new Date());
  }, []);

  useEffect(() => {
    fetchPrice();
    const id = setInterval(fetchPrice, 4000);
    return () => clearInterval(id);
  }, [fetchPrice]);

  // Use live price or fallback to entry1
  const currentPrice = livePrice ?? Number(entry1);

  // ── Core Calculations ─────────────────────────────────────────────────────
  const a1 = clamp(Number(alloc1), 0, 100);
  const a2 = 100 - a1; // enforce 100%
  const capitalUSD = Number(capitalETH) * currentPrice;
  const p1 = Number(entry1);
  const p2 = Number(entry2);
  const lev = Number(leverage);

  // Quantities
  const Q1 = (capitalUSD * (a1 / 100)) / p1;
  const Q2 = (capitalUSD * (a2 / 100)) / p2;
  const Q = Q1 + Q2;

  // Weighted avg entry
  const avgEntry = Q > 0 ? (Q1 * p1 + Q2 * p2) / Q : p1;

  // Position value & margin
  const positionValue = Q * currentPrice;
  const margin = positionValue / lev;

  // Fees
  const entryFee = positionValue * TAKER_FEE;
  const exitFee = positionValue * TAKER_FEE; // approximate using current price
  const totalFees = entryFee + exitFee;

  // Breakeven
  const breakeven = direction === "LONG"
    ? avgEntry + totalFees / Q
    : avgEntry - totalFees / Q;

  // Recovery price
  const recFrac = Number(recoveryPct) / 100;
  const recoveryPrice = direction === "LONG"
    ? avgEntry + totalFees / (recFrac * Q)
    : avgEntry - totalFees / (recFrac * Q);

  // Liquidation
  const liqPrice = direction === "LONG"
    ? avgEntry * (1 - 1 / lev)
    : avgEntry * (1 + 1 / lev);

  // Drawdown / risk
  const slPrice = Number(stopLoss);
  const drawdown = direction === "LONG"
    ? (avgEntry - slPrice) * Q
    : (slPrice - avgEntry) * Q;
  const drawdownPct = (drawdown / capitalUSD) * 100;

  // Unrealized PnL at current price
  const unrealizedPnL = direction === "LONG"
    ? (currentPrice - avgEntry) * Q - totalFees
    : (avgEntry - currentPrice) * Q - totalFees;
  const unrealizedROI = (unrealizedPnL / margin) * 100;

  // Scenario
  const scenarioPrice = currentPrice * (1 + scenarioPct / 100);
  const scenarioPnL = direction === "LONG"
    ? (scenarioPrice - avgEntry) * Q - totalFees
    : (avgEntry - scenarioPrice) * Q - totalFees;
  const scenarioROI = (scenarioPnL / margin) * 100;

  // Target outputs
  const validTargets = targets.slice(0, numTargets);
  const targetTotalPct = validTargets.reduce((s, t) => s + Number(t.exitPct), 0);
  let remainingQ = Q;
  const targetResults = validTargets.map((t) => {
    const exitQ = Q * (Number(t.exitPct) / 100);
    const tPrice = Number(t.price);
    const tExitFee = exitQ * tPrice * TAKER_FEE;
    const pnl = direction === "LONG"
      ? (tPrice - avgEntry) * exitQ - tExitFee
      : (avgEntry - tPrice) * exitQ - tExitFee;
    const roi = (pnl / (margin * (Number(t.exitPct) / 100))) * 100;
    const rr = drawdown > 0 ? pnl / drawdown : 0;
    remainingQ -= exitQ;
    return { ...t, exitQ, pnl, roi, rr, remainingQ: Math.max(remainingQ, 0) };
  });

  // Equity curve data
  const equityCurveData = (() => {
    const points = [];
    const range = avgEntry * 0.3;
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const price = avgEntry - range + (i / steps) * range * 2;
      const pnl = direction === "LONG"
        ? (price - avgEntry) * Q - totalFees
        : (avgEntry - price) * Q - totalFees;
      points.push({ price: parseFloat(price.toFixed(0)), pnl: parseFloat(pnl.toFixed(2)) });
    }
    return points;
  })();

  // ── Target update helpers ─────────────────────────────────────────────────
  const updateTarget = (i, key, val) => {
    setTargets(prev => {
      const next = [...prev];
      next[i] = { ...next[i], [key]: val };
      return next;
    });
  };

  const syncAlloc2 = (v) => {
    setAlloc1(clamp(Number(v), 0, 100));
    setAlloc2(100 - clamp(Number(v), 0, 100));
  };

  // ── Colors ────────────────────────────────────────────────────────────────
  const green = "#00d4aa";
  const red = "#ff4d6d";
  const gold = "#f5c842";
  const blue = "#3d8ef8";
  const pnlColor = unrealizedPnL >= 0 ? green : red;
  const dirColor = direction === "LONG" ? green : red;

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #050810 0%, #0a0f1e 50%, #060b16 100%)",
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      color: "#fff",
      padding: "0 0 60px 0"
    }}>
      {/* Google Font */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700&family=Bebas+Neue&display=swap');
        * { box-sizing: border-box; }
        input[type=range] { -webkit-appearance: none; appearance: none; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.1); outline: none; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: ${green}; cursor: pointer; box-shadow: 0 0 8px ${green}80; }
        input[type=number]::-webkit-inner-spin-button { opacity: 0.3; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
        .glowing { box-shadow: 0 0 20px rgba(0,212,170,0.15); }
      `}</style>

      {/* ── HEADER ── */}
      <div style={{
        background: "rgba(5,8,16,0.95)",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        padding: "14px 28px",
        display: "flex",
        alignItems: "center",
        gap: 24,
        position: "sticky",
        top: 0,
        zIndex: 100,
        backdropFilter: "blur(20px)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: `linear-gradient(135deg, ${green}, #0095ff)`,
            display: "flex", alignItems: "center", justifyContent: "center"
          }}>
            <Activity size={16} color="#000" />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: "0.06em", color: "#fff" }}>
              ETH/USD
            </div>
            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: "0.1em" }}>
              DELTA EXCHANGE
            </div>
          </div>
        </div>

        {/* Live Price */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{
            fontSize: 26, fontWeight: 700, color: livePrice ? green : "rgba(255,255,255,0.4)",
            fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.04em"
          }}>
            {livePrice ? `$${livePrice.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "LOADING..."}
          </span>
          {isFinite(priceChange) && (
            <span style={{ fontSize: 12, color: priceChange >= 0 ? green : red, fontWeight: 600 }}>
              {priceChange >= 0 ? "▲" : "▼"} {Math.abs(priceChange).toFixed(2)}%
            </span>
          )}
        </div>

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
          {/* Currency Toggle */}
          <div style={{
            display: "flex", background: "rgba(255,255,255,0.05)",
            borderRadius: 8, padding: 3, gap: 2
          }}>
            {["USD", "INR"].map(c => (
              <button key={c} onClick={() => setCurrency(c)} style={{
                padding: "5px 14px", borderRadius: 6, border: "none", cursor: "pointer",
                background: currency === c ? green : "transparent",
                color: currency === c ? "#000" : "rgba(255,255,255,0.4)",
                fontSize: 11, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace"
              }}>{c}</button>
            ))}
          </div>

          {/* Direction Toggle */}
          <div style={{
            display: "flex", background: "rgba(255,255,255,0.05)",
            borderRadius: 8, padding: 3, gap: 2
          }}>
            {["LONG", "SHORT"].map(d => (
              <button key={d} onClick={() => setDirection(d)} style={{
                padding: "5px 16px", borderRadius: 6, border: "none", cursor: "pointer",
                background: direction === d ? (d === "LONG" ? green : red) : "transparent",
                color: direction === d ? "#000" : "rgba(255,255,255,0.4)",
                fontSize: 11, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace",
                display: "flex", alignItems: "center", gap: 4
              }}>
                {d === "LONG" ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {d}
              </button>
            ))}
          </div>

          {/* Status */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "rgba(255,255,255,0.3)" }}>
            <div style={{
              width: 6, height: 6, borderRadius: "50%",
              background: fetchError ? red : green,
              boxShadow: fetchError ? `0 0 6px ${red}` : `0 0 6px ${green}`,
              animation: "pulse 2s infinite"
            }} />
            <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}`}</style>
            LIVE
          </div>
        </div>
      </div>

      {/* ── MAIN GRID ── */}
      <div style={{
        maxWidth: 1400, margin: "0 auto", padding: "24px 24px 0",
        display: "grid",
        gridTemplateColumns: "340px 1fr",
        gap: 16
      }}>

        {/* ── LEFT COLUMN: Controls ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

          {/* Capital */}
          <Section title="Capital & Entries" icon={DollarSign} accent={green}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <LabeledInput label="Capital (ETH)" value={capitalETH}
                onChange={setCapitalETH} suffix="ETH" min={0.001} step={0.001} />
              <div style={{
                padding: "8px 12px", background: "rgba(0,212,170,0.06)",
                borderRadius: 8, border: "1px solid rgba(0,212,170,0.15)",
                fontSize: 11, color: green, display: "flex", justifyContent: "space-between"
              }}>
                <span>≈ Capital (USDT)</span>
                <span style={{ fontWeight: 700 }}>{fmtCurrency(capitalUSD, currency)}</span>
              </div>
              <LabeledInput label="Entry Price 1" value={entry1} onChange={setEntry1} suffix="USD" min={0} />
              <LabeledInput label="Entry Price 2" value={entry2} onChange={setEntry2} suffix="USD" min={0} />
            </div>
          </Section>

          {/* Allocation */}
          <Section title="Capital Split" icon={Layers} accent={blue}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", textTransform: "uppercase" }}>
                    Entry 1 Allocation
                  </span>
                  <span style={{ fontSize: 12, color: blue, fontWeight: 700 }}>{a1}%</span>
                </div>
                <input type="range" min={0} max={100} value={a1}
                  onChange={e => syncAlloc2(e.target.value)}
                  style={{ width: "100%", accentColor: blue }} />
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                  <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)" }}>Entry 1: {a1}%</span>
                  <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)" }}>Entry 2: {a2}%</span>
                </div>
              </div>
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4
              }}>
                <StatTile label="Q1 (ETH)" value={fmt(Q1, 4)} color={blue} size="sm" />
                <StatTile label="Q2 (ETH)" value={fmt(Q2, 4)} color={blue} size="sm" />
                <StatTile label="Total Q" value={fmt(Q, 4)} color="#fff" size="sm" />
                <StatTile label="Avg Entry" value={`$${fmt(avgEntry)}`} color={gold} size="sm" />
              </div>
            </div>
          </Section>

          {/* Leverage */}
          <Section title="Leverage & Margin" icon={Zap} accent={gold}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", textTransform: "uppercase" }}>
                    Leverage
                  </span>
                  <span style={{ fontSize: 16, color: gold, fontWeight: 700 }}>{lev}x</span>
                </div>
                <input type="range" min={1} max={100} value={lev}
                  onChange={e => setLeverage(Number(e.target.value))}
                  style={{ width: "100%", accentColor: gold }} />
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                  <span style={{ fontSize: 9, color: "rgba(255,255,255,0.2)" }}>1x</span>
                  <span style={{ fontSize: 9, color: "rgba(255,255,255,0.2)" }}>100x</span>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <StatTile label="Position Value" value={fmtCurrency(positionValue, currency)} size="sm" />
                <StatTile label="Margin Required" value={fmtCurrency(margin, currency)} color={gold} size="sm" />
              </div>
            </div>
          </Section>

          {/* Risk */}
          <Section title="Risk Management" icon={Shield} accent={red}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <LabeledInput label="Stop Loss Price" value={stopLoss} onChange={setStopLoss} suffix="USD" min={0} />
              <LabeledInput label="Risk Per Trade %" value={riskPct} onChange={setRiskPct} suffix="%" min={0.1} max={100} step={0.1} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <StatTile label="Max Drawdown"
                  value={fmtCurrency(Math.abs(drawdown), currency)}
                  color={red} size="sm"
                  sub={`${fmt(Math.abs(drawdownPct))}% of capital`} />
                <StatTile label="Liq. Price"
                  value={`$${fmt(liqPrice)}`}
                  color={lev > 20 ? red : gold} size="sm" />
              </div>
            </div>
          </Section>

        </div>

        {/* ── RIGHT COLUMN ── */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

          {/* Top Stats Row */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: 12
          }}>
            <StatTile label="Avg Entry" value={`$${fmt(avgEntry)}`} color={gold} size="lg" />
            <StatTile label="Breakeven" value={`$${fmt(breakeven)}`} color={blue} size="lg" />
            <StatTile label="Unrealized PnL"
              value={fmtCurrency(unrealizedPnL, currency)}
              color={pnlColor} size="lg"
              sub={`ROI: ${fmt(unrealizedROI)}%`} />
            <StatTile label="Total Fees" value={fmtCurrency(totalFees, currency)} color="rgba(255,255,255,0.6)" size="lg" />
            <StatTile label="Fee Recovery Price"
              value={`$${fmt(recoveryPrice)}`}
              color={green} size="lg"
              sub={`at ${recoveryPct}% position`} />
          </div>

          {/* Equity Curve */}
          <Section title="Equity Curve — PnL vs Price" icon={BarChart2} accent={blue}>
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityCurveData} margin={{ top: 5, right: 10, bottom: 5, left: 10 }}>
                  <defs>
                    <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={green} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={green} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="pnlGradRed" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={red} stopOpacity={0.15} />
                      <stop offset="95%" stopColor={red} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="price" tick={{ fontSize: 9, fill: "rgba(255,255,255,0.3)", fontFamily: "JetBrains Mono" }}
                    tickFormatter={v => `$${(v/1000).toFixed(1)}k`} />
                  <YAxis tick={{ fontSize: 9, fill: "rgba(255,255,255,0.3)", fontFamily: "JetBrains Mono" }}
                    tickFormatter={v => `$${(v/1000).toFixed(1)}k`} />
                  <Tooltip
                    contentStyle={{ background: "#0d1120", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11, fontFamily: "JetBrains Mono" }}
                    labelFormatter={v => `Price: $${v}`}
                    formatter={v => [`$${Number(v).toFixed(2)}`, "PnL"]}
                  />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" strokeDasharray="4 4" />
                  <ReferenceLine x={parseFloat(avgEntry.toFixed(0))} stroke={gold} strokeDasharray="4 4"
                    label={{ value: "Avg Entry", fill: gold, fontSize: 9 }} />
                  <ReferenceLine x={parseFloat(breakeven.toFixed(0))} stroke={blue} strokeDasharray="3 3" />
                  <ReferenceLine x={parseFloat(liqPrice.toFixed(0))} stroke={red} strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="pnl" stroke={green} strokeWidth={2}
                    fill="url(#pnlGrad)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: "flex", gap: 20, marginTop: 8 }}>
              {[
                { color: gold, label: "Avg Entry" },
                { color: blue, label: "Breakeven" },
                { color: red, label: "Liquidation" },
              ].map(l => (
                <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "rgba(255,255,255,0.4)" }}>
                  <div style={{ width: 24, height: 2, background: l.color, borderRadius: 1 }} />
                  {l.label}
                </div>
              ))}
            </div>
          </Section>

          {/* Scenario + Fee Recovery Row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>

            {/* Scenario Simulator */}
            <Section title="Scenario Simulator" icon={Activity} accent="#a855f7">
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", textTransform: "uppercase" }}>
                      Price Change
                    </span>
                    <span style={{ fontSize: 13, color: scenarioPct >= 0 ? green : red, fontWeight: 700 }}>
                      {scenarioPct >= 0 ? "+" : ""}{scenarioPct}%
                    </span>
                  </div>
                  <input type="range" min={-20} max={20} value={scenarioPct} step={0.5}
                    onChange={e => setScenarioPct(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "#a855f7" }} />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                    <span style={{ fontSize: 9, color: "rgba(255,255,255,0.2)" }}>-20%</span>
                    <span style={{ fontSize: 9, color: "rgba(255,255,255,0.2)" }}>+20%</span>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <StatTile label="Sim. Price" value={`$${fmt(scenarioPrice)}`} color="#a855f7" size="sm" />
                  <StatTile label="Sim. PnL"
                    value={fmtCurrency(scenarioPnL, currency)}
                    color={scenarioPnL >= 0 ? green : red} size="sm"
                    sub={`ROI: ${fmt(scenarioROI)}%`} />
                </div>
              </div>
            </Section>

            {/* Fee Recovery Config */}
            <Section title="Fee Recovery System" icon={RefreshCw} accent={green}>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <LabeledInput
                  label="Recovery Position %"
                  value={recoveryPct}
                  onChange={setRecoveryPct}
                  suffix="%"
                  min={1} max={100} step={1}
                  hint="% of position to exit for fee recovery"
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <StatTile label="Total Fees" value={fmtCurrency(totalFees, currency)} size="sm" />
                  <StatTile label="Recovery Price"
                    value={`$${fmt(recoveryPrice)}`}
                    color={green} size="sm"
                    sub={`Exit ${recoveryPct}% here`} />
                  <StatTile label="Entry Fee" value={fmtCurrency(entryFee, currency)} color="rgba(255,255,255,0.5)" size="sm" />
                  <StatTile label="Exit Fee" value={fmtCurrency(exitFee, currency)} color="rgba(255,255,255,0.5)" size="sm" />
                </div>
              </div>
            </Section>
          </div>

          {/* Profit Targets */}
          <Section title="Dynamic Profit Targets" icon={Target} accent={gold}>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16 }}>
              <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Number of targets:</span>
              <div style={{ display: "flex", gap: 6 }}>
                {[1,2,3,4,5].map(n => (
                  <button key={n} onClick={() => setNumTargets(n)} style={{
                    width: 32, height: 32, borderRadius: 8, border: "1px solid",
                    borderColor: numTargets === n ? gold : "rgba(255,255,255,0.1)",
                    background: numTargets === n ? `rgba(245,200,66,0.15)` : "transparent",
                    color: numTargets === n ? gold : "rgba(255,255,255,0.4)",
                    cursor: "pointer", fontWeight: 700, fontSize: 12,
                    fontFamily: "'JetBrains Mono', monospace"
                  }}>{n}</button>
                ))}
              </div>
              <div style={{
                marginLeft: "auto", fontSize: 11,
                color: Math.abs(targetTotalPct - 100) < 0.01 ? green : red
              }}>
                Total Exit: {fmt(targetTotalPct, 0)}% {Math.abs(targetTotalPct - 100) > 0.01 ? "⚠ Must = 100%" : "✓"}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {targets.slice(0, numTargets).map((t, i) => {
                const r = targetResults[i];
                return (
                  <div key={i} style={{
                    background: "rgba(255,255,255,0.03)",
                    border: `1px solid ${r?.pnl >= 0 ? "rgba(0,212,170,0.2)" : "rgba(255,77,109,0.2)"}`,
                    borderRadius: 12, padding: 14
                  }}>
                    <div style={{ fontSize: 10, color: gold, fontWeight: 700, marginBottom: 10,
                      letterSpacing: "0.1em", textTransform: "uppercase" }}>
                      Target {i + 1}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <LabeledInput label="Target Price" value={t.price}
                        onChange={v => updateTarget(i, "price", v)} suffix="USD" min={0} />
                      <LabeledInput label="Exit %" value={t.exitPct}
                        onChange={v => updateTarget(i, "exitPct", v)} suffix="%" min={0} max={100} step={1} />
                      {r && (
                        <div style={{
                          marginTop: 4, padding: 10, background: "rgba(0,0,0,0.3)",
                          borderRadius: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6
                        }}>
                          <div>
                            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginBottom: 2 }}>
                              {r.pnl >= 0 ? "লাভ (Profit)" : "ক্ষতি (Loss)"}
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: r.pnl >= 0 ? green : red }}>
                              {fmtCurrency(r.pnl, currency)}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginBottom: 2 }}>ROI</div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: r.roi >= 0 ? green : red }}>
                              {fmt(r.roi)}%
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginBottom: 2 }}>R:R</div>
                            <div style={{ fontSize: 12, color: r.rr >= 1 ? green : gold }}>
                              1:{fmt(r.rr, 2)}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginBottom: 2 }}>Rem. Q</div>
                            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.6)" }}>
                              {fmt(r.remainingQ, 4)}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

        </div>
      </div>

      {/* ── FOOTER ── */}
      <div style={{
        maxWidth: 1400, margin: "16px auto 0", padding: "0 24px",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        fontSize: 10, color: "rgba(255,255,255,0.2)"
      }}>
        <span>Delta Exchange · ETHUSD · Taker Fee: 0.05%</span>
        <span>Last updated: {lastFetch ? lastFetch.toLocaleTimeString() : "—"} · {fetchError ? "⚠ API Error (using fallback)" : "● Live"}</span>
      </div>
    </div>
  );
}
