import json
from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_admin
from app.models import Admin, MakeupAppointment, MakeupService, Product
from app.schemas import (
    AppointmentStatus,
    AvailableSlotsResponse,
    MakeupAppointmentBookingResponse,
    MakeupAppointmentCreate,
    MakeupAppointmentResponse,
    MakeupAppointmentUpdate,
    MakeupServiceCreate,
    MakeupServiceResponse,
    MakeupServiceUpdate,
    ProductResponse,
)


router = APIRouter(prefix="/makeup", tags=["Makeup"])

WORKDAY_START_MINUTES = 8 * 60
WORKDAY_END_MINUTES = 20 * 60
SLOT_STEP_MINUTES = 30
STUDIO_ADDRESS = "Rua Tácito Pinho, 149, Campo de Fora, Laguna - SC"


def time_to_minutes(time_str: str) -> int:
    hours_str, minutes_str = time_str.split(":")
    hours = int(hours_str)
    minutes = int(minutes_str)
    if not (0 <= hours <= 23 and 0 <= minutes <= 59):
        raise ValueError("Horário inválido.")
    return hours * 60 + minutes


def minutes_to_time(total_minutes: int) -> str:
    hours, minutes = divmod(total_minutes, 60)
    return f"{hours:02d}:{minutes:02d}"


def format_brl(value: Decimal) -> str:
    return f"R$ {value:.2f}".replace(".", ",")


def compute_available_slots(
    db: Session,
    target_date: date,
    duration_minutes: int,
    exclude_appointment_id: int | None = None,
) -> list[str]:
    stmt = select(MakeupAppointment).where(
        MakeupAppointment.appointment_date == target_date,
        MakeupAppointment.status != "cancelled",
    )
    if exclude_appointment_id is not None:
        stmt = stmt.where(MakeupAppointment.id != exclude_appointment_id)
    existing_appointments = db.scalars(stmt).all()
    occupied_intervals = [
        (time_to_minutes(appt.start_time), time_to_minutes(appt.end_time))
        for appt in existing_appointments
    ]
    available: list[str] = []
    current_start = WORKDAY_START_MINUTES
    while current_start + duration_minutes <= WORKDAY_END_MINUTES:
        current_end = current_start + duration_minutes
        has_conflict = any(
            current_start < occ_end and occ_start < current_end
            for occ_start, occ_end in occupied_intervals
        )
        if not has_conflict:
            available.append(minutes_to_time(current_start))
        current_start += SLOT_STEP_MINUTES
    return available


def build_appointment_whatsapp_message(
    appointment: MakeupAppointment,
    service: MakeupService,
    selected_products: list[Product],
) -> str:
    formatted_date = appointment.appointment_date.strftime("%d/%m/%Y")
    location_label = (
        f"No Glam Beauty Studio — {STUDIO_ADDRESS}"
        if appointment.location_type == "studio"
        else f"Domicílio ({appointment.client_address})"
    )
    lines = [
        "Olá, Be Glowing & Glam Beauty Studio! Gostaria de confirmar meu agendamento de maquiagem.",
        f"Cliente: {appointment.client_name}",
        f"Serviço: {service.name} ({format_brl(service.price)} | {service.duration_minutes} min)",
        f"Data: {formatted_date}",
        f"Horário: {appointment.start_time} às {appointment.end_time}",
        f"Local: {location_label}",
    ]
    if appointment.location_type == "domicilio":
        lines.append(
            "Taxa de Deslocamento: R$ 30,00 a R$ 50,00 conforme o bairro (isenta acima de 4 pessoas no mesmo atendimento). Valor exato a combinar pelo WhatsApp."
        )
    if appointment.notes:
        lines.append(f"Observações: {appointment.notes}")
    if selected_products:
        lines.append("Joias de interesse para combinar com a make:")
        for product in selected_products:
            lines.append(f"- {product.name} ({format_brl(product.price)})")
    return "\n".join(lines)


