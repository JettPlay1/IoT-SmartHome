#pragma once
#include "sensors.h"
#include "esp_err.h"
#include <stdbool.h>

esp_err_t mqtt_app_start(void);
void      mqtt_publish_sensors(const sensor_data_t *data);
void      mqtt_publish_relay_state(int relay_index, bool on);
void      mqtt_publish_online(void);
