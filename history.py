from sqlalchemy import func

from config import PAGE_SIZE
from models import Message


def history(db, room_id, before=None, q=""):
    query = db.query(Message).filter_by(room_id=room_id)
    if q.strip():
        query = query.filter(func.casefold(Message.text).contains(q.strip().casefold(), autoescape=True))
    if before is not None:
        query = query.filter(Message.id < before)
    rows = query.order_by(Message.id.desc()).limit(PAGE_SIZE + 1).all()
    return {
        "messages": [row.public() for row in reversed(rows[:PAGE_SIZE])],
        "has_more": len(rows) > PAGE_SIZE,
    }
