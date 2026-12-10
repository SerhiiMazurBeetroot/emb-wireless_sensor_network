# Gateway firmware — ESP32-S3

ESP-IDF firmware for the network's central gateway. It receives DATA frames
from the sensor nodes over nRF24L01+, acknowledges them, keeps link
statistics, and shows the data on an OLED and a local web page.

For the system overview, protocol and HTTP API, see the
[main README](../README.md). For wiring, see
[docs/hardware.md](../docs/hardware.md#gateway--esp32-s3).

## Build and flash

Requirements: ESP-IDF 5.5 and an ESP32-S3 board.

```bash
idf.py set-target esp32s3
```

```bash
idf.py build flash monitor
```

- `sdkconfig.defaults` selects the ESP32-S3 target and the large single-app
  partition table (the web page and Wi-Fi stack need the space).
- The `u8g2` graphics library is downloaded into `managed_components/` by
  the IDF component manager on the first build
  ([`components/ssd1306/idf_component.yml`](components/ssd1306/idf_component.yml)).
- The shared frame definition lives in `../common/protocol` and is added via
  `EXTRA_COMPONENT_DIRS` in [`CMakeLists.txt`](CMakeLists.txt). Build from
  inside the repository; copying `gateway/` on its own will not compile.

## Startup sequence

[`main/main.c`](main/main.c) `app_main`:

1. Initialize NVS (required by Wi-Fi).
2. Initialize the OLED (a failure is logged; the gateway keeps running).
3. Initialize the nRF24 SPI bus and run an SPI probe (write/read `RF_CH`).
   If the probe fails, the OLED shows **Radio error**, the SoftAP and web
   page still start (so the log is visible in the browser), and no frames
   are received until the board is reset.
4. Configure the radio, create the 8-entry RX queue, start the IRQ-driven
   receive task, and enter RX mode.
5. Initialize the view button and start the SoftAP and web server.
6. Main loop: poll the button, refresh the OLED, and process frames from
   the queue (decode → validate → ACK → statistics → display/web).

## Components

| Component                               | Responsibility                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`config`](components/config)           | Pin assignments and SPI clock (`config.h`); radio settings come from `common/protocol/include/nrf24_regs.h` |
| [`nrf24`](components/nrf24)             | nRF24L01+ driver; SPI access guarded by a mutex; IRQ on GPIO7 wakes the `nrf24_rx` task, with a 100 ms FIFO poll as fallback |
| [`statistics`](components/statistics)   | Duplicate detection and lost/retry/reboot/error counters per node                                   |
| [`ssd1306`](components/ssd1306)         | OLED node pages and the two link-statistics screens, drawn with u8g2                               |
| [`button`](components/button)           | Active-low, debounced button; one event per press                                                  |
| [`webui`](components/webui)             | Wi-Fi SoftAP, HTTP server, sample ring buffer (800 entries), log capture (64 lines), CSV export; saves the selected mode in NVS (namespace `webui`, key `mode`) |

The web page sources (`web_page.html`, `.css`, `.js`) are embedded into the
firmware image at build time and served from flash. After editing them,
rebuild and reflash.

The `webui` component installs a hook on the ESP-IDF log output, so every
`ESP_LOG*` line also appears in the web page's log terminal.

## Serial log

The monitor runs at the default ESP-IDF baud rate. Typical lines:

```text
I (…) gateway: DATA node=1 seq=12 temp=23.23C hum=64.68% press=1010hPa bat=3720mV current=…uA vbus=…mV mode=2 flags=0x00 attempt=1
I (…) gateway: ACK seq=12 node=1 attempt=1
W (…) gateway: bad CRC
I (…) webui: mode light
```

Duplicates are logged at debug level only. Raise the log level with
`idf.py menuconfig` → Component config → Log output if you need them.
