import asyncio
import json
import logging
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from ..core.database import async_session_maker
from ..core.security import decode_token
from ..models.user import User

logger = logging.getLogger("ws")
router = APIRouter(tags=["websocket"])

_instance: "ConnectionManager | None" = None


def get_manager() -> "ConnectionManager":
    global _instance
    if _instance is None:
        _instance = ConnectionManager()
    return _instance


class ConnectionManager:
    def __init__(self):
        self._connections: list[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        async with self._lock:
            self._connections.append(ws)

    async def disconnect(self, ws: WebSocket):
        async with self._lock:
            if ws in self._connections:
                self._connections.remove(ws)

    async def broadcast(self, data: dict[str, Any]):
        msg = json.dumps(data, default=str)
        async with self._lock:
            dead = []
            for ws in self._connections:
                try:
                    await ws.send_text(msg)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                self._connections.remove(ws)


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    manager = get_manager()
    await manager.connect(ws)
    authenticated = False

    try:
        # Ожидать аутентификационный пакет
        raw = await asyncio.wait_for(ws.receive_text(), timeout=10)
        data = json.loads(raw)
        token = data.get("token", "")
        user_id = decode_token(token)

        if user_id:
            async with async_session_maker() as session:
                result = await session.execute(select(User).where(User.id == user_id))
                user = result.scalars().first()
                if user and user.is_active:
                    authenticated = True
                    await ws.send_json({"type": "auth", "status": "ok"})
                    logger.info("WS authenticated: %s", user.email)

        if not authenticated:
            await ws.send_json({"type": "auth", "status": "error", "detail": "Invalid token"})
            return

        # Держать соединение открытым
        while True:
            try:
                await asyncio.wait_for(ws.receive_text(), timeout=30)
            except asyncio.TimeoutError:
                await ws.send_json({"type": "ping"})

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.debug("WS error: %s", exc)
    finally:
        await manager.disconnect(ws)
