import json
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


AdminRole = Literal["owner", "editor"]
ProductCategory = Literal[
    "aneis",
    "brincos",
    "colares",
    "pulseiras",
    "aliancas",
    "prata-925",
    "banhado-18k",
]
OccasionTag = Literal["social", "formatura", "noiva", "editorial"]
LocationType = Literal["studio", "domicilio"]
AppointmentStatus = Literal["pending", "confirmed", "completed", "cancelled"]
JewelryMaterial = Literal["prata-925", "ouro-18k"]
CustomOrderStatus = Literal["new", "quoted", "in_production", "delivered"]


class AdminBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    role: AdminRole = "editor"


class AdminCreate(AdminBase):
    password: str = Field(min_length=6, max_length=128)


class AdminUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: str | None = Field(default=None, min_length=5, max_length=255)
    role: AdminRole | None = None
    password: str | None = Field(default=None, min_length=6, max_length=128)


class AdminResponse(AdminBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    admin: AdminResponse


class ProductBase(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=180)
    category: ProductCategory
    material_details: str = Field(min_length=2)
    warranty_info: str = Field(min_length=2, max_length=255)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    installments_count: int = Field(default=3, ge=1, le=24)
    stock_quantity: int = Field(default=0, ge=0)
    image_url: str = Field(min_length=1)
    hover_image_url: str | None = Field(default=None)
    is_featured: bool = False
    cross_sell_makeup: bool = False
    is_active: bool = True


class ProductCreate(ProductBase):
    slug: str | None = Field(default=None, min_length=2, max_length=180)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=2, max_length=180)
    category: ProductCategory | None = None
    material_details: str | None = Field(default=None, min_length=2)
    warranty_info: str | None = Field(default=None, min_length=2, max_length=255)
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    installments_count: int | None = Field(default=None, ge=1, le=24)
    stock_quantity: int | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, min_length=1)
    hover_image_url: str | None = Field(default=None)
    is_featured: bool | None = None
    cross_sell_makeup: bool | None = None
    is_active: bool | None = None


class ProductResponse(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class ProductDetailResponse(ProductResponse):
    related_products: list[ProductResponse] = Field(default_factory=list)


class MakeupServiceBase(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    occasion_tag: OccasionTag
    description: str = Field(min_length=2)
    includes_lashes: bool = True
    duration_minutes: int = Field(gt=0, le=600)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    image_url: str = Field(min_length=1)
    is_active: bool = True


class MakeupServiceCreate(MakeupServiceBase):
    pass


class MakeupServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    occasion_tag: OccasionTag | None = None
    description: str | None = Field(default=None, min_length=2)
    includes_lashes: bool | None = None
    duration_minutes: int | None = Field(default=None, gt=0, le=600)
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    image_url: str | None = Field(default=None, min_length=1)
    is_active: bool | None = None


class MakeupServiceResponse(MakeupServiceBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class AvailableSlotsResponse(BaseModel):
    target_date: date
    service_id: int
    service_name: str
    duration_minutes: int
    available_slots: list[str]


class MakeupAppointmentBase(BaseModel):
    service_id: int
    client_name: str = Field(min_length=2, max_length=160)
    client_whatsapp: str = Field(min_length=8, max_length=30)
    appointment_date: date
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    location_type: LocationType = "studio"
    client_address: str | None = Field(default=None, max_length=300)
    notes: str | None = None
    interested_product_ids: list[int] = Field(default_factory=list)


class MakeupAppointmentCreate(MakeupAppointmentBase):
    pass


class MakeupAppointmentUpdate(BaseModel):
    service_id: int | None = None
    client_name: str | None = Field(default=None, min_length=2, max_length=160)
    client_whatsapp: str | None = Field(default=None, min_length=8, max_length=30)
    appointment_date: date | None = None
    start_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    location_type: LocationType | None = None
    client_address: str | None = Field(default=None, max_length=300)
    notes: str | None = None
    interested_product_ids: list[int] | None = None
    status: AppointmentStatus | None = None


class MakeupAppointmentResponse(MakeupAppointmentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    end_time: str
    status: AppointmentStatus
    created_at: datetime

    @field_validator("interested_product_ids", mode="before")
    @classmethod
    def parse_interested_product_ids(cls, value: Any) -> list[int]:
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
                if isinstance(parsed, list):
                    return [int(item) for item in parsed]
            except (json.JSONDecodeError, ValueError, TypeError):
                return []
        if isinstance(value, list):
            return [int(item) for item in value]
        return []


class MakeupAppointmentBookingResponse(MakeupAppointmentResponse):
    service_name: str
    interested_products: list[ProductResponse] = Field(default_factory=list)
    whatsapp_message: str


class CustomJewelryOrderBase(BaseModel):
    client_name: str = Field(min_length=2, max_length=160)
    client_whatsapp: str = Field(min_length=8, max_length=30)
    jewelry_type: str = Field(min_length=2, max_length=100)
    material: JewelryMaterial
    engraving_or_details: str = Field(min_length=2)
    desired_date: date | None = None


class CustomJewelryOrderCreate(CustomJewelryOrderBase):
    pass


class CustomJewelryOrderUpdate(BaseModel):
    client_name: str | None = Field(default=None, min_length=2, max_length=160)
    client_whatsapp: str | None = Field(default=None, min_length=8, max_length=30)
    jewelry_type: str | None = Field(default=None, min_length=2, max_length=100)
    material: JewelryMaterial | None = None
    engraving_or_details: str | None = Field(default=None, min_length=2)
    desired_date: date | None = None
    status: CustomOrderStatus | None = None


class CustomJewelryOrderResponse(CustomJewelryOrderBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: CustomOrderStatus
    created_at: datetime


class CustomJewelryOrderBookingResponse(CustomJewelryOrderResponse):
    whatsapp_message: str


class DashboardSummaryResponse(BaseModel):
    pending_appointments_count: int
    new_custom_orders_count: int
    active_products_count: int
    low_stock_count: int
    low_stock_products: list[ProductResponse] = Field(default_factory=list)


class SiteSettingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hero_image_url: str
    updated_at: datetime


class SiteSettingUpdate(BaseModel):
    hero_image_url: str = Field(min_length=1)


class MediaUploadResponse(BaseModel):
    url: str
