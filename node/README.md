# Sensor node firmware — STM32F401

STM32CubeIDE project for the battery-powered sensor nodes. One code base
builds both nodes; the build configuration selects the node ID and sensor.

For the system overview and protocol, see the [main README](../README.md).
For wiring, power and current measurement, see
[docs/hardware.md](../docs/hardware.md#sensor-nodes--stm32f401).

## Build and flash

1. In STM32CubeIDE: File → Import → General → Existing Projects into
   Workspace, and select this `node/` directory.
2. Project → Build Configurations → Set Active, and pick the node:

   | Configuration | `PKT_NODE_ID` | `NODE_USE_AHT20` | Sensor            |
   | ------------- | ------------- | ---------------- | ----------------- |
   | `Node1`       | `0x01`        | `0`              | BME280 over SPI1  |
   | `Node2`       | `0x02`        | `1`              | AHT20 over I²C1   |

3. Build and flash with an ST-Link (Run → Debug or Run).

`Debug` and `Release` use the defaults in
[`Core/Inc/node.h`](Core/Inc/node.h) (Node 1, BME280). A static assert
rejects a `PKT_NODE_ID` outside the range the gateway accepts.

The shared frame definition and nRF24 link settings are included from
`../common/protocol/include` (configured in `.cproject`), so the project
must stay inside this repository.

> [!NOTE]
> `node.ioc` is the CubeMX configuration. If you regenerate code from it,
> keep your changes inside the `USER CODE` blocks; the application logic
> lives in `Core/Src/node.c`, which CubeMX does not touch.

## Code layout

| Path                                   | Content                                                     |
| -------------------------------------- | ----------------------------------------------------------- |
| [`Core/Src/node.c`](Core/Src/node.c)   | Node state machine, battery ADC, sleep handling, INA219 averaging |
| [`Core/Inc/node.h`](Core/Inc/node.h)   | Build-time node ID and sensor selection                     |
| `Core/Src/main.c`                      | CubeMX-generated init; calls `node_start()` before the scheduler starts |
| [`Drivers/nrf24`](Drivers/nrf24)       | nRF24L01+ driver on SPI2; registers and link settings from `common/protocol/include/nrf24_regs.h` |
| [`Drivers/bme280`](Drivers/bme280)     | BME280 driver on SPI1 (Node 1)                               |
| [`Drivers/aht20`](Drivers/aht20)       | AHT20 driver on I²C1 (Node 2)                                |
| [`Drivers/ina219`](Drivers/ina219)     | INA219 current/voltage monitor on I²C1 (optional)            |

## State machine

A single FreeRTOS task (`node_task`) runs these states in order:

| State          | Action                                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `INIT`         | Probe the radio over SPI, configure it, initialize the sensor. A dead radio skips to sleep.    |
| `READ_SENSOR`  | Re-initialize SPI2 and the radio after sleep; read the sensor (re-init it if it failed before) |
| `READ_BATTERY` | Average 8 ADC conversions on PA1; detect the INA219                                            |
| `BUILD`        | Fill the frame and fix its flags for all attempts of this `seq`; wait a random 0–50 ms         |
| `SEND`         | Set `attempt`, encode with CRC, transmit, switch to RX                                         |
| `WAIT_ACK`     | Poll every 1 ms for a matching ACK, up to 200 ms; apply the mode it carries                    |
| `RETRY`        | Wait a random 0–30 ms and retransmit, up to 3 attempts; then set `PREV_LOST` and move on to the next `seq` |
| `DEEP_SLEEP`   | Power down the radio, sleep 10 × 1 s in the commanded mode, sampling the INA219 each second    |

## UART log

USART1 (PA9 TX), 115200 baud, 8N1, 3.3 V logic. Typical output:

```text
node: WSN start, node_id 1
node: channel 76
node: BAT 3720 mV INA avg 0 uA 0 mV (deep sleep)
node: DATA seq=7 temp=23.23C hum=64.68% press=1010hPa flags=0x00 retry 1/3
node: timeout seq=7 attempt=1
node: DATA seq=7 temp=23.23C hum=64.68% press=1010hPa flags=0x00 retry 2/3
node: ACK seq=7 deep sleep
node: deep sleep 10 s
```

Disconnect the UART adapter (and the debugger) when measuring sleep
current; see [docs/hardware.md](../docs/hardware.md#build-notes).
