from fastapi import WebSocketDisconnect

from database import Session
from models import Member, Room, User


class ConnectionManager:
    def __init__(self):
        self.users = {}
        self.rooms = {}

    def connect(self, socket, user_id):
        self.users[socket] = user_id
        self.rooms[socket] = None

    def disconnect(self, socket):
        self.users.pop(socket, None)
        return self.rooms.pop(socket, None)

    async def broadcast(self, data, room_id=None):
        for socket in list(self.rooms):
            if room_id is not None and self.rooms.get(socket) != room_id:
                continue
            try:
                await socket.send_json(data)
            except (WebSocketDisconnect, RuntimeError, OSError):
                continue

    def online(self, room_id):
        return {self.users[ws] for ws, room in self.rooms.items() if room == room_id}

    def room_list(self):
        with Session() as db:
            return [
                {"id": room.id, "name": room.name,
                 "online": len(self.online(room.id))}
                for room in db.query(Room).order_by(Room.id)
            ]

    async def update_rooms(self):
        await self.broadcast({"type": "rooms", "rooms": self.room_list()})

    async def update_members(self, room_id):
        online = self.online(room_id)
        if not online:
            return
        with Session() as db:
            users = db.query(User).join(Member).filter(Member.room_id == room_id)
            members = [dict(user.public(), online=user.id in online) for user in users]
        await self.broadcast({"type": "members", "room_id": room_id, "members": members}, room_id)


manager = ConnectionManager()
