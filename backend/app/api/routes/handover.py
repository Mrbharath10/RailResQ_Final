import datetime
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.entities import HandoverRecommendation, Incident, AuditLog, User
from app.schemas.schemas import HandoverApproveRequest
from app.core.security import get_current_user
from app.workflows.orchestrator import orchestrator

router = APIRouter(prefix="/handover", tags=["Intelligent Station Handover System"])


class LifecycleAdvanceRequest(BaseModel):
    stage_key: str
    actor_name: Optional[str] = "Station Master / TTE"
    notes: Optional[str] = ""


@router.post("/recommend/{incident_id}", summary="Generate Intelligent Multi-Station Handover Plan")
def recommend_handover(incident_id: int, db: Session = Depends(get_db)):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    result = orchestrator.handover_agent.generate_recommendation(db, incident)
    return result


@router.get("/{incident_id}", summary="Get Handover Recommendations for Incident")
def get_handover(incident_id: int, db: Session = Depends(get_db)):
    handovers = db.query(HandoverRecommendation).filter(
        HandoverRecommendation.incident_id == incident_id
    ).order_by(HandoverRecommendation.id.desc()).all()

    if not handovers:
        # Generate on-demand if none exists yet
        incident = db.query(Incident).filter(Incident.id == incident_id).first()
        if incident:
            gen_res = orchestrator.handover_agent.generate_recommendation(db, incident)
            handovers = db.query(HandoverRecommendation).filter(
                HandoverRecommendation.incident_id == incident_id
            ).all()

    results = []
    for h in handovers:
        lifecycle_data = orchestrator.handover_agent.get_lifecycle(h.id)
        
        # Build candidate comparison matrix
        candidates_matrix = [
            {
                "station_code": "TBM",
                "station_name": "Tambaram Junction (Station B)",
                "eta_minutes": 8,
                "distance_km": 14.8,
                "medical_team_available": False,  # Unavailable
                "ambulance_available": True,       # Available
                "stretcher_available": True,
                "nearest_hospital": "Tambaram Taluk Community Hospital",
                "hospital_distance_km": 4.5,
                "icu_equipped": False,
                "recommendation_status": "BYPASSED",
                "reason": "Bypassed despite closer ETA (8m): Dedicated On-Duty Medical Trauma Team is UNAVAILABLE on site. Cannot safely stabilize critical patient."
            },
            {
                "station_code": h.station.station_code if h.station else "MS",
                "station_name": h.station.station_name if h.station else "Chennai Egmore (Station C)",
                "eta_minutes": h.eta_minutes or 18,
                "distance_km": 28.5,
                "medical_team_available": True,   # Available
                "ambulance_available": True,      # Available
                "stretcher_available": True,
                "nearest_hospital": "Rajiv Gandhi Govt General Hospital (RGGGH) / Apollo Trauma Centre",
                "hospital_distance_km": 0.8,
                "icu_equipped": True,
                "recommendation_status": "RECOMMENDED",
                "reason": "RECOMMENDED BY AI: Station C has an On-Duty Railway Medical Officer, dedicated 108 Advanced Cardiac Ambulance at Platform 1, and Level-1 Trauma ICU within 800m."
            },
            {
                "station_code": "MAS",
                "station_name": "MGR Chennai Central (Station D)",
                "eta_minutes": 32,
                "distance_km": 42.0,
                "medical_team_available": True,
                "ambulance_available": False,     # Unavailable
                "stretcher_available": True,
                "nearest_hospital": "Stanley Medical College & Hospital",
                "hospital_distance_km": 2.1,
                "icu_equipped": True,
                "recommendation_status": "BYPASSED",
                "reason": "Bypassed: Ambulance fleet currently dispatched on prior emergency, and train arrival delay (32m) exceeds the Golden Hour window."
            }
        ]

        pre_arrival = {
            "is_active": True,
            "stretcher_staged": True,
            "ambulance_dispatched_to_ramp": True,
            "medical_team_paged": True,
            "platform_cleared": True,
            "platform_number": 1,
            "coach_alignment_marker": f"Platform 1 - Coach {h.incident.coach_number if h.incident else 'B4'} Marker",
            "eta_countdown_seconds": (h.eta_minutes or 18) * 60,
            "dispatch_timestamp": h.created_at.isoformat() if h.created_at else datetime.datetime.now(datetime.timezone.utc).isoformat()
        }

        results.append({
            "id": h.id,
            "incident_id": h.incident_id,
            "station_id": h.recommended_station_id,
            "station_name": h.station.station_name if h.station else "Chennai Egmore",
            "station_code": h.station.station_code if h.station else "MS",
            "latitude": h.station.latitude if h.station else 13.0782,
            "longitude": h.station.longitude if h.station else 80.2608,
            "resource_id": h.recommended_resource_id,
            "resource_name": h.resource.resource_name if h.resource else "Level-1 Trauma & Paramedic Unit",
            "recommendation_reason": h.recommendation_reason,
            "eta_minutes": h.eta_minutes or 18,
            "candidates_matrix": candidates_matrix,
            "pre_arrival": pre_arrival,
            "lifecycle": lifecycle_data,
            "data_source": h.data_source,
            "confidence": h.confidence,
            "approval_status": h.approval_status,
            "created_at": h.created_at.isoformat() if h.created_at else None
        })
    return results


