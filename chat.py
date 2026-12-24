import asyncio
from json import JSONDecodeError

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from config import UPLOADS
from database import Session
from history import history
from manager import manager
from models import Member, Message, Room, User

router = APIRouter()


def valid_id(data, field):
    value = data.get(field)
    if type(value) is not int or not 1 <= value < 2**63:
        raise ValueError("Некорректный номер комнаты или сообщения")
    return value


async def change_room(socket, new_room):
    old_room = manager.rooms[socket]
    user_id = manager.users[socket]
    with Session() as db:
        if new_room:
            if not db.get(Room, new_room):
                raise ValueError("Комната не найдена")
            if not db.get(Member, (new_room, user_id)):
                db.add(Member(room_id=new_room, user_id=user_id))
                db.commit()
            event = {"type": "joined", "room_id": new_room, **history(db, new_room)}
        else:
            others = [ws for ws in manager.rooms if ws != socket and manager.rooms[ws] == old_room]
            if old_room and not any(manager.users[ws] == user_id for ws in others):
                db.query(Member).filter_by(room_id=old_room, user_id=user_id).delete()
                db.commit()
            event = {"type": "left"}

    manager.rooms[socket] = new_room
    await socket.send_json(event)
    if old_room and old_room != new_room:
        await manager.update_members(old_room)
    if new_room:
        await manager.update_members(new_room)
    await manager.update_rooms()


def save_message(action, data, room_id, user_id):
    text = data.get("text", "")
    if action != "delete":
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 2000:
            raise ValueError("Введите от 1 до 2000 символов")

    with Session() as db:
        if action == "message":
            message = Message(room_id=room_id, user_id=user_id, text=text.strip())
            db.add(message)
        else:
            message = db.get(Message, valid_id(data, "id"))
            if not message or message.room_id != room_id or message.user_id != user_id:
                raise ValueError("Можно изменять только свои сообщения в этой комнате")
            if action == "delete":
                file = message.file
                db.delete(message)
                db.commit()
                if file:
                    (UPLOADS / file.path).unlink(missing_ok=True)
                return {"type": "delete", "id": message.id, "room_id": room_id}
            if message.file:
                raise ValueError("Вложение нельзя редактировать")
            message.text = text.strip()
            message.edited = True
        db.commit()
        return {"type": action, "message": message.public()}


async def handle(socket, data):
    if not isinstance(data, dict):
        raise ValueError("Ожидается объект JSON")
    action = data.get("type")
    room_id = manager.rooms[socket]
    user_id = manager.users[socket]
    if action == "join":
        await change_room(socket, valid_id(data, "room_id"))
    elif action == "leave":
        await change_room(socket, None)
    elif not room_id:
        raise ValueError("Сначала войдите в комнату")
    elif action == "typing":
        await manager.broadcast({"type": "typing", "room_id": room_id, "user_id": user_id}, room_id)
    elif action in ("message", "edit", "delete"):
        event = save_message(action, data, room_id, user_id)
        await manager.broadcast(event, room_id)
    else:
        raise ValueError("Неизвестная команда")


@router.websocket("/ws")
async def chat(socket: WebSocket):
    await socket.accept()
    try:
        auth = await asyncio.wait_for(socket.receive_json(), timeout=10)
        token = auth.get("token") if isinstance(auth, dict) else None
        with Session() as db:
            user = db.query(User).filter_by(token=token).first() if isinstance(token, str) else None
        if not user:
            await socket.close(code=4401)
            return
        manager.connect(socket, user.id)
        await socket.send_json({"type": "rooms", "rooms": manager.room_list()})
        while True:
            try:
                await handle(socket, await socket.receive_json())
            except ValueError as error:
                await socket.send_json({"type": "error", "detail": str(error)})
    except (WebSocketDisconnect, TimeoutError, JSONDecodeError):
        pass
    finally:
        room_id = manager.disconnect(socket)
        if room_id:
            await manager.update_members(room_id)
            await manager.update_rooms()
