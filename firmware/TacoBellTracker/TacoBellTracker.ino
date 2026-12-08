#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include "secrets.h"
#include "root_ca.h"

// OpenAI Codex assisted with the tracker firmware and destination selector.
// Set TRACKER_SELECTOR to 1 in secrets.h when uploading to the spare ESP32-S3.
#ifndef TRACKER_SELECTOR
#define TRACKER_SELECTOR 1
#endif
constexpr bool SELECTOR_BOARD = TRACKER_SELECTOR == 1;
constexpr uint8_t BUTTON_PIN = 4;
TaskHandle_t relayTask = nullptr;

// Clockwise, viewed in the same orientation as the website preview:
// ahead, ahead-right, right, back-right, back, back-left, left, ahead-left.
// Change these GPIO numbers to match your wiring. They are not header positions.
// Tracker wiring for ESP32-S3. The center LED on GPIO12 uses a GPIO
// separate from the S3's native USB data pins (GPIO19 and GPIO20).
const uint8_t DIRECTION_PINS[8] = {4, 5, 6, 7, 8, 9, 10, 11};
const uint8_t ARRIVAL_PIN = 12;
const uint32_t EXPIRY_MS = 6000;
portMUX_TYPE stateMux = portMUX_INITIALIZER_UNLOCKED;
bool active = false, arrived = false;
int led = 0;
uint32_t receivedAt = 0, remainingMs = 0;
String idToken, uid;
uint32_t signedInAt = 0;

void disableLights() {
  portENTER_CRITICAL(&stateMux);
  active = false;
  portEXIT_CRITICAL(&stateMux);
}

// The networking task may block, but loop() independently expires the LEDs.
int request(const String& url, const char* method, const String& payload, JsonDocument& result) {
  WiFiClientSecure client;
  client.setCACert(ROOT_CA); // Verify HTTPS; do not replace with setInsecure().
  client.setHandshakeTimeout(8);
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  if (!http.begin(client, url)) return -1;
  if (*method != 'G') {
    http.addHeader("Content-Type", "application/json");
  }
  int status = http.sendRequest(method, payload);
  if (status == 200 && deserializeJson(result, http.getString())) status = -2;
  http.end();
  return status;
}

bool signIn() {
  JsonDocument body, response;
  body["email"] = DEVICE_EMAIL;
  body["password"] = DEVICE_PASSWORD;
  body["returnSecureToken"] = true;
  String payload;
  serializeJson(body, payload);
  int status = request(String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FIREBASE_API_KEY, "POST", payload, response);
  if (status != 200 || !response["idToken"].is<String>() || !response["localId"].is<String>()) {
    Serial.printf("Firebase sign-in failed (%d). Check config/account/certificates.\n", status);
    return false;
  }
  idToken = response["idToken"].as<String>();
  uid = response["localId"].as<String>();
  signedInAt = millis();
  Serial.println("Firebase signed in.");
  return true;
}

void networkTask(void*) {
  uint32_t lastConnect = 0;
  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      disableLights();
      if (!lastConnect || millis()-lastConnect > 15000) {
        lastConnect = millis();
        Serial.println("Connecting to hotspot...");
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      }
      vTaskDelay(pdMS_TO_TICKS(1000));
      continue;
    }
    // Clock synchronization is required for HTTPS and rejecting stale instructions.
    if (time(nullptr) < 1700000000) {
      disableLights();
      Serial.println("Waiting for internet clock sync...");
      vTaskDelay(pdMS_TO_TICKS(3000));
      continue;
    }
    if (idToken.isEmpty() || millis()-signedInAt > 50UL*60UL*1000UL) {
      disableLights();
      if (!signIn()) { vTaskDelay(pdMS_TO_TICKS(10000)); continue; }
    }
    if (SELECTOR_BOARD) {
      if (!ulTaskNotifyTake(pdFALSE, pdMS_TO_TICKS(500))) continue;
      JsonDocument response;
      const String url = String(DATABASE_URL) + "/devices/" + uid + "/selection.json?auth=" + idToken;
      const int status = request(url, "PUT", R"({".sv":{"increment":1}})", response);
      if (status == 200) {
        Serial.println("Destination advanced.");
      } else {
        if (status == 401) idToken = "";
        // An unanswered write may have reached Firebase. Do not resend it.
        Serial.printf("Destination advance not confirmed (%d).\n", status);
      }
      continue;
    }
    JsonDocument command;
    const String url = String(DATABASE_URL) + "/devices/" + uid + "/command.json?auth=" + idToken;
    int status = request(url, "GET", "", command);
    if (status != 200) {
      disableLights();
      if (status == 401) idToken = "";
      Serial.printf("Relay read failed (%d); lights off.\n", status);
    } else {
      struct timeval tv;
      gettimeofday(&tv, nullptr);
      int64_t nowMs = int64_t(tv.tv_sec)*1000 + tv.tv_usec/1000;
      int64_t stamp = command["updatedAt"].as<int64_t>();
      int64_t age = nowMs - stamp;
      bool valid = command["active"].is<bool>() && command["arrived"].is<bool>() && command["led"].is<int>() && stamp>0;
      int selected = command["led"].as<int>();
      valid = valid && selected>=0 && selected<8 && age>=-1000 && age<EXPIRY_MS;
      portENTER_CRITICAL(&stateMux);
      active = valid && command["active"].as<bool>();
      arrived = command["arrived"].as<bool>();
      led = selected;
      receivedAt = millis();
      remainingMs = valid ? EXPIRY_MS - uint32_t(age<0?0:age) : 0;
      portEXIT_CRITICAL(&stateMux);
    }
    vTaskDelay(pdMS_TO_TICKS(1000));
  }
}

void setup() {
  Serial.begin(115200);
  if (SELECTOR_BOARD) {
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    Serial.println("Destination selector mode: button on GPIO4.");
  } else {
    for (uint8_t pin : DIRECTION_PINS) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
    pinMode(ARRIVAL_PIN, OUTPUT); digitalWrite(ARRIVAL_PIN, LOW);
  }
  WiFi.mode(WIFI_STA);
  configTime(0, 0, "time.google.com", "pool.ntp.org");
  if (xTaskCreate(networkTask, "relay", 16384, nullptr, 1, &relayTask) != pdPASS)
    Serial.println("Could not start network task.");
}

void readSelectorButton() {
  static int lastReading = HIGH;
  static int stableReading = HIGH;
  static uint32_t lastChange = 0;
  const int reading = digitalRead(BUTTON_PIN);
  if (reading != lastReading) {
    lastReading = reading;
    lastChange = millis();
  }
  if (reading == stableReading || millis() - lastChange < 35) return;
  stableReading = reading;
  if (reading == LOW && relayTask && WiFi.status() == WL_CONNECTED) xTaskNotifyGive(relayTask);
}

void loop() {
  if (SELECTOR_BOARD) {
    readSelectorButton();
    delay(5);
    return;
  }
  portENTER_CRITICAL(&stateMux);
  bool live = active && millis()-receivedAt < remainingMs;
  bool atDestination = arrived;
  int selected = led;
  portEXIT_CRITICAL(&stateMux);
  for (int i=0;i<8;i++) digitalWrite(DIRECTION_PINS[i], live && !atDestination && i==selected ? HIGH : LOW);
  digitalWrite(ARRIVAL_PIN, live && atDestination && ((millis()/500)%2==0) ? HIGH : LOW);
  delay(10);
}
