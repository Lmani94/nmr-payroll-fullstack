import io
import re
import zipfile
from typing import Optional
import pandas as pd
import pdfplumber
import pypdfium2 as pdfium
from PIL import Image
import pytesseract
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Float
from sqlalchemy.orm import declarative_base, sessionmaker
from fpdf import FPDF

app = FastAPI(title="NMR Payroll & Project Suite")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = create_engine("sqlite:///./payroll_v3.db", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()

class DailyRecord(Base):
    __tablename__ = "daily_records"
    id = Column(Integer, primary_key=True, index=True)
    emp_id = Column(String, index=True)
    work_date = Column(String, index=True)
    project = Column(String, index=True)
    emp_name = Column(String, index=True)
    per_day_wage = Column(Float)
    area = Column(String)
    work = Column(String)
    present = Column(String)
    ot_hours = Column(Float, default=0.0)
    days_count = Column(Float, default=0.0)
    total_days = Column(Float, default=0.0)
    ot_amount = Column(Float, default=0.0)
    day_amount = Column(Float, default=0.0)
    amount_totally = Column(Float, default=0.0)
    ot_start_time = Column(String, nullable=True)
    ot_end_time = Column(String, nullable=True)

Base.metadata.create_all(bind=engine)

EMPLOYEES = [
    {"emp_id": "414651", "name": "Aditya Kumar", "wage": 517, "designation": "Painter", "pf": "1021095001", "esi": "5221214"},
    {"emp_id": "414021", "name": "Akshay Kumar", "wage": 517, "designation": "Painter", "pf": "1020986002", "esi": "5221114"},
    {"emp_id": "412289", "name": "ALOKKUMAR", "wage": 625, "designation": "Welder", "pf": "1018145003", "esi": "5219421"},
    {"emp_id": "414039", "name": "Aman Kumar", "wage": 517, "designation": "Painter", "pf": "1019880004", "esi": "5220088"},
    {"emp_id": "412898", "name": "Amarnath Kannaujiya", "wage": 568, "designation": "Painter", "pf": "1019880005", "esi": "5220089"},
    {"emp_id": "414543", "name": "Arun Jangde", "wage": 517, "designation": "Painter", "pf": "1020866006", "esi": "5220966"},
    {"emp_id": "414635", "name": "AshishYadav", "wage": 568, "designation": "Painter", "pf": "1020866007", "esi": "5220967"},
    {"emp_id": "414509", "name": "Chandan Kumar", "wage": 517, "designation": "Painter", "pf": "1017830008", "esi": "5220747"},
    {"emp_id": "410463", "name": "JayKumarPatel", "wage": 650, "designation": "Painter", "pf": "1011858009", "esi": "5218036"},
    {"emp_id": "411089", "name": "Meraj", "wage": 625, "designation": "Welder", "pf": "N/A", "esi": "N/A"},
    {"emp_id": "412902", "name": "Raja Kumar", "wage": 625, "designation": "Painter", "pf": "1018458010", "esi": "5218762"},
    {"emp_id": "414565", "name": "Raju Jangde", "wage": 517, "designation": "Painter", "pf": "1014242011", "esi": "5220431"},
    {"emp_id": "411413", "name": "RAVI B", "wage": 625, "designation": "Store Asst/Painter", "pf": "1017814012", "esi": "5218886"},
    {"emp_id": "413985", "name": "Sanjit kumar", "wage": 517, "designation": "Painter", "pf": "1011673013", "esi": "5220432"},
    {"emp_id": "410887", "name": "VikashKumar", "wage": 625, "designation": "Helper", "pf": "1018130014", "esi": "5218418"},
]

PROJECTS = [
    "ARRAM", "HARI UNIVERSITY", "HET", "HNPL", "MSPL -RMC",
    "MSPL 1", "MSPL 3", "MSPL 4", "MSPL 5", "MSPL 6",
    "SKIL", "SKIL SCHOOL", "SKIL VEGETABLE GRAFTING CENTER", "SMSF"
]

class ManualEntry(BaseModel):
    work_date: str
    emp_id: str
    emp_name: str
    per_day_wage: float
    attendance_type: str
    project: str
    area: str
    work: Optional[str] = ""
    has_ot: bool = False
    ot_project: Optional[str] = ""
    ot_area: Optional[str] = ""
    ot_work: Optional[str] = ""
    ot_start_time: Optional[str] = ""
    ot_end_time: Optional[str] = ""
    ot_hours: float = 0.0

def normalize_date(val):
    try:
        dt = pd.to_datetime(val)
        if pd.notna(dt):
            return dt.strftime("%Y-%m-%d")
    except Exception:
        pass
    return str(val).strip()[:10]

def compute_row_metrics(wage, present_flag, ot_hrs):
    p_str = str(present_flag).strip().upper()
    days_count = 1.0 if p_str == "P" else (0.5 if "1/2" in p_str or p_str == "0.5" else 0.0)
    ot_hrs = float(ot_hrs or 0.0)
    total_days = round(days_count + (ot_hrs / 8.0), 4)
    ot_amount = round((wage / 8.0) * ot_hrs, 2)
    day_amount = round(wage * days_count, 2)
    amount_totally = round(day_amount + ot_amount, 2)
    return days_count, total_days, ot_amount, day_amount, amount_totally

@app.get("/api/master")
def get_master():
    return {"employees": EMPLOYEES, "projects": PROJECTS}

@app.delete("/api/reset")
def reset_all_data():
    db = SessionLocal()
    deleted = db.query(DailyRecord).delete()
    db.commit()
    db.close()
    return {"deleted_rows": deleted}

@app.post("/api/manual-entry")
def add_manual_entry(item: ManualEntry):
    db = SessionLocal()
    dc, td, _, day_amt, tot_amt = compute_row_metrics(item.per_day_wage, item.attendance_type, 0)
    db.add(DailyRecord(
        emp_id=item.emp_id, work_date=item.work_date, project=item.project.strip(),
        emp_name=item.emp_name.strip(), per_day_wage=item.per_day_wage, area=item.area.strip(),
        work=item.work or "Regular Site Work", present=item.attendance_type,
        ot_hours=0.0, days_count=dc, total_days=td, ot_amount=0.0,
        day_amount=day_amt, amount_totally=tot_amt,
    ))
    if item.has_ot and item.ot_hours > 0:
        _, ot_td, ot_amt, ot_day_amt, ot_tot_amt = compute_row_metrics(item.per_day_wage, "A", item.ot_hours)
        db.add(DailyRecord(
            emp_id=item.emp_id, work_date=item.work_date,
            project=(item.ot_project or item.project).strip(), emp_name=item.emp_name.strip(),
            per_day_wage=item.per_day_wage, area=(item.ot_area or item.area).strip(),
            work=item.ot_work or item.work or "Overtime Work", present="A",
            ot_hours=item.ot_hours, days_count=0.0, total_days=ot_td,
            ot_amount=ot_amt, day_amount=ot_day_amt, amount_totally=ot_tot_amt,
            ot_start_time=item.ot_start_time, ot_end_time=item.ot_end_time,
        ))
    db.commit()
    db.close()
    return {"status": "saved"}

def parse_dataframe_rows(df: pd.DataFrame):
    df.columns = [str(c).strip().upper() for c in df.columns]
    records = []
    for _, r in df.iterrows():
        emp_name = str(r.get("EMP NAME", "")).strip()
        proj = str(r.get("PROJECT", "")).strip()
        if not emp_name or emp_name.upper() in ("NAN", "NONE") or not proj or proj.upper() in ("NAN", "NONE"):
            continue
        emp_id = str(int(float(r["EMP ID"]))) if pd.notna(r.get("EMP ID")) else "N/A"
        wage = float(r.get("PER DAY WAGE", 0) or 0)
        present = str(r.get("PRESENT", "P")).strip()
        ot_hrs = float(r.get("OT", 0) or 0)
        dc, td, ot_amt, day_amt, tot_amt = compute_row_metrics(wage, present, ot_hrs)

        records.append(DailyRecord(
            emp_id=emp_id,
            work_date=normalize_date(r.get("DATE", "2026-07-21")),
            project=proj,
            emp_name=emp_name,
            per_day_wage=wage,
            area=str(r.get("AREA", "General")).strip(),
            work=str(r.get("WORK", "Site Work")).strip(),
            present=present,
            ot_hours=ot_hrs,
            days_count=dc,
            total_days=td,
            ot_amount=ot_amt,
            day_amount=day_amt,
            amount_totally=tot_amt,
        ))
    return records

def extract_all_pdf_rows(content: bytes):
    rows_out = []
    saved_headers = None
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page_num, page in enumerate(pdf.pages, start=1):
            page_found = False
            tables = page.extract_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines"})
            if not tables:
                tables = page.extract_tables({"vertical_strategy": "text", "horizontal_strategy": "text"})

            for tbl in tables:
                if not tbl:
                    continue
                for row_vals in tbl:
                    clean_cells = [str(c or "").replace("\n", " ").strip() for c in row_vals]
                    if not any(clean_cells):
                        continue
                    upper_cells = [c.upper() for c in clean_cells]
                    if "EMP NAME" in upper_cells or ("PROJECT" in upper_cells and "AREA" in upper_cells):
                        saved_headers = upper_cells
                        continue
                    if saved_headers and len(clean_cells) >= 5:
                        row_dict = dict(zip(saved_headers, clean_cells))
                        emp_name = row_dict.get("EMP NAME", "").strip()
                        proj = row_dict.get("PROJECT", "").strip()
                        if not emp_name or not proj or emp_name.upper() in ("NAN", "NONE", "EMP NAME"):
                            continue
                        wage = float(re.sub(r"[^\d.]", "", row_dict.get("PER DAY WAGE", "0")) or 0)
                        ot_hrs = float(re.sub(r"[^\d.]", "", row_dict.get("OT", "0")) or 0)
                        present = row_dict.get("PRESENT", "P").strip() or "P"
                        dc, td, ot_amt, day_amt, tot_amt = compute_row_metrics(wage, present, ot_hrs)
                        rows_out.append(DailyRecord(
                            emp_id=re.sub(r"\.0$", "", row_dict.get("EMP ID", "N/A").strip()),
                            work_date=normalize_date(row_dict.get("DATE", "2026-07-21")),
                            project=proj, emp_name=emp_name, per_day_wage=wage,
                            area=row_dict.get("AREA", "General").strip() or "General",
                            work=row_dict.get("WORK", "Site Work").strip() or "Site Work",
                            present=present, ot_hours=ot_hrs,
                            days_count=dc,
                            total_days=td,
                            ot_amount=ot_amt,
                            day_amount=day_amt,
                            amount_totally=tot_amt,
                        ))
                        page_found = True

            if not page_found:
                raw_text = page.extract_text() or ""
                if len(raw_text.strip()) < 20:
                    pdf_doc = pdfium.PdfDocument(content)
                    pil_img = pdf_doc[page_num - 1].render(scale=200/72).to_pil()
                    raw_text = pytesseract.image_to_string(pil_img)
                for line in raw_text.splitlines():
                    m = re.search(
                        r"(\d{5,7})\s+(\d{2}-[A-Za-z]{3}-\d{4}|\d{4}-\d{2}-\d{2})\s+([A-Z0-9\s\-]+?)\s+([A-Za-z\s\.]+?)\s+(\d{3,4})\s+(.+?)\s+([PA]|1/2\s*D)\s+(\d+(?:\.\d+)?)",
                        line
                    )
                    if m:
                        emp_id, d_str, proj, emp_name, wage_s, area_work, present, ot_s = m.groups()
                        wage, ot_hrs = float(wage_s), float(ot_s)
                        dc, td, ot_amt, day_amt, tot_amt = compute_row_metrics(wage, present, ot_hrs)
                        rows_out.append(DailyRecord(
                            emp_id=emp_id.strip(), work_date=normalize_date(d_str),
                            project=proj.strip(), emp_name=emp_name.strip(), per_day_wage=wage,
                            area=area_work.strip(), work=area_work.strip(), present=present.strip(),
                            ot_hours=ot_hrs, days_count=dc, total_days=td,
                            ot_amount=ot_amt, day_amount=day_amt, amount_totally=tot_amt,
                        ))
    return rows_out

@app.post("/api/upload-file")
async def upload_file(file: UploadFile = File(...), clear_existing: bool = True):
    content = await file.read()
    fname = file.filename.lower()
    extracted_rows = []

    if fname.endswith((".xlsx", ".xls")):
        xls = pd.ExcelFile(io.BytesIO(content))
        if "ALL DATA" in xls.sheet_names:
            df = pd.read_excel(xls, sheet_name="ALL DATA")
            extracted_rows = parse_dataframe_rows(df)
        elif "Daily sheet" in xls.sheet_names and "ot sheet" in xls.sheet_names:
            df1 = pd.read_excel(xls, sheet_name="Daily sheet")
            df2 = pd.read_excel(xls, sheet_name="ot sheet")
            extracted_rows = parse_dataframe_rows(pd.concat([df1, df2], ignore_index=True))
        else:
            df = pd.read_excel(xls, sheet_name=xls.sheet_names[0])
            extracted_rows = parse_dataframe_rows(df)
    elif fname.endswith(".pdf"):
        extracted_rows = extract_all_pdf_rows(content)
    elif fname.endswith((".png", ".jpg", ".jpeg", ".webp")):
        img = Image.open(io.BytesIO(content))
        raw_text = pytesseract.image_to_string(img)
        for line in raw_text.splitlines():
            m = re.search(r"(\d{5,7})\s+(\d{2}-[A-Za-z]{3}-\d{4}|\d{4}-\d{2}-\d{2})\s+([A-Z0-9\s\-]+?)\s+([A-Za-z\s]+?)\s+(\d{3,4})", line)
            if m:
                emp_id, d_str, proj, emp_name, wage_str = m.groups()
                wage = float(wage_str)
                dc, td, ot_amt, day_amt, tot_amt = compute_row_metrics(wage, "P", 0)
                extracted_rows.append(DailyRecord(
                    emp_id=emp_id.strip(), work_date=normalize_date(d_str),
                    project=proj.strip(), emp_name=emp_name.strip(), per_day_wage=wage,
                    area="Extracted Area", work="Extracted Work", present="P",
                    ot_hours=0, days_count=dc, total_days=td,
                    ot_amount=ot_amt, day_amount=day_amt, amount_totally=tot_amt,
                ))
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format.")

    db = SessionLocal()
    if clear_existing and extracted_rows:
        db.query(DailyRecord).delete()
    for rec in extracted_rows:
        db.add(rec)
    db.commit()
    count = len(extracted_rows)
    db.close()
    return {"imported_rows": count}

@app.get("/api/dashboard")
def get_dashboard_data():
    db = SessionLocal()
    records = db.query(DailyRecord).all()
    db.close()

    if not records:
        return {"daily": [], "project_summary": [], "project_area": [], "projects": PROJECTS, "employees": []}

    df = pd.DataFrame([{
        "id": r.id, "emp_id": r.emp_id, "work_date": r.work_date, "project": r.project,
        "emp_name": r.emp_name, "per_day_wage": r.per_day_wage, "area": r.area, "work": r.work,
        "present": r.present, "ot_hours": r.ot_hours, "days_count": r.days_count,
        "total_days": r.total_days, "ot_amount": r.ot_amount, "day_amount": r.day_amount,
        "amount_totally": r.amount_totally
    } for r in records])

    proj_sum = df.groupby("project", as_index=False).agg({
        "ot_hours": "sum", "days_count": "sum", "total_days": "sum",
        "ot_amount": "sum", "day_amount": "sum", "amount_totally": "sum"
    }).sort_values("project")

    proj_area = df.groupby(["project", "area"], as_index=False).agg({
        "ot_amount": "sum", "day_amount": "sum", "amount_totally": "sum"
    }).sort_values(["project", "area"])

    emp_sum = df.groupby(["emp_id", "emp_name"], as_index=False).agg({
        "per_day_wage": "max", "days_count": "sum", "ot_hours": "sum",
        "total_days": "sum", "ot_amount": "sum", "day_amount": "sum", "amount_totally": "sum"
    }).sort_values("emp_name")

    emp_list = []
    master_map = {e["emp_id"]: e for e in EMPLOYEES}
    for _, row in emp_sum.iterrows():
        info = master_map.get(str(row["emp_id"]), {"designation": "Worker", "pf": "N/A", "esi": "N/A"})
        basic_wage_only = round(row["day_amount"], 2)
        gross = round(row["day_amount"] + row["ot_amount"], 2)
        pf_ded = round(basic_wage_only * 0.12, 2) if info["pf"] != "N/A" else 0.0
        esi_ded = round(gross * 0.0075, 2) if info["esi"] != "N/A" else 0.0
        net_pay = round(gross - pf_ded - esi_ded)
        emp_list.append({
            **row.to_dict(),
            "designation": info["designation"], "pf_no": info["pf"], "esi_no": info["esi"],
            "basic_earned": basic_wage_only, "pf_ded": pf_ded, "esi_ded": esi_ded, "net_pay": net_pay
        })

    return {
        "daily": df.to_dict(orient="records"),
        "project_summary": proj_sum.round(2).to_dict(orient="records"),
        "project_area": proj_area.round(2).to_dict(orient="records"),
        "projects": sorted(df["project"].unique().tolist()),
        "employees": emp_list
    }

@app.get("/api/project-detail/{project_name}")
def get_project_detail(project_name: str):
    db = SessionLocal()
    records = db.query(DailyRecord).filter(DailyRecord.project == project_name).all()
    all_dates_q = db.query(DailyRecord.work_date).distinct().all()
    db.close()

    all_dates = sorted([d[0] for d in all_dates_q if d[0]])
    if not records:
        return {"report1": [], "report2": [], "dates": all_dates, "matrix": []}

    df = pd.DataFrame([{
        "emp_id": r.emp_id, "work_date": r.work_date, "project": r.project,
        "emp_name": r.emp_name, "per_day_wage": r.per_day_wage, "area": r.area,
        "work": r.work, "present": r.present, "ot_hours": r.ot_hours,
        "days_count": r.days_count, "total_days": r.total_days,
        "ot_amount": r.ot_amount, "day_amount": r.day_amount, "amount_totally": r.amount_totally
    } for r in records])

    rep1 = df.groupby(["emp_name", "per_day_wage"], as_index=False).agg({
        "ot_hours": "sum", "days_count": "sum", "total_days": "sum",
        "ot_amount": "sum", "day_amount": "sum", "amount_totally": "sum"
    }).sort_values("emp_name").round(2)

    rep2 = df.groupby(["project", "area", "work"], as_index=False).agg({
        "ot_hours": "sum", "days_count": "sum", "total_days": "sum",
        "ot_amount": "sum", "day_amount": "sum", "amount_totally": "sum"
    }).round(2)

    matrix = []
    for (eid, ename, wage), grp in df.groupby(["emp_id", "emp_name", "per_day_wage"]):
        day_cells = {}
        present_cnt = 0
        absent_cnt = 0
        total_ot_hrs = round(float(grp["ot_hours"].sum()), 2)

        for d in all_dates:
            d_rows = grp[grp["work_date"] == d]
            is_p = any(str(x).strip().upper() == "P" for x in d_rows["present"])
            is_half = any("1/2" in str(x).strip().upper() for x in d_rows["present"])
            ot_val = round(float(d_rows["ot_hours"].sum()), 2) if not d_rows.empty else 0.0
            ot_label = f"{int(ot_val) if ot_val.is_integer() else ot_val}h"

            if (is_p or is_half) and ot_val > 0:
                day_cells[d] = f"P & OT ({ot_label})"
                present_cnt += 1 if is_p else 0.5
            elif is_p:
                day_cells[d] = "P"
                present_cnt += 1
            elif is_half:
                day_cells[d] = "1/2 P"
                present_cnt += 0.5
            elif ot_val > 0:
                day_cells[d] = f"OT ({ot_label})"
                absent_cnt += 1
            else:
                day_cells[d] = "A"
                absent_cnt += 1

        matrix.append({
            "project": project_name,
            "emp_id": eid,
            "emp_name": ename,
            "per_day_wage": wage,
            "days": day_cells,
            "present_days": present_cnt,
            "absent_days": absent_cnt,
            "total_ot_hours": total_ot_hrs
        })

    return {
        "report1": rep1.to_dict(orient="records"),
        "report2": rep2.to_dict(orient="records"),
        "dates": all_dates,
        "matrix": matrix
    }

@app.get("/api/master-chart")
def get_master_employee_chart():
    db = SessionLocal()
    records = db.query(DailyRecord).all()
    db.close()

    if not records:
        return {"dates": [], "projects": [], "rows": [], "totals": {}}

    df = pd.DataFrame([{
        "emp_id": str(r.emp_id).strip(),
        "work_date": str(r.work_date).strip(),
        "project": str(r.project).strip(),
        "emp_name": str(r.emp_name).strip(),
        "per_day_wage": float(r.per_day_wage or 0),
        "present": str(r.present or "A").strip().upper(),
        "ot_hours": float(r.ot_hours or 0),
        "days_count": float(r.days_count or 0),
        "ot_amount": float(r.ot_amount or 0),
        "day_amount": float(r.day_amount or 0),
        "amount_totally": float(r.amount_totally or 0),
    } for r in records])

    all_dates = sorted(df["work_date"].unique().tolist())
    date_headers = []
    for d in all_dates:
        try:
            dt = pd.to_datetime(d)
            day_label = dt.strftime("%d-%b (%a)")
        except Exception:
            day_label = d
        date_headers.append({"raw": d, "label": day_label})

    all_projects = sorted(df["project"].unique().tolist())
    rows_out = []

    for (eid, ename), grp in df.groupby(["emp_id", "emp_name"]):
        wage = float(grp["per_day_wage"].max())
        day_cnt = round(float(grp["days_count"].sum()), 2)
        ot_hrs = round(float(grp["ot_hours"].sum()), 2)
        ot_in_days = round(ot_hrs / 8.0, 2)
        day_amt = round(float(grp["day_amount"].sum()), 2)
        ot_amt = round(float(grp["ot_amount"].sum()), 2)
        tot_amt = round(day_amt + ot_amt, 2)

        cells = {}
        for d in all_dates:
            d_rows = grp[grp["work_date"] == d]
            reg_rows = d_rows[d_rows["days_count"] > 0]
            ot_rows = d_rows[d_rows["ot_hours"] > 0]

            reg_proj = reg_rows["project"].iloc[0] if not reg_rows.empty else ""
            reg_label = ("1/2 P" if reg_rows["days_count"].sum() == 0.5 else "P") if not reg_rows.empty else ""
            ot_proj = ot_rows["project"].iloc[0] if not ot_rows.empty else ""
            ot_val = round(float(ot_rows["ot_hours"].sum()), 2) if not ot_rows.empty else 0.0
            ot_hr_str = f"{int(ot_val) if ot_val.is_integer() else ot_val}HR" if ot_val > 0 else ""

            cells[d] = {
                "reg_label": reg_label,
                "reg_project": reg_proj,
                "ot_hours": ot_val,
                "ot_hr_str": ot_hr_str,
                "ot_project": ot_proj,
            }

        rows_out.append({
            "emp_id": eid,
            "emp_name": ename,
            "wage": wage,
            "cells": cells,
            "day_count": day_cnt,
            "ot_hours": ot_hrs,
            "ot_in_days": ot_in_days,
            "day_amount": day_amt,
            "ot_amount": ot_amt,
            "total_amount": tot_amt,
        })

    rows_out.sort(key=lambda x: x["emp_name"])
    totals = {
        "day_count": round(sum(r["day_count"] for r in rows_out), 2),
        "ot_hours": round(sum(r["ot_hours"] for r in rows_out), 2),
        "ot_in_days": round(sum(r["ot_in_days"] for r in rows_out), 2),
        "day_amount": round(sum(r["day_amount"] for r in rows_out), 2),
        "ot_amount": round(sum(r["ot_amount"] for r in rows_out), 2),
        "total_amount": round(sum(r["total_amount"] for r in rows_out), 2),
    }

    return {
        "dates": date_headers,
        "projects": all_projects,
        "rows": rows_out,
        "totals": totals,
    }

def build_colorful_payslip_pdf(emp_data: dict) -> bytes:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_fill_color(30, 58, 138)
    pdf.rect(0, 0, 210, 34, "F")
    pdf.set_fill_color(245, 158, 11)
    pdf.rect(0, 34, 210, 3, "F")

    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(12, 9)
    pdf.cell(0, 8, "MONTHLY WAGE & SALARY PAYSLIP", ln=True)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_x(12)
    pdf.cell(0, 6, "Site Fabrication & Engineering Payroll Statement", ln=True)

    pdf.set_text_color(0, 0, 0)
    pdf.set_xy(12, 44)
    info_rows = [
        ("Employee ID", str(emp_data["emp_id"]), "Employee Name", str(emp_data["emp_name"])),
        ("Designation", str(emp_data["designation"]), "Per-Day Wage", f"Rs. {emp_data['per_day_wage']:.2f}"),
        ("PF Number", str(emp_data["pf_no"]), "ESI Number", str(emp_data["esi_no"])),
        ("Paid Days", f"{emp_data['days_count']} days", "Overtime Hours", f"{emp_data['ot_hours']} hrs"),
    ]
    for k1, v1, k2, v2 in info_rows:
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_fill_color(224, 242, 254)
        pdf.cell(35, 8, f" {k1}", border=1, fill=True)
        pdf.cell(58, 8, f" {v1}", border=1)
        pdf.set_fill_color(224, 242, 254)
        pdf.cell(35, 8, f" {k2}", border=1, fill=True)
        pdf.cell(58, 8, f" {v2}", border=1, ln=True)
        pdf.set_x(12)

    pdf.ln(8)
    pdf.set_x(12)
    pdf.set_fill_color(14, 116, 144)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(63, 9, " EARNINGS", border=1, fill=True)
    pdf.cell(30, 9, "AMOUNT (Rs.) ", border=1, align="R", fill=True)
    pdf.set_fill_color(180, 83, 9)
    pdf.cell(63, 9, " DEDUCTIONS", border=1, fill=True)
    pdf.cell(30, 9, "AMOUNT (Rs.) ", border=1, align="R", fill=True, ln=True)

    pdf.set_text_color(0, 0, 0)
    pdf.set_font("Helvetica", "B", 10)
    pdf.set_x(12)
    pdf.cell(63, 9, " Regular Shift Wages", border=1)
    pdf.cell(30, 9, f"{emp_data['basic_earned']:.2f} ", border=1, align="R")
    pdf.cell(63, 9, " EPF Contribution (12%)", border=1)
    pdf.cell(30, 9, f"{emp_data['pf_ded']:.2f} ", border=1, align="R", ln=True)

    pdf.set_x(12)
    pdf.cell(63, 9, " Overtime (OT) Wages", border=1)
    pdf.cell(30, 9, f"{emp_data['ot_amount']:.2f} ", border=1, align="R")
    pdf.cell(63, 9, " ESI Contribution (0.75%)", border=1)
    pdf.cell(30, 9, f"{emp_data['esi_ded']:.2f} ", border=1, align="R", ln=True)

    pdf.set_x(12)
    pdf.set_fill_color(241, 245, 249)
    pdf.cell(63, 9, " GROSS EARNINGS", border=1, fill=True)
    pdf.cell(30, 9, f"{emp_data['amount_totally']:.2f} ", border=1, align="R", fill=True)
    pdf.cell(63, 9, " TOTAL DEDUCTIONS", border=1, fill=True)
    pdf.cell(30, 9, f"{(emp_data['pf_ded'] + emp_data['esi_ded']):.2f} ", border=1, align="R", fill=True, ln=True)

    pdf.ln(6)
    pdf.set_x(12)
    pdf.set_fill_color(5, 150, 105)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(136, 12, " NET TAKE-HOME SALARY PAYABLE", border=1, fill=True)
    pdf.cell(50, 12, f"Rs. {emp_data['net_pay']:,} ", border=1, align="R", fill=True, ln=True)

    return bytes(pdf.output())

@app.get("/api/payslip/{emp_id}")
def get_single_payslip(emp_id: str):
    dash = get_dashboard_data()
    emp = next((e for e in dash["employees"] if str(e["emp_id"]) == str(emp_id)), None)
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    return StreamingResponse(
        io.BytesIO(build_colorful_payslip_pdf(emp)),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Payslip_{emp_id}_{emp['emp_name']}.pdf"},
    )

@app.get("/api/payslips-zip")
def get_all_payslips_zip():
    dash = get_dashboard_data()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for emp in dash["employees"]:
            zf.writestr(f"{emp['emp_id']}_{emp['emp_name']}_Payslip.pdf", build_colorful_payslip_pdf(emp))
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=All_Employee_Payslips.zip"},
    )