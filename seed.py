from database import Session
from models import Room


def seed():
    with Session() as db:
        if not db.query(Room).first():
            for name in ["Общий чат", "Разработка", "Дизайн", "Тестирование"]:
                db.add(Room(name=name))
            db.commit()
