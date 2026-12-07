from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_admin
from app.models import Admin, CustomJewelryOrder
from app.schemas import (
    CustomJewelryOrderBookingResponse,
    CustomJewelryOrderCreate,
    CustomJewelryOrderResponse,
    CustomJewelryOrderUpdate,
    CustomOrderStatus,
)


router = APIRouter(prefix="/custom-orders", tags=["Custom Orders"])

MATERIAL_LABELS = {
    "prata-925": "Prata 925",
    "ouro-18k": "Ouro 18k",
}


def build_custom_order_whatsapp_message(order: CustomJewelryOrder) -> str:
    material_label = MATERIAL_LABELS.get(order.material, order.material)
    lines = [
        "Olá, Be Glowing! Gostaria de solicitar um orçamento de joia sob encomenda.",
        f"Cliente: {order.client_name}",
        f"Peça: {order.jewelry_type}",
        f"Material: {material_label}",
        f"Gravação / Detalhes: {order.engraving_or_details}",
    ]
    if order.desired_date is not None:
        lines.append(f"Data desejada: {order.desired_date.strftime('%d/%m/%Y')}")
    return "\n".join(lines)


@router.post(
    "",
    response_model=CustomJewelryOrderBookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_custom_order(
    payload: CustomJewelryOrderCreate,
    db: Session = Depends(get_db),
) -> CustomJewelryOrderBookingResponse:
    order = CustomJewelryOrder(
        client_name=payload.client_name.strip(),
        client_whatsapp=payload.client_whatsapp.strip(),
        jewelry_type=payload.jewelry_type.strip(),
        material=payload.material,
        engraving_or_details=payload.engraving_or_details.strip(),
        desired_date=payload.desired_date,
        status="new",
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    order_data = CustomJewelryOrderResponse.model_validate(order).model_dump()
    return CustomJewelryOrderBookingResponse(
        **order_data,
        whatsapp_message=build_custom_order_whatsapp_message(order),
    )


@router.get("", response_model=list[CustomJewelryOrderResponse])
def list_custom_orders(
    order_status: CustomOrderStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> list[CustomJewelryOrderResponse]:
    stmt = select(CustomJewelryOrder)
    if order_status is not None:
        stmt = stmt.where(CustomJewelryOrder.status == order_status)
    stmt = stmt.order_by(CustomJewelryOrder.created_at.desc(), CustomJewelryOrder.id.desc())
    orders = db.scalars(stmt).all()
    return [CustomJewelryOrderResponse.model_validate(item) for item in orders]


@router.patch("/{order_id}", response_model=CustomJewelryOrderResponse)
def update_custom_order(
    order_id: int,
    payload: CustomJewelryOrderUpdate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> CustomJewelryOrderResponse:
    order = db.get(CustomJewelryOrder, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pedido sob encomenda não encontrado.",
        )
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(order, field, value)
    db.commit()
    db.refresh(order)
    return CustomJewelryOrderResponse.model_validate(order)


class CustomOrderBatchDeleteRequest(BaseModel):
    ids: list[int] | None = None
    delete_all: bool = False


@router.post("/delete-batch")
def delete_custom_orders_batch(
    payload: CustomOrderBatchDeleteRequest,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> dict[str, int]:
    if payload.delete_all:
        result = db.execute(delete(CustomJewelryOrder))
        db.commit()
        return {"deleted_count": int(result.rowcount or 0)}
    target_ids = list(dict.fromkeys(payload.ids or []))
    if not target_ids:
        return {"deleted_count": 0}
    result = db.execute(
        delete(CustomJewelryOrder).where(CustomJewelryOrder.id.in_(target_ids))
    )
    db.commit()
    return {"deleted_count": int(result.rowcount or 0)}


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_custom_order(
    order_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> Response:
    order = db.get(CustomJewelryOrder, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pedido sob encomenda não encontrado.",
        )
    db.delete(order)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
