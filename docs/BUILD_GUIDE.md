# Build & Export Guide (WebGL, Android, iOS)

## 1. WebGL Build
```bash
npm install
npm run build
# Output: dist/index.html (self-contained single-file bundle via vite-plugin-singlefile)
```

## 2. Android Export (Capacitor 6)
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Skystrike" com.yourstudio.skystrike --web-dir=dist
npx cap add android
npm run build
npx cap sync android
npx cap open android
```
In Android Studio:
1. Set `android:screenOrientation="sensorLandscape"` (or `fullSensor` for portrait + landscape) in `AndroidManifest.xml`.
2. Ensure `android:hardwareAccelerated="true"` is enabled on `<application>`.
3. Add `VIBRATE` permission if using haptics (`<uses-permission android:name="android.permission.VIBRATE" />`).
4. Target SDK 35, Min SDK 26 (WebGL2 support).
5. Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`) for Google Play Console.

## 3. iOS Export (Capacitor 6)
```bash
npm install @capacitor/ios
npx cap add ios
npm run build
npx cap sync ios
npx cap open ios
```
In Xcode (macOS required):
1. Configure Signing & Capabilities with your Apple Developer Team ID.
2. In `Info.plist`, add `NSMotionUsageDescription` ("Used for optional tilt/gyroscope flight steering.").
3. Enable Landscape Left, Landscape Right (and Portrait if desired).
4. Set `UIRequiresFullScreen = YES` and deployment target iOS 15+.
5. Product → Archive → Distribute App → TestFlight / App Store Connect.

## 4. Unity URP Porting Parity
Every file in `src/data/` maps cleanly to Unity `ScriptableObject` assets:
- `aircraft.ts` → `AircraftSO` + `SkinSO`
- `enemies.ts` → `EnemySO`
- `zones.ts` → `ZoneSO` + `MissionSO`
- `validators.ts` → `[InitializeOnLoad]` Editor `PlacementValidator` + `IPreprocessBuildWithReport` gate.
