#pragma once
// Set to 1 to upload to the spare destination selector. Use 0 for the LED ring.
#define TRACKER_SELECTOR 0
// Copy to secrets.h and fill in locally. Never commit that file.
const char* WIFI_SSID = "YOUR_IPHONE_HOTSPOT_NAME";
const char* WIFI_PASSWORD = "YOUR_HOTSPOT_PASSWORD";
const char* FIREBASE_API_KEY = "YOUR_FIREBASE_WEB_API_KEY";
const char* DATABASE_URL = "https://YOUR_DATABASE.firebasedatabase.app"; // No trailing slash
// A dedicated Firebase Authentication email/password user, NOT your Google login.
const char* DEVICE_EMAIL = "YOUR_DEVICE_ACCOUNT_EMAIL";
const char* DEVICE_PASSWORD = "YOUR_DEVICE_ACCOUNT_PASSWORD";
