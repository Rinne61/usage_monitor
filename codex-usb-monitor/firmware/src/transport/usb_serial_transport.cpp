#include "usb_serial_transport.h"
#include "config.h"

void UsbSerialTransport::begin(unsigned long baud) {
    Serial.setRxBufferSize(USB_SERIAL_RX_BUFFER_SIZE);
    Serial.setTxBufferSize(USB_SERIAL_TX_BUFFER_SIZE);
    Serial.begin(baud);
    Serial.setTimeout(100);
    _buffer_pos = 0;
    _overflow = false;
    memset(_buffer, 0, BUFFER_SIZE);

    while (!Serial && millis() < 5000) {
        delay(10);
    }

    delay(500);
}

bool UsbSerialTransport::read_line(String &line) {
    while (Serial.available() > 0) {
        char c = Serial.read();

        if (c == '\n') {
            if (_overflow) {
                _buffer_pos = 0;
                _overflow = false;
                line = "__LINE_OVERFLOW__";
                return true;
            }
            _buffer[_buffer_pos] = '\0';
            line = String(_buffer);
            _buffer_pos = 0;
            return true;
        }

        if (c == '\r') {
            continue;
        }

        if (_buffer_pos < BUFFER_SIZE - 1) {
            _buffer[_buffer_pos++] = c;
        } else {
            _overflow = true;
        }
    }
    return false;
}

void UsbSerialTransport::send_json(const String &json) {
    Serial.print(json);
    Serial.print('\n');
}
