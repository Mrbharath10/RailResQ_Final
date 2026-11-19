import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.entities import IncidentDuplicate, Incident, AuditLog, User
from app.schemas.schemas import DuplicateReviewRequest
from app.core.security import get_current_user

router = APIRouter(prefix="/duplicates", tags=["Duplicate Emergency Detection"])


@router.get("", summary="List All Flagged Duplicate Pairs")
def list_duplicates(
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(IncidentDuplicate)
    if status_filter:
        query = query.filter(IncidentDuplicate.review_status == status_filter)

    records = query.order_by(IncidentDuplicate.id.desc()).all()
    results = []
    for r in records:
        inc = db.query(Incident).filter(Incident.id == r.incident_id).first()
        dup = db.query(Incident).filter(Incident.id == r.possible_duplicate_id).first()
        results.append({
            "id": r.id,
            "incident_id": r.incident_id,
            "incident_train": inc.train_number if inc else "N/A",
            "incident_coach": inc.coach_number if inc else "N/A",
            "incident_desc": inc.description if inc else "",
            "possible_duplicate_id": r.possible_duplicate_id,
            "possible_duplicate_train": dup.train_number if dup else "N/A",
            "possible_duplicate_coach": dup.coach_number if dup else "N/A",
            "possible_duplicate_desc": dup.description if dup else "",
            "similarity_score": r.similarity_score,
            "match_reasons": json.loads(r.match_reasons or "[]"),
            "review_status": r.review_status,
            "created_at": r.created_at.isoformat() if r.created_at else None
        })
    return results


@router.post("/review", summary="Operator Review: Confirm or Reject Duplicate Incident Match")
def review_duplicate(
    review_data: DuplicateReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    rec = db.query(IncidentDuplicate).filter(IncidentDuplicate.id == review_data.duplicate_record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Duplicate record not found")

    rec.review_status = review_data.review_status
    rec.reviewed_by = current_user.id

    audit = AuditLog(
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        incident_id=rec.incident_id,
        action=f"DUPLICATE_{review_data.review_status}",
        new_value=review_data.review_status,
        explanation=f"Operator verified potential duplicate between #{rec.incident_id} and #{rec.possible_duplicate_id}. Decision: {review_data.review_status}. Notes: {review_data.notes}"
    )
    db.add(audit)
    db.commit()

    return {
        "success": True,
        "duplicate_record_id": rec.id,
        "review_status": rec.review_status,
        "reviewed_by": current_user.full_name
    }


@router.post("/cluster-multi-complaints", summary="AI Multi-Complaint Classification, Deduplication & Priority Clustering")
def cluster_multi_complaints():
    """
    Feature 3: AI-Based Multi-Complaint Classification & Deduplication.
    Demonstrates clustering 3 raw passenger reports on the same train:
    - Complaint 1: Passenger fainted (Coach B4)
    - Complaint 2: Passenger experiencing chest pain (Coach B4)
    - Complaint 3: Smoke detected in a coach (Coach S4)
    """
    raw_complaints = [
        {
            "complaint_id": "RAW-891",
            "passenger_name": "Karthik R.",
            "coach": "B4",
            "seat": "Seat 38",
            "text": "Passenger fainted suddenly near toilet doorway, unresponsive.",
            "category_detected": "Medical emergency",
            "symptom": "Syncope / Loss of consciousness",
            "raw_priority": "P2 - HIGH"
        },
        {
            "complaint_id": "RAW-892",
            "passenger_name": "Meera V.",
            "coach": "B4",
            "seat": "Seat 42",
            "text": "Passenger experiencing acute crushing chest pain, sweating heavily, difficulty breathing.",
            "category_detected": "Medical emergency",
            "symptom": "Acute Cardiac / Myocardial Infarction risk",
            "raw_priority": "P1 - CRITICAL"
        },
        {
            "complaint_id": "RAW-893",
            "passenger_name": "Sunil Sharma",
            "coach": "S4",
            "seat": "Seat 18",
            "text": "Dense grey smoke detected from electrical distribution box near vestibule.",
            "category_detected": "Fire or smoke",
            "symptom": "Electrical Short Circuit & Smoke Hazard",
            "raw_priority": "P1 - CRITICAL"
        }
    ]

    # AI Multi-Agent Clustering Engine
    # Group Complaint 1 & Complaint 2 (same coach B4, acute health crisis)
    # Isolate Complaint 3 (coach S4, independent fire threat)
    organized_incidents = [
        {
            "incident_id": "INC-CLUST-101",
            "incident_title": "Acute Cardiac Crisis with Syncope (Coach B4)",
            "train_number": "12637",
            "train_name": "Pandian Superfast Express",
            "coach_number": "B4",
            "category": "Medical emergency",
            "final_priority": "P1 - CRITICAL",
            "is_consolidated": True,
            "deduplication_status": "CONSOLIDATED_DUPLICATE_GROUP",
            "underlying_complaints_count": 2,
            "underlying_complaints": [
                raw_complaints[0],
                raw_complaints[1]
            ],
            "ai_clustering_rationale": "Complaints RAW-891 and RAW-892 are co-located in Coach B4 reporting syncope followed by acute chest pain within 2 minutes. Consolidating into a single P1 Cardiac Incident to prevent redundant duplicate medical dispatches.",
            "dispatch_action": "Dispatched Onboard Medical Attendant with Oxygen Cylinder + Alerted Station C (Chennai Egmore) for Level-1 Trauma Handover with 108 Ambulance."
        },
        {
            "incident_id": "INC-CLUST-102",
            "incident_title": "Electrical Short-Circuit & Dense Smoke Hazard (Coach S4)",
            "train_number": "12637",
            "train_name": "Pandian Superfast Express",
            "coach_number": "S4",
            "category": "Fire or smoke",
            "final_priority": "P1 - CRITICAL",
            "is_consolidated": False,
            "deduplication_status": "INDEPENDENT_INCIDENT",
            "underlying_complaints_count": 1,
            "underlying_complaints": [
                raw_complaints[2]
            ],
            "ai_clustering_rationale": "Complaint RAW-893 represents an isolated thermal hazard in Coach S4 with zero overlap with Coach B4 medical cluster. Handled as an independent immediate life-safety incident.",
            "dispatch_action": "Dispatched Train Guard & Carriage & Wagon technician with DCP fire extinguishers. Auxiliary power isolated for Coach S4."
        }
    ]

    return {
        "success": True,
        "input_complaints_count": 3,
        "raw_complaints": raw_complaints,
        "organized_incidents_count": 2,
        "organized_incidents": organized_incidents,
        "clustering_summary": "Successfully consolidated 3 unorganized passenger reports into 2 actionable command-center incidents (1 deduplicated medical crisis + 1 independent electrical hazard)."
    }
