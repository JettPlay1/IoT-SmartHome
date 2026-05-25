#include "app_mqtt.h"
#include "config.h"
#include "relays.h"
#include "esp_log.h"
#include "mqtt_client.h"    /* ESP-IDF MQTT component */
#include "esp_event.h"
#include "cJSON.h"
#include <stdio.h>
#include <string.h>

static const char *TAG = "mqtt";
static esp_mqtt_client_handle_t s_client = NULL;

static void handle_relay_command(int relay_index, const char *payload, int payload_len)
{
    /* Accept: {"power":"on"} / {"power":"off"} */
    cJSON *root = cJSON_ParseWithLength(payload, payload_len);
    if (!root) return;

    cJSON *power = cJSON_GetObjectItemCaseSensitive(root, "power");
    if (cJSON_IsString(power)) {
        bool on = (strcasecmp(power->valuestring, "on") == 0);
        if (relay_get(relay_index) != on) {  /* publish only on actual state change */
            relay_set(relay_index, on);
            mqtt_publish_relay_state(relay_index, on);
        }
    }
    cJSON_Delete(root);
}

static void mqtt_event_handler(void *arg, esp_event_base_t base,
                               int32_t event_id, void *event_data)
{
    esp_mqtt_event_handle_t event = event_data;
    (void)base;
    (void)arg;

    switch ((esp_mqtt_event_id_t)event_id) {
    case MQTT_EVENT_CONNECTED:
        ESP_LOGI(TAG, "connected to broker");
        mqtt_publish_online();

        for (int i = 0; i < RELAY_COUNT; i++) {
            char topic[64];
            snprintf(topic, sizeof(topic), TOPIC_RELAY_FMT, i + 1);
            esp_mqtt_client_subscribe(s_client, topic, 1);
            ESP_LOGI(TAG, "subscribed: %s", topic);
        }
        break;

    case MQTT_EVENT_DISCONNECTED:
        ESP_LOGW(TAG, "disconnected from broker");
        break;

    case MQTT_EVENT_DATA: {
        char topic[128] = {0};
        int tlen = event->topic_len < (int)sizeof(topic) - 1
                   ? event->topic_len : (int)sizeof(topic) - 1;
        memcpy(topic, event->topic, tlen);

        for (int i = 0; i < RELAY_COUNT; i++) {
            char cmd_topic[64];
            snprintf(cmd_topic, sizeof(cmd_topic), TOPIC_RELAY_FMT, i + 1);
            if (strcmp(topic, cmd_topic) == 0) {
                handle_relay_command(i, event->data, event->data_len);
                break;
            }
        }
        break;
    }

    case MQTT_EVENT_ERROR:
        ESP_LOGE(TAG, "MQTT error");
        break;

    default:
        break;
    }
}

esp_err_t mqtt_app_start(void)
{
    esp_mqtt_client_config_t cfg = {
        .broker.address.hostname  = MQTT_HOST,
        .broker.address.port      = MQTT_PORT,
        .broker.address.transport = MQTT_TRANSPORT_OVER_TCP,
        .credentials.username     = MQTT_USERNAME,
        .credentials.authentication.password = MQTT_PASSWORD,
        .credentials.client_id    = MQTT_CLIENT_ID,
        .session.last_will = {
            .topic  = TOPIC_STATUS,
            .msg    = "offline",
            .qos    = 1,
            .retain = true,
        },
    };

    s_client = esp_mqtt_client_init(&cfg);
    esp_mqtt_client_register_event(s_client, ESP_EVENT_ANY_ID,
                                   mqtt_event_handler, NULL);
    return esp_mqtt_client_start(s_client);
}

void mqtt_publish_online(void)
{
    if (!s_client) return;
    esp_mqtt_client_publish(s_client, TOPIC_STATUS, "online", 0, 1, true);
}

void mqtt_publish_sensors(const sensor_data_t *data)
{
    if (!s_client) return;

    if (data->dht_ok) {
        cJSON *root = cJSON_CreateObject();
        cJSON_AddNumberToObject(root, "temperature",      data->temperature);
        cJSON_AddStringToObject(root, "temperature_unit", "\xc2\xb0""C");   // °C
        cJSON_AddNumberToObject(root, "humidity",         data->humidity);
        cJSON_AddStringToObject(root, "humidity_unit",    "%");
        char *json = cJSON_PrintUnformatted(root);
        cJSON_Delete(root);
        if (json) {
            esp_mqtt_client_publish(s_client, TOPIC_SENSORS, json, 0, 1, false);
            free(json);
        }
    }

    if (data->bh_ok) {
        cJSON *root = cJSON_CreateObject();
        cJSON_AddNumberToObject(root, "lux",      data->light_lux);
        cJSON_AddStringToObject(root, "lux_unit", "lx");
        char *json = cJSON_PrintUnformatted(root);
        cJSON_Delete(root);
        if (json) {
            esp_mqtt_client_publish(s_client, TOPIC_LIGHT, json, 0, 1, false);
            free(json);
        }
    }
}

void mqtt_publish_relay_state(int relay_index, bool on)
{
    if (!s_client) return;
    char topic[64];
    snprintf(topic, sizeof(topic), TOPIC_RELAY_STATE, relay_index + 1);
    cJSON *root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "power", on ? "on" : "off");
    char *json = cJSON_PrintUnformatted(root);
    cJSON_Delete(root);
    if (json) {
        esp_mqtt_client_publish(s_client, topic, json, 0, 1, true);
        free(json);
    }
}
