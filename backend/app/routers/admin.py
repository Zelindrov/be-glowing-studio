import base64
import io
from pathlib import Path
import pymupdf
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_admin
from app.core.seed import DEFAULT_HERO_IMAGE_URL
from app.models import Admin, CustomJewelryOrder, MakeupAppointment, Product, SiteSetting
from app.schemas import (
    DashboardSummaryResponse,
    MediaUploadResponse,
    ProductResponse,
    SiteSettingResponse,
    SiteSettingUpdate,
)


router = APIRouter(prefix="/admin", tags=["Admin"])
settings_router = APIRouter(tags=["Settings"])

MAX_IMAGE_WIDTH = 1000
ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/heic",
    "image/heif",
    "image/avif",
}
EXTENSION_TO_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".heic": "image/heic",
    ".heif": "image/heif",
    ".avif": "image/avif",
    ".pdf": "application/pdf",
}


def resolve_upload_mime_type(file: UploadFile) -> str:
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type in ALLOWED_IMAGE_TYPES or content_type == "application/pdf":
        return content_type
    suffix = Path(file.filename or "").suffix.lower()
    return EXTENSION_TO_MIME.get(suffix, "")


def resize_proportionally(image: Image.Image) -> Image.Image:
    if image.width <= MAX_IMAGE_WIDTH:
        return image
    ratio = MAX_IMAGE_WIDTH / float(image.width)
    new_height = max(1, int(round(image.height * ratio)))
    return image.resize((MAX_IMAGE_WIDTH, new_height), Image.Resampling.LANCZOS)


def convert_to_rgb_light_background(image: Image.Image) -> Image.Image:
    if image.mode == "P":
        image = image.convert("RGBA" if "transparency" in image.info else "RGB")
    if image.mode in ("RGBA", "LA"):
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, (250, 248, 245))
        background.paste(rgba, mask=rgba.split()[3])
        return background
    if image.mode != "RGB":
        return image.convert("RGB")
    return image


def encode_webp_data_url(image: Image.Image) -> str:
    processed = ImageOps.exif_transpose(image)
    processed = convert_to_rgb_light_background(processed)
    processed = resize_proportionally(processed)
    buffer = io.BytesIO()
    processed.save(buffer, format="WEBP", quality=80, method=6)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/webp;base64,{encoded}"


@router.get("/dashboard", response_model=DashboardSummaryResponse)
def get_admin_dashboard(
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> DashboardSummaryResponse:
    pending_appointments_count = (
        db.scalar(
            select(func.count(MakeupAppointment.id)).where(
                MakeupAppointment.status == "pending"
            )
        )
        or 0
    )
    new_custom_orders_count = (
        db.scalar(
            select(func.count(CustomJewelryOrder.id)).where(
                CustomJewelryOrder.status == "new"
            )
        )
        or 0
    )
    active_products_count = (
        db.scalar(
            select(func.count(Product.id)).where(Product.is_active.is_(True))
        )
        or 0
    )
    low_stock_items = db.scalars(
        select(Product)
        .where(Product.is_active.is_(True), Product.stock_quantity <= 2)
        .order_by(Product.stock_quantity.asc(), Product.name.asc())
    ).all()
    return DashboardSummaryResponse(
        pending_appointments_count=pending_appointments_count,
        new_custom_orders_count=new_custom_orders_count,
        active_products_count=active_products_count,
        low_stock_count=len(low_stock_items),
        low_stock_products=[
            ProductResponse.model_validate(item) for item in low_stock_items
        ],
    )


@router.post("/upload", response_model=MediaUploadResponse)
async def upload_media(
    file: UploadFile = File(...),
    _: Admin = Depends(get_current_admin),
) -> MediaUploadResponse:
    mime_type = resolve_upload_mime_type(file)
    if not mime_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato não suportado. Envie JPG, PNG, WEBP, GIF, HEIC, AVIF ou PDF.",
        )
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O arquivo enviado está vazio.",
        )
    if mime_type == "application/pdf":
        try:
            doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
            if doc.page_count == 0:
                doc.close()
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="O arquivo PDF não possui páginas.",
                )
            page = doc.load_page(0)
            pixmap = page.get_pixmap(matrix=pymupdf.Matrix(2.0, 2.0), alpha=False)
            doc.close()
            image = Image.frombytes("RGB", [pixmap.width, pixmap.height], pixmap.samples)
            data_url = encode_webp_data_url(image)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Não foi possível processar o PDF enviado.",
            )
        return MediaUploadResponse(url=data_url)

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened_image:
            data_url = encode_webp_data_url(opened_image)
    except UnidentifiedImageError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Não foi possível ler a imagem enviada.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Erro ao processar a imagem enviada.",
        )
    return MediaUploadResponse(url=data_url)


@settings_router.get("/settings", response_model=SiteSettingResponse)
def get_site_settings(db: Session = Depends(get_db)) -> SiteSettingResponse:
    site_setting = db.scalar(select(SiteSetting))
    if site_setting is None:
        site_setting = SiteSetting(hero_image_url=DEFAULT_HERO_IMAGE_URL)
        db.add(site_setting)
        db.commit()
        db.refresh(site_setting)
    return SiteSettingResponse.model_validate(site_setting)


@router.patch("/settings", response_model=SiteSettingResponse)
def update_site_settings(
    payload: SiteSettingUpdate,
    db: Session = Depends(get_db),
    _: Admin = Depends(get_current_admin),
) -> SiteSettingResponse:
    site_setting = db.scalar(select(SiteSetting))
    if site_setting is None:
        site_setting = SiteSetting(hero_image_url=payload.hero_image_url.strip())
        db.add(site_setting)
    else:
        site_setting.hero_image_url = payload.hero_image_url.strip()
    db.commit()
    db.refresh(site_setting)
    return SiteSettingResponse.model_validate(site_setting)
