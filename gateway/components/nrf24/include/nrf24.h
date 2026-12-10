#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "nrf24_regs.h" /* register map and link settings, shared with the nodes */



/* Configure the CE/CSN pins and the SPI bus. The radio stays powered down. */
esp_err_t nrf24_init(void);

/* Read one register. Returns the register value, not the STATUS byte. */
uint8_t nrf24_read_reg(uint8_t reg);

/* Write one byte to a register. */
void nrf24_write_reg(uint8_t reg, uint8_t value);

/* Write the channel and read it back. True when the radio returns the same value. */
bool nrf24_spi_probe(void);

/* Program the shared radio registers and leave the chip in standby. */
void nrf24_radio_init(void);

/* Turn the transmitter off: CE low, PWR_UP cleared. */
void nrf24_power_down(void);

/* Enter receive mode and raise CE. */
void nrf24_set_rx_mode(void);

/* Enter transmit mode. CE stays low until a packet is sent. */
void nrf24_set_tx_mode(void);

/* Send exactly NRF24_PAYLOAD_LEN bytes. True when the radio sets TX_DS. */
bool nrf24_send(const uint8_t *data, uint8_t len);

/* Copy one packet into data when the RX FIFO has one. Otherwise false. */
bool nrf24_receive(uint8_t *data, uint8_t len);

/*
 * IRQ-driven RX: create a queue of NRF24_PAYLOAD_LEN bytes, then call after
 * nrf24_radio_init(). A background task drains the FIFO and xQueueSend()s packets.
 */
esp_err_t nrf24_rx_start(QueueHandle_t packet_queue);
