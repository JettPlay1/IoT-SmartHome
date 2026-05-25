#include "sensors.h"
#include "config.h"
#include "driver/gpio.h"
#include "driver/i2c.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <string.h>

static const char *TAG = "sensors";

static bool dht11_read_raw(uint8_t *humidity_int, uint8_t *humidity_dec,
                            uint8_t *temp_int,     uint8_t *temp_dec)
{
    uint8_t data[5] = {0};

    gpio_set_level(DHT11_GPIO, 0);
    vTaskDelay(pdMS_TO_TICKS(25));
    gpio_set_level(DHT11_GPIO, 1);
    esp_rom_delay_us(40);

    int timeout = 500;
    while (gpio_get_level(DHT11_GPIO) == 1 && timeout--) esp_rom_delay_us(1);
    if (timeout <= 0) {
        ESP_LOGE(TAG, "DHT11 step1: line stuck HIGH – no response to start signal");
        return false;
    }

    timeout = 200;
    while (gpio_get_level(DHT11_GPIO) == 0 && timeout--) esp_rom_delay_us(1);
    if (timeout <= 0) {
        ESP_LOGE(TAG, "DHT11 step2: line stuck LOW after response");
        return false;
    }

    timeout = 200;
    while (gpio_get_level(DHT11_GPIO) == 1 && timeout--) esp_rom_delay_us(1);
    if (timeout <= 0) {
        ESP_LOGE(TAG, "DHT11 step3: first bit LOW not seen");
        return false;
    }

    for (int i = 0; i < 40; i++) {
        timeout = 100;
        while (gpio_get_level(DHT11_GPIO) == 0 && timeout--) esp_rom_delay_us(1);
        if (timeout <= 0) return false;

        esp_rom_delay_us(35);
        if (gpio_get_level(DHT11_GPIO)) {
            data[i / 8] |= (1 << (7 - (i % 8)));
        }

        timeout = 100;
        while (gpio_get_level(DHT11_GPIO) == 1 && timeout--) esp_rom_delay_us(1);
        if (timeout <= 0) return false;
    }

    // Checksum
    if (data[4] != (uint8_t)(data[0] + data[1] + data[2] + data[3]))
        return false;

    *humidity_int = data[0];
    *humidity_dec = data[1];
    *temp_int     = data[2];
    *temp_dec     = data[3];
    return true;
}

#define BH1750_CMD_POWER_ON       0x01
#define BH1750_CMD_CONT_HIGH_RES  0x10  // 1 lx resolution

static esp_err_t bh1750_write_cmd(uint8_t cmd)
{
    i2c_cmd_handle_t handle = i2c_cmd_link_create();
    i2c_master_start(handle);
    i2c_master_write_byte(handle, (BH1750_I2C_ADDR << 1) | I2C_MASTER_WRITE, true);
    i2c_master_write_byte(handle, cmd, true);
    i2c_master_stop(handle);
    esp_err_t err = i2c_master_cmd_begin(I2C_PORT, handle, pdMS_TO_TICKS(50));
    i2c_cmd_link_delete(handle);
    return err;
}

static esp_err_t bh1750_read_raw(uint16_t *raw)
{
    uint8_t buf[2] = {0};
    i2c_cmd_handle_t handle = i2c_cmd_link_create();
    i2c_master_start(handle);
    i2c_master_write_byte(handle, (BH1750_I2C_ADDR << 1) | I2C_MASTER_READ, true);
    i2c_master_read_byte(handle, &buf[0], I2C_MASTER_ACK);
    i2c_master_read_byte(handle, &buf[1], I2C_MASTER_NACK);
    i2c_master_stop(handle);
    esp_err_t err = i2c_master_cmd_begin(I2C_PORT, handle, pdMS_TO_TICKS(50));
    i2c_cmd_link_delete(handle);
    if (err == ESP_OK) {
        *raw = (buf[0] << 8) | buf[1];
    }
    return err;
}

esp_err_t sensors_init(void)
{
    gpio_config_t dht_conf = {
        .pin_bit_mask = (1ULL << DHT11_GPIO),
        .mode         = GPIO_MODE_INPUT_OUTPUT_OD,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
    };
    gpio_config(&dht_conf);
    gpio_set_level(DHT11_GPIO, 1);
    vTaskDelay(pdMS_TO_TICKS(1000));

    i2c_config_t i2c_conf = {
        .mode             = I2C_MODE_MASTER,
        .sda_io_num       = I2C_SDA_GPIO,
        .scl_io_num       = I2C_SCL_GPIO,
        .sda_pullup_en    = GPIO_PULLUP_ENABLE,
        .scl_pullup_en    = GPIO_PULLUP_ENABLE,
        .master.clk_speed = I2C_FREQ_HZ,
    };
    ESP_ERROR_CHECK(i2c_param_config(I2C_PORT, &i2c_conf));
    ESP_ERROR_CHECK(i2c_driver_install(I2C_PORT, I2C_MODE_MASTER, 0, 0, 0));

    bh1750_write_cmd(BH1750_CMD_POWER_ON);
    bh1750_write_cmd(BH1750_CMD_CONT_HIGH_RES);
    vTaskDelay(pdMS_TO_TICKS(180));

    ESP_LOGI(TAG, "sensors initialised");
    return ESP_OK;
}

esp_err_t sensors_read(sensor_data_t *out)
{
    memset(out, 0, sizeof(*out));

    uint8_t hi, hd, ti, td;
    out->dht_ok = dht11_read_raw(&hi, &hd, &ti, &td);
    if (out->dht_ok) {
        out->humidity    = hi + hd * 0.1f;
        out->temperature = ti + td * 0.1f;
    } else {
        ESP_LOGW(TAG, "DHT11 read failed");
    }

    vTaskDelay(pdMS_TO_TICKS(180));
    uint16_t raw = 0;
    esp_err_t err = bh1750_read_raw(&raw);
    out->bh_ok = (err == ESP_OK);
    if (out->bh_ok) {
        out->light_lux = raw / 1.2f;
    } else {
        ESP_LOGW(TAG, "BH1750 read failed: %s", esp_err_to_name(err));
    }

    return ESP_OK;
}
