import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    with pytest.MonkeyPatch.context() as env:
        env.setenv("DATA_DIR", str(tmp_path_factory.mktemp("chat")))
        from main import app

        with TestClient(app) as api:
            yield api


def login(client, name):
    return client.post("/api/login", json={"name": name}).json()["token"]


def create_room(client, token, name):
    headers = {"Authorization": f"Bearer {token}"}
    response = client.post("/api/rooms", headers=headers, json={"name": name})
    return response.json()["id"]


def receive(ws, expected):
    event = ws.receive_json()
    while event["type"] == "rooms" and expected != "rooms":
        event = ws.receive_json()
    assert event["type"] == expected, event
    return event


def join(ws, token, room_id):
    ws.send_json({"token": token})
    receive(ws, "rooms")
    ws.send_json({"type": "join", "room_id": room_id})
    assert receive(ws, "joined")["room_id"] == room_id
    receive(ws, "members")


def test_login(client):
    assert client.post("/api/login", json={"name": "  "}).status_code == 400
    token = login(client, "Иван")
    assert client.post("/api/login", json={"name": "Иван"}).status_code == 409
    data = {"name": "Иван", "token": token}
    assert client.post("/api/login", json=data).json()["token"] == token


def test_two_users(client):
    alice = login(client, "Алиса")
    bob = login(client, "Борис")
    room = create_room(client, alice, "Встреча")
    with client.websocket_connect("/ws") as a, client.websocket_connect("/ws") as b:
        join(a, alice, room)
        join(b, bob, room)
        members = receive(a, "members")["members"]
        assert {u["name"] for u in members if u["online"]} == {"Алиса", "Борис"}

        a.send_json({"type": "message", "text": "Привет"})
        message = receive(b, "message")["message"]
        assert message["text"] == "Привет"
        assert message == receive(a, "message")["message"]

        b.send_json({"type": "delete", "id": message["id"]})
        assert receive(b, "error")["detail"]
        a.send_json({"type": "edit", "id": message["id"], "text": "Привет!"})
        assert receive(b, "edit")["message"]["text"] == "Привет!"
        assert receive(a, "edit")["message"]["edited"]
        a.send_json({"type": "delete", "id": message["id"]})
        assert receive(b, "delete")["id"] == message["id"]
        receive(a, "delete")
        assert client.get(f"/api/rooms/{room}/messages").json()["messages"] == []

        b.send_json({"type": "leave"})
        receive(b, "left")
        assert [u["name"] for u in receive(a, "members")["members"]] == ["Алиса"]


def test_files(client):
    token = login(client, "Олег")
    room = create_room(client, token, "Файлы")
    headers = {"Authorization": f"Bearer {token}"}
    url = f"/api/rooms/{room}/files"
    with client.websocket_connect("/ws") as ws:
        join(ws, token, room)
        fake = {"file": ("file.png", b"text", "image/png")}
        assert client.post(url, headers=headers, files=fake).status_code == 400
        text = {"file": ("file.txt", b"hello", "text/plain")}
        assert client.post(url, headers=headers, files=text).is_success
        message = receive(ws, "message")["message"]
        file = message["file"]
        assert file["name"] == "file.txt" and file["size"] == 5
        assert client.get(url).json() == [file]
        download = f"/api/files/{file['id']}"
        assert client.get(download).content == b"hello"
        ws.send_json({"type": "delete", "id": message["id"]})
        receive(ws, "delete")
        assert client.get(download).status_code == 404
        assert client.get(url).json() == []


def test_history(client):
    token = login(client, "Нина")
    room = create_room(client, token, "История")
    texts = ["Новый ПРИМЕР отчёта"] + [str(i) for i in range(30)]
    with client.websocket_connect("/ws") as ws:
        join(ws, token, room)
        for text in texts:
            ws.send_json({"type": "message", "text": text})
            receive(ws, "message")

    url = f"/api/rooms/{room}/messages"
    recent = client.get(url).json()
    assert recent["has_more"] and len(recent["messages"]) == 30
    first_id = recent["messages"][0]["id"]
    older = client.get(url, params={"before": first_id}).json()
    assert not older["has_more"]
    messages = older["messages"] + recent["messages"]
    assert [m["text"] for m in messages] == texts

    result = client.get(url, params={"q": "пример"}).json()
    assert [m["text"] for m in result["messages"]] == [texts[0]]
