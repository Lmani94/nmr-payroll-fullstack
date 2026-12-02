# 🏗️ NMR Payroll, Project Costing & Automated Payslip Suite

A full-stack **Progressive Web App (PWA)** built with **React (Vite)** and **Python (FastAPI)** to automate daily-wage site worker attendance, multi-project cost tracking, overtime (OT) calculations, visual monthly work charts, and statutory PF/ESI PDF payslip generation.

---

## 🌟 Key Features (Beginner-Friendly Overview)

1. **Multi-Format Smart Data Upload (`.xlsx`, `.pdf`, Images):**
   - Upload existing Excel workbooks (`ALL DATA` or combined `Daily sheet` + `ot sheet`), multi-page PDF tables, or scanned images (via OCR).
   - Automatically normalizes dates, worker IDs, wages, shift attendance (`P`, `1/2 D`, `A`), and overtime hours.

2. **Accurate Shift & Overtime Wage Formulas:**
   - **Regular Shift Pay (`DAY AMOUNT`):** `Days Count × Per-Day Wage`
   - **Overtime Pay (`OT AMOUNT`):** `OT Hours × (Per-Day Wage ÷ 8)`
   - **Combined Gross (`AMOUNT TOTALLY`):** `DAY AMOUNT + OT AMOUNT`

3. **6 Interactive Visual & Analytical Tabs:**
   - **Tab 1 — Daily Sheet & Manual Entry:** Calendar-based entry form with auto-filled Employee ID and wage, plus separate project/area/timing tracking for overtime.
   - **Tab 2 — Project Summary:** Total hours, days, regular pay, OT pay, and grand totals across every project (`ARRAM`, `HARI UNIVERSITY`, `HET`, `HNPL`, `MSPL`, `SKIL`, `SMSF`, etc.).
   - **Tab 3 — Project & Area Breakdown:** Color-coded sub-totals grouped by project and site work area.
   - **Tab 4 — Project Reports & Attendance Matrix:** Individual color-coded project tabs showing worker summaries, work descriptions, and date-by-date attendance (`P`, `A`, `P & OT (2h)`).
   - **Tab 5 — Employee PDF Payslips:** Auto-calculates 12% EPF and 0.75% ESI deductions, generates formatted PDF payslips per worker, and provides a one-click `.ZIP` download for all workers.
   - **Tab 6 — Master Employee Work Chart:** Complete monthly matrix featuring a high-contrast project color legend, **diagonal split cells** showing regular shift (`P`) and overtime (`OT + Hours`) side by side, and a bottom Grand Total row.

4. **One-Click Exports & PWA Installation:**
   - Export any screen directly as a **PDF**, **Excel (`.xlsx`)**, or **PNG Image**.
   - Installable directly from Chrome or Edge onto **Windows** (Desktop/Start Menu) and **Android** (Home Screen) like a native app.

---

## 🛠️ Tech Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React, Vite, JavaScript (ES6+), HTML5, CSS3, `html2canvas`, `jsPDF`, SheetJS (`xlsx`) |
| **Backend** | Python 3, FastAPI, Uvicorn, SQLAlchemy, SQLite, Pydantic |
| **Data & PDF Engine** | Pandas, OpenPyXL, PDFPlumber, PyPDFium2, Pillow, Tesseract OCR, FPDF2 |
| **Deployment** | GitHub, Render (Backend API), Vercel (Frontend PWA) |

---

## 📂 Project Folder Structure

```text
nmr-payroll-fullstack/
├── backend/
│   ├── main.py              # FastAPI server, SQLite models, Excel/PDF/OCR parsers & PDF payslip generator
│   └── requirements.txt     # Python dependencies for local & Render cloud deployment
├── frontend/
│   ├── public/
│   │   └── manifest.json    # Progressive Web App (PWA) configuration for Android & Windows install
│   ├── src/
│   │   └── App.jsx          # Complete 6-tab React UI, diagonal matrix chart & PDF/Excel/PNG exports
│   ├── index.html           # Root HTML linking the PWA manifest
│   └── package.json         # Node/React dependencies
├── .gitignore               # Excludes node_modules, __pycache__, and local .db files
└── README.md                # Project documentation and setup guide
