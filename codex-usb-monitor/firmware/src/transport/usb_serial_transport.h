#ifndef USB_SERIAL_TRANSPORT_H
#define USB_SERIAL_TRANSPORT_H

#include <Arduino.h>
#include "config.h"

class UsbSerialTransport {
public:
    void begin(unsigned long baud);
    bool read_line(String &line);
    void send_json(const String &json);
    size_t get_buffer_pos() const { return _buffer_pos; }
    bool had_overflow() const { return _overflow; }
    void clear_overflow() { _overflow = false; }

private:
    static const size_t BUFFER_SIZE = SERIAL_LINE_BUFFER_SIZE;
    char _buffer[BUFFER_SIZE];
    size_t _buffer_pos;
    bool _overflow = false;
};

#endif
