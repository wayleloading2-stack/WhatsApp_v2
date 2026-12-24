from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError

from config import UPLOADS
from database import get_db
from history import history
from manager import manager
from models import File, Member, Message, Room, User
from uploads import save_file

router = APIRouter(prefix="/api")
bearer = HTTPBearer()


class Login(BaseModel):
    name: str
    token: str | None = None


class NewRoom(BaseModel):
    name: str


def check_name(name, limit):
    name = name.strip()
    if not name or len(name) > limit or not name.isprintable():
        raise HTTPException(400, f"Введите от 1 до {limit} видимых символов")
    return name


def current_user(auth: HTTPAuthorizationCredentials = Depends(bearer), db=Depends(get_db)):
    user = db.query(User).filter_by(token=auth.credentials).first()
    if not user:
        raise HTTPException(401, "Войдите в чат заново")
    return user


@router.post("/login")
def login(data: Login, db=Depends(get_db)):
    name = check_name(data.name, 24)
    user = db.query(User).filter_by(name=name).first()
    if user and data.token != user.token:
        raise HTTPException(409, "Имя уже занято. Выберите другое")
    if not user:
        user = User(name=name)
        db.add(user)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Имя уже занято. Выберите другое")
    return dict(user.public(), token=user.token)


@router.get("/rooms")
async def get_rooms():
    return manager.room_list()


@router.post("/rooms", status_code=201)
async def create_room(data: NewRoom, user=Depends(current_user), db=Depends(get_db)):
    room = Room(name=check_name(data.name, 36))
    db.add(room)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Комната с таким названием уже есть")
    await manager.update_rooms()
    return {"id": room.id, "name": room.name}


@router.get("/rooms/{room_id}/messages")
def get_messages(room_id: int, before: int | None = Query(None, gt=0),
                 q: str = Query("", max_length=100), db=Depends(get_db)):
    if not db.get(Room, room_id):
        raise HTTPException(404, "Комната не найдена")
    return history(db, room_id, before, q)


@router.get("/rooms/{room_id}/files")
def get_files(room_id: int, db=Depends(get_db)):
    if not db.get(Room, room_id):
        raise HTTPException(404, "Комната не найдена")
    files = db.query(File).join(Message).filter(Message.room_id == room_id)
    return [file.public() for file in files.order_by(File.id.desc())]


@router.post("/rooms/{room_id}/files", status_code=201)
async def upload(room_id: int, file: UploadFile, user=Depends(current_user), db=Depends(get_db)):
    if not db.get(Member, (room_id, user.id)):
        raise HTTPException(403, "Сначала войдите в комнату")
    info = await run_in_threadpool(save_file, file, UPLOADS)
    message = Message(room_id=room_id, user=user, file=File(**info))
    db.add(message)
    try:
        db.commit()
    except Exception:
        (UPLOADS / info["path"]).unlink(missing_ok=True)
        raise
    data = message.public()
    await manager.broadcast({"type": "message", "message": data}, room_id)
    return data


@router.get("/files/{file_id}")
def download(file_id: int, preview: bool = False, db=Depends(get_db)):
    file = db.get(File, file_id)
    if not file or not (UPLOADS / file.path).is_file():
        raise HTTPException(404, "Файл не найден")
    inline = preview and file.mime_type.startswith("image/")
    return FileResponse(
        UPLOADS / file.path, filename=file.name, media_type=file.mime_type,
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )
