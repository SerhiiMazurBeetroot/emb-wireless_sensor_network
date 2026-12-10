# Wireless Sensor Network

![Radio](https://img.shields.io/badge/radio-nRF24L01%2B-blue)
![Node MCU](https://img.shields.io/badge/node-STM32F401-03234b)
![Gateway MCU](https://img.shields.io/badge/gateway-ESP32--S3-red)
![ESP-IDF](https://img.shields.io/badge/ESP--IDF-5.5-orange)

A low-power wireless sensor network built around **nRF24L01+**,
**STM32F401**, and **ESP32-S3**. Two battery-powered sensor nodes collect
environmental data and transmit it to a central gateway over a 2.4 GHz
radio link.

The project addresses practical wireless communication challenges in
embedded systems: packet loss, corrupted frames, duplicate delivery,
acknowledgement handling, and energy-efficient operation.

![Gateway and two sensor nodes on the bench](docs/images/gateway_nodes.jpg)

- **Course:** Embedded Development
- **Author:** Serhii Mazur
- **Repository:** [SerhiiMazurBeetroot/emb-wireless_sensor_network](https://github.com/SerhiiMazurBeetroot/emb-wireless_sensor_network)
- **Project page and live dashboard demo:** <https://serhiimazurbeetroot.github.io/emb-wireless_sensor_network/>
  (built from `site/` and the gateway web page by `tools/build_pages.sh`)

## Contents

- [Quick start](#quick-start)
- [System overview](#system-overview)
- [Features](#features)
- [Repository structure](#repository-structure)
- [Hardware](#hardware)
- [Wireless protocol](#wireless-protocol)
  - [Radio link parameters](#radio-link-parameters)
  - [Frame layout](#frame-layout)
  - [Status flags](#status-flags)
  - [Delivery and duplicate handling](#delivery-and-duplicate-handling)
  - [Link statistics](#link-statistics)
- [Firmware architecture](#firmware-architecture)
  - [Gateway — ESP32-S3](#gateway--esp32-s3)
  - [Sensor nodes — STM32F401](#sensor-nodes--stm32f401)
- [Gateway monitoring](#gateway-monitoring)
  - [Web interface](#web-interface)
  - [HTTP API](#http-api)
  - [OLED display](#oled-display)
  - [Offline plots from the CSV export](#offline-plots-from-the-csv-export)
- [Build instructions](#build-instructions)
  - [Gateway](#gateway)
  - [Sensor nodes](#sensor-nodes)
- [Configuration reference](#configuration-reference)
- [Changing the protocol or adding a node](#changing-the-protocol-or-adding-a-node)
- [Troubleshooting](#troubleshooting)
- [Test results and limitations](#test-results-and-limitations)

Component-level notes: [gateway/README.md](gateway/README.md),
[node/README.md](node/README.md), [docs/hardware.md](docs/hardware.md).

## Quick start

1. Wire the boards as described in [docs/hardware.md](docs/hardware.md).
   Power every nRF24L01+ from **3.3 V**.
2. Flash the gateway (ESP-IDF 5.5):

   ```bash
   cd gateway && idf.py set-target esp32s3 build flash monitor
   ```

3. Open `node/` in STM32CubeIDE, select the **Node1** build configuration,
   build and flash the BME280 node; then select **Node2** and flash the AHT20
   node.
4. Connect to the Wi-Fi network `WSN-Gateway` (password `wsn-gateway`) and
   open <http://192.168.4.1>. Each node appears within one reporting interval
   (10 s).

## System overview

![System overview](docs/images/system-overview.png)

The network uses a star topology consisting of two sensor nodes and one
gateway.

| Device  | Hardware             | Sensor / peripheral            |
| ------- | -------------------- | ------------------------------ |
| Node 1  | STM32F401            | BME280 over SPI                |
| Node 2  | STM32F401            | AHT20 over I²C                 |
| Gateway | ESP32-S3 + nRF24L01+ | OLED display and web interface |

Each node periodically acquires environmental measurements, transmits a
data frame, waits for an acknowledgement, and enters a low-power state.
The gateway remains active to receive and process packets, update the
display, and provide monitoring through a local web interface.

## Features

**Radio link**

- Star topology with a central ESP32-S3 gateway.
- nRF24L01+ communication on 2.4 GHz, channel 76.
- Application-level acknowledgements with a 200 ms timeout and up to
  three transmission attempts.
- CRC-8 frame-integrity validation using polynomial `0x07`.
- Sequence-number-based duplicate detection.
- Node-status flags for startup, sensor errors, low battery, unsuccessful
  delivery, and radio errors.

**Sensor nodes**

- Two autonomous, battery-powered nodes.
- Active, Light sleep, and Deep sleep (STOP) operating modes.
- Battery-voltage monitoring through the STM32 ADC.
- INA219 current and bus-voltage monitoring where configured.

**Gateway**

- OLED status display and link statistics.
- Wi-Fi access point and browser-based monitoring.
- CSV export and presentation demo mode.

## Repository structure

```text
.
├── common/protocol/          # Shared by gateway and nodes: frame format (protocol.h),
│                             #   nRF24 registers and link settings (nrf24_regs.h)
├── gateway/                  # ESP32-S3 firmware (ESP-IDF)
│   ├── main/main.c           #   receive loop: decode, ACK, statistics, OLED
│   └── components/
│       ├── nrf24/            #   radio driver, IRQ-driven RX task
│       ├── statistics/       #   loss / retry / duplicate / reboot accounting
│       ├── webui/            #   SoftAP, HTTP server, embedded web page
│       ├── ssd1306/          #   OLED screens (u8g2)
│       ├── button/           #   debounced view button
│       └── config/           #   pin and radio constants (config.h)
├── node/                     # STM32F401 firmware (STM32CubeIDE)
│   ├── Core/Src/node.c       #   node state machine
│   └── Drivers/              #   nrf24, bme280, aht20, ina219 drivers
├── tools/plot_csv.py         # Offline plots and per-mode current table from the CSV export
└── docs/                     # Hardware details: pins, power supply, images
```

## Hardware

| Component  | Function                                                           |
| ---------- | ------------------------------------------------------------------ |
| ESP32-S3   | Gateway controller, radio coordination, web interface, and display |
| STM32F401  | Low-power controller for each sensor node                          |
| nRF24L01+  | 2.4 GHz wireless communication                                     |
| BME280     | Temperature, humidity, and pressure sensing on Node 1              |
| AHT20      | Temperature and humidity sensing on Node 2                         |
| OLED       | Local gateway status and link-statistics display                   |
| INA219     | Current and bus-voltage monitoring, where fitted                   |
| 18650 cell | Sensor-node power source                                           |
| TP4056     | Battery charging; protection depends on the module variant         |
| HT7333     | 3.3 V regulation for the sensor node                               |

Each sensor node is powered by a single 18650 cell:
`18650 → TP4056 → HT7333 → 3.3 V rail`.

> [!WARNING]
> The nRF24L01+ modules must be powered from **3.3 V**. Do not connect the
> nRF24L01+ VCC pin to 5 V.

Pin assignments, power-supply details, battery and current measurement are
described in **[docs/hardware.md](docs/hardware.md)**.

| Node 1 (BME280, SPI)             | Node 2 (AHT20, I²C)              |
| -------------------------------- | -------------------------------- |
| ![Node 1](docs/images/node1.jpg) | ![Node 2](docs/images/node2.jpg) |

## Wireless protocol

The gateway and node firmware share two headers:

- [`common/protocol/include/protocol.h`](common/protocol/include/protocol.h) —
  frame layout, types, flags and CRC;
- [`common/protocol/include/nrf24_regs.h`](common/protocol/include/nrf24_regs.h) —
  nRF24L01+ register map and the link settings below (channel, data rate,
  address, payload size).

### Radio link parameters

| Parameter        | Value                                                                         |
| ---------------- | ----------------------------------------------------------------------------- |
| Frequency        | 2.4 GHz, channel 76 (2476 MHz)                                                |
| Data rate / power | 1 Mbps, 0 dBm (`RF_SETUP = 0x06`)                                            |
| Address          | Single 5-byte pipe address `A5:A5:A5:A5:A5`, shared by all devices            |
| Payload          | Fixed 21 bytes (`PROTO_FRAME_LEN`)                                            |
| Acknowledgements | Application level; hardware Auto-ACK disabled (`EN_AA = 0`, `SETUP_RETR = 0`) |
| ACK timeout      | 200 ms                                                                        |
| Maximum attempts | 3                                                                             |
| Frame integrity  | CRC-8, polynomial `0x07`                                                      |
| Radio supply     | 3.3 V                                                                         |

Channel 76 lies above the upper edge of Wi-Fi channels 1–11 (2473 MHz), which
limits interference with the gateway SoftAP when it is configured on one of
those channels.

### Frame layout

DATA and ACK frames share one 21-byte layout. Multi-byte fields are
little-endian.

| Offset | Size | Field          | Type / unit      | DATA frame                                        | ACK frame                    |
| -----: | ---: | -------------- | ---------------- | ------------------------------------------------- | ---------------------------- |
|      0 |    1 | `type`         | `0x01` / `0x02`  | `0x01` (DATA)                                     | `0x02` (ACK)                 |
|      1 |    1 | `node_id`      | 1–2              | Source node                                       | Node being acknowledged      |
|      2 |    1 | `seq`          | uint8, wraps     | Same value on every retry                         | Echoed from DATA             |
|      3 |    1 | `flags`        | bit field        | [Status flags](#status-flags)                     | 0                            |
|      4 |    1 | `attempt`      | 1–3              | 1 on first send, 2–3 on retries                   | Echoed from DATA             |
|      5 |    2 | `temp_c_x100`  | int16, 0.01 °C   | Temperature                                       | 0                            |
|      7 |    2 | `hum_pct_x100` | uint16, 0.01 %RH | Relative humidity                                 | 0                            |
|      9 |    2 | `press_hpa`    | uint16, hPa      | Pressure; 0 on the AHT20 node                     | 0                            |
|     11 |    2 | `bat_mv`       | uint16, mV       | Battery voltage; 0 if the ADC read failed         | 0                            |
|     13 |    1 | `mode`         | 0/1/2            | Mode used during the preceding sleep interval     | **Mode for the next interval** |
|     14 |    4 | `current_ua`   | int32, µA        | INA219 average over the preceding sleep interval  | 0                            |
|     18 |    2 | `vbus_mv`      | uint16, mV       | INA219 bus voltage, averaged with the current     | 0                            |
|     20 |    1 | CRC-8          | poly `0x07`      | Over bytes 0–19, init 0, no final XOR             | Same                         |

Modes: `0` = Active, `1` = Light sleep, `2` = Deep sleep. INA219 fields are
0 when no INA219 is fitted.

`node_id` identifies the source node. Since the current network has a
single gateway, DATA frames do not include a separate destination field.
A node accepts an ACK only when its CRC is valid and its `node_id` and `seq`
match the frame it is waiting for.

### Status flags

| Bit    | Flag         | Description                                                                                                                                                                  |
| ------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0x01` | `BOOT`       | No frame has been acknowledged since the node reset, so its sequence counter restarted at 0. The gateway resynchronizes instead of interpreting the reset as packet loss. |
| `0x02` | `SENSOR_ERR` | Sensor init or read failed. Measurement fields are set to zero, but the node keeps transmitting; the sensor is re-initialized on every wake.                             |
| `0x04` | `LOW_BAT`    | Battery voltage is below 3.4 V, or the battery ADC read failed.                                                                                                              |
| `0x08` | `PREV_LOST`  | An earlier frame used all three attempts without receiving an ACK.                                                                                                           |
| `0x10` | `RADIO_ERR`  | The node radio reported a failed transmission (no `TX_DS`).                                                                                                                  |

`PREV_LOST` and `RADIO_ERR` remain set until a frame carrying the relevant
status is acknowledged. This allows the node to report a communication
failure again if the initial status frame is lost.

### Delivery and duplicate handling

Hardware Auto-ACK is disabled. Acknowledgement and retry behaviour are
implemented in firmware.

1. A node waits a random 0–50 ms, transmits a DATA frame and waits up to
   200 ms for an ACK.
2. If no ACK arrives, the node waits a random 0–30 ms and retransmits the
   same frame. A maximum of three attempts is allowed.
3. The gateway validates the CRC before accepting a frame as a measurement.
4. The gateway uses `node_id` and `seq` to identify frames that have
   already been processed.
5. A valid duplicate is acknowledged again, but it does not trigger another
   measurement update.
6. If all attempts fail, the node records the delivery failure and returns
   to its sleep cycle.

The example below corresponds to the retransmission observed in the bench
test (sequence number 7).

```mermaid
sequenceDiagram
  participant N as Node (STM32F401)
  participant G as Gateway (ESP32-S3)
  N-xG: DATA seq=7, attempt=1 (no ACK within 200 ms)
  N->>G: DATA seq=7, attempt=2
  G->>N: ACK (node_id, requested mode)
  Note over N: Enter the requested sleep mode
```

The `attempt` field allows the gateway to count transmission attempts,
including attempts for which no frame was received.

The protocol mechanisms have distinct responsibilities:

- **CRC-8** detects accidental frame corruption.
- **Sequence numbers** distinguish new frames from retransmissions.
- **ACKs** confirm successful delivery to the gateway.
- **Status flags** communicate the node's operating and error state.

CRC detects errors; it does not correct corrupted data or guarantee
detection of every possible error pattern. The nRF24L01+ hardware CRC is
also enabled; the application CRC-8 is an additional end-to-end check.

### Link statistics

The gateway derives link statistics from `seq`, `attempt` and `flags`
([`statistics.c`](gateway/components/statistics/statistics.c)):

| Counter   | How it is computed                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| `rx`      | Valid DATA frames, repeats included                                                                         |
| `lost`    | Gaps in `seq` of 1–10 frames; larger jumps are treated as a resync. After a reboot, frames `0…seq-1` count as lost |
| `retries` | Attempts the gateway never heard, inferred from the `attempt` byte (`attempt - 1` per new frame)           |
| `dup`     | Repeats of the previous `seq` (the node missed the ACK). A repeat is re-acknowledged but not re-recorded     |
| `reboots` | First `BOOT` frame after the gateway had already heard the node                                            |
| `crc_err` | Frames rejected because the CRC did not match                                                               |

Error counters for `SENSOR_ERR`, `LOW_BAT`, `PREV_LOST` and `RADIO_ERR` are
incremented once per new frame, not per retransmission. All counters are
kept in RAM and reset when the gateway restarts.

## Firmware architecture

### Gateway — ESP32-S3

The gateway is developed with ESP-IDF and uses FreeRTOS. Radio reception is
separated from application-level packet processing:

- The nRF24L01+ IRQ line is connected to GPIO7.
- The interrupt signals the `nrf24_rx` task; the interrupt handler does not
  read the radio FIFO.
- The receive task reads incoming frames and places them in an eight-entry
  FreeRTOS queue.
- `app_main` waits for queued frames, validates them, handles ACKs, updates
  statistics, and refreshes the display.
- Access to the radio over SPI is protected by a mutex because reception
  and ACK transmission share the peripheral.

The receive task also checks the radio FIFO every 100 ms as a fallback in
case an IRQ edge is missed.

The initial implementation continuously polled the radio FIFO from
`app_main`. This kept the CPU busy and triggered the task watchdog. After
reception was moved to an IRQ-driven task and queue, the watchdog did not
trigger during the recorded test run.

Before transmitting an ACK, the gateway waits 1.5 ms. This delay was
selected during bench testing to allow the node to switch back to receive
mode. It is an implementation timing value, not an oscilloscope-verified
measurement.

### Sensor nodes — STM32F401

Each node runs a sequential state machine. The nodes do not use a queue:
sensor acquisition, radio communication, ACK handling, and sleep are
performed one after another.

```mermaid
flowchart TD
  A[Initialize peripherals] --> B[Initialize and read sensor]
  B --> C[Measure battery voltage]
  C --> D[Read INA219 if fitted]
  D --> E[Build and transmit DATA frame]
  E --> F{ACK within 200 ms?}
  F -- yes --> G[Enter requested low-power mode]
  F -- "no, attempts left" --> E
  F -- "no, 3 attempts used" --> H[Record delivery failure]
  H --> G
  G -- next interval --> B
```

The nRF24L01+ IRQ pin is not connected on the sensor nodes; ACK waiting
currently uses 1 ms polling.

The gateway communicates the requested operating mode in its ACK:

| Mode        | Node behaviour between reports                                         |
| ----------- | ---------------------------------------------------------------------- |
| Active      | `vTaskDelay` in 1 s steps; CPU and clocks stay on                      |
| Light sleep | Sleep mode (WFI) with the main regulator on; RTC wake-up every second  |
| Deep sleep  | STOP mode with the low-power regulator; RTC wake-up every second, then the system clock is restored |

In every mode the radio is powered down between reports and the INA219 is
sampled once per second; the average is sent in the next frame together
with the mode it was measured in. A node starts in **Deep sleep**; the
gateway starts with the last mode selected on the web page (Deep sleep on
first boot). A node keeps its current mode until an ACK names another
one, so a mode change takes effect after the node's next acknowledged
report.

The current demonstration interval is 10 seconds
(`PROTO_SAMPLE_INTERVAL_S`). The intended operating
interval is 60 seconds; the shorter interval is used to make live
demonstrations easier.

## Gateway monitoring

The gateway starts a Wi-Fi SoftAP:

| Setting       | Value                |
| ------------- | -------------------- |
| SSID          | `WSN-Gateway`        |
| Password      | `wsn-gateway`        |
| Web interface | <http://192.168.4.1> |

> [!NOTE]
> These are demonstration credentials, and the web interface is served over
> plain HTTP without authentication. Change the password before using the
> gateway outside a lab setting.

The SoftAP uses Wi-Fi channel 1 (2412 MHz), well away from the nRF24
channel, and accepts up to four clients.

### Web interface

The web interface provides:

- operating-mode selection (Active, Light sleep, Deep sleep), sent to the
  nodes in the next ACK;
- current and bus-voltage charts from INA219;
- temperature, humidity, and pressure charts with 1, 5, 15, 60 min and
  "All" time windows;
- CSV export;
- a log terminal mirroring the gateway's serial log;
- a demo mode that generates synthetic data in the browser, for
  presentations without connected sensor nodes.

The page polls the gateway every 2 s for samples and every 1 s for log
lines. The gateway keeps the last 800 samples (a little over one hour for
two nodes at 10 s) and the last 64 log lines in RAM; both are lost when the
gateway restarts. The selected mode is the exception: it is saved in NVS
and restored after a reset.

| Png                                     | Gif                                     |
| --------------------------------------- | --------------------------------------- |
| ![Web interface](docs/images/webui.png) | ![Web interface](docs/images/webui.gif) |

### HTTP API

The page is served by the gateway itself
([`webui.c`](gateway/components/webui/webui.c)); the same endpoints can be
used from scripts while connected to the SoftAP.

| Method | Path              | Response                                                                                                                             |
| ------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/`               | Web page (HTML; CSS and JS at `/web_page.css`, `/web_page.js`)                                                                        |
| GET    | `/api/samples`    | `{"mode":m,"now":t,"samples":[[t_s,node,mode,temp_x100,hum_x100,press_hpa,bat_mv,current_ua,vbus_mv,flags],…]}`, oldest first       |
| GET    | `/api/mode`       | `{"mode":m}` — the mode currently sent in ACKs                                                                                        |
| POST   | `/api/mode`       | Body `mode=0`, `mode=1` or `mode=2` (form-encoded). Returns `{"mode":m}`, or 400 for any other value                                  |
| GET    | `/api/export.csv` | `wsn.csv` with columns `time_s,node,mode,temp_c,humidity_pct,pressure_hpa,battery_mv,current_ua,voltage_mv,flags`                     |
| GET    | `/api/logs?after=n` | `{"next":n,"lines":[…]}` — log lines with a sequence number greater than `after`                                                   |

Timestamps are seconds since the gateway booted, not wall-clock time.

```bash
curl -d mode=1 http://192.168.4.1/api/mode   # switch nodes to Light sleep
curl -o wsn.csv http://192.168.4.1/api/export.csv
```

### OLED display

The OLED displays one node at a time, including its measurements, battery
voltage, and time since its last received frame. The display rotates
between nodes every five seconds. A newly received frame immediately
selects the corresponding node.

A node is marked **OFFLINE** after approximately 32 seconds without a
received frame. Sensor errors are shown explicitly instead of leaving stale
measurements on screen. Low battery is indicated using inverted display
colours.

A push button on GPIO4 (to GND) steps through three screens:

1. **Nodes** — the rotating per-node pages described above;
2. **Traffic** — received, lost, retries, duplicates and reboots, in total
   and per node;
3. **Faults** — CRC errors, sensor errors and low-battery reports.

Each press also prints the full statistics to the serial log.

The display is implemented using the
[u8g2 graphics library](https://github.com/olikraus/u8g2).

### Offline plots from the CSV export

[`tools/plot_csv.py`](tools/plot_csv.py) turns a CSV export into a PNG in
the same neon style as the web page (using
[mplcyberpunk](https://github.com/dhaitz/mplcyberpunk)). It also prints the
average current for each node and power mode as a Markdown table, ready to
paste into the test results.

Install the dependencies once (a virtual environment is recommended):

```bash
python3 -m venv .venv && . .venv/bin/activate
```

```bash
pip install -r tools/requirements.txt
```

Download the export while connected to `WSN-Gateway`, then plot it:

```bash
curl -o wsn.csv http://192.168.4.1/api/export.csv
```

```bash
python tools/plot_csv.py wsn.csv
```

This writes `wsn.png` (use `-o` for another name; `--show` also opens a
window). The figure has temperature, humidity, pressure, battery voltage,
and INA219 current with each point coloured by the power mode it was
measured in. Readings sent as 0 because a sensor or INA219 is missing, or
because `SENSOR_ERR` is set, are left out instead of being drawn as 0.

> [!NOTE]
> `requirements.txt` pins matplotlib below 3.11: the latest mplcyberpunk
> release (0.7.6) fails to import with matplotlib 3.11.

To measure current per mode: select Active on the web page, wait a few
reporting intervals, then Light sleep, then Deep sleep, and export. Each
frame's current is the average over the sleep interval it reports, so the
table gives one row per mode without any manual splitting. With a
0.1 Ω shunt the INA219 resolution is 40 µA, so use a multimeter for
STOP-mode current (see [docs/hardware.md](docs/hardware.md#current-measurement)).

## Build instructions

### Gateway

**Requirements:** ESP-IDF 5.5, an ESP32-S3 board. The u8g2 library is
fetched automatically by the IDF component manager on the first build.

From the `gateway` directory:

```bash
idf.py set-target esp32s3
```

```bash
idf.py build flash monitor
```

`set-target` is needed only once. The shared protocol header is picked up
through `EXTRA_COMPONENT_DIRS`, so the build must run from inside this
repository. See [gateway/README.md](gateway/README.md) for details.

### Sensor nodes

Open the `node` project in STM32CubeIDE (File → Import → Existing Projects
into Workspace). The project has a build configuration for each node, which
sets the preprocessor symbols:

| Build configuration | `PKT_NODE_ID` | `NODE_USE_AHT20` | Sensor interface |
| ------------------- | ------------- | ---------------- | ---------------- |
| `Node1`             | `0x01`        | `0`              | BME280 over SPI1 |
| `Node2`             | `0x02`        | `1`              | AHT20 over I²C1  |

Select the configuration (Project → Build Configurations → Set Active),
build, and flash with an ST-Link. The `Debug` and `Release` configurations
fall back to the defaults in [`node.h`](node/Core/Inc/node.h), which
correspond to Node 1.

Node debug output is available through USART1 at 115200 baud, using 3.3 V
logic levels. For wiring, see [docs/hardware.md](docs/hardware.md#pin-assignments).
See [node/README.md](node/README.md) for details.

## Configuration reference

| Setting                       | Default            | Where                                                                                     |
| ----------------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| Reporting interval            | 10 s               | `PROTO_SAMPLE_INTERVAL_S` in [`protocol.h`](common/protocol/include/protocol.h)           |
| Accepted node IDs             | 1–2                | `PROTO_NODE_ID_MIN` / `PROTO_NODE_ID_MAX` in `protocol.h`                                 |
| ACK timeout / attempts        | 200 ms / 3         | `PKT_ACK_TIMEOUT_MS`, `PKT_RETRY_MAX` in [`node.c`](node/Core/Src/node.c)                 |
| Random delay before send / retry | 0–50 ms / 0–30 ms | `NODE_TX_JITTER_MS`, `NODE_RETRY_BACKOFF_MS` in `node.c`                                |
| Radio channel, data rate, address | 76, 1 Mbps, `A5×5` | [`nrf24_regs.h`](common/protocol/include/nrf24_regs.h)                                 |
| Low-battery threshold         | 3400 mV            | `NODE_LOW_BAT_MV` in `node.c`                                                             |
| ACK turnaround delay          | 1.5 ms             | `ACK_TURNAROUND_US` in [`main.c`](gateway/main/main.c)                                    |
| Offline timeout               | 3 × interval + 2 s | `NODE_OFFLINE_AFTER_S` in `main.c`                                                        |
| OLED page time                | 5 s                | `OLED_NODE_PAGE_US` in `main.c`                                                           |
| Gateway pins, SPI clock       | see hardware.md    | [`config.h`](gateway/components/config/include/config.h)                                   |
| SoftAP SSID / password / channel | `WSN-Gateway` / `wsn-gateway` / 1 | `WEBUI_SSID`, `WEBUI_PASS`, `WEBUI_CHANNEL` in [`webui.c`](gateway/components/webui/webui.c) |
| Sample history                | 800 samples        | `WEBUI_CAP` in `webui.c`                                                                  |

## Changing the protocol or adding a node

Both firmwares compile the same
[`protocol.h`](common/protocol/include/protocol.h) and
[`nrf24_regs.h`](common/protocol/include/nrf24_regs.h). Any change to the
frame format or the link settings changes what is sent over the air, so **rebuild and reflash the gateway and
every node together**. Static asserts guard the frame length (≤ 32 bytes,
the nRF24 payload limit).

To add a third node:

1. Raise `PROTO_NODE_ID_MAX` to 3. The gateway's statistics and OLED pages
   size themselves from it; a static assert fails if the OLED layout has no
   room (`SSD1306_MAX_NODES`).
2. Add a `Node3` build configuration in STM32CubeIDE with
   `PKT_NODE_ID=0x03` and the matching `NODE_USE_AHT20` value.
3. Increase `WEBUI_CAP` if the web history should still cover one hour.
   The web page needs no change: node cards, chart lines and legends are
   built from the node IDs present in the data.
4. Reflash all boards.

All nodes share one radio address and channel and do not listen before
transmitting. To keep two nodes whose timers line up from colliding on every
cycle, each node waits a random 0–50 ms before the first attempt and 0–30 ms
before each retry, from a generator seeded with the chip's unique ID.
Collisions can still happen and grow with the node count; the retries
usually recover them.

## Troubleshooting

| Symptom                                                   | Likely cause and fix                                                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OLED shows **Radio error**; log: `SPI FAIL: expected RF_CH 76` / `SPI probe failed` | Radio not responding on SPI. Check wiring against [hardware.md](docs/hardware.md#gateway--esp32-s3), 3.3 V supply, and the 47 µF capacitor at the module, then reset. The web page stays reachable and shows the log. |
| Node log: `node: SPI probe failed`                        | Same as above on SPI2 of the STM32. The node does not transmit until the probe passes; it retries after every sleep interval.                               |
| Node log: repeated `timeout seq=… attempt=…`               | ACKs are not received: gateway off or not in RX, channel/address mismatch (reflash both sides), or poor power on the node radio.                           |
| Many `retries` / `dup` on the OLED                        | Weak link or ACK lost. Check antenna orientation and decoupling. If ACKs are consistently late, increase `ACK_TURNAROUND_US`.                               |
| Gateway log: `bad CRC`                                     | Corrupted frames, or nodes and gateway built from different `protocol.h` versions.                                                                           |
| Gateway log: `ignored type=… node=…`                       | A node ID outside `PROTO_NODE_ID_MIN…MAX`, or a frame type the gateway does not handle.                                                                     |
| Node shown as **OFFLINE**                                  | No frame for ~32 s. Check the node's UART log and battery.                                                                                                   |
| `SENSOR_ERR` on a node                                    | Sensor wiring or wrong build configuration (BME280 node built as `Node2` or vice versa).                                                                     |
| INA219 values are 0                                       | INA219 not fitted or not responding at `0x40`; the node logs `INA219 absent`.                                                                               |
| Mode change has no effect                                 | The new mode is delivered in the next ACK, so it applies after the node's next report (up to 10 s).                                                         |

## Test results and limitations

The following results were observed during an indoor bench test using
nRF24L01+ modules without PA/LNA amplifiers, channel 76, and a 3.3 V radio
supply.

| Test                          | Observed result                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Communication from both nodes | Both nodes delivered sensor data to the gateway.                                                                         |
| Node 1 measurement snapshot   | 23.23 °C, 64.68 % humidity, 1010 hPa                                                                                     |
| Node 2 measurement snapshot   | 23.79 °C, 74.49 % humidity; the AHT20 does not measure pressure.                                                         |
| Retransmission                | For sequence number 7, the first attempt did not receive an ACK within 200 ms; the ACK arrived after the second attempt. |
| Gateway watchdog              | The task watchdog did not trigger during the recorded test run.                                                          |
| Battery measurement           | A divider midpoint of 1.860 V corresponded to an estimated battery voltage of approximately 3.72 V.                      |

These values represent a single bench-test snapshot, not long-term
statistical results.
