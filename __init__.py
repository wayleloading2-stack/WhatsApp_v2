from datetime import datetime, timezone
from secrets import token_urlsafe

from sqlalchemy import Boolean, Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from database import Base


def now():
    return datetime.now(timezone.utc).isoformat()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True, nullable=False)
    token = Column(String, unique=True, default=token_urlsafe, nullable=False)

    def public(self):
        return {"id": self.id, "name": self.name}


class Room(Base):
    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True, nullable=False)


class Member(Base):
    __tablename__ = "members"

    room_id = Column(ForeignKey("rooms.id"), primary_key=True)
    user_id = Column(ForeignKey("users.id"), primary_key=True)


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    room_id = Column(ForeignKey("rooms.id"), nullable=False, index=True)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    text = Column(String)
    created_at = Column(String, default=now, nullable=False)
    edited = Column(Boolean, default=False, nullable=False)
    user = relationship(User, lazy="joined")
    file = relationship("File", uselist=False, cascade="all, delete-orphan", lazy="joined")

    def public(self):
        return {
            "id": self.id, "room_id": self.room_id, "user": self.user.public(),
            "text": self.text, "created_at": self.created_at, "edited": self.edited,
            "file": self.file.public() if self.file else None,
        }


class File(Base):
    __tablename__ = "files"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    message_id = Column(ForeignKey("messages.id"), unique=True, nullable=False)
    name = Column(String, nullable=False)
    mime_type = Column(String, nullable=False)
    size = Column(Integer, nullable=False)
    path = Column(String, unique=True, nullable=False)

    def public(self):
        return {"id": self.id, "name": self.name, "mime_type": self.mime_type, "size": self.size}
