# PWA and Android preparation

## PWA (ready now)

- `public/manifest.webmanifest` defines name, icons, standalone display and `/dashboard` start URL.
- `public/sw.js` caches the app shell and static assets; API calls are never cached.
- `src/components/PwaRegister.tsx` registers the service worker in production only.

Test locally after a production build:

```powershell
npm.cmd run build
npm.cmd run start
```

Open <http://localhost:3000> in Chrome → DevTools → Application → Manifest / Service Workers. On a real HTTPS domain (Vercel), Chrome offers **Install app**.

Offline behaviour: saved profile, vocabulary, conversations and progress live in `localStorage` and remain accessible. AI features require internet.

## Android (Capacitor path)

1. Build and deploy the app to HTTPS (Vercel) or run a production server reachable from the device.
2. In a separate Capacitor project:
   ```powershell
   npm.cmd install @capacitor/core @capacitor/cli
   npx cap init "Lingua OS" com.yourname.linguaos --web-dir=dist
   npx cap add android
   ```
   Point `server.url` in `capacitor.config.ts` to your deployed URL, or copy the `out`/`.next` static export if you configure one.
3. Add the microphone permission to `android/app/src/main/AndroidManifest.xml`:
   ```xml
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.INTERNET" />
   ```
4. Request `RECORD_AUDIO` at runtime (Capacitor plugin or Android code). WebRTC microphone capture requires this on Android.
5. Build with Android Studio: `npx cap open android`.

Do not claim fully offline voice conversation: speech models run in the cloud. Optional local models (Ollama) can be added later as another server-side provider; that is a separate project phase.

## Notes

- WebRTC on mobile browsers needs HTTPS and a user gesture for audio autoplay — the microphone button provides that gesture.
- `speechSynthesis` and `webkitSpeechRecognition` are used only for the listening/pronunciation exercises; unsupported browsers fall back to typed input.