@router.get("/services", response_model=list[MakeupServiceResponse])
def list_makeup_services(db: Session = Depends(get_db)) -> list[MakeupServiceResponse]:
    stmt = (
        select(MakeupService)
        .where(MakeupService.is_active.is_(True))
        .order_by(MakeupService.price.asc(), MakeupService.id.asc())
    )
    services = db.scalars(stmt).all()
    return [MakeupServiceResponse.model_validate(item) for item in services]


@router.get("/available-slots", response_model=AvailableSlotsResponse)
def get_available_slots(
    target_date: date = Query(...),
    service_id: int = Query(...),
    db: Session = Depends(get_db),
) -> AvailableSlotsResponse:
    service = db.scalar(
        select(MakeupService).where(
            MakeupService.id == service_id,
            MakeupService.is_active.is_(True),
        )
    )
    if service is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Serviço de maquiagem não encontrado.",
        )
    slots = compute_available_slots(db, target_date, service.duration_minutes)
    return AvailableSlotsResponse(
        target_date=target_date,
        service_id=service.id,
        service_name=service.name,
        duration_minutes=service.duration_minutes,
        available_slots=slots,
    )


@router.post(
    "/appointments",
    response_model=MakeupAppointmentBookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_makeup_appointment(
    payload: MakeupAppointmentCreate,
    db: Session = Depends(get_db),
) -> MakeupAppointmentBookingResponse:
    service = db.scalar(
        select(MakeupService).where(
            MakeupService.id == payload.service_id,
            MakeupService.is_active.is_(True),
        )
    )
    if service is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Serviço de maquiagem não encontrado.",
        )
    if payload.location_type == "domicilio" and not (
        payload.client_address and payload.client_address.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Informe o endereço para atendimento em domicílio.",
        )
    try:
        start_minutes = time_to_minutes(payload.start_time)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Horário inicial inválido.",
        )
    available_slots = compute_available_slots(
        db,
        payload.appointment_date,
        service.duration_minutes,
    )
    if payload.start_time not in available_slots:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="O horário selecionado não está disponível.",
        )
    end_time = minutes_to_time(start_minutes + service.duration_minutes)
    unique_product_ids = list(dict.fromkeys(payload.interested_product_ids))
    selected_products: list[Product] = []
    if unique_product_ids:
        products_found = db.scalars(
            select(Product).where(
                Product.id.in_(unique_product_ids),
                Product.is_active.is_(True),
            )
        ).all()
        products_by_id = {item.id: item for item in products_found}
        selected_products = [
            products_by_id[pid] for pid in unique_product_ids if pid in products_by_id
        ]
    valid_product_ids = [item.id for item in selected_products]
    appointment = MakeupAppointment(
        service_id=service.id,
        client_name=payload.client_name.strip(),
        client_whatsapp=payload.client_whatsapp.strip(),
        appointment_date=payload.appointment_date,
        start_time=payload.start_time,
        end_time=end_time,
        location_type=payload.location_type,
        client_address=payload.client_address.strip() if payload.client_address else None,
        notes=payload.notes.strip() if payload.notes else None,
        interested_product_ids=json.dumps(valid_product_ids),
        status="pending",
    )
    db.add(appointment)
    db.commit()
    db.refresh(appointment)
    whatsapp_message = build_appointment_whatsapp_message(
        appointment,
        service,
        selected_products,
    )
    appointment_data = MakeupAppointmentResponse.model_validate(appointment).model_dump()
    return MakeupAppointmentBookingResponse(
        **appointment_data,
        service_name=service.name,
        interested_products=[
            ProductResponse.model_validate(item) for item in selected_products
        ],
        whatsapp_message=whatsapp_message,
    )


