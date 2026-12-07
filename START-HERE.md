# First setup: laptop, iPhone, and ESP32

You can start with the board unplugged. Flashing means copying the firmware from your laptop onto the ESP32 through USB. The hotspot is used after the firmware starts; you do not flash over Wi-Fi.

## Which device connects where?

- **ESP32:** joins your iPhone Personal Hotspot, using the name and password you put into `secrets.h`.
- **iPhone:** opens the published website in Chrome, using cellular internet. It does not join its own hotspot.
- **Laptop:** needs internet for setup. It can use your normal Wi-Fi or the phone hotspot; either works. Connect it to the ESP32 with a USB data cable for uploading and initial power.

Both phone and board contact Firebase over the internet, so your laptop and board do not need to share the same Wi-Fi. After uploading, the laptop is not part of the running tracker. Later, a USB power bank can power the board while you walk.

## A. Create Firebase first — board can stay unplugged

1. On your laptop, open https://console.firebase.google.com/ and create a project. Keep the free **Spark** plan; Analytics is optional.
2. Open **Build → Authentication → Get started → Sign-in method**. Enable **Email/Password**.
3. Under **Users → Add user**, create a dedicated device account with an email and password. This is not your Google sign-in. Use the same device account on the website and board.
4. Open **Build → Realtime Database → Create database**. Choose a region and start in locked mode.
5. Open its **Rules** tab. Replace the rules with this project's `database.rules.json`, then click **Publish**.
6. Copy the database's HTTPS root URL shown in its Data tab. Do not copy a Firebase console URL.
7. Open **Project settings → General → Your apps**. Register a Web app using the `</>` button. Copy the `apiKey` from its configuration. You do not need to paste the SDK snippet into this project.

You now have four relay settings: API key, database URL, device email, and device password. Enter these only in the local code configuration below. There is no settings form on the tracker website. Keep the passwords local; do not send them in chat.

## B. Put your settings into the firmware

Open `firmware/TacoBellTracker/secrets.h` in VS Code. A placeholder file has already been prepared on this laptop. If missing, copy `secrets.example.h` to `secrets.h`.

Fill in all six values inside the quotation marks:

- `WIFI_SSID`: your iPhone hotspot name (normally the iPhone name shown under Settings → General → About → Name).
- `WIFI_PASSWORD`: Settings → Personal Hotspot → Wi-Fi Password.
- `FIREBASE_API_KEY`: the web API key from step A.
- `DATABASE_URL`: the database root URL, without a trailing `/`.
- `DEVICE_EMAIL` and `DEVICE_PASSWORD`: the dedicated Firebase Authentication user from step A.

Save the file. The public HTTPS certificate header `root_ca.h` is already prepared on this laptop. If missing, use the certificate preparation command in `README.md`.

## C. Plug in and flash

1. Connect the ESP32 to the laptop with a **USB data cable**, not a charge-only cable. For the easiest first serial test, use the board connector labeled **UART** (USB-to-UART). The native USB connector can also work, but needs the USB CDC setting for serial logs.
2. In Arduino IDE, open `firmware/TacoBellTracker/TacoBellTracker.ino`.
3. Boards Manager: **esp32 by Espressif Systems** is already installed on this laptop. Choose **Tools → Board → esp32 → ESP32C6 Dev Module**.
4. Select **8 MB** for Flash Size if shown. Keep the default partition scheme for now.
5. Library Manager: install **ArduinoJson by Benoit Blanchon**, version 7. It was installed in an isolated project folder for my compile test; Arduino IDE may not see that copy.
6. Under **Tools → Port**, select the port that appeared when you plugged in the board. If unsure, unplug/replug and compare the list.
7. Click **Verify** (checkmark) to compile. Then click **Upload** (right arrow). Wait for upload completion. This replaces the program currently on the board.
8. If upload is stuck at Connecting: hold **BOOT**, press and release **RESET**, then release **BOOT** and retry Upload. Close any other serial monitor using the same port. If there is no port, try another data cable and USB port first.
9. Open **Serial Monitor**, set **115200 baud**, and press RESET once. If using the native USB connector, enable **USB CDC On Boot**, re-upload, and reselect the port if it changes.

