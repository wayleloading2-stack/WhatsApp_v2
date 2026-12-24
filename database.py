from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

from config import DATA_DIR

DATA_DIR.mkdir(parents=True, exist_ok=True)
engine = create_engine(f"sqlite:///{DATA_DIR / 'relay.db'}")
Session = sessionmaker(engine, expire_on_commit=False)
Base = declarative_base()


@event.listens_for(engine, "connect")
def enable_foreign_keys(connection, _):
    connection.create_function("casefold", 1, lambda text: (text or "").casefold())
    connection.execute("PRAGMA foreign_keys=ON")


def get_db():
    with Session() as db:
        yield db
