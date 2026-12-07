from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class Admin(Base):
    __tablename__ = "admins"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'editor')", name="ck_admins_role"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="editor")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint(
            "category IN ('aneis', 'brincos', 'colares', 'pulseiras', 'aliancas', 'prata-925', 'banhado-18k')",
            name="ck_products_category",
        ),
        CheckConstraint("price >= 0", name="ck_products_price_non_negative"),
        CheckConstraint("installments_count >= 1", name="ck_products_installments_positive"),
        CheckConstraint("stock_quantity >= 0", name="ck_products_stock_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    material_details: Mapped[str] = mapped_column(Text, nullable=False)
    warranty_info: Mapped[str] = mapped_column(String(255), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    installments_count: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    stock_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    image_url: Mapped[str] = mapped_column(Text, nullable=False)
    hover_image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cross_sell_makeup: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class MakeupService(Base):
    __tablename__ = "makeup_services"
    __table_args__ = (
        CheckConstraint(
            "occasion_tag IN ('social', 'formatura', 'noiva', 'editorial')",
            name="ck_makeup_services_occasion_tag",
        ),
        CheckConstraint("duration_minutes > 0", name="ck_makeup_services_duration_positive"),
        CheckConstraint("price >= 0", name="ck_makeup_services_price_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    occasion_tag: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    includes_lashes: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    image_url: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    appointments: Mapped[list["MakeupAppointment"]] = relationship(back_populates="service")


class MakeupAppointment(Base):
    __tablename__ = "makeup_appointments"
    __table_args__ = (
        CheckConstraint(
            "location_type IN ('studio', 'domicilio')",
            name="ck_makeup_appointments_location_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'confirmed', 'completed', 'cancelled')",
            name="ck_makeup_appointments_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    service_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("makeup_services.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    client_name: Mapped[str] = mapped_column(String(160), nullable=False)
    client_whatsapp: Mapped[str] = mapped_column(String(30), nullable=False)
    appointment_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    start_time: Mapped[str] = mapped_column(String(5), nullable=False)
    end_time: Mapped[str] = mapped_column(String(5), nullable=False)
    location_type: Mapped[str] = mapped_column(String(20), nullable=False, default="studio")
    client_address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    interested_product_ids: Mapped[str] = mapped_column(String(500), nullable=False, default="[]")
    status: Mapped[str] = mapped_column(String(20), index=True, nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    service: Mapped["MakeupService"] = relationship(back_populates="appointments")


class CustomJewelryOrder(Base):
    __tablename__ = "custom_jewelry_orders"
    __table_args__ = (
        CheckConstraint(
            "material IN ('prata-925', 'ouro-18k')",
            name="ck_custom_jewelry_orders_material",
        ),
        CheckConstraint(
            "status IN ('new', 'quoted', 'in_production', 'delivered')",
            name="ck_custom_jewelry_orders_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_name: Mapped[str] = mapped_column(String(160), nullable=False)
    client_whatsapp: Mapped[str] = mapped_column(String(30), nullable=False)
    jewelry_type: Mapped[str] = mapped_column(String(100), nullable=False)
    material: Mapped[str] = mapped_column(String(30), nullable=False)
    engraving_or_details: Mapped[str] = mapped_column(Text, nullable=False)
    desired_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(30), index=True, nullable=False, default="new")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class SiteSetting(Base):
    __tablename__ = "site_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    hero_image_url: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
