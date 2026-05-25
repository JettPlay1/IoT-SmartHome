#pragma once

// Wi-Fi
#define WIFI_SSID        "<your-ssid>"
#define WIFI_PASSWORD    "<your-password>"
#define WIFI_MAX_RETRIES 10

// MQTT broker
#define MQTT_HOST        "<mqqt-ip-address>>"
#define MQTT_PORT        1883
#define MQTT_USERNAME    "smarthome"
#define MQTT_PASSWORD    "<mqqt-password>"
#define MQTT_CLIENT_ID   "<mqqt-client-id>"

// MQTT topics
#define TOPIC_BASE        "home/esp32"
#define TOPIC_STATUS      TOPIC_BASE "/status"
#define TOPIC_SENSORS     TOPIC_BASE "/sensors"
#define TOPIC_LIGHT       TOPIC_BASE "/light"
#define TOPIC_RELAY_FMT   TOPIC_BASE "/relay/%d/command"
#define TOPIC_RELAY_STATE TOPIC_BASE "/relay/%d/state"

// GPIO pins
#define DHT11_GPIO     GPIO_NUM_4
#define I2C_SDA_GPIO   GPIO_NUM_21
#define I2C_SCL_GPIO   GPIO_NUM_22
#define RELAY1_GPIO    GPIO_NUM_25
#define RELAY2_GPIO    GPIO_NUM_26
#define RELAY3_GPIO    GPIO_NUM_27

#define BH1750_I2C_ADDR  0x23   // ADDR pin tied to GN
#define I2C_PORT         I2C_NUM_0
#define I2C_FREQ_HZ      100000
#define RELAY_ACTIVE_LOW  1

// How often to publish sensor data (ms)
#define SENSOR_INTERVAL_MS  30000
