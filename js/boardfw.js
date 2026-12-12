/* SoundNode — โปรแกรมกลางสำหรับลงในบอร์ด (.ino) ลงครั้งเดียวด้วย Arduino IDE
 * มีสองส่วน: คุมขาสดตามคำสั่งจากเว็บ (js/board.js) และตัวรันกราฟที่เก็บในบอร์ด (ชุดคำสั่งเดียวกับ js/boardvm.js)
 */
(() => {
  'use strict';
  const { BAUD, VER, VMVER, SLOTS, ROOM } = window.SN_BOARD;
  window.SN_BOARD.FIRMWARE = String.raw`/* SoundNode board firmware v${VER}
 * ลงครั้งเดียว แล้วคุมขาของบอร์ดด้วยโหนดใน SoundNode (ไฟล์ "ควบคุมบอร์ด")
 * ใช้ได้กับ Arduino Uno / Nano และ ESP32 · ไม่ต้องแก้อะไรในไฟล์นี้
 *   คุมสด: เว็บสั่งขาผ่านสาย USB · ถ้าเว็บเงียบเกิน 5 วินาที บอร์ดจะปิดขาออกทั้งหมดเอง
 *   รันเอง: กราฟที่กด "ส่งลงบอร์ด" เก็บใน EEPROM และทำงานเองทุกครั้งที่เปิดไฟ
 */
#include <EEPROM.h>
#if !defined(ARDUINO_ARCH_ESP32)
#include <Servo.h>
#endif

#define SN_SLOTS 20
#define SN_TIMEOUT 5000UL
#define SN_MEM ${SLOTS}       // ช่องจำค่าแม้ปิดไฟ
#define SN_AT (2 + SN_MEM * 4)  // ที่อยู่ของกราฟ: 'G', รุ่น, ขนาด 2 ไบต์, ค่าตรวจ 2 ไบต์, ชุดคำสั่ง
#define SN_IMG (SN_AT + 6)
#if defined(ARDUINO_ARCH_ESP32)
  #define SN_ROOM ${ROOM.esp32}
#else
  #define SN_ROOM (E2END + 1 - SN_IMG)
#endif

struct Slot {
  char kind;           // 'D' / 'A' / 0 = ว่าง
  uint8_t num;         // เลขขาตามชื่อ
  int16_t pin;         // เลขขาจริงของบอร์ด
  char mode;           // u i a o p s t r g
  int16_t last;        // ค่าที่ส่งครั้งล่าสุด (แอนะล็อกเก็บ x10)
  unsigned long at;
  int8_t ch;           // ช่อง PWM (ESP32) หรือช่องเซอร์โว
};
Slot slots[SN_SLOTS];
char line[48];
uint8_t len = 0;
bool skipLine = false;
bool active = false;
unsigned long heard = 0;
bool vmOn = false;        // กำลังรันกราฟที่เก็บไว้ในบอร์ด
void vmStop();
void vmStart();
void vmPost(uint8_t kind, uint8_t key, uint8_t n, const float *v);

#if defined(ARDUINO_ARCH_ESP32)
  #if defined(CONFIG_IDF_TARGET_ESP32)
    #define SN_BOARD "esp32"
    #define SN_CH 8
  #else
    #define SN_BOARD "other"
    #define SN_CH 3
  #endif
#else
  #if defined(__AVR_ATmega328P__) || defined(__AVR_ATmega328PB__) || defined(__AVR_ATmega168__)
    #define SN_BOARD "uno"
  #else
    #define SN_BOARD "other"
  #endif
  #define SN_CH 6
  Servo servos[SN_CH];
#endif
bool chUsed[SN_CH];

int realPin(char kind, int num) {
  if (kind == 'D') return num;
#if defined(CONFIG_IDF_TARGET_ESP32)
  static const uint8_t map32[8] = {36, 37, 38, 39, 32, 33, 34, 35};
  return num < 8 ? map32[num] : -1;
#else
  return A0 + num;
#endif
}

bool validPin(char kind, int num, int pin, char mode) {
  if (pin < 0) return false;
#if defined(ARDUINO_ARCH_ESP32)
  if (!digitalPinIsValid(pin)) return false;
  #if defined(CONFIG_IDF_TARGET_ESP32)
  if (pin == 1 || pin == 3 || (pin >= 6 && pin <= 11)) return false;
  if (mode == 'u' && pin >= 34) return false;
  #endif
  if (mode == 'a') return digitalPinToAnalogChannel(pin) >= 0;
  if (mode == 'o' || mode == 'p' || mode == 's' || mode == 't' || mode == 'g') return digitalPinCanOutput(pin);
  return true;
#else
  if (kind == 'D' && pin < 2) return false;
  if (kind == 'A' && num >= NUM_ANALOG_INPUTS) return false;
  if (mode == 'a') return kind == 'A';
  #if defined(__AVR_ATmega328P__) || defined(__AVR_ATmega328PB__) || defined(__AVR_ATmega168__)
  if (kind == 'A' && num > 5) return false;
  if (kind == 'D' && num > 13) return false;
  #else
  if (pin >= NUM_DIGITAL_PINS) return false;
  #endif
  if (mode == 'p') return digitalPinHasPWM(pin);
  return true;
#endif
}

#if defined(ARDUINO_ARCH_ESP32)
bool pwmOn(Slot &s, uint32_t freq, uint8_t bits) {
  int c = -1;
  for (int i = 0; i < SN_CH; i++) if (!chUsed[i]) { c = i; break; }
  if (c < 0) return false;
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
  if (!ledcAttachChannel(s.pin, freq, bits, c * 2)) return false;
  #else
  ledcSetup(c * 2, freq, bits);
  ledcAttachPin(s.pin, c * 2);
  #endif
  chUsed[c] = true;
  s.ch = c;
  return true;
}
void pwmDuty(Slot &s, uint32_t d) {
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(s.pin, d);
  #else
  ledcWrite(s.ch * 2, d);
  #endif
}
void pwmTone(Slot &s, uint32_t f) {
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWriteTone(s.pin, f);
  #else
  ledcWriteTone(s.ch * 2, f);
  #endif
}
void pwmOff(Slot &s) {
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcDetach(s.pin);
  #else
  ledcDetachPin(s.pin);
  #endif
  if (s.ch >= 0) chUsed[s.ch] = false;
}
#endif

void freeSlot(Slot &s) {
  if (!s.kind) return;
  bool out = s.mode == 'o' || s.mode == 'p' || s.mode == 's' || s.mode == 't' || s.mode == 'g';
#if defined(ARDUINO_ARCH_ESP32)
  if (s.mode == 'p' || s.mode == 's' || s.mode == 't') pwmOff(s);
#else
  if (s.mode == 't') noTone(s.pin);
  if (s.mode == 's' && s.ch >= 0) { servos[s.ch].detach(); chUsed[s.ch] = false; }
#endif
  if (out) {
    pinMode(s.pin, OUTPUT);
    digitalWrite(s.pin, LOW);
  }
  s.kind = 0;
}

void freeAll() {
  for (uint8_t i = 0; i < SN_SLOTS; i++) freeSlot(slots[i]);
  active = false;
}

Slot *findSlot(char kind, int num) {
  for (uint8_t i = 0; i < SN_SLOTS; i++) if (slots[i].kind == kind && slots[i].num == num) return &slots[i];
  return 0;
}

void refuse(char kind, int num, char mode) {
  Serial.print(F("e:")); Serial.print(kind); Serial.print(num); Serial.print('='); Serial.println(mode);
}

void setMode(char kind, int num, char mode) {
  Slot *s = findSlot(kind, num);
  if (s) freeSlot(*s);
  int pin = realPin(kind, num);
  if (!strchr("uiaopstrg", mode) || !validPin(kind, num, pin, mode)) { refuse(kind, num, mode); return; }
  s = 0;
  for (uint8_t i = 0; !s && i < SN_SLOTS; i++) if (!slots[i].kind) s = &slots[i];
  if (!s) { refuse(kind, num, mode); return; }
  s->num = num; s->pin = pin; s->mode = mode; s->last = -1; s->at = 0; s->ch = -1;
  bool ok = true;
  if (mode == 'u') pinMode(pin, INPUT_PULLUP);
  else if (mode == 'i' || mode == 'r') pinMode(pin, INPUT);
  else if (mode == 'o' || mode == 'g') { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
#if defined(ARDUINO_ARCH_ESP32)
  else if (mode == 'p') { ok = pwmOn(*s, 5000, 10); if (ok) pwmDuty(*s, 0); }
  else if (mode == 's') { ok = pwmOn(*s, 50, 14); if (ok) pwmDuty(*s, 0); }
  else if (mode == 't') { ok = pwmOn(*s, 1000, 10); if (ok) pwmDuty(*s, 0); }
#else
  else if (mode == 'p') { pinMode(pin, OUTPUT); analogWrite(pin, 0); }
  else if (mode == 't') { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
  else if (mode == 's') {
    ok = false;
    for (int8_t i = 0; i < SN_CH; i++) if (!chUsed[i]) { chUsed[i] = true; s->ch = i; ok = true; break; }
  }
#endif
  if (!ok) { refuse(kind, num, mode); return; }
  s->kind = kind;
  if (!vmOn) active = true;
}

void writePin(char kind, int num, float v) {
  Slot *s = findSlot(kind, num);
  if (s) writeSlot(s, v);
}

void writeSlot(Slot *s, float v) {
  if (isnan(v)) v = 0;
  if (s->mode == 'o') digitalWrite(s->pin, v != 0 ? HIGH : LOW);
#if defined(ARDUINO_ARCH_ESP32)
  else if (s->mode == 'p') pwmDuty(*s, (uint32_t)(constrain(v, 0, 100) * 10.23f));
  else if (s->mode == 's') pwmDuty(*s, (uint32_t)((544.0f + constrain(v, 0, 180) * 1856.0f / 180.0f) * 16384.0f / 20000.0f));
  else if (s->mode == 't') pwmTone(*s, v < 31 ? 0 : (uint32_t)(min(v, 20000.0f) + 0.5f));
#else
  else if (s->mode == 'p') analogWrite(s->pin, (int)(constrain(v, 0, 100) * 2.55f + 0.5f));
  else if (s->mode == 's') {
    if (!servos[s->ch].attached()) servos[s->ch].attach(s->pin);
    servos[s->ch].writeMicroseconds(544 + (int)(constrain(v, 0, 180) * 1856.0f / 180.0f));
  }
  else if (s->mode == 't') { if (v < 31) noTone(s->pin); else tone(s->pin, (unsigned int)(min(v, 20000.0f) + 0.5f)); }
#endif
}

// วัดความยาวพัลส์ (ไมโครวินาที) · q:D7=D8,1,30 = ยิงขา D8 แล้ววัดที่ D7
void pulse(char kind, int num, char *arg) {
  Slot *s = findSlot(kind, num);
  char *a = strchr(arg, ',');
  if (!s || s->mode != 'r' || !a) return;
  bool level = a[1] == '1';
  char *b = strchr(a + 1, ',');
  unsigned long ms = b ? constrain(atol(b + 1), 1L, 200L) : 30;
  Slot *t = arg[0] == '-' ? 0 : findSlot(arg[0], atoi(arg + 1));
  unsigned long us = measure(s, t, level, ms);
  Serial.print(F("p:")); Serial.print(kind); Serial.print(num); Serial.print('='); Serial.println(us);
}

unsigned long measure(Slot *s, Slot *t, bool level, unsigned long ms) {
  if (t && t->mode == 'g') {
    digitalWrite(t->pin, LOW);
    delayMicroseconds(2);
    digitalWrite(t->pin, HIGH);
    delayMicroseconds(10);
    digitalWrite(t->pin, LOW);
  }
  return pulseIn(s->pin, level ? HIGH : LOW, ms * 1000UL);
}

// ช่องจำค่า: 2 ไบต์แรกบอกว่าเคยตั้งแล้ว · ช่องว่างเก็บเป็น NAN
float memGet(int i) {
  float v;
  EEPROM.get(2 + i * 4, v);
  return v;
}
void memPut(int i, float v) {
  if (i < 0 || i >= SN_MEM) return;
  EEPROM.put(2 + i * 4, v);
}
void memSave() {
#if defined(ARDUINO_ARCH_ESP32)
  EEPROM.commit();
#endif
}
void memInit() {
#if defined(ARDUINO_ARCH_ESP32)
  EEPROM.begin(SN_IMG + SN_ROOM);
#endif
  if (EEPROM.read(0) == 'S' && EEPROM.read(1) == 'M') return;
  for (int i = 0; i < SN_MEM; i++) memPut(i, NAN);
  EEPROM.write(SN_AT, 0);
  EEPROM.write(0, 'S');
  EEPROM.write(1, 'M');
  memSave();
}
void memList() {
  for (int i = 0; i < SN_MEM; i++) {
    float v = memGet(i);
    if (isnan(v)) continue;
    Serial.print(F("n:")); Serial.print(i); Serial.print('='); Serial.println(v, 4);
  }
}

/* ================= ตัวรันกราฟในบอร์ด =================
 * คำสั่งและความหมายต้องตรงกับ js/boardvm.js เสมอ */
#define VM_SLOTS 100
#define VM_TM 24
#define VM_NAMED 4
#define VM_LATE 10
#define VM_QUEUE 24
#define VM_STACK 16
#define VM_CALLS 12
#define VM_FRAME 10

struct Late { unsigned long at; uint16_t a; };
struct Named { uint8_t f; float sec; unsigned long at; uint16_t round; };   // f: 1 = เดิน, 2 = พัก, 4 = วนซ้ำ · พักอยู่: at = เวลาที่เหลือ
float vS[VM_SLOTS];
unsigned long vT[VM_TM];              // 0 = ยังไม่เริ่ม
Named vN[VM_NAMED];
Late vL[VM_LATE];
float vQ[VM_QUEUE];                   // คิวอีเวนต์: [หัว, ค่า…] หัว = ชนิด*65536 + กุญแจ*256 + จำนวนค่า
float V[VM_STACK];
uint8_t vLn = 0, vQn = 0, vSp = 0, vErr = 0;
bool vDone = false;
unsigned long v0 = 0, vLast = 0;
float vDt = 0;

inline uint8_t vb(uint16_t a) { return EEPROM.read(SN_IMG + a); }
uint16_t vw(uint16_t a) { return vb(a) | ((uint16_t)vb(a + 1) << 8); }
unsigned long vms() { return millis() - v0; }
float rnd(float x) { return floor(x + 0.5f); }
bool same(float a, float b) { return fabs(a - b) <= 2.4e-7f * max(1.0f, max(fabs(a), fabs(b))); }
void vmError(uint8_t e) { if (vErr == e) return; vErr = e; Serial.print(F("ge:")); Serial.println(e); }

void vmPost(uint8_t kind, uint8_t key, uint8_t n, const float *v) {
  if (vQn + 1 + n > VM_QUEUE) { vmError(3); return; }
  vQ[vQn++] = kind * 65536.0f + key * 256.0f + n;
  while (n--) vQ[vQn++] = *v++;
}

void printNum(float v) {
  if (isnan(v)) { Serial.print('-'); return; }
  float a = fabs(v);
  Serial.print(v, a < 1e9f && v == floor(v) ? 0 : a >= 1000 ? 1 : a >= 10 ? 2 : 3);
}

float vmBin(uint8_t op, float a, float b) {
  if (isnan(a) || isnan(b)) return NAN;
  float r = 0;
  switch (op) {
    case 10: r = a + b; break;
    case 11: r = a - b; break;
    case 12: r = a * b; break;
    case 13: r = b != 0 ? a / b : 0; break;
    case 14: r = pow(a, b); break;
    case 15: r = a < b ? a : b; break;
    case 16: r = a > b ? a : b; break;
    case 17: r = b != 0 ? fmod(a, b) : 0; break;
    case 18: return same(a, b);
    case 19: return !same(a, b);
    case 20: return a > b;
    case 21: return a < b;
    case 22: return a >= b;
    case 23: return a <= b;
    case 24: return a != 0 && b != 0;
    case 25: return a != 0 || b != 0;
    case 26: return (a != 0) != (b != 0);
  }
  return isfinite(r) ? r : 0;
}

float vmUna(uint8_t op, float x) {
  if (isnan(x)) return NAN;
  float r = 0;
  switch (op) {
    case 30: r = -x; break;
    case 31: r = fabs(x); break;
    case 32: r = x > 0 ? sqrt(x) : 0; break;
    case 33: r = sin(x); break;
    case 34: r = cos(x); break;
    case 35: r = tan(x); break;
    case 36: r = asin(x); break;
    case 37: r = acos(x); break;
    case 38: r = atan(x); break;
    case 39: r = exp(x); break;
    case 40: r = log(x); break;
    case 41: r = rnd(x); break;
    case 42: r = floor(x); break;
    case 43: r = ceil(x); break;
    case 44: r = x > 0 ? 1 : x < 0 ? -1 : 0; break;
    case 45: r = x == 0; break;
    case 46: r = x != 0; break;
    case 47: r = x > 0.5f; break;
    case 48: r = x < 0 ? 0 : x > 1 ? 1 : x; break;
  }
  return isfinite(r) ? r : 0;
}

float vmPin(uint8_t i) {
  if (i >= SN_SLOTS || !slots[i].kind || slots[i].last < 0) return 0;
  return slots[i].mode == 'a' ? slots[i].last / 10.0f : slots[i].last;
}

void vmTimer(uint8_t i, uint8_t m) {
  Named &t = vN[i];
  if (!(t.f & 1)) return;
  if (m == 3) m = t.f & 2 ? 2 : 1;
  if (m == 0) t.f = 0;
  else if (m == 1 && !(t.f & 2)) { t.f |= 2; t.at -= vms(); }
  else if (m == 2 && (t.f & 2)) { t.f &= ~2; t.at += vms(); }
}

float vmTimerGet(uint8_t i, uint8_t k) {
  Named &t = vN[i];
  if (!(t.f & 1)) return k == 1 ? -1 : 0;
  if (k == 0) return t.f & 2 ? 0 : 1;
  if (k == 1) return 0;
  if (k == 2) return t.round;
  long left = t.f & 2 ? (long)t.at : (long)(t.at - vms());
  return left > 0 ? left / 1000.0f : 0;
}

unsigned long secMs(float s, float low) { return (unsigned long)((isnan(s) || s < low ? low : s > 2000000.0f ? 2000000.0f : s) * 1000.0f + 0.5f); }

#define POP() V[--vSp]
#define PUSH(x) do { if (vSp >= VM_STACK) { vmError(2); return; } V[vSp++] = (x); } while (0)

// รันคำสั่งจาก pc จนจบ · ค่าที่มากับอีเวนต์อยู่บน V แล้ว
void vmRun(uint16_t pc) {
  uint16_t R[VM_CALLS];
  uint8_t rp = 0;
  for (uint16_t steps = 0; ; steps++) {
    if (steps > 20000) { vmError(1); return; }
    uint8_t op = vb(pc++), b = 0;
    float x, y;
    if (op >= 10 && op <= 26) { y = POP(); x = POP(); V[vSp++] = vmBin(op, x, y); continue; }
    if (op >= 30 && op <= 48) { V[vSp - 1] = vmUna(op, V[vSp - 1]); continue; }
    switch (op) {
      case 0: if (!rp) return; pc = R[--rp]; break;
      case 1: PUSH((int8_t)vb(pc)); pc++; break;
      case 2: PUSH((int16_t)vw(pc)); pc += 2; break;
      case 3: { float f; EEPROM.get(SN_IMG + pc, f); PUSH(f); pc += 4; break; }
      case 4: PUSH(vS[vb(pc)]); pc++; break;
      case 5: vS[vb(pc++)] = POP(); break;
      case 6: vSp--; break;
      case 27: y = POP(); if (isnan(V[vSp - 1])) V[vSp - 1] = y; break;
      case 49: V[vSp - 1] = isnan(V[vSp - 1]) ? 0 : 1; break;
      case 50: { y = POP(); x = POP(); float c = POP(); PUSH(isnan(c) || isnan(x) || isnan(y) ? NAN : c != 0 ? x : y); break; }
      case 51: PUSH(vms()); break;
      case 52: PUSH(vms() / 1000.0f); break;
      case 53: PUSH(vmPin(vb(pc))); pc++; break;
      case 54: {
        y = POP(); x = POP();
        float lo = ceil(min(x, y)), hi = floor(max(x, y));
        PUSH(lo + (hi > lo ? random((long)(hi - lo) + 1) : 0)); break;
      }
      case 55: y = POP(); x = POP(); PUSH(x + random(1000001L) / 1000000.0f * (y - x)); break;
      case 56: PUSH(memGet(vb(pc))); pc++; break;
      case 57: PUSH(vmTimerGet(vb(pc), vb(pc + 1))); pc += 2; break;
      case 58: PUSH(vDone ? 1 : 0); break;
      case 60: pc = vw(pc); break;
      case 61: x = POP(); pc = x == 0 || isnan(x) ? vw(pc) : pc + 2; break;
      case 62: if (rp >= VM_CALLS) { vmError(2); return; } R[rp++] = pc + 2; pc = vw(pc); break;
      case 64: case 65: {
        uint8_t s = vb(pc), f = vb(pc + 1); pc += 2;
        x = POP();
        if (op == 65) x = (isnan(x) ? 0 : x) + vS[s];
        if (isnan(x)) break;
        if (f & 1) x = rnd(x); else if (f & 2) x = x != 0;
        if (vS[s] != x) {
          if (f & 4) { float two[2] = { vS[s], x }; vmPost(2, s, 2, two); }
          vS[s] = x;
        }
        break;
      }
      case 66: b = vb(pc++); x = POP(); if (b < SN_SLOTS && slots[b].kind) writeSlot(&slots[b], x); break;
      case 67: b = vb(pc++); x = POP(); if (!isnan(x)) { memPut(b, x); memSave(); } break;
      case 68: {
        uint8_t n = vb(pc), len = vb(pc + 1); pc += 2;
        vSp -= n;
        for (; len--; pc++) { b = vb(pc); if (b == 1 || b == 2) printNum(V[vSp + b - 1]); else Serial.write(b); }
        Serial.println(); break;
      }
      case 69: {
        b = vb(pc); uint8_t f = vb(pc + 1); pc += 2;
        vSp -= f & 15;
        if (f & 128) vmPost(3, b, f & 15, V + vSp);
        break;
      }
      case 70: case 71: {
        uint16_t a = vw(pc); pc += 2;
        unsigned long at = vms() + secMs(POP(), 0);
        if (op == 71) { uint8_t k = 0; for (uint8_t i = 0; i < vLn; i++) if (vL[i].a != a) vL[k++] = vL[i]; vLn = k; }
        if (vLn >= VM_LATE) { vmError(3); break; }
        vL[vLn].at = at; vL[vLn++].a = a; break;
      }
      case 72: {
        unsigned long s = secMs(POP(), 0), t = vms(); b = vb(pc);
        if (vT[b] && t + 1 - vT[b] < s) pc = vw(pc + 1); else { vT[b] = t + 1; pc += 3; }
        break;
      }
      case 73: {
        x = POP(); if (isnan(x) || x == 0) x = 1;
        unsigned long s = secMs(x, 0.02f), t = vms(); b = vb(pc);
        if (!vT[b]) vT[b] = t + s;
        if ((long)(t - vT[b]) < 0) { pc = vw(pc + 2); break; }
        vT[b] += s; if ((long)(t - vT[b]) > 0) vT[b] = t;
        b = vb(pc + 1); if (b != 255) vS[b] += 1;
        pc += 4; break;
      }
      case 74: {
        float h = POP(), th = POP(); x = POP(); b = vb(pc);
        float s = x > th + h ? 1 : x < th - h ? -1 : vS[b];
        if (s == 0 || s == vS[b]) pc = vw(pc + 1);
        else { vS[b] = s; pc = s < 0 ? vw(pc + 3) : pc + 5; }
        break;
      }
      case 75: {
        y = rnd(POP()); x = rnd(POP());
        if (y > x + 499) y = x + 499;
        if (!(x <= y)) pc = vw(pc + 2); else { vS[vb(pc)] = x; vS[vb(pc + 1)] = y; pc += 4; }
        break;
      }
      case 76: b = vb(pc); if (vS[b] < vS[vb(pc + 1)]) { vS[b] += 1; pc = vw(pc + 2); } else pc += 4; break;
      case 77: case 78: y = POP(); x = V[vSp - 1]; if (op == 77 ? same(x, y) : x < y) { vSp--; pc = vw(pc); } else pc += 2; break;
      case 79: {
        y = POP(); x = POP(); Named &t = vN[vb(pc++)];
        if (x > 0) { t.f = y != 0 ? 5 : 1; t.sec = x; t.at = vms() + secMs(x, 0); t.round = 1; }
        break;
      }
      case 80: vmTimer(vb(pc), vb(pc + 1)); pc += 2; break;
      case 81: {
        uint8_t e = vb(pc), g = vb(pc + 1);
        PUSH(e < SN_SLOTS && slots[e].kind ? measure(&slots[e], g < SN_SLOTS ? &slots[g] : 0, vb(pc + 2), vb(pc + 3)) : 0);
        pc += 4; break;
      }
      case 82: b = vb(pc++); x = POP(); vS[b] = fmod(vS[b] + vDt * (isnan(x) ? 0 : x), 1.0f); break;
      case 83: {
        float sp = POP(), h = vDt > 0.5f ? 0.5f : vDt; x = POP(); b = vb(pc); uint8_t lin = vb(pc + 1); pc += 2;
        if (isnan(x)) break;
        if (isnan(sp) || sp < 0) sp = 0;
        float &s = vS[b];
        if (isnan(s)) s = x;
        if (lin) { float st = sp * h, d = x - s; s = fabs(d) <= st ? x : s + (d > 0 ? st : -st); }
        else s += (x - s) * (1 - exp(-sp * h));
        break;
      }
      default: vmError(5); return;
    }
  }
}

void vmGo(uint16_t pc) { vSp = 0; vmRun(pc); }

void vmEvent(uint8_t kind, uint8_t key, uint8_t n, const float *v) {
  uint16_t a = 11 + vb(3) * 2;
  for (uint8_t k = vb(4); k--; a += 4) {
    if (vb(a) != kind || (vb(a + 1) != key && !(kind == 2 && vb(a + 1) == 255))) continue;
    for (uint8_t i = 0; i < n; i++) V[i] = v[i];
    vSp = n; vmRun(vw(a + 2));
    if (!vmOn) return;
  }
}

void vmFrame() {
  unsigned long t = vms();
  vDt = (t - vLast) / 1000.0f; vLast = t;
  vmGo(vw(7)); vmGo(vw(9));
  uint8_t n = vLn;
  for (uint8_t i = 0; n-- && i < vLn; ) {
    if ((long)(t - vL[i].at) < 0) { i++; continue; }
    uint16_t a = vL[i].a;
    vLn--; for (uint8_t k = i; k < vLn; k++) vL[k] = vL[k + 1];
    vmGo(a);
  }
  for (uint8_t i = 0; i < vb(2); i++) {
    Named &T = vN[i];
    if ((T.f & 3) != 1 || (long)(t - T.at) < 0) continue;
    float v[3] = { 0, (float)T.round, T.sec };
    vDone = !(T.f & 4);
    if (vDone) T.f = 0;
    else { T.round++; unsigned long s = secMs(T.sec, 0); T.at += s; if ((long)(t - T.at) > 1000) T.at = t + s; }
    vmEvent(4, i, 3, v);
  }
  for (uint8_t g = 0; vQn && g < 60; g++) {
    unsigned long h = (unsigned long)vQ[0]; uint8_t c = h & 255; float v[8];
    for (uint8_t i = 0; i < c; i++) v[i] = vQ[i + 1];
    vQn -= c + 1; memmove(vQ, vQ + c + 1, vQn * sizeof(float));
    vmEvent(h >> 16, (h >> 8) & 255, c, v);
  }
}

uint16_t imgLen() { return EEPROM.read(SN_AT) == 'G' && EEPROM.read(SN_AT + 1) == ${VMVER} ? EEPROM.read(SN_AT + 2) | ((uint16_t)EEPROM.read(SN_AT + 3) << 8) : 0; }
uint16_t imgCrc() { return EEPROM.read(SN_AT + 4) | ((uint16_t)EEPROM.read(SN_AT + 5) << 8); }
uint16_t crcOf(uint16_t len) {
  uint16_t c = 0xFFFF;
  for (uint16_t i = 0; i < len; i++) {
    c ^= (uint16_t)vb(i) << 8;
    for (uint8_t k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
  }
  return c ? c : 1;
}

void vmStop() { if (vmOn) { vmOn = false; freeAll(); } }

void vmStart() {
  vmStop(); freeAll();
  uint16_t len = imgLen();
  vErr = 0;
  if (len < 11 || len > SN_ROOM || crcOf(len) != imgCrc() || vb(0) > VM_SLOTS || vb(1) > VM_TM || vb(2) > VM_NAMED || vb(3) > SN_SLOTS) return;
  memset(vS, 0, sizeof(vS)); memset(vT, 0, sizeof(vT)); memset(vN, 0, sizeof(vN));
  vLn = vQn = vSp = 0; vDt = 0; vmOn = true;
  for (uint8_t i = 0; i < vb(3); i++) {
    uint8_t p = vb(11 + i * 2);
    setMode(p & 64 ? 'A' : 'D', p & 63, vb(12 + i * 2));
    if (!slots[i].kind) { vmError(4); vmStop(); return; }
  }
  v0 = millis(); vLast = 0;
  readPins();
  vmGo(vw(5)); vmGo(vw(7));
  vmEvent(0, 0, 0, 0);
}

void graphInfo() {
  Serial.print(F("g:")); Serial.print(imgLen()); Serial.print(','); Serial.print(imgCrc()); Serial.print(','); Serial.print(vmOn ? 1 : 0); Serial.print(','); Serial.println(vErr);
}

// รับกราฟจากเว็บ · Gw:ขนาด,ค่าตรวจ  Gd:ตำแหน่ง=เลขฐานสิบหก  Ge = จบ  Gr = รัน  Gs = หยุด  Gx = ลบ  G? = ถาม
uint16_t wLen = 0, wCrc = 0, wAt = 0;
uint8_t hex(char c) { return c <= '9' ? c - '0' : (c | 32) - 'a' + 10; }
void graphCmd(char *c) {
  char k = c[1];
  if (k == 'w') {
    vmStop(); freeAll();
    char *q = strchr(c, ',');
    wLen = atol(c + 3); wCrc = q ? atol(q + 1) : 0; wAt = 0;
    if (wLen > SN_ROOM) { wLen = 0; Serial.println(F("gk:x")); return; }
    EEPROM.write(SN_AT, 0);
    Serial.println(F("gk:0"));
  } else if (k == 'd') {
    char *q = strchr(c, '=');
    if (q && (uint16_t)atol(c + 3) == wAt) for (q++; q[0] && q[1] && wAt < wLen; q += 2) {
      uint8_t v = hex(q[0]) << 4 | hex(q[1]);
      if (vb(wAt) != v) EEPROM.write(SN_IMG + wAt, v);
      wAt++;
    }
    Serial.print(F("gk:")); Serial.println(wAt);
  } else {
    if (k == 'e' && wLen && wAt == wLen && crcOf(wLen) == wCrc) {
      EEPROM.write(SN_AT + 1, ${VMVER}); EEPROM.write(SN_AT + 2, wLen & 255); EEPROM.write(SN_AT + 3, wLen >> 8);
      EEPROM.write(SN_AT + 4, wCrc & 255); EEPROM.write(SN_AT + 5, wCrc >> 8); EEPROM.write(SN_AT, 'G');
      memSave();
    }
    if (k == 'r') vmStart();
    if (k == 's') vmStop();
    if (k == 'x') { vmStop(); EEPROM.write(SN_AT, 0); memSave(); }
    graphInfo();
  }
}

void hello() {
  Serial.print(F("hello:soundnode,${VER},")); Serial.println(F(SN_BOARD));
}

void command(char *c) {
  heard = millis();
  if (c[0] == '?') { hello(); return; }
  if (c[0] == 'G') { graphCmd(c); return; }
  if (c[0] == 'x' || (c[0] == 'm' && vmOn)) vmStop();      // เว็บเริ่มคุมสด → พักกราฟในบอร์ด
  if (vmOn && (c[0] == 'f' || c[0] == 'w' || c[0] == 'q')) return;
  if (c[0] == 'x') { freeAll(); return; }
  if (c[0] == 'N') { memList(); return; }
  if (c[0] == 'n' && c[1] == ':') {
    char *v = strchr(c, '=');
    if (v) { memPut(atoi(c + 2), v[1] == 'x' ? NAN : (float)atof(v + 1)); memSave(); }
    return;
  }
  if (c[0] == 'k' || c[1] != ':') return;
  char kind = c[2];
  if (kind != 'D' && kind != 'A') return;
  int num = atoi(c + 3);
  char *eq = strchr(c, '=');
  if (c[0] == 'f') { Slot *s = findSlot(kind, num); if (s) freeSlot(*s); return; }
  if (!eq) return;
  if (c[0] == 'm') setMode(kind, num, eq[1]);
  else if (c[0] == 'w') writePin(kind, num, atof(eq + 1));
  else if (c[0] == 'q') { pulse(kind, num, eq + 1); heard = millis(); }
}

void setup() {
  Serial.begin(${BAUD});
#if defined(ARDUINO_ARCH_ESP32)
  analogReadResolution(12);
#endif
  memInit();
#if defined(ARDUINO_ARCH_ESP32)
  randomSeed(esp_random());
#else
  randomSeed(analogRead(A0) * 33UL ^ micros());
#endif
  hello();
  vmStart();
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      line[len] = 0;
      if (len && !skipLine) command(line);
      len = 0; skipLine = false;
    } else if (len < sizeof(line) - 1) line[len++] = c;
    else skipLine = true;
  }
  unsigned long now = millis();
  if (active && now - heard > SN_TIMEOUT) { freeAll(); Serial.println(F("idle:1")); }
  readPins();
  if (vmOn && vms() - vLast >= VM_FRAME) vmFrame();
}

// ขาเข้าเปลี่ยน: คุมสด → บอกเว็บ · รันเอง → เป็นอีเวนต์ของกราฟ
void pinChanged(uint8_t i, bool first) {
  Slot &s = slots[i];
  bool an = s.mode == 'a';
  if (vmOn) {
    float v = vmPin(i);
    if (!first || an || v != 0) vmPost(1, i, 1, &v);
    return;
  }
  Serial.print(s.kind); Serial.print(s.num); Serial.print(':');
  if (an) Serial.println(s.last / 10.0, 1); else Serial.println(s.last);
}

void readPins() {
  unsigned long now = millis();
  for (uint8_t i = 0; i < SN_SLOTS; i++) {
    Slot &s = slots[i];
    if (!s.kind) continue;
    bool first = s.last < 0;
    if (s.mode == 'u' || s.mode == 'i') {
      int v = digitalRead(s.pin) == HIGH ? 1 : 0;
      if (s.mode == 'u') v = !v;
      if (v != s.last && (s.last < 0 || now - s.at > 20)) {
        s.last = v; s.at = now;
        pinChanged(i, first);
      }
    } else if (s.mode == 'a' && (s.last < 0 || now - s.at > 33)) {
      long sum = 0;
      for (uint8_t k = 0; k < 4; k++) sum += analogRead(s.pin);
#if defined(ARDUINO_ARCH_ESP32)
      int v = (int)(sum * 1000L / (4095L * 4));
#else
      int v = (int)(sum * 1000L / (1023L * 4));
#endif
      s.at = now;
      if (s.last < 0 || abs(v - s.last) >= 4 || (v != s.last && (v == 0 || v == 1000))) {
        s.last = v;
        pinChanged(i, first);
      }
    }
  }
}
`;
})();
