#pragma once
#include "esp_err.h"
#include <stdbool.h>

#define RELAY_COUNT 3

esp_err_t relays_init(void);
void      relay_set(int index, bool on);
bool      relay_get(int index);