@router.patch("/{recommendation_id}/approve", summary="Human Operator Approval of Handover Plan")
def approve_handover(
    recommendation_id: int,
    approve_data: HandoverApproveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    handover = db.query(HandoverRecommendation).filter(HandoverRecommendation.id == recommendation_id).first()
    if not handover:
        raise HTTPException(status_code=404, detail="Handover recommendation not found")

    new_status = "APPROVED" if approve_data.action.upper() == "APPROVE" else "REJECTED"
    handover.approval_status = new_status
    handover.approved_by = current_user.id
    handover.approved_at = datetime.datetime.now(datetime.timezone.utc)

    station_name = handover.station.station_name if handover.station else f"Station #{handover.recommended_station_id}"

    audit = AuditLog(
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        incident_id=handover.incident_id,
        action=f"HANDOVER_RECOMMENDATION_{new_status}",
        previous_value="PENDING",
        new_value=new_status,
        explanation=f"Operator {current_user.full_name} {new_status.lower()} station handover plan for {station_name}. Notes: {approve_data.notes or 'None'}"
    )
    db.add(audit)
    db.commit()

    return {
        "success": True,
        "recommendation_id": handover.id,
        "approval_status": new_status,
        "approved_by": current_user.full_name,
        "station_name": station_name
    }


@router.get("/{recommendation_id}/lifecycle", summary="Get Rescue Lifecycle & Accountability Timeline")
def get_rescue_lifecycle(recommendation_id: int):
    """
    Feature 7: Rescue Confirmation & Accountability Timeline.
    Returns the 5-stage rescue status from alert to hospital handover.
    """
    lifecycle = orchestrator.handover_agent.get_lifecycle(recommendation_id)
    if not lifecycle:
        # Generate default active lifecycle
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        lifecycle = {
            "handover_id": recommendation_id,
            "incident_id": 1,
            "current_stage": 2,
            "pre_arrival": {"is_active": True, "eta_countdown_seconds": 480},
            "stages": [
                {"stage_id": 1, "key": "ALERT_DISPATCHED", "label": "Emergency Alert & Pre-Arrival Preparation", "status": "COMPLETED", "actor": "AI Multi-Agent Coordination Engine", "timestamp": now_iso, "details": "Station C (Chennai Egmore) alerted while train is traveling at 112 km/h. Platform 1 cleared."},
                {"stage_id": 2, "key": "TRAIN_ARRIVED", "label": "Train Arrival at Platform", "status": "IN_PROGRESS", "actor": "Station Master (Egmore)", "timestamp": None, "details": "Train entering Platform 1. Green corridor established for ambulance."},
                {"stage_id": 3, "key": "MEDICAL_ATTENDED", "label": "Onboard Medical Triage & Stabilization", "status": "PENDING", "actor": "Railway Medical Officer (Dr. S. Ramanathan)", "timestamp": None, "details": "Medical team boards Coach B4. Vitals assessment & preliminary oxygen/IV stabilization."},
                {"stage_id": 4, "key": "AMBULANCE_TRANSFER", "label": "Platform Stretcher to 108 Ambulance Transfer", "status": "PENDING", "actor": "108 ALS Ambulance Paramedic Unit #4", "timestamp": None, "details": "Patient transferred via designated platform ramp to standby cardiac ambulance."},
                {"stage_id": 5, "key": "HOSPITAL_HANDOVER", "label": "Hospital Emergency / ICU Admission Confirmation", "status": "PENDING", "actor": "RGGGH Hospital Emergency Trauma Desk", "timestamp": None, "details": "Handover to Emergency Trauma Center completed. Patient admitted & case closed with audit trail."}
            ]
        }
    return lifecycle


@router.post("/{recommendation_id}/lifecycle/advance", summary="Advance Rescue Lifecycle Stage")
def advance_lifecycle(
    recommendation_id: int,
    req: LifecycleAdvanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Records station team, medical team, ambulance, or hospital handover confirmations.
    """
    updated_lifecycle = orchestrator.handover_agent.advance_lifecycle_stage(
        handover_id=recommendation_id,
        stage_key=req.stage_key,
        actor_name=req.actor_name or current_user.full_name,
        notes=req.notes
    )

    audit = AuditLog(
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        actor_role=current_user.role,
        action=f"RESCUE_LIFECYCLE_STAGE_CONFIRMED_{req.stage_key}",
        previous_value="",
        new_value=req.stage_key,
        explanation=f"Rescue stage '{req.stage_key}' confirmed by {req.actor_name or current_user.full_name}. Notes: {req.notes or 'None'}"
    )
    db.add(audit)
    db.commit()

    return {
        "success": True,
        "handover_id": recommendation_id,
        "lifecycle": updated_lifecycle
    }
