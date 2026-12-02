import React, { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

const PROJECT_PALETTE = [
  { bg: '#dbeafe', badge: '#1d4ed8' },
  { bg: '#fce7f3', badge: '#be185d' },
  { bg: '#fef3c7', badge: '#b45309' },
  { bg: '#e0e7ff', badge: '#4338ca' },
  { bg: '#ffedd5', badge: '#c2410c' },
  { bg: '#f3e8ff', badge: '#7e22ce' },
  { bg: '#ccfbf1', badge: '#0f766e' },
  { bg: '#fee2e2', badge: '#b91c1c' },
  { bg: '#dcfce7', badge: '#15803d' },
  { bg: '#fae8ff', badge: '#a21caf' },
];

const CHART_PROJECT_COLORS = [
  { fill: '#dbeafe', border: '#1d4ed8' },
  { fill: '#fce7f3', border: '#be185d' },
  { fill: '#fef3c7', border: '#b45309' },
  { fill: '#dcfce7', border: '#15803d' },
  { fill: '#f3e8ff', border: '#7e22ce' },
  { fill: '#ffedd5', border: '#c2410c' },
  { fill: '#ccfbf1', border: '#0f766e' },
  { fill: '#fee2e2', border: '#b91c1c' },
  { fill: '#e0e7ff', border: '#4338ca' },
  { fill: '#fef9c3', border: '#854d0e' },
  { fill: '#fae8ff', border: '#a21caf' },
  { fill: '#e0f2fe', border: '#0369a1' },
  { fill: '#ecfccb', border: '#3f6212' },
  { fill: '#ffe4e6', border: '#be123c' },
];

export default function App() {
  const [entryMode, setEntryMode] = useState(null);
  const [activeTab, setActiveTab] = useState('daily');
  const exportAreaRef = useRef(null);

  const [master, setMaster] = useState({ employees: [], projects: [] });
  const [dash, setDash] = useState({ daily: [], project_summary: [], project_area: [], projects: [], employees: [] });
  const [masterChart, setMasterChart] = useState({ dates: [], projects: [], rows: [], totals: {} });
  const [selectedProject, setSelectedProject] = useState('');
  const [projectDetail, setProjectDetail] = useState({ report1: [], report2: [], dates: [], matrix: [] });
  const [uploading, setUploading] = useState(false);

  // Manual Form States
  const [workDate, setWorkDate] = useState('2026-07-21');
  const [empName, setEmpName] = useState('');
  const [empId, setEmpId] = useState('');
  const [wage, setWage] = useState(0);
  const [attendanceType, setAttendanceType] = useState('P');
  const [project, setProject] = useState('');
  const [area, setArea] = useState('');
  const [work, setWork] = useState('');
  const [hasOt, setHasOt] = useState(false);
  const [otProject, setOtProject] = useState('');
  const [otArea, setOtArea] = useState('');
  const [otStart, setOtStart] = useState('17:30');
  const [otEnd, setOtEnd] = useState('21:30');
  const [otHours, setOtHours] = useState(4);

  const loadAllData = async () => {
    const [mRes, dRes, cRes] = await Promise.all([
      fetch(`${API}/master`),
      fetch(`${API}/dashboard`),
      fetch(`${API}/master-chart`),
    ]);
    const mData = await mRes.json();
    const dData = await dRes.json();
    const cData = await cRes.json();
    setMaster(mData);
    setDash(dData);
    setMasterChart(cData);
    if (mData.projects.length && !project) {
      setProject(mData.projects[0]);
      setOtProject(mData.projects[0]);
    }
    const firstProj = dData.projects[0] || mData.projects[0] || '';
    if (firstProj) {
      setSelectedProject(firstProj);
      loadProjectDetail(firstProj);
    }
  };

  const loadProjectDetail = async (projName) => {
    setSelectedProject(projName);
    const res = await fetch(`${API}/project-detail/${encodeURIComponent(projName)}`);
    setProjectDetail(await res.json());
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const handleResetAll = async () => {
    if (!window.confirm('Delete all existing records and start fresh?')) return;
    await fetch(`${API}/reset`, { method: 'DELETE' });
    setDash({ daily: [], project_summary: [], project_area: [], projects: [], employees: [] });
    setMasterChart({ dates: [], projects: [], rows: [], totals: {} });
    setProjectDetail({ report1: [], report2: [], dates: [], matrix: [] });
    setEntryMode(null);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${API}/upload-file`, { method: 'POST', body: fd });
    const result = await res.json();
    setUploading(false);
    alert(`Successfully extracted ${result.imported_rows || 0} rows!`);
    await loadAllData();
    setActiveTab('summary');
  };

  const handleEmpChange = (name) => {
    setEmpName(name);
    const found = master.employees.find((e) => e.name === name);
    setEmpId(found ? found.emp_id : '');
    setWage(found ? found.wage : 0);
  };

  const handleOtTime = (s, e) => {
    setOtStart(s);
    setOtEnd(e);
    if (s && e) {
      const [sh, sm] = s.split(':').map(Number);
      const [eh, em] = e.split(':').map(Number);
      let diff = (eh * 60 + em - (sh * 60 + sm)) / 60;
      if (diff < 0) diff += 24;
      setOtHours(Number(diff.toFixed(2)));
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!empId) return alert('Select an employee first');
    await fetch(`${API}/manual-entry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        work_date: workDate, emp_id: empId, emp_name: empName,
        per_day_wage: wage, attendance_type: attendanceType,
        project, area, work, has_ot: hasOt, ot_project: otProject,
        ot_area: otArea, ot_work: work, ot_start_time: otStart,
        ot_end_time: otEnd, ot_hours: Number(otHours),
      }),
    });
    setArea('');
    setWork('');
    setHasOt(false);
    await loadAllData();
  };

  // --- Exact Screen-Look Exports (PNG, PDF, Excel) ---
  const exportExactPNG = async (filename) => {
    if (!exportAreaRef.current) return;
    const canvas = await html2canvas(exportAreaRef.current, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    const link = document.createElement('a');
    link.download = `${filename}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const exportExactPDF = async (filename) => {
    if (!exportAreaRef.current) return;
    const canvas = await html2canvas(exportAreaRef.current, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageW) / canvas.width;

    let heightLeft = imgH;
    let position = 0;
    pdf.addImage(imgData, 'PNG', 0, position, pageW, imgH);
    heightLeft -= pageH;

    while (heightLeft > 0) {
      position = heightLeft - imgH;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, pageW, imgH);
      heightLeft -= pageH;
    }
    pdf.save(`${filename}.pdf`);
  };

  const exportExactExcel = (filename) => {
    if (!exportAreaRef.current) return;
    const tables = exportAreaRef.current.querySelectorAll('table');
    const wb = XLSX.utils.book_new();
    tables.forEach((tbl, idx) => {
      const ws = XLSX.utils.table_to_sheet(tbl);
      XLSX.utils.book_append_sheet(wb, ws, `Sheet_${idx + 1}`);
    });
    XLSX.writeFile(wb, `${filename}.xlsx`);
  };

  const ExportBar = ({ filePrefix }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button onClick={() => exportExactPDF(filePrefix)} style={{ ...expBtn, background: '#be123c' }}>
        📄 Download PDF
      </button>
      <button onClick={() => exportExactExcel(filePrefix)} style={{ ...expBtn, background: '#15803d' }}>
        📊 Download Excel (.xlsx)
      </button>
      <button onClick={() => exportExactPNG(filePrefix)} style={{ ...expBtn, background: '#1d4ed8' }}>
        🖼️ Download PNG Image
      </button>
    </div>
  );

  // --- START SCREEN ---
  if (!entryMode) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #0f766e 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'system-ui, sans-serif', color: '#000000' }}>
        <div style={{ maxWidth: 780, width: '100%', background: '#ffffff', borderRadius: 20, padding: 36, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.45)', textAlign: 'center' }}>
          <span style={{ background: '#fef3c7', color: '#78350f', padding: '6px 14px', borderRadius: 99, fontWeight: '800', fontSize: 13 }}>
            SMART SITE PAYROLL & PROJECT SUITE
          </span>
          <h1 style={{ color: '#0f172a', fontSize: 30, fontWeight: '800', marginTop: 14, marginBottom: 8 }}>
            How would you like to start today?
          </h1>
          <p style={{ color: '#1e293b', fontWeight: '600', marginBottom: 30 }}>
            Upload your monthly sheet (Excel, PDF, or Image) to auto-generate all project reports, master work chart & payslips, or enter attendance manually.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            <label style={{ cursor: 'pointer', background: 'linear-gradient(135deg, #1d4ed8, #0284c7)', color: '#ffffff', padding: 28, borderRadius: 16, boxShadow: '0 10px 20px rgba(29,78,216,0.3)' }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>📂</div>
              <h3 style={{ margin: '0 0 8px 0', fontSize: 20, fontWeight: '800' }}>1. Upload Sheet / PDF / Image</h3>
              <p style={{ margin: 0, fontSize: 13, fontWeight: '600' }}>
                Select .xlsx, .pdf, or table image to extract all project tabs & payslips
              </p>
              <input
                type="file"
                accept=".xlsx,.xls,.pdf,.png,.jpg,.jpeg"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  setEntryMode('upload');
                  await handleFileUpload(e);
                }}
              />
            </label>

            <div
              onClick={() => setEntryMode('manual')}
              style={{ cursor: 'pointer', background: 'linear-gradient(135deg, #6d28d9, #be185d)', color: '#ffffff', padding: 28, borderRadius: 16, boxShadow: '0 10px 20px rgba(109,40,217,0.3)' }}
            >
              <div style={{ fontSize: 40, marginBottom: 10 }}>✍️</div>
              <h3 style={{ margin: '0 0 8px 0', fontSize: 20, fontWeight: '800' }}>2. Add Data Manually</h3>
              <p style={{ margin: 0, fontSize: 13, fontWeight: '600' }}>
                Pick calendar date, select worker (auto Emp ID & Wage), and log OT timing
              </p>
            </div>
          </div>

          {dash.daily.length > 0 && (
            <div style={{ marginTop: 26, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <button
                onClick={() => setEntryMode('manual')}
                style={{ background: '#059669', color: '#ffffff', border: 'none', padding: '11px 22px', borderRadius: 8, fontWeight: '800', cursor: 'pointer' }}
              >
                View Loaded Data ({dash.daily.length} rows) →
              </button>
              <button
                onClick={handleResetAll}
                style={{ background: '#dc2626', color: '#ffffff', border: 'none', padding: '11px 22px', borderRadius: 8, fontWeight: '800', cursor: 'pointer' }}
              >
                🔄 Refresh / Delete Old Data
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const grandTotal = dash.project_summary.reduce(
    (acc, r) => ({
      ot_hours: acc.ot_hours + r.ot_hours,
      days_count: acc.days_count + r.days_count,
      total_days: acc.total_days + r.total_days,
      ot_amount: acc.ot_amount + r.ot_amount,
      day_amount: acc.day_amount + r.day_amount,
      amount_totally: acc.amount_totally + r.amount_totally,
    }),
    { ot_hours: 0, days_count: 0, total_days: 0, ot_amount: 0, day_amount: 0, amount_totally: 0 }
  );

  const rep1Total = projectDetail.report1.reduce(
    (acc, r) => ({
      ot_hours: acc.ot_hours + r.ot_hours,
      days_count: acc.days_count + r.days_count,
      total_days: acc.total_days + r.total_days,
      ot_amount: acc.ot_amount + r.ot_amount,
      day_amount: acc.day_amount + r.day_amount,
      amount_totally: acc.amount_totally + r.amount_totally,
    }),
    { ot_hours: 0, days_count: 0, total_days: 0, ot_amount: 0, day_amount: 0, amount_totally: 0 }
  );

  return (
    <div style={{ minHeight: '100vh', background: '#e2e8f0', color: '#000000', fontFamily: 'system-ui, sans-serif', paddingBottom: 40 }}>
      {/* Top Header */}
      <div style={{ background: 'linear-gradient(90deg, #1e1b4b 0%, #1d4ed8 55%, #0f766e 100%)', color: '#ffffff', padding: '16px 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: '800' }}>NMR Project Costing & Automated Payslip Portal</h2>
          <span style={{ fontSize: 13, fontWeight: '600' }}>High-Contrast View • Project Tabs • Master Work Chart • PDF / Excel / PNG</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <label style={{ background: '#facc15', color: '#000000', padding: '8px 14px', borderRadius: 8, fontWeight: '800', cursor: 'pointer', fontSize: 13 }}>
            {uploading ? 'Extracting...' : '📤 Upload New File'}
            <input type="file" accept=".xlsx,.xls,.pdf,.png,.jpg,.jpeg" style={{ display: 'none' }} onChange={handleFileUpload} />
          </label>
          <button onClick={handleResetAll} style={{ background: '#dc2626', color: '#ffffff', border: 'none', padding: '8px 14px', borderRadius: 8, fontWeight: '800', cursor: 'pointer', fontSize: 13 }}>
            🔄 Refresh / Clear All
          </button>
          <button onClick={() => setEntryMode(null)} style={{ background: '#ffffff', color: '#000000', border: 'none', padding: '8px 14px', borderRadius: 8, fontWeight: '800', cursor: 'pointer', fontSize: 13 }}>
            Home
          </button>
        </div>
      </div>

      {/* Main 6 Navigation Tabs */}
      <div style={{ maxWidth: 1400, margin: '20px auto 0', padding: '0 16px', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {[
          { id: 'daily', label: '1. Daily Sheet & Entry', color: '#6d28d9' },
          { id: 'summary', label: '2. Project Summary', color: '#0369a1' },
          { id: 'area', label: '3. Project & Area', color: '#047857' },
          { id: 'project_detail', label: '4. Project Reports (1, 2 & Matrix)', color: '#b45309' },
          { id: 'payslips', label: '5. Employee PDF Payslips', color: '#be123c' },
          { id: 'master_chart', label: '6. Master Employee Work Chart', color: '#0f766e' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              background: activeTab === t.id ? t.color : '#ffffff',
              color: activeTab === t.id ? '#ffffff' : '#000000',
              border: `2px solid ${t.color}`,
              padding: '10px 16px',
              borderRadius: 10,
              fontWeight: '800',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ maxWidth: 1400, margin: '18px auto', padding: '0 16px' }}>
        {/* ================= TAB 1: DAILY ENTRY + SHEET ================= */}
        {activeTab === 'daily' && (
          <div>
            <form onSubmit={handleManualSubmit} style={{ background: '#ffffff', padding: 20, borderRadius: 14, borderTop: '5px solid #6d28d9', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', marginBottom: 20 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <h3 style={{ margin: 0, color: '#000000', fontWeight: '800' }}>✍️ Add Daily Worker Attendance & Overtime</h3>
                <ExportBar filePrefix="Daily_Attendance_Sheet" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
                <div>
                  <label style={lbl}>Date (Calendar)</label>
                  <input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} style={inp} required />
                </div>
                <div>
                  <label style={lbl}>Employee Name</label>
                  <select value={empName} onChange={(e) => handleEmpChange(e.target.value)} style={inp} required>
                    <option value="">-- Select Worker --</option>
                    {master.employees.map((e) => (
                      <option key={e.emp_id} value={e.name}>{e.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={lbl}>Emp Code (Auto)</label>
                  <input value={empId} readOnly style={{ ...inp, background: '#f3e8ff', fontWeight: '800' }} />
                </div>
                <div>
                  <label style={lbl}>Per-Day Wage ₹ (Auto)</label>
                  <input value={`₹ ${wage}`} readOnly style={{ ...inp, background: '#dcfce7', fontWeight: '800' }} />
                </div>
                <div>
                  <label style={lbl}>Shift Status</label>
                  <select value={attendanceType} onChange={(e) => setAttendanceType(e.target.value)} style={inp}>
                    <option value="P">Present (1.0 Day)</option>
                    <option value="1/2 D">Half Day (0.5 Day)</option>
                  </select>
                </div>
                <div>
                  <label style={lbl}>Project Name</label>
                  <select value={project} onChange={(e) => setProject(e.target.value)} style={inp}>
                    {master.projects.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={lbl}>Work Area</label>
                  <input placeholder="e.g. Global School" value={area} onChange={(e) => setArea(e.target.value)} style={inp} required />
                </div>
                <div>
                  <label style={lbl}>Work Description</label>
                  <input placeholder="e.g. Buffing & Painting" value={work} onChange={(e) => setWork(e.target.value)} style={inp} />
                </div>
              </div>

              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px dashed #64748b' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: '800', color: '#000000', cursor: 'pointer' }}>
                  <input type="checkbox" checked={hasOt} onChange={(e) => setHasOt(e.target.checked)} />
                  Add Overtime (OT) with Separate Project, Area & Timing
                </label>
                {hasOt && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginTop: 10, background: '#fef08a', padding: 12, borderRadius: 10 }}>
                    <div>
                      <label style={lbl}>OT Project</label>
                      <select value={otProject} onChange={(e) => setOtProject(e.target.value)} style={inp}>
                        {master.projects.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={lbl}>OT Work Area</label>
                      <input placeholder="OT Area" value={otArea} onChange={(e) => setOtArea(e.target.value)} style={inp} required />
                    </div>
                    <div>
                      <label style={lbl}>OT Start Time</label>
                      <input type="time" value={otStart} onChange={(e) => handleOtTime(e.target.value, otEnd)} style={inp} />
                    </div>
                    <div>
                      <label style={lbl}>OT End Time</label>
                      <input type="time" value={otEnd} onChange={(e) => handleOtTime(otStart, e.target.value)} style={inp} />
                    </div>
                    <div>
                      <label style={lbl}>OT Hours (Auto)</label>
                      <input type="number" step="0.25" value={otHours} onChange={(e) => setOtHours(Number(e.target.value))} style={inp} />
                    </div>
                    <div>
                      <label style={lbl}>OT Wage Earned</label>
                      <input readOnly value={`₹ ${((wage / 8) * otHours).toFixed(2)}`} style={{ ...inp, fontWeight: '800', background: '#fde047' }} />
                    </div>
                  </div>
                )}
              </div>

              <button type="submit" style={{ marginTop: 14, background: '#6d28d9', color: '#ffffff', border: 'none', padding: '10px 24px', borderRadius: 8, fontWeight: '800', cursor: 'pointer' }}>
                + Save Daily Entry
              </button>
            </form>

            <div ref={exportAreaRef} style={{ background: '#ffffff', borderRadius: 12, overflowX: 'auto', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
              <table style={tblStyle}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                    <th style={th}>EMP ID</th><th style={th}>DATE</th><th style={th}>PROJECT</th><th style={th}>EMP NAME</th>
                    <th style={th}>PER DAY WAGE</th><th style={th}>AREA</th><th style={th}>WORK</th><th style={th}>PRESENT</th>
                    <th style={th}>OT</th><th style={th}>DAYS COUNT</th><th style={th}>TOTAL DAYS</th>
                    <th style={th}>OT AMOUNT</th><th style={th}>DAY AMOUNT</th><th style={th}>AMOUNT TOTALLY</th>
                  </tr>
                </thead>
                <tbody>
                  {dash.daily.map((r, i) => (
                    <tr key={i} style={{ background: i % 2 === 0 ? '#ffffff' : '#f1f5f9', color: '#000000', fontWeight: '700' }}>
                      <td style={td}>{r.emp_id}</td><td style={td}>{r.work_date}</td><td style={{ ...td, fontWeight: '800' }}>{r.project}</td>
                      <td style={{ ...td, fontWeight: '800' }}>{r.emp_name}</td><td style={td}>{r.per_day_wage}</td><td style={td}>{r.area}</td>
                      <td style={td}>{r.work}</td><td style={{ ...td, fontWeight: '800' }}>{r.present}</td><td style={td}>{r.ot_hours}</td>
                      <td style={td}>{r.days_count}</td><td style={td}>{r.total_days}</td>
                      <td style={td}>{r.ot_amount}</td><td style={td}>{r.day_amount}</td>
                      <td style={{ ...td, fontWeight: '800' }}>{r.amount_totally}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 2: PROJECT SUMMARY ================= */}
        {activeTab === 'summary' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
              <ExportBar filePrefix="Project_Summary_Report" />
            </div>
            <div ref={exportAreaRef} style={{ background: '#ffffff', borderRadius: 12, overflowX: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
              <table style={tblStyle}>
                <thead>
                  <tr style={{ color: '#000000', fontWeight: '800' }}>
                    <th style={{ ...th, background: '#facc15', fontSize: 15 }}>PROJECT NAME</th>
                    <th style={{ ...th, background: '#22d3ee' }}>OT HOURS</th>
                    <th style={{ ...th, background: '#22d3ee' }}>DAY COUNT</th>
                    <th style={{ ...th, background: '#22d3ee' }}>TOTAL DAY</th>
                    <th style={{ ...th, background: '#22d3ee' }}>OT AMOUNT</th>
                    <th style={{ ...th, background: '#22d3ee' }}>DAY AMOUNT</th>
                    <th style={{ ...th, background: '#4ade80', fontSize: 15 }}>TOTAL AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {dash.project_summary.map((r) => (
                    <tr key={r.project} style={{ textAlign: 'center', fontWeight: '800', color: '#000000', background: '#ffffff' }}>
                      <td style={{ ...td, textAlign: 'left', fontSize: 15 }}>{r.project}</td>
                      <td style={td}>{r.ot_hours}</td>
                      <td style={td}>{r.days_count}</td>
                      <td style={td}>{r.total_days}</td>
                      <td style={td}>{r.ot_amount}</td>
                      <td style={td}>{r.day_amount}</td>
                      <td style={{ ...td, fontSize: 16 }}>₹{Math.round(r.amount_totally).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                  <tr style={{ fontWeight: '800', fontSize: 15, textAlign: 'center', color: '#000000', background: '#ffffff' }}>
                    <td style={{ ...td, background: '#4ade80', textAlign: 'left' }}>Grand Total</td>
                    <td style={td}>{grandTotal.ot_hours}</td>
                    <td style={td}>{grandTotal.days_count}</td>
                    <td style={td}>{grandTotal.total_days}</td>
                    <td style={td}>{grandTotal.ot_amount.toFixed(2)}</td>
                    <td style={td}>{grandTotal.day_amount.toFixed(2)}</td>
                    <td style={{ ...td, fontSize: 17 }}>₹{Math.round(grandTotal.amount_totally).toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 3: PROJECT & AREA ================= */}
        {activeTab === 'area' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
              <ExportBar filePrefix="Project_Area_Breakdown" />
            </div>
            <div ref={exportAreaRef} style={{ background: '#ffffff', borderRadius: 12, overflowX: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
              <table style={tblStyle}>
                <thead>
                  <tr style={{ background: '#facc15', color: '#000000', fontSize: 14, fontWeight: '800' }}>
                    <th style={th}>PROJECT</th>
                    <th style={th}>AREA</th>
                    <th style={th}>OT AMOUNT</th>
                    <th style={th}>DAY AMOUNT</th>
                    <th style={th}>AMOUNT TOTALLY</th>
                  </tr>
                </thead>
                <tbody>
                  {dash.project_summary.map((proj, pIdx) => {
                    const subAreas = dash.project_area.filter((a) => a.project === proj.project);
                    const pal = PROJECT_PALETTE[pIdx % PROJECT_PALETTE.length];
                    return (
                      <React.Fragment key={proj.project}>
                        {subAreas.map((a, idx) => (
                          <tr key={`${proj.project}-${a.area}`} style={{ background: pal.bg, color: '#000000', fontWeight: '700' }}>
                            <td style={{ ...td, fontWeight: '800' }}>
                              {idx === 0 ? (
                                <span style={{ background: pal.badge, color: '#ffffff', padding: '3px 10px', borderRadius: 6, fontSize: 13 }}>
                                  {proj.project}
                                </span>
                              ) : ''}
                            </td>
                            <td style={{ ...td, fontStyle: 'italic' }}>{a.area}</td>
                            <td style={{ ...td, textAlign: 'center' }}>{a.ot_amount}</td>
                            <td style={{ ...td, textAlign: 'center' }}>{a.day_amount}</td>
                            <td style={{ ...td, textAlign: 'center' }}>{a.amount_totally}</td>
                          </tr>
                        ))}
                        <tr style={{ fontWeight: '800', color: '#000000', background: '#4ade80' }}>
                          <td colSpan={2} style={{ ...td, textAlign: 'left', fontSize: 14 }}>
                            {proj.project} Total
                          </td>
                          <td style={{ ...td, textAlign: 'center', background: '#bbf7d0' }}>{proj.ot_amount}</td>
                          <td style={{ ...td, textAlign: 'center', background: '#bbf7d0' }}>{proj.day_amount}</td>
                          <td style={{ ...td, textAlign: 'center', background: '#bbf7d0' }}>{proj.amount_totally}</td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 4: MULTI-COLOR PROJECT TABS + REPORTS 1, 2 & MATRIX ================= */}
        {activeTab === 'project_detail' && (
          <div>
            <div style={{ background: '#ffffff', padding: 14, borderRadius: 12, marginBottom: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <strong style={{ fontSize: 16, color: '#000000' }}>SELECT PROJECT TAB:</strong>
                <ExportBar filePrefix={`${selectedProject}_Full_Report`} />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {dash.projects.map((p, idx) => {
                  const pal = PROJECT_PALETTE[idx % PROJECT_PALETTE.length];
                  const isActive = selectedProject === p;
                  return (
                    <button
                      key={p}
                      onClick={() => loadProjectDetail(p)}
                      style={{
                        background: isActive ? pal.badge : pal.bg,
                        color: isActive ? '#ffffff' : '#000000',
                        border: `2px solid ${pal.badge}`,
                        padding: '8px 14px',
                        borderRadius: 8,
                        fontWeight: '800',
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div ref={exportAreaRef} style={{ background: '#ffffff', padding: 14, borderRadius: 12 }}>
              <div style={{ background: '#e9d5ff', padding: '10px 14px', fontWeight: '800', fontSize: 18, color: '#000000', marginBottom: 12, border: '1px solid #94a3b8' }}>
                PROJECT ATTENDANCE DETAILS FOR : <span style={{ background: '#22d3ee', padding: '4px 14px', marginLeft: 8 }}>{selectedProject}</span>
              </div>

              {/* Report 1 */}
              <div style={{ overflowX: 'auto', marginBottom: 24 }}>
                <table style={tblStyle}>
                  <thead>
                    <tr style={{ background: '#facc15', color: '#000000', fontWeight: '800' }}>
                      <th style={th}>EMP NAME</th><th style={th}>PER DAY WAGE</th><th style={th}>OT HOURS</th>
                      <th style={th}>DAY COUNT</th><th style={th}>TOTAL DAYS</th><th style={th}>OT AMOUNT</th>
                      <th style={th}>DAY AMOUNT</th><th style={th}>AMOUNT TOTALLY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectDetail.report1.map((r) => (
                      <tr key={r.emp_name} style={{ textAlign: 'center', fontWeight: '800', color: '#000000' }}>
                        <td style={{ ...td, textAlign: 'left' }}>{r.emp_name}</td>
                        <td style={{ ...td, background: '#f0fdf4' }}>{r.per_day_wage}</td>
                        <td style={td}>{r.ot_hours}</td>
                        <td style={td}>{r.days_count}</td>
                        <td style={td}>{r.total_days}</td>
                        <td style={{ ...td, background: '#f0fdf4' }}>{r.ot_amount}</td>
                        <td style={{ ...td, background: '#dcfce7' }}>{r.day_amount}</td>
                        <td style={{ ...td, background: '#dcfce7' }}>{r.amount_totally}</td>
                      </tr>
                    ))}
                    <tr style={{ textAlign: 'center', fontWeight: '800', color: '#000000', background: '#4ade80' }}>
                      <td colSpan={2} style={{ ...td, textAlign: 'left' }}>Grand Total</td>
                      <td style={td}>{rep1Total.ot_hours}</td>
                      <td style={td}>{rep1Total.days_count}</td>
                      <td style={td}>{rep1Total.total_days}</td>
                      <td style={td}>{rep1Total.ot_amount.toFixed(2)}</td>
                      <td style={td}>{rep1Total.day_amount.toFixed(2)}</td>
                      <td style={td}>{rep1Total.amount_totally.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Report 2 */}
              <div style={{ overflowX: 'auto', marginBottom: 24 }}>
                <div style={{ background: '#facc15', padding: '10px 14px', fontWeight: '800', fontSize: 17, color: '#000000', border: '1px solid #94a3b8' }}>
                  PROJECT WORK DETAILS REPORT : <span style={{ background: '#22d3ee', padding: '4px 12px', marginLeft: 10 }}>{selectedProject}</span>
                </div>
                <table style={tblStyle}>
                  <thead>
                    <tr style={{ background: '#4ade80', color: '#000000', fontWeight: '800' }}>
                      <th style={th}>ENTITY</th><th style={th}>PROJECT / AREA</th><th style={th}>WORK</th>
                      <th style={th}>OT hours</th><th style={th}>DAYS COUNT</th><th style={th}>TOTAL DAYS</th>
                      <th style={th}>OT AMOUNT</th><th style={th}>DAY AMOUNT</th><th style={th}>AMOUNT TOTALLY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectDetail.report2.map((r, idx) => (
                      <tr key={idx} style={{ textAlign: 'center', fontWeight: '800', color: '#000000' }}>
                        <td style={td}>{r.project}</td>
                        <td style={{ ...td, fontStyle: 'italic' }}>{r.area}</td>
                        <td style={{ ...td, fontStyle: 'italic' }}>{r.work}</td>
                        <td style={td}>{r.ot_hours}</td>
                        <td style={td}>{r.days_count}</td>
                        <td style={td}>{r.total_days}</td>
                        <td style={{ ...td, background: '#cffafe' }}>{r.ot_amount}</td>
                        <td style={{ ...td, background: '#22d3ee' }}>{r.day_amount}</td>
                        <td style={{ ...td, background: '#22d3ee' }}>{r.amount_totally}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Report 3: Date Matrix */}
              <div style={{ overflowX: 'auto' }}>
                <table style={tblStyle}>
                  <thead>
                    <tr style={{ color: '#000000', fontWeight: '800' }}>
                      <th style={{ ...th, background: '#facc15' }}>PROJECT NAME</th>
                      <th style={{ ...th, background: '#facc15' }}>EMP ID</th>
                      <th style={{ ...th, background: '#facc15' }}>EMP NAME</th>
                      <th style={{ ...th, background: '#facc15' }}>PER DAY WAGE</th>
                      {projectDetail.dates.map((d) => (
                        <th key={d} style={{ ...th, background: '#facc15', color: '#9d174d', fontSize: 11 }}>{d}</th>
                      ))}
                      <th style={{ ...th, background: '#4ade80' }}>PRESENT DAYS</th>
                      <th style={{ ...th, background: '#fca5a5' }}>ABSENT DAYS</th>
                      <th style={{ ...th, background: '#38bdf8' }}>TOTAL OT HRS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectDetail.matrix.map((m) => (
                      <tr key={m.emp_id} style={{ textAlign: 'center', fontWeight: '800', color: '#000000' }}>
                        <td style={td}>{m.project}</td>
                        <td style={td}>{m.emp_id}</td>
                        <td style={td}>{m.emp_name}</td>
                        <td style={td}>{m.per_day_wage}</td>
                        {projectDetail.dates.map((d) => {
                          const status = m.days[d] || 'A';
                          const isPot = status.startsWith('P & OT');
                          const isP = status === 'P' || status === '1/2 P';
                          const isOtOnly = status.startsWith('OT (');
                          return (
                            <td
                              key={d}
                              style={{
                                ...td,
                                background: isPot ? '#fdba74' : isP ? '#fef08a' : isOtOnly ? '#bae6fd' : '#f1f5f9',
                                color: isPot ? '#7c2d12' : isP ? '#b91c1c' : '#000000',
                                fontSize: isPot || isOtOnly ? 11 : 13,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {status}
                            </td>
                          );
                        })}
                        <td style={{ ...td, background: '#bbf7d0', fontSize: 14 }}>{m.present_days}</td>
                        <td style={{ ...td, background: '#fee2e2', fontSize: 14 }}>{m.absent_days}</td>
                        <td style={{ ...td, background: '#bae6fd', fontSize: 14 }}>{m.total_ot_hours}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 5: EMPLOYEE PDF PAYSLIPS ================= */}
        {activeTab === 'payslips' && (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0, color: '#000000', fontWeight: '800' }}>💳 Employee Monthly Payslips ({dash.employees.length} Workers)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <ExportBar filePrefix="All_Workers_Summary" />
                <a
                  href={`${API}/payslips-zip`}
                  style={{ background: '#0f172a', color: '#ffffff', padding: '8px 16px', borderRadius: 8, textDecoration: 'none', fontWeight: '800', fontSize: 13 }}
                >
                  📦 Download All {dash.employees.length} PDF Payslips (.ZIP)
                </a>
              </div>
            </div>

            <div ref={exportAreaRef} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
              {dash.employees.map((emp) => (
                <div key={emp.emp_id} style={{ background: '#ffffff', borderRadius: 14, overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', border: '2px solid #cbd5e1', color: '#000000' }}>
                  <div style={{ background: '#1e3a8a', color: '#ffffff', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', fontWeight: '800' }}>
                    <span>{emp.emp_name}</span>
                    <span style={{ background: '#facc15', color: '#000000', padding: '2px 8px', borderRadius: 6, fontSize: 12 }}>ID: {emp.emp_id}</span>
                  </div>
                  <div style={{ padding: 16, fontSize: 14, fontWeight: '700' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span>Paid Days / OT Hrs:</span>
                      <span>{emp.days_count}d / {emp.ot_hours}h</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span>Regular + OT Gross:</span>
                      <span>₹{emp.amount_totally.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, color: '#b91c1c' }}>
                      <span>PF + ESI Deductions:</span>
                      <span>-₹{(emp.pf_ded + emp.esi_ded).toFixed(2)}</span>
                    </div>
                    <div style={{ background: '#bbf7d0', color: '#000000', padding: '8px 12px', borderRadius: 8, display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: 15, marginBottom: 12 }}>
                      <span>Net Take-Home:</span>
                      <span>₹{emp.net_pay.toLocaleString('en-IN')}</span>
                    </div>
                    <a
                      href={`${API}/payslip/${emp.emp_id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'block', textAlign: 'center', background: '#047857', color: '#ffffff', padding: '9px', borderRadius: 8, textDecoration: 'none', fontWeight: '800' }}
                    >
                      📄 Download PDF Payslip
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB 6: MASTER EMPLOYEE WORK CHART ================= */}
        {activeTab === 'master_chart' && (() => {
          const colorMap = {};
          masterChart.projects.forEach((p, idx) => {
            colorMap[p] = CHART_PROJECT_COLORS[idx % CHART_PROJECT_COLORS.length];
          });

          return (
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <h3 style={{ margin: 0, color: '#000000', fontWeight: '800' }}>📅 Complete Employee Monthly Work & OT Matrix</h3>
                <ExportBar filePrefix="Master_Employee_Work_Chart" />
              </div>

              <div ref={exportAreaRef} style={{ background: '#ffffff', padding: 14, borderRadius: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                {/* Chart Title */}
                <div style={{ background: '#0f172a', color: '#ffffff', padding: '12px 16px', fontSize: 18, fontWeight: '800', textAlign: 'center', borderRadius: '8px 8px 0 0' }}>
                  MASTER EMPLOYEE WORK, PROJECT & OVERTIME CHART
                </div>

                {/* Top Project Color Legend (Light Fill + High-Contrast Outline) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '12px', background: '#f8fafc', border: '1px solid #94a3b8', borderTop: 'none', marginBottom: 12 }}>
                  <strong style={{ alignSelf: 'center', marginRight: 6, color: '#000000' }}>PROJECT COLOR LEGEND:</strong>
                  {masterChart.projects.map((p) => {
                    const c = colorMap[p];
                    return (
                      <span
                        key={p}
                        style={{
                          background: c.fill,
                          color: '#000000',
                          border: `2.5px solid ${c.border}`,
                          padding: '4px 12px',
                          borderRadius: 6,
                          fontWeight: '800',
                          fontSize: 12,
                        }}
                      >
                        {p}
                      </span>
                    );
                  })}
                  <span style={{ background: 'linear-gradient(45deg, #fce7f3 50%, #dbeafe 50%)', color: '#000000', border: '2.5px solid #000000', padding: '4px 12px', borderRadius: 6, fontWeight: '800', fontSize: 12 }}>
                    Split Box = P (Bottom-Left) / OT + HR (Top-Right)
                  </span>
                </div>

                {/* Master Table */}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: '#facc15', color: '#000000', fontWeight: '800' }}>
                        <th style={th}>EMP CODE</th>
                        <th style={th}>EMP NAME</th>
                        <th style={th}>WAGES</th>
                        {masterChart.dates.map((d) => (
                          <th key={d.raw} style={{ ...th, minWidth: 58, fontSize: 11, background: '#fef08a', color: '#000000' }}>
                            {d.label}
                          </th>
                        ))}
                        <th style={{ ...th, background: '#bae6fd' }}>DAY COUNT</th>
                        <th style={{ ...th, background: '#bae6fd' }}>OT COUNT HOUR</th>
                        <th style={{ ...th, background: '#bae6fd' }}>OT IN DAYS</th>
                        <th style={{ ...th, background: '#bbf7d0' }}>DAY AMOUNT</th>
                        <th style={{ ...th, background: '#bbf7d0' }}>OT AMOUNT</th>
                        <th style={{ ...th, background: '#4ade80', fontSize: 13 }}>TOTAL AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {masterChart.rows.map((row) => (
                        <tr key={row.emp_id} style={{ textAlign: 'center', fontWeight: '800', color: '#000000' }}>
                          <td style={td}>{row.emp_id}</td>
                          <td style={{ ...td, textAlign: 'left', whiteSpace: 'nowrap' }}>{row.emp_name}</td>
                          <td style={td}>{row.wage}</td>

                          {masterChart.dates.map((d) => {
                            const cell = row.cells[d.raw] || {};
                            const hasReg = Boolean(cell.reg_label);
                            const hasOt = cell.ot_hours > 0;
                            const regColor = hasReg && colorMap[cell.reg_project] ? colorMap[cell.reg_project].fill : '#f1f5f9';
                            const otColor = hasOt && colorMap[cell.ot_project] ? colorMap[cell.ot_project].fill : '#ffffff';

                            let cellBg = '#f1f5f9';
                            if (hasReg && hasOt) {
                              cellBg = `linear-gradient(45deg, ${regColor} 50%, ${otColor} 50%)`;
                            } else if (hasReg) {
                              cellBg = regColor;
                            } else if (hasOt) {
                              cellBg = `linear-gradient(45deg, #f8fafc 50%, ${otColor} 50%)`;
                            }

                            return (
                              <td
                                key={d.raw}
                                title={`${hasReg ? `Shift: ${cell.reg_project}` : 'Absent'}${hasOt ? ` | OT: ${cell.ot_project} (${cell.ot_hr_str})` : ''}`}
                                style={{
                                  border: '1px solid #64748b',
                                  padding: 3,
                                  height: 44,
                                  minWidth: 58,
                                  background: cellBg,
                                  color: '#000000',
                                  position: 'relative',
                                }}
                              >
                                {!hasReg && !hasOt ? (
                                  <span style={{ color: '#475569', fontWeight: '700' }}>A</span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', lineHeight: 1.05 }}>
                                    <div style={{ textAlign: 'right', fontSize: 10, fontWeight: '900' }}>
                                      {hasOt ? (
                                        <>
                                          <div>OT</div>
                                          <div>{cell.ot_hr_str}</div>
                                        </>
                                      ) : <span>&nbsp;</span>}
                                    </div>
                                    <div style={{ textAlign: 'left', fontSize: 13, fontWeight: '900' }}>
                                      {hasReg ? cell.reg_label : ''}
                                    </div>
                                  </div>
                                )}
                              </td>
                            );
                          })}

                          <td style={{ ...td, background: '#f0f9ff' }}>{row.day_count}</td>
                          <td style={{ ...td, background: '#f0f9ff' }}>{row.ot_hours}</td>
                          <td style={{ ...td, background: '#f0f9ff' }}>{row.ot_in_days}</td>
                          <td style={{ ...td, background: '#f0fdf4' }}>{row.day_amount.toFixed(2)}</td>
                          <td style={{ ...td, background: '#f0fdf4' }}>{row.ot_amount.toFixed(2)}</td>
                          <td style={{ ...td, background: '#dcfce7', fontSize: 13 }}>₹{row.total_amount.toFixed(2)}</td>
                        </tr>
                      ))}

                      {/* Grand Total Row at Bottom */}
                      <tr style={{ background: '#4ade80', color: '#000000', fontWeight: '900', fontSize: 13, textAlign: 'center' }}>
                        <td colSpan={3 + masterChart.dates.length} style={{ ...td, textAlign: 'right', paddingRight: 16 }}>
                          GRAND TOTAL :
                        </td>
                        <td style={td}>{masterChart.totals.day_count}</td>
                        <td style={td}>{masterChart.totals.ot_hours}</td>
                        <td style={td}>{masterChart.totals.ot_in_days}</td>
                        <td style={td}>₹{(masterChart.totals.day_amount || 0).toFixed(2)}</td>
                        <td style={td}>₹{(masterChart.totals.ot_amount || 0).toFixed(2)}</td>
                        <td style={{ ...td, background: '#facc15', fontSize: 14 }}>
                          ₹{Math.round(masterChart.totals.total_amount || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}

const lbl = { display: 'block', fontSize: 12, fontWeight: '800', marginBottom: 4, color: '#000000' };
const inp = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #64748b', boxSizing: 'border-box', color: '#000000', fontWeight: '700', background: '#ffffff' };
const tblStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const th = { border: '1px solid #475569', padding: '9px 10px', fontWeight: '800' };
const td = { border: '1px solid #94a3b8', padding: '7px 10px' };
const expBtn = { color: '#ffffff', border: 'none', padding: '8px 14px', borderRadius: 8, fontWeight: '800', fontSize: 13, cursor: 'pointer' };