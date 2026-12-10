#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "nrf24_regs.h" /* register map and link settings, shared with the gateway */


void nrf24_init(void);

uint8_t nrf24_read_reg(uint8_t reg);
void nrf24_write_reg(uint8_t reg, uint8_t value);

bool nrf24_spi_probe(void);

void nrf24_radio_init(void);
void nrf24_power_down(void);
void nrf24_set_rx_mode(void);
void nrf24_set_tx_mode(void);
bool nrf24_send(const uint8_t *data, uint8_t len);
bool nrf24_receive(uint8_t *data, uint8_t len);
void nrf24_flush_rx(void);
