.PHONY: up down build logs ps mqtt-passwd migrate setup help

help:
	@echo "Smart Home — команды управления"
	@echo ""
	@echo "  make setup         Базовая конфигурация - генерация секретов и прочее"
	@echo "  make up            Запустить все сервисы"
	@echo "  make down          Остановить все сервисы"
	@echo "  make build         Пересобрать образы"
	@echo "  make logs          Вывести логи"
	@echo "  make ps            Статус контейнеров"
	@echo "  make migrate       Применить миграции БД"
	@echo "  make mqtt-passwd   Пересоздать файл паролей Mosquitto"

setup:
	@if [ ! -f .env ]; then cp .env.example .env; echo "Создан .env — заполните пароли!"; fi
	@mkdir -p mosquitto zigbee2mqtt nginx grafana/provisioning/datasources
	@$(MAKE) mqtt-passwd
	@echo ""
	@echo "Готово. Отредактируйте .env, затем запустите: make up"

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose build

logs:
	docker compose logs -f

ps:
	docker compose ps

migrate:
	docker compose exec backend alembic upgrade head

mqtt-passwd:
	@if [ ! -f .env ]; then echo "Сначала создайте .env"; exit 1; fi
	@. ./.env && \
	  docker run --rm -v $(PWD)/mosquitto:/mosquitto/config eclipse-mosquitto:2 \
	    sh -c "mosquitto_passwd -c -b /mosquitto/config/passwd $$MQTT_USERNAME $$MQTT_PASSWORD && \
	           mosquitto_passwd -b /mosquitto/config/passwd $$MQTT_Z2M_USERNAME $$MQTT_Z2M_PASSWORD"
	@echo "Файл паролей Mosquitto обновлён."
