from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image


MAX_SIZE = 10 * 1024 * 1024
TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
}


def check_content(data: bytes, mime_type: str):
    if mime_type == "text/plain":
        try:
            data.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(400, "Сохраните текстовый файл в кодировке UTF-8")
        if b"\x00" in data:
            raise HTTPException(400, "Файл содержит двоичные данные")
    elif mime_type == "application/pdf":
        if not data.startswith(b"%PDF-") or not data.rstrip().endswith(b"%%EOF"):
            raise HTTPException(400, "Некорректный PDF-файл")
    else:
        try:
            with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
                if Image.MIME[image.format] != mime_type:
                    raise HTTPException(400, "Формат изображения не совпадает с расширением")
                if image.width * image.height > 20_000_000:
                    raise HTTPException(400, "Размер изображения превышает 20 мегапикселей")
                image.load()
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            raise HTTPException(400, "Не удалось прочитать изображение")


def save_file(file: UploadFile, folder: Path) -> dict:
    name = Path((file.filename or "").replace("\\", "/")).name.strip()
    if not name or len(name) > 180 or not name.isprintable():
        raise HTTPException(400, "Укажите корректное имя файла длиной до 180 символов")
    extension = Path(name).suffix.lower()
    mime_type = TYPES.get(extension)
    if not mime_type:
        raise HTTPException(400, "Можно загрузить только JPG, PNG, WebP, PDF и TXT")
    if (file.content_type or "").split(";")[0].strip().lower() != mime_type:
        raise HTTPException(400, "Тип файла не совпадает с расширением")

    data = file.file.read(MAX_SIZE + 1)
    if not data:
        raise HTTPException(400, "Нельзя отправить пустой файл")
    if len(data) > MAX_SIZE:
        raise HTTPException(413, "Размер файла превышает 10 МБ")
    check_content(data, mime_type)

    path = uuid4().hex + extension
    folder.mkdir(parents=True, exist_ok=True)
    (folder / path).write_bytes(data)
    return {"name": name, "mime_type": mime_type, "size": len(data), "path": path}
