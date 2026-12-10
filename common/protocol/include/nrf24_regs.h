#pragma once

/*
 * nRF24L01+ register map and the radio link settings shared by the nodes
 * (STM32) and the gateway (ESP32-S3).
 *
 * Both nRF24 drivers include this file, so channel, address, data rate and
 * payload size can only be set in one place. Like protocol.h, any change to
 * the link settings below changes what is sent over the air: rebuild and
 * reflash all boards together.
 */

#include "protocol.h"

/* Registers (nRF24L01+ datasheet, section 9). */
#define NRF24_REG_CONFIG 0x00
#define NRF24_REG_EN_AA 0x01
#define NRF24_REG_EN_RXADDR 0x02
#define NRF24_REG_SETUP_AW 0x03
#define NRF24_REG_SETUP_RETR 0x04
#define NRF24_REG_RF_CH 0x05
#define NRF24_REG_RF_SETUP 0x06
#define NRF24_REG_STATUS 0x07
#define NRF24_REG_RX_ADDR_P0 0x0A
#define NRF24_REG_TX_ADDR 0x10
#define NRF24_REG_RX_PW_P0 0x11
#define NRF24_REG_FIFO_STATUS 0x17

/* SPI commands. */
#define NRF24_SPI_CMD_R_REGISTER 0x00
#define NRF24_SPI_CMD_W_REGISTER 0x20
#define NRF24_CMD_R_RX_PAYLOAD 0x61
#define NRF24_CMD_W_TX_PAYLOAD 0xA0
#define NRF24_CMD_FLUSH_TX 0xE1
#define NRF24_CMD_FLUSH_RX 0xE2

/* STATUS and FIFO_STATUS bits. */
#define NRF24_STATUS_RX_DR 0x40
#define NRF24_STATUS_TX_DS 0x20
#define NRF24_STATUS_MAX_RT 0x10
#define NRF24_FIFO_RX_EMPTY 0x01

/* CONFIG bits. */
#define NRF24_CONFIG_MASK_TX_DS 0x20
#define NRF24_CONFIG_MASK_MAX_RT 0x10
#define NRF24_CONFIG_EN_CRC 0x08
#define NRF24_CONFIG_PWR_UP 0x02
#define NRF24_CONFIG_PRIM_RX 0x01

/* Largest payload the chip accepts; SPI transfers add one command byte on top. */
#define NRF24_MAX_PAYLOAD 32

/* ---- Link settings: must be identical on every device. ---- */

/* RF_CH value: 2400 + 76 = 2476 MHz, above Wi-Fi channels 1-11. */
#define NRF24_RF_CHANNEL 76
/* RF_SETUP: 1 Mbps, 0 dBm output power. */
#define NRF24_RF_SETUP_1MBPS_0DBM 0x06
/* Hardware auto-ACK and retransmit are off; the application ACK frame replaces them. */
#define NRF24_EN_AA_OFF 0x00
#define NRF24_SETUP_RETR_OFF 0x00
/* Only pipe 0 is used, for both receiving and the TX address. */
#define NRF24_EN_RXADDR_P0 0x01
/* SETUP_AW: 0x03 selects a 5-byte address. */
#define NRF24_ADDR_WIDTH 5
#define NRF24_SETUP_AW_5BYTES 0x03
/* One address for the whole star: nodes and gateway all send and listen on it. */
#define NRF24_LINK_ADDR {0xA5, 0xA5, 0xA5, 0xA5, 0xA5}
/* Fixed payload size on pipe 0: one protocol frame. */
#define NRF24_PAYLOAD_LEN PROTO_FRAME_LEN

_Static_assert(NRF24_PAYLOAD_LEN <= NRF24_MAX_PAYLOAD, "frame does not fit in one nRF24 payload");
