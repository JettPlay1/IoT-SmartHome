#include "relays.h"
#include "config.h"
#include "driver/gpio.h"
#include "esp_log.h"

static const char *TAG = "relays";

static const gpio_num_t RELAY_GPIOS[RELAY_COUNT] = {
    RELAY1_GPIO, RELAY2_GPIO, RELAY3_GPIO
};

static bool relay_state[RELAY_COUNT] = {false};

static inline int _level(bool on) {
#if RELAY_ACTIVE_LOW
    return on ? 0 : 1;
#else
    return on ? 1 : 0;
#endif
}

esp_err_t relays_init(void)
{
    for (int i = 0; i < RELAY_COUNT; i++) {
        gpio_set_level(RELAY_GPIOS[i], _level(false));
    }

    for (int i = 0; i < RELAY_COUNT; i++) {
        gpio_config_t io = {
            .pin_bit_mask = (1ULL << RELAY_GPIOS[i]),
            .mode         = GPIO_MODE_OUTPUT,
        };
        gpio_config(&io);
        relay_state[i] = false;
    }
    ESP_LOGI(TAG, "relays initialised (%d channels)", RELAY_COUNT);
    return ESP_OK;
}

void relay_set(int index, bool on)
{
    if (index < 0 || index >= RELAY_COUNT) return;
    relay_state[index] = on;
    gpio_set_level(RELAY_GPIOS[index], _level(on));
    ESP_LOGI(TAG, "relay %d → %s", index + 1, on ? "ON" : "OFF");
}

bool relay_get(int index)
{
    if (index < 0 || index >= RELAY_COUNT) return false;
    return relay_state[index];
}
