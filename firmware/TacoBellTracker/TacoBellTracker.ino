#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include "secrets.h"
#include "root_ca.h"

// Clockwise, viewed in the same orientation as the website preview:
// ahead, ahead-right, right, back-right, back, back-left, left, ahead-left.
// Change these GPIO numbers to match your wiring. They are not header positions.
// This wiring uses boot strapping pins and GPIO12 (native USB D-).
// Upload through the separate USB-to-UART connector.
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
int request(const String& url, const String* payload, JsonDocument& result) {
  WiFiClientSecure client;
  client.setCACert(ROOT_CA); // Verify HTTPS; do not replace with setInsecure().
  client.setHandshakeTimeout(8);
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  if (!http.begin(client, url)) return -1;
  int status;
  if (payload) {
    http.addHeader("Content-Type", "application/json");
    status = http.POST(*payload);
  } else status = http.GET();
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
  int status = request(String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FIREBASE_API_KEY, &payload, response);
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
    JsonDocument command;
    const String url = String(DATABASE_URL) + "/devices/" + uid + "/command.json?auth=" + idToken;
    int status = request(url, nullptr, command);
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
  for (uint8_t pin : DIRECTION_PINS) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
  pinMode(ARRIVAL_PIN, OUTPUT); digitalWrite(ARRIVAL_PIN, LOW);
  WiFi.mode(WIFI_STA);
  configTime(0, 0, "time.google.com", "pool.ntp.org");
  if (xTaskCreate(networkTask, "relay", 16384, nullptr, 1, nullptr) != pdPASS)
    Serial.println("Could not start network task; lights remain off.");
}

void loop() {
  portENTER_CRITICAL(&stateMux);
  bool live = active && millis()-receivedAt < remainingMs;
  bool atDestination = arrived;
  int selected = led;
  portEXIT_CRITICAL(&stateMux);
  for (int i=0;i<8;i++) digitalWrite(DIRECTION_PINS[i], live && !atDestination && i==selected ? HIGH : LOW);
  digitalWrite(ARRIVAL_PIN, live && atDestination && ((millis()/500)%2==0) ? HIGH : LOW);
  delay(10);
}
