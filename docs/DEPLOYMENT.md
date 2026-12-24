# Deployment & Firebase Configuration Guide

## 1. Create & Configure Firebase Project

1. Install dependencies & authenticate:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest projects:create <your-project-id> --display-name "FamilyCircle"
   npx -y firebase-tools@latest use <your-project-id>
   ```
2. Enable in Firebase Console:
   - **Authentication** → Email/Password provider (keep public sign-up blocked in app & rules; enable Authorized Domains for your admin web domain).
   - **Cloud Firestore** → Create database in your preferred region.
   - **Firebase Storage** → Create default bucket.
   - **Cloud Messaging (FCM)** → Automatically active.

3. Deploy Rules, Indexes & Cloud Functions:
   ```bash
   cd familycircle/backend
   npm install
   npm run build

   cd ../firebase
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage,functions --project <your-project-id>
   ```

4. Bootstrap the First Super Admin Account:
   ```bash
   cd familycircle/backend
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccount.json \
   SEED_ADMIN_EMAIL=admin@yourdomain.com \
   SEED_ADMIN_PASSWORD="StrongPassword#2026" \
   SEED_ADMIN_NAME="Primary Admin" \
   SEED_ADMIN_PHONE=+919800000000 \
   npm run seed:admin
   ```

## 2. Web Admin Dashboard (`/admin-web`)

1. Copy `.env.example` to `.env.local` and populate:
   - `NEXT_PUBLIC_FIREBASE_*` keys (from `npx -y firebase-tools@latest apps:sdkconfig WEB <app-id>`)
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (HTTP referrer-restricted Maps Embed / JS key)
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (server-side only — never expose with `NEXT_PUBLIC_`)
2. Install, verify, and deploy:
   ```bash
   cd familycircle/admin-web
   npm install
   npm run typecheck
   npm run build
   npm run start
   ```
   Deploy cleanly to **Vercel** or **Firebase App Hosting**, adding the same environment variables in production.

## 3. Native Android App (`/android-app`)

1. Download `google-services.json` programmatically:
   ```bash
   npx -y firebase-tools@latest apps:sdkconfig ANDROID <ANDROID_APP_ID> --project <your-project-id> > familycircle/android-app/app/google-services.json
   ```
2. Copy `local.properties.example` → `local.properties` and set:
   - `sdk.dir=/path/to/Android/sdk`
   - `MAPS_API_KEY=<Android-restricted-Google-Maps-key>`
   In Google Cloud Console, restrict this key to **Maps SDK for Android** and package `com.salmanis.app` + your SHA-1 fingerprint.
3. Open `familycircle/android-app` in **Android Studio (Ladybug+)**, sync Gradle, and run on Android 8.0+ (API 26+).
4. Generate a signed release AAB/APK for distribution to your private family members.
