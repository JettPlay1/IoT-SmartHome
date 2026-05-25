idf_component_register(
    SRCS "main.c" "sensors.c" "relays.c" "app_mqtt.c"
    INCLUDE_DIRS "."
    REQUIRES nvs_flash esp_wifi mqtt driver esp_netif json
)
