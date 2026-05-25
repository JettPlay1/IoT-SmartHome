# Умный дом — Архитектура системы

## Обзор

Система состоит из трёх уровней: **устройства на объекте**, **локальный хаб** и **облачный шлюз** для удалённого доступа. Все три уровня работают независимо друг от друга — отказ облака не нарушает работу локальной автоматики.

```
┌─────────────────────────────────────────────────────────────────┐
│                          ИНТЕРНЕТ                                │
└───────────────────────────────┬─────────────────────────────────┘
                                │ HTTPS (443)
                     ┌──────────▼──────────┐
                     │   Cloud VM          │
                     │  ─────────────────  │
                     │  Nginx (TLS proxy)  │
                     │  WireGuard (VPN)    │
                     └──────────┬──────────┘
                                │ VPN туннель (WireGuard)
─────────┌──────────────────────┼───────────────────────────────┐
         │                 Локальная сеть                       │
         │                                                      │
┌────────▼────────────────────────────┐    ┌──────────────────┐ │
│        Orange Pi #1 (Главный хаб)   │    │   Orange Pi #2   │ │
│  Docker Compose:                    │    │  ─────────────── │ │
│  ┌─────────────┐  ┌──────────────┐  │    │  Grafana         │ │
│  │  Mosquitto  │  │ Zigbee2MQTT  │  │◄───│  (дашборды)      │ │
│  │(MQTT broker)│  │(Zigbee coord)│  │    └──────────────────┘ │
│  └──────┬──────┘  └──────┬───────┘  │                         │
│         │                │          │    ┌──────────────────┐ │
│  ┌──────▼────────────────▼───────┐  │    │      ESP32       │ │
│  │        Backend (FastAPI)      │  │    │  ─────────────── │ │
│  │  REST API + WebSocket         │  │◄───│  DHT11           │ │
│  │  MQTT bridge                  │  │    │  BH1750          │ │
│  │  Automation Engine            │  │    │  3× Реле         │ │
│  └───────────────────────────────┘  │    └──────────────────┘ │
│  ┌─────────────┐  ┌──────────────┐  │                         │
│  │ PostgreSQL  │  │  Frontend    │  │    ┌──────────────────┐ │
│  │ (БД)        │  │ (React/Nginx)│  │    │  Zigbee датчик   │ │
│  └─────────────┘  └──────────────┘  │◄───│  Темп + Влаж.    │ │
└─────────────────────────────────────┘    └──────────────────┘ │
└───────────────────────────────────────────────────────────────┘
```

---

## Компоненты

### Orange Pi - Хаб

| Сервис | Образ | Назначение |
|--------|-------|-----------|
| **Mosquitto** | eclipse-mosquitto:2 | MQTT брокер, центральная шина сообщений |
| **Zigbee2MQTT** | koenkk/zigbee2mqtt | Управление Zigbee-сетью через USB-донгл |
| **PostgreSQL** | postgres:16-alpine | Хранение устройств, пользователей, автоматизаций, телеметрии |
| **Backend** | custom (Python/FastAPI) | REST API, WebSocket, MQTT bridge, движок автоматизаций |
| **Frontend** | custom (React → Nginx) | Веб-интерфейс |

Запуск: `docker compose up -d`

### ESP32 — Для подключения устройств по I2C/UART/1Wire и прочему

| Компонент | Пин | Протокол |
|-----------|-----|---------|
| DHT11 | GPIO 4 | 1-Wire |
| BH1750 | SDA=21, SCL=22 | I²C |
| Реле 1 | GPIO 25 | GPIO |
| Реле 2 | GPIO 26 | GPIO |
| Реле 3 | GPIO 27 | GPIO |

### Zigbee датчик температуры/влажности

Подключается через USB-донгл к Orange Pi. Данные публикуются Zigbee2MQTT в топик `zigbee2mqtt/<friendly_name>`.

### Небольшая VM в облаке

- **WireGuard** — VPN туннель между облаком и Orange Pi
- **Nginx** — TLS termination + reverse proxy

---

## Потоки данных

### Телеметрия (датчик → БД)

```
ESP32 → MQTT publish → Mosquitto → Backend MQTT bridge
  → PostgreSQL (таблица telemetry) + WebSocket broadcast → Frontend
```

### Управление актуатором (пользователь → реле)

```
Frontend → POST /api/devices/{id}/command → Backend
  → MQTT publish → Mosquitto → ESP32 → GPIO → Реле
```

