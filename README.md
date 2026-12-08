TACO BELL TRACKER

EE 250 End-to-End IoT Final Project

Team: Shree Khangaonkar and Reina Mitra

Demo site: https://taco-bell-tracker.web.app/

PROJECT OVERVIEW

An iPhone web app uses location and compass readings to rank the three closest Taco Bell locations in the bundled Los Angeles directory. The app converts the selected restaurant's bearing into one of eight LED directions. A green center LED flashes when the app detects arrival. A second ESP32-S3 reads a pushbutton and cycles the selected restaurant. Firebase Realtime Database relays button events and LED commands over HTTPS.

REQUIREMENTS AND EXTERNAL LIBRARIES

- Hardware: 2 ESP32-S3 development boards, 8 red LEDs, one green LED, 9 current-limiting resistors, pushbutton, USB data cables, and an iPhone w/hotspot.
- Firmware: Arduino IDE 2, esp32 by Espressif Systems (3.x), and ArduinoJson by Benoit Blanchon (7.x) from Library Manager. WiFi, WiFiClientSecure, and HTTPClient come w/ the Espressif core.
- Web: Node.js LTS w/ npm and Firebase CLI (firebase-tools) for setup and publishing. The website uses plain HTML, CSS, and JavaScript w/ browser APIs. It uses Firebase Authentication, Realtime Database, and Hosting. The in-page map supports OpenStreetMap or the optional Google Maps Embed API.

1. CONFIGURE FIREBASE AND THE WEBSITE

1. In a Firebase project, enable Email/Password under Authentication, add a dedicated tracker user, and create a locked Realtime Database. Register a Web app and copy its Firebase API key and the database root URL.
2. In firmware/TacoBellTracker/, copy secrets.example.h to secrets.h. Fill in the hotspot name and password, Firebase Web API key, database root URL, and tracker email and password. Use the same credentials for both boards.
3. Open PowerShell in the project folder. Run the following commands, replacing YOUR_PROJECT_ID w/ the actual Firebase project ID.

   powershell -ExecutionPolicy Bypass -File .\tools\prepare-certificates.ps1
   npm.cmd install -g firebase-tools
   firebase.cmd login
   node tools/configure-tracker.mjs https://YOUR_PROJECT_ID.web.app
   firebase.cmd deploy --only "hosting,database" --project YOUR_PROJECT_ID

The configuration script generates public website settings and saves a private phone setup URL to .build/private-tracker-link.txt. Open the full private URL once in a regular Chrome tab on the iPhone. Then use the normal hosting URL. Keep secrets.h and the setup URL out of the submission.

Optional: for an embedded Google map, set googleMapsEmbedKey in web/maps-config.js to a browser key restricted to Maps Embed API and your hosting domain. Google requires a billing account for the Embed API. Leave the key blank to use OpenStreetMap w/ a Google Maps link.

2. WIRE AND FLASH BOTH ESP32-S3 BOARDS

1. w/ the LED board powered off, connect its 8 red LEDs to GPIO 4 through GPIO 11 clockwise from the top. Connect the green center LED to GPIO 12. Each output goes through a resistor to its LED anode. Connect each LED cathode to the board's GND.
2. On the selector board, connect a normally open pushbutton between GPIO 4 and that board's GND.
3. In Arduino IDE, open firmware/TacoBellTracker/TacoBellTracker.ino. Select ESP32S3 Dev Module, the flash size matching your module, and the COM port for the board you are flashing. Use the USB-C connector marked COM and leave USB CDC On Boot disabled for serial logs on that connector.
4. In the .ino file,  #define TRACKER_SELECTOR 0 and upload to the esp thats connecteed to the LEDs. Then set the value to 1, and upload the same file to the other esp.

3. RUN AND TEST

1. Turn on the iPhone's Personal Hotspot and enable Maximize Compatibility if available. Power both boards by USB. Open Serial Monitor at 115200 baud on each board to check for "Firebase signed in."
2. Open the hosted tracker on the signed-in iPhone. Under Testing & adjustments, use Ahead, Right, Test green arrival light, and Stop to check the LED board.
3. Tap Find nearest Taco Bell, allow location and compass access, and wait for the three destinations. Hold the phone flat in portrait orientation w/ the page visible. Press the spare board's button to cycle 1, 2, 3, then back to 1. Verify the selected name and map pin change. The LED may stay the same when two destinations fall in the same 45-degree sector.
4. For local code checks, run npm.cmd test from the project folder. This checks navigation math, relay behavior w/ mocked requests, destination ranking, wraparound, and map links.

AI ACKNOWLEDGMENT - same as the one on the writeup

We used chatgpt for all the apis an implementations - like firebase and maps embed. A lot of it used code we didnt know like javascript so we had AI do that. What I mean is the integration into the system and merging the api stuff with arduino, apecifically the ide and how that code could be used for the esps. The actual setup and everything for the apis and database was done by us. The c++ and arduino code, we coded it on our own, then let chat edit it and make it a lot more efficient and remove bugs - hence why the arduino code is 1 file where we just switched the value of one variable. Also, for distance - I expected it to use the google api, but it ended up doing haversine distance instead, so that was codex’ed. 