@router.post(
    "/services",
    response_model=MakeupServiceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_makeup_service(
    payload: MakeupServiceCreate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> MakeupServiceResponse:
    service = MakeupService(**payload.model_dump())
    db.add(service)
    db.commit()
    db.refresh(service)
    return MakeupServiceResponse.model_validate(service)


@router.patch("/services/{service_id}", response_model=MakeupServiceResponse)
def update_makeup_service(
    service_id: int,
    payload: MakeupServiceUpdate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> MakeupServiceResponse:
    service = db.get(MakeupService, service_id)
    if service is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Serviço de maquiagem não encontrado.",
        )
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(service, field, value)
    db.commit()
    db.refresh(service)
    return MakeupServiceResponse.model_validate(service)


@router.delete("/services/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_makeup_service(
    service_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> Response:
    service = db.get(MakeupService, service_id)
    if service is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Serviço de maquiagem não encontrado.",
        )
    try:
        db.delete(service)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não é possível remover um serviço vinculado a agendamentos.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/appointments", response_model=list[MakeupAppointmentResponse])
def list_makeup_appointments(
    appointment_status: AppointmentStatus | None = Query(default=None, alias="status"),
    target_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> list[MakeupAppointmentResponse]:
    stmt = select(MakeupAppointment)
    if appointment_status is not None:
        stmt = stmt.where(MakeupAppointment.status == appointment_status)
    if target_date is not None:
        stmt = stmt.where(MakeupAppointment.appointment_date == target_date)
    stmt = stmt.order_by(
        MakeupAppointment.appointment_date.asc(),
        MakeupAppointment.start_time.asc(),
        MakeupAppointment.id.desc(),
    )
    appointments = db.scalars(stmt).all()
    return [MakeupAppointmentResponse.model_validate(item) for item in appointments]


@router.patch("/appointments/{appointment_id}", response_model=MakeupAppointmentResponse)
def update_makeup_appointment(
    appointment_id: int,
    payload: MakeupAppointmentUpdate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> MakeupAppointmentResponse:
    appointment = db.get(MakeupAppointment, appointment_id)
    if appointment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agendamento não encontrado.",
        )
    update_data = payload.model_dump(exclude_unset=True)
    target_service_id = update_data.get("service_id", appointment.service_id)
    target_date = update_data.get("appointment_date", appointment.appointment_date)
    target_start_time = update_data.get("start_time", appointment.start_time)
    target_status = update_data.get("status", appointment.status)
    schedule_changed = any(
        key in update_data for key in ("service_id", "appointment_date", "start_time")
    )
    if schedule_changed or (appointment.status == "cancelled" and target_status != "cancelled"):
        service = db.get(MakeupService, target_service_id)
        if service is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Serviço de maquiagem não encontrado.",
            )
        try:
            start_minutes = time_to_minutes(target_start_time)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Horário inicial inválido.",
            )
        if target_status != "cancelled":
            available_slots = compute_available_slots(
                db,
                target_date,
                service.duration_minutes,
                exclude_appointment_id=appointment.id,
            )
            if target_start_time not in available_slots:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="O horário selecionado não está disponível.",
                )
        update_data["end_time"] = minutes_to_time(start_minutes + service.duration_minutes)
    if "interested_product_ids" in update_data and update_data["interested_product_ids"] is not None:
        update_data["interested_product_ids"] = json.dumps(
            list(dict.fromkeys(update_data["interested_product_ids"]))
        )
    for field, value in update_data.items():
        setattr(appointment, field, value)
    db.commit()
    db.refresh(appointment)
    return MakeupAppointmentResponse.model_validate(appointment)


class AppointmentBatchDeleteRequest(BaseModel):
    ids: list[int] | None = None
    delete_all: bool = False


@router.post("/appointments/delete-batch")
def delete_makeup_appointments_batch(
    payload: AppointmentBatchDeleteRequest,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> dict[str, int]:
    if payload.delete_all:
        result = db.execute(delete(MakeupAppointment))
        db.commit()
        return {"deleted_count": int(result.rowcount or 0)}
    target_ids = list(dict.fromkeys(payload.ids or []))
    if not target_ids:
        return {"deleted_count": 0}
    result = db.execute(
        delete(MakeupAppointment).where(MakeupAppointment.id.in_(target_ids))
    )
    db.commit()
    return {"deleted_count": int(result.rowcount or 0)}


@router.delete("/appointments/{appointment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_makeup_appointment(
    appointment_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> Response:
    appointment = db.get(MakeupAppointment, appointment_id)
    if appointment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agendamento não encontrado.",
        )
    db.delete(appointment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
