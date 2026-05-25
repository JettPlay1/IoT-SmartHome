#pragma once
#include "esp_err.h"
#include <stdbool.h>

typedef struct {
    float temperature;
    float humidity;
    float light_lux;
    bool  dht_ok;
    bool  bh_ok;
} sensor_data_t;

esp_err_t sensors_init(void);
esp_err_t sensors_read(sensor_data_t *out);