I compiled this sketch for your ESP32-C6 with 8 MB flash successfully. I have not uploaded it to your board.

## D. Turn on the hotspot

1. iPhone Settings → Personal Hotspot → **Allow Others to Join**.
2. Enable **Maximize Compatibility**, if available, so the hotspot uses 2.4 GHz.
3. Keep that settings page open while the board first connects. Confirm your phone has working cellular internet and a plan that permits hotspot use.
4. Watch Serial Monitor: the board attempts hotspot connection, synchronizes its clock, and should report **Firebase signed in.**

You do not pair the board in Bluetooth settings and you do not manually pick Wi-Fi on the board. The firmware handles Wi-Fi using the values you entered.

No LEDs lighting yet is normal: the website has not sent a command. If sign-in fails, check the four Firebase settings and that Email/Password sign-in is enabled. Repeated Connecting messages point to hotspot credentials, visibility, or Wi-Fi compatibility.

## E. Publish the website and test

Open a VS Code terminal at this project's root folder. Install Node.js LTS if `npm` is not found. Run these commands one at a time:

```powershell
npm install -g firebase-tools
firebase login
firebase use --add
node tools/configure-tracker.mjs https://YOUR_PROJECT_ID.web.app
firebase deploy --only hosting,database
```

During `firebase use --add`, select your Firebase project and use `default` for its alias. Replace `YOUR_PROJECT_ID` in the next command with the exact Project ID from Firebase Project settings, not the display name. The configuration command reads `secrets.h`, verifies the device account, writes public identifiers into `web/config.js`, and saves a private phone setup link in `.build/private-tracker-link.txt`. It never puts the hotspot or device-account password in the hosted website.

If PowerShell blocks `npm.ps1` or `firebase.ps1`, use `npm.cmd` and `firebase.cmd` for the same commands instead; no permanent execution-policy change is needed.

The last command publishes the site and database rules. Open `.build/private-tracker-link.txt` locally and transfer that private URL to your own iPhone. Open it once in **Chrome on the iPhone**, not just on the laptop. The tracker removes the setup token from the address bar and remembers the connection in that browser. Afterward, use the ordinary **Hosting URL**, usually `https://YOUR_PROJECT.web.app`. Clearing browser storage or using another browser requires opening the private setup link again. Double-clicking `index.html` is not a substitute for publishing.

Treat the setup link like a password: anyone with it can control this device's commands. Do not post it or commit it. To revoke lost access, disable the dedicated user in Firebase Authentication; create a replacement user and regenerate/redeploy/reflash the settings. The public website contains no device password, but this browser necessarily holds its own session token. Keep one active controlling tab per device.

1. After opening your private setup link once, the tracker connects automatically. No API keys, hotspot settings or passwords need to be entered on the website.
2. Expand **Testing & adjustments**, then tap **Ahead**, **Right**, and the other manual directions. Check that the correct physical LEDs turn on.
3. Tap **Test green arrival light**; the center LED should flash. Tap **Stop**; lights should go out.
4. Once that works, leave manual destination unchecked and tap **Find nearest Taco Bell**. Grant location and compass permissions. The bundled Los Angeles list includes locations near USC. It chooses the nearest listed destination from your first fresh GPS fix.
5. Hold the phone flat, portrait, screen up; rotate slowly and check the direction LEDs. Keep Chrome visible and the phone unlocked. The website's heading correction handles a fixed mounting offset. It does not correct magnetic interference.

See `README.md` for the GPIO mapping and remaining tests. The first network test can happen before the LEDs are wired, but you must check the actual light mapping before walking with it. The relay message confirms Firebase received the command; it does not prove the board received it.

## Los Angeles coverage

The included list is a snapshot of Taco Bell's official **Los Angeles city directory**, including **2722 S. Figueroa St.** and **3629 South Vermont Avenue** near USC. It is not a promise of every location in LA County or separately named neighborhoods. No paid Maps API is required for this list. The app does not check opening hours.

Source: https://locations.tacobell.com/ca/los-angeles.html
