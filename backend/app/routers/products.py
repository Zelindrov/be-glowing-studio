import re
import unicodedata
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import case, or_, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_admin
from app.models import Admin, Product
from app.schemas import (
    ProductCategory,
    ProductCreate,
    ProductDetailResponse,
    ProductResponse,
    ProductUpdate,
)


router = APIRouter(prefix="/products", tags=["Products"])


def generate_slug(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_text.lower()).strip("-")
    return cleaned or "peca"


@router.get("", response_model=list[ProductResponse])
def list_products(
    category: ProductCategory | None = Query(default=None),
    search: str | None = Query(default=None),
    featured: bool | None = Query(default=None),
    cross_sell_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[ProductResponse]:
    stmt = select(Product).where(Product.is_active.is_(True))
    if category is not None:
        stmt = stmt.where(Product.category == category)
    if search is not None and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.material_details.ilike(pattern),
                Product.category.ilike(pattern),
                Product.slug.ilike(pattern),
            )
        )
    if featured is not None:
        stmt = stmt.where(Product.is_featured.is_(featured))
    if cross_sell_only:
        stmt = stmt.where(Product.cross_sell_makeup.is_(True))
    stmt = stmt.order_by(Product.is_featured.desc(), Product.created_at.desc(), Product.id.desc())
    products = db.scalars(stmt).all()
    return [ProductResponse.model_validate(item) for item in products]


@router.get("/{slug}", response_model=ProductDetailResponse)
def get_product_by_slug(slug: str, db: Session = Depends(get_db)) -> ProductDetailResponse:
    stmt = select(Product).where(Product.slug == slug, Product.is_active.is_(True))
    product = db.scalar(stmt)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produto não encontrado.",
        )
    same_category_priority = case((Product.category == product.category, 0), else_=1)
    related_stmt = (
        select(Product)
        .where(Product.is_active.is_(True), Product.id != product.id)
        .order_by(
            same_category_priority.asc(),
            Product.is_featured.desc(),
            Product.created_at.desc(),
        )
        .limit(4)
    )
    related = db.scalars(related_stmt).all()
    product_data = ProductResponse.model_validate(product).model_dump()
    return ProductDetailResponse(
        **product_data,
        related_products=[ProductResponse.model_validate(item) for item in related],
    )


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> ProductResponse:
    slug = generate_slug(payload.slug) if payload.slug else generate_slug(payload.name)
    existing = db.scalar(select(Product).where(Product.slug == slug))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Já existe um produto com este slug.",
        )
    data = payload.model_dump()
    data["slug"] = slug
    product = Product(**data)
    db.add(product)
    db.commit()
    db.refresh(product)
    return ProductResponse.model_validate(product)


@router.patch("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> ProductResponse:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produto não encontrado.",
        )
    update_data = payload.model_dump(exclude_unset=True)
    if "slug" in update_data and update_data["slug"] is not None:
        normalized_slug = generate_slug(update_data["slug"])
        duplicate = db.scalar(
            select(Product).where(Product.slug == normalized_slug, Product.id != product_id)
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Já existe outro produto com este slug.",
            )
        update_data["slug"] = normalized_slug
    for field, value in update_data.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return ProductResponse.model_validate(product)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> Response:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produto não encontrado.",
        )
    db.delete(product)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