### Автоматизация по порогу (пример: полив при влажности < 30%)

```
ESP32 → MQTT humidity=25 → Backend MQTT bridge
  → AutomationEngine.on_telemetry() → условие выполнено
  → MQTT publish home/esp32/relay/1/command {"power":"on"} → Реле 1 вкл.
  → (wait 30s) → MQTT publish ... {"power":"off"} → Реле 1 выкл.
  → WebSocket broadcast → Frontend уведомление
```

### Автоматизация по расписанию (пример: свет в 7:00)

```
APScheduler cron(0 7 * * *) → AutomationEngine._fire()
  → MQTT publish → ESP32 → Реле 3 вкл.
```

### Удалённый доступ

```
Браузер → HTTPS → Cloud Nginx → WireGuard туннель → Orange Pi :80
```

---

## API

Swagger UI доступен по адресу: `http://<hub-ip>:8000/api/docs`

### Аутентификация

```
POST /api/auth/login       { email, password } → { access_token, refresh_token }
POST /api/auth/refresh     { refresh_token } → { access_token, refresh_token }
GET  /api/auth/me          → User
```

### Устройства

```
GET    /api/devices           → Device[]
POST   /api/devices           DeviceCreate → Device
GET    /api/devices/{id}      → Device
PUT    /api/devices/{id}      DeviceUpdate → Device
DELETE /api/devices/{id}      → 204
POST   /api/devices/{id}/command  { state } → отправка MQTT команды
```

### Автоматизации

```
GET    /api/automations       → Automation[]
POST   /api/automations       AutomationCreate → Automation
PUT    /api/automations/{id}  AutomationUpdate → Automation
DELETE /api/automations/{id}  → 204
```

### Телеметрия

```
GET /api/telemetry/{device_id}?metric=temperature&hours=24&limit=500
```

### WebSocket

```
ws://<hub>:80/ws
→ клиент отправляет: {"token": "<access_token>"}
← сервер отправляет: {"type": "device_state", "device_id": "...", "state": {...}}
                      {"type": "automation_triggered", "name": "..."}
```

---

## Структура проекта

```
/
├── docker-compose.yml          # Orange Pi
├── .env.example
├── backend/                    # FastAPI приложение
│   ├── app/
│   │   ├── core/               # config, database, security, mqtt
│   │   ├── models/             # SQLAlchemy (user, device, automation)
│   │   ├── schemas/            # Pydantic схемы
│   │   ├── api/                # REST роуты + WebSocket
│   │   └── services/           # Движок автоматизаций
│   └── Dockerfile
├── frontend/                   # React + TypeScript + Tailwind
│   └── src/
│       ├── pages/              # Dashboard, Devices, Automations, Telemetry
│       ├── components/         # Layout, Sidebar, DeviceCard, Modal
│       ├── hooks/              # useAuth, useWebSocket
│       └── api/                # HTTP клиенты
├── esp32/firmware/             # Прошивка для ESP32
├── mosquitto/                  # mosquitto.conf
├── zigbee2mqtt/                # configuration.yaml
└── nginx/nginx.conf            # Nginx для frontend
```

---

## Порядок развёртывания

### 1. Orange Pi

```bash
# Клонировать репозиторий
git clone <repo> ~/smarthome && cd ~/smarthome

# Подготовить конфигурацию
make setup          # создаёт .env и файл паролей Mosquitto
nano .env           # заполнить пароли

# Запустить
make up
make migrate        # применить миграции БД

# Проверить
make ps
```

Веб-интерфейс: `http://<orange-pi-ip>/`

### 2. Zigbee устройство

Включить режим сопряжения:
- Установить permit_join: true в zigbee2mqtt/configuration.yaml
- Включить питание датчика — он появится в Zigbee2MQTT Web UI (порт 8080)
- Задать friendly_name, например: zigbee_temp_sensor

Зарегистрировать в веб-интерфейсе:
- Имя: Zigbee датчик
- Тип: zigbee_sensor
- Протокол: zigbee
- MQTT топик: zigbee2mqtt/zigbee_temp_sensor

---

## Безопасность

- JWT токены для авторизации API (30 мин access + 7 дней refresh);
- MQTT брокер с парольной аутентификацией;
- TLS/HTTPS для внешнего доступа (Let's Encrypt);
- WireGuard VPN для шифрования трафика между апельсинкой и облачной VM;
- Локальная сеть работает без зависимости от внешних сервисов.
