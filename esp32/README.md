# ESP32 Прошивка

## Схема подключения

```
ESP32                DHT11
GPIO 4     ──────── DATA
3.3V       ──────── VCC
GND        ──────── GND
(4.7 kΩ pull-up между DATA и VCC)

ESP32                BH1750
GPIO 21 (SDA) ────── SDA
GPIO 22 (SCL) ────── SCL
3.3V           ────── VCC
GND            ────── GND
(ADDR pin → GND для адреса 0x23)

ESP32                Реле (×3)
GPIO 25    ──────── IN1
GPIO 26    ──────── IN2
GPIO 27    ──────── IN3
5V         ──────── VCC
GND        ──────── GND
```

## Конфигурация

Вся конфигурация осуществляется в `./main/config.h`
